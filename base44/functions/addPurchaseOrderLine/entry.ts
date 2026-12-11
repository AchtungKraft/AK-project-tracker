import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';

/**
 * addPurchaseOrderLine — add a part to an EXISTING purchase order.
 *
 * Covers items the vendor added to the order that were not on the original PO,
 * including parts that had no source for this vendor yet.
 *
 * Steps:
 *  1. Validate PO (not cancelled), part, qty, unit cost (> 0, PO integrity guard).
 *  2. Upsert the PartVendorSource for (part, PO vendor) with the entered cost,
 *     vendor part # and order URL. Optionally make it the preferred source
 *     (syncs Part.cost / default_vendor_id like the part editor does).
 *  3. Resolve demand: a project, or Ächtung Kraft stock (AK_STOCK system project,
 *     STOCK_MANUAL demand). Required quantity is raised through the canonical
 *     executeSupplyAction ADJUST_REQUIRED path.
 *  4. Create the PO line linked to that commitment and mark it covered by the PO.
 *  5. Re-run landed cost allocation for the PO.
 */
Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch((e) => (e.status === 401 ? null : Promise.reject(e)));
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });
    if (!['admin', 'user'].includes(user.role)) return Response.json({ error: 'Forbidden' }, { status: 403 });

    const body = await req.json().catch(() => ({}));
    const {
      order_id, part_id, destination, project_id = null,
      vendor_part_number = '', order_url = '', make_preferred = false, notes = '',
    } = body;
    const qty = Math.floor(Number(body.qty));
    const unitCost = Math.round(Number(body.unit_cost) * 100) / 100;

    if (!order_id || !part_id) return Response.json({ error: 'order_id and part_id are required' }, { status: 400 });
    if (!Number.isFinite(qty) || qty < 1) return Response.json({ error: 'Quantity must be at least 1' }, { status: 400 });
    if (!Number.isFinite(unitCost) || unitCost <= 0) return Response.json({ error: 'Unit cost must be greater than $0' }, { status: 400 });
    if (!['project', 'stock'].includes(destination)) return Response.json({ error: 'Choose a project or Ächtung Kraft stock' }, { status: 400 });
    if (destination === 'project' && !project_id) return Response.json({ error: 'Select a project' }, { status: 400 });

    const sr = base44.asServiceRole.entities;
    const [[order], [part]] = await Promise.all([
      sr.Order.filter({ id: order_id }),
      sr.Part.filter({ id: part_id }),
    ]);
    if (!order) return Response.json({ error: 'Purchase order not found' }, { status: 404 });
    if (!part) return Response.json({ error: 'Part not found' }, { status: 404 });
    if (order.status === 'Cancelled') return Response.json({ error: 'Cannot add lines to a cancelled PO' }, { status: 400 });
    const vendorId = order.vendor_id;
    if (!vendorId) return Response.json({ error: 'PO has no vendor' }, { status: 400 });

    const now = new Date().toISOString();

    // ── 1. Resolve demand project ──
    let targetProjectId = project_id;
    if (destination === 'stock') {
      const [stockProject] = await sr.Project.filter({ is_system_project: true, system_project_type: 'AK_STOCK' });
      targetProjectId = stockProject?.id || (await sr.Project.create({
        name: 'AK STOCK', is_system_project: true, system_project_type: 'AK_STOCK', financial_model_version: 'forward',
      })).id;
    } else {
      const [proj] = await sr.Project.filter({ id: project_id });
      if (!proj) return Response.json({ error: 'Project not found' }, { status: 404 });
    }

    // ── 2. Upsert vendor source for this part + PO vendor ──
    const partSources = await sr.PartVendorSource.filter({ part_id });
    let source = partSources.find((s) => s.vendor_id === vendorId && s.is_active !== false)
      || partSources.find((s) => s.vendor_id === vendorId)
      || null;
    const sourceCreated = !source;
    const shouldPrefer = make_preferred || !partSources.some((s) => s.is_active !== false);
    const sourceData = {
      unit_cost: unitCost,
      is_active: true,
      last_ordered_at: now,
      ...(vendor_part_number ? { vendor_part_number: String(vendor_part_number).trim() } : {}),
      ...(order_url ? { order_url: String(order_url).trim() } : {}),
    };
    if (!source || Math.abs((source.unit_cost || 0) - unitCost) > 0.001) sourceData.last_cost_update_at = now;
    if (source) {
      source = await sr.PartVendorSource.update(source.id, sourceData);
    } else {
      source = await sr.PartVendorSource.create({
        part_id, vendor_id: vendorId, min_order_qty: 1, sort_order: partSources.length,
        notes: `Added from PO ${order.po_number || ''}`.trim(), ...sourceData,
      });
    }
    if (shouldPrefer) {
      const others = partSources.filter((s) => s.id !== source.id && s.is_preferred);
      await Promise.all(others.map((s) => sr.PartVendorSource.update(s.id, { is_preferred: false })));
      if (!source.is_preferred) source = await sr.PartVendorSource.update(source.id, { is_preferred: true });
    }
    if (source.is_preferred) {
      await sr.Part.update(part_id, { cost: unitCost, default_vendor_id: vendorId });
    }

    // ── 3. Raise demand through the canonical supply engine ──
    const adjustRes = await base44.functions.invoke('executeSupplyAction', {
      action_type: 'ADJUST_REQUIRED',
      commitment_ids: [],
      payload: destination === 'stock'
        ? { project_id: targetProjectId, part_id, required_total_delta: qty, source_type: 'STOCK', demand_source: 'STOCK_MANUAL', stock_reason: 'buyer_override', notes: notes || `Added to PO ${order.po_number || ''}`.trim() }
        : { project_id: targetProjectId, part_id, required_total_delta: qty, reopen_if_closed: true },
      dry_run: false,
    });
    const adj = adjustRes.data;
    if (adj?.error) throw new Error(adj.error);
    const commitmentId = adj?.new_commitment_id || adj?.commitment_id;
    if (!commitmentId) throw new Error('Could not resolve the project demand for this part');

    const [c] = await sr.PartCommitment.filter({ id: commitmentId });
    if (!c) throw new Error('Commitment not found after adjustment');

    // ── 4. Create the PO line ──
    const li = await sr.PartPurchaseLineItem.create({
      order_id, part_id, commitment_id: c.id, vendor_id: vendorId, source_id: source.id,
      qty_ordered: qty, qty_received: 0,
      unit_cost: unitCost, unit_price: unitCost, price_ordered: unitCost,
      extended_cost: unitCost * qty, line_total: unitCost * qty,
      cost_source_reference: `vendor_source:${source.id}`,
      status: 'Ordered', is_legacy: false, legacy_link_status: 'linked', is_delta_order: false,
      ...(notes ? { notes } : {}),
    });

    // Mark covered by this PO. If stock was auto-reserved for the project, raise
    // required so the order quantity still fits (keeps the coverage invariant).
    const curCov = c.covered_from_po ?? 0;
    const resS = c.reserved_from_stock ?? 0;
    const inst = c.qty_installed ?? 0;
    const removed = c.qty_removed ?? 0;
    const newCov = curCov + qty;
    const reqT = Math.max(c.required_total ?? 0, resS + newCov + inst + removed);
    const costUpdate = {};
    if (!['invoiced', 'paid'].includes(c.billing_status)) {
      costUpdate.unit_cost_snapshot = unitCost;
      costUpdate.planned_cost_total = unitCost * reqT;
      const retail = c.unit_retail_snapshot ?? 0;
      if (retail > 0 && retail >= unitCost) {
        costUpdate.pricing_integrity_status = 'ok';
        costUpdate.margin_pct = Math.round(((retail - unitCost) / retail) * 10000) / 100;
      } else if (retail > 0) costUpdate.pricing_integrity_status = 'margin_negative';
      else costUpdate.pricing_integrity_status = 'missing_retail';
    }
    const nextStatus = (c.qty_received || 0) === 0 && !['installed', 'closed'].includes(c.commitment_status) ? 'ordered' : c.commitment_status;
    await sr.PartCommitment.update(c.id, {
      required_total: reqT,
      covered_from_po: newCov,
      qty_ordered: (c.qty_ordered || 0) + qty,
      commitment_status: nextStatus,
      order_line_item_ids: [...(c.order_line_item_ids || []), li.id],
      last_recomputed_at: now,
      ...costUpdate,
    });

    await sr.LifecycleEvent.create({
      event_type: 'PO_CREATED', commitment_id: c.id, project_id: targetProjectId, part_id, order_id, line_item_id: li.id, vendor_id: vendorId,
      qty_delta: qty,
      before_state: JSON.stringify({ covered_from_po: curCov, status: c.commitment_status }),
      after_state: JSON.stringify({ covered_from_po: newCov, status: nextStatus }),
      metadata: JSON.stringify({ po_number: order.po_number, unit_cost: unitCost, extended_cost: unitCost * qty, added_to_existing_po: true, source_id: source.id, source_created: sourceCreated }),
      actor_email: user.email, actor_id: user.id, is_reversible: false,
    });

    // Reopen a fully received PO so the new line can be received
    if (order.status === 'Received') await sr.Order.update(order_id, { status: 'Partial', received_date: null });

    // ── 5. Landed cost allocation ──
    await base44.asServiceRole.functions.invoke('allocatePOCosts', { order_id }).catch((e) => console.warn(`[ADD_PO_LINE] allocatePOCosts failed: ${e.message}`));

    return Response.json({
      success: true,
      line_item_id: li.id,
      commitment_id: c.id,
      project_id: targetProjectId,
      source_id: source.id,
      source_created: sourceCreated,
      source_preferred: !!source.is_preferred,
    });
  } catch (error) {
    console.error('addPurchaseOrderLine error:', error);
    return Response.json({ error: error.message }, { status: 500 });
  }
});