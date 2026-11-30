import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';

/**
 * updateClientNotificationPreferences
 *
 * Public API called by the external Client Portal app. A client manages ONLY their own
 * ClientContact (the canonical record). The contact is resolved server-side from the portal
 * link (clientSlug or shareToken); any contact id in the body is ignored.
 *
 * Actions (body.action, default 'save'):
 *  get                  → current contact info + preferences (+ pending email change)
 *  save                 → existing preference save (notify_email/sms/whatsapp, phone, opt-in metadata)
 *                         + optional `email`: a new address starts verification; the current
 *                         address stays active until the code is confirmed
 *  confirm_email_change { code } → verifies the code and updates ClientContact.email
 *  cancel_email_change  → cancels a pending change
 *
 * Notification email is not a login credential: portal access is by link, so changing it
 * never changes access, roles or permissions. Consent flags are never turned on implicitly.
 */

const CORS = { 'Access-Control-Allow-Origin': '*' };
const EMAIL_RE = /^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]{2,}$/;
const FROM = 'Achtung Kraft Projects <updates@projects.achtungkraft.com>';
const CODE_TTL_MIN = 30;
const MAX_ATTEMPTS = 5;
const MAX_REQUESTS_PER_HOUR = 5;

const json = (body, status = 200) => Response.json(body, { status, headers: CORS });
const normEmail = (v) => String(v ?? '').normalize('NFKC').trim().toLowerCase();
const validEmail = (v) => EMAIL_RE.test(v) && v.length <= 254;
const PHONE_RE = /^\+?[0-9\s().-]{7,32}$/;
const digitCount = (v) => (String(v).match(/\d/g) || []).length;
// '' / null clears the number. Otherwise 7–15 digits; + ( ) . - and spaces allowed.
function normPhone(v) {
  const p = String(v ?? '').normalize('NFKC').trim();
  if (!p) return { value: null };
  if (!PHONE_RE.test(p) || digitCount(p) < 7 || digitCount(p) > 15) {
    return { error: 'Enter a valid mobile number, for example +1 555 555 0100.' };
  }
  return { value: p };
}

async function sha256(text) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function maskEmail(e) {
  const [u, d] = String(e).split('@');
  return d ? `${u.slice(0, 2)}${'*'.repeat(Math.max(1, u.length - 2))}@${d}` : e;
}

async function sendEmail(to, subject, text) {
  const key = Deno.env.get('RESEND_API_KEY');
  if (!key) return { ok: false, error: 'Email service is not configured' };
  const html = `<div style="font-family:Arial,sans-serif;font-size:15px;color:#111827;line-height:1.6">${text
    .split('\n').map((l) => l.replace(/&/g, '&amp;').replace(/</g, '&lt;')).join('<br>')}</div>`;
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: FROM, to: [to], subject, text, html }),
    signal: AbortSignal.timeout(15000),
  }).catch((e) => ({ ok: false, status: 0, json: async () => ({ message: e.message }) }));
  if (res.ok) return { ok: true };
  const body = await res.json().catch(() => ({}));
  return { ok: false, error: `${res.status} ${body?.message || 'send failed'}` };
}

// Resolve the authenticated individual from the portal link. Revoked or inactive → no access.
async function resolveContact(db, clientSlug, shareToken) {
  if (shareToken) {
    const access = (await db.ProjectClientAccess.filter({ share_token: String(shareToken), access_status: 'active' }))[0];
    if (!access?.client_contact_id) return null;
    const contact = await db.ClientContact.get(access.client_contact_id).catch((e) => (e.status === 404 ? null : Promise.reject(e)));
    return contact && contact.active !== false ? contact : null;
  }
  const contact = (await db.ClientContact.filter({ url_slug: String(clientSlug), active: true }))[0];
  if (!contact) return null;
  const active = await db.ProjectClientAccess.filter({ client_contact_id: contact.id, access_status: 'active' });
  return active.length ? contact : null;
}

async function pendingChange(db, contactId) {
  const rows = await db.ClientEmailChangeRequest.filter({ client_contact_id: contactId, status: 'pending' });
  const now = Date.now();
  const live = rows.filter((r) => new Date(r.expires_at).getTime() > now)
    .sort((a, b) => String(b.created_date).localeCompare(String(a.created_date)));
  return live[0] || null;
}

function contactPayload(c, pending) {
  const email = normEmail(c.email);
  const hasEmail = validEmail(email);
  return {
    id: c.id,
    name: c.name || '',
    client_id: c.url_slug || null,
    email: hasEmail ? email : null,
    pending_email: pending ? { email: pending.new_email, expires_at: pending.expires_at } : null,
    // pending = a replacement awaits its code (current email, if any, stays active);
    // active = an address is on file (pre-existing addresses count as active); none = no address.
    email_verification_status: pending ? 'pending' : hasEmail ? 'active' : 'none',
    phone: c.phone || null,
    notify_email: hasEmail ? c.notify_email !== false : false,
    notify_email_saved: c.notify_email !== false,
    notify_sms: !!c.notify_sms,
    notify_whatsapp: !!c.notify_whatsapp,
    opt_in_email_date: c.opt_in_email_date || null,
    opt_in_sms_date: c.opt_in_sms_date || null,
    opt_in_whatsapp_date: c.opt_in_whatsapp_date || null,
    email_alerts_available: hasEmail,
    email_alerts_note: hasEmail ? null
      : pending ? 'Email alerts can be turned on after you confirm the code sent to your new address.'
      : 'Add an email address to receive email alerts.',
  };
}

// Starts verification for a new notification address. Never changes ClientContact.email.
async function startEmailChange(db, contact, rawEmail, ip) {
  const email = normEmail(rawEmail);
  if (!email) return { error: 'Enter an email address.', status: 400 };
  if (!validEmail(email)) return { error: 'Enter a valid email address, for example name@example.com.', status: 400 };
  if (email === normEmail(contact.email)) return { unchanged: true };

  const others = await db.ClientContact.filter({ email: { $regex: `^${email.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, $options: 'i' }, active: true });
  if (others.some((o) => o.id !== contact.id)) {
    return { error: 'This email address is already used by another contact. Please contact Ächtung Kraft to update it.', status: 409 };
  }

  const all = await db.ClientEmailChangeRequest.filter({ client_contact_id: contact.id });
  const hourAgo = Date.now() - 3600_000;
  if (all.filter((r) => new Date(r.created_date).getTime() > hourAgo).length >= MAX_REQUESTS_PER_HOUR) {
    return { error: 'Too many verification codes requested. Please try again in an hour.', status: 429 };
  }

  const n = crypto.getRandomValues(new Uint32Array(1))[0] % 1_000_000;
  const code = String(n).padStart(6, '0');
  const pendings = all.filter((r) => r.status === 'pending');
  const req = await db.ClientEmailChangeRequest.create({
    client_contact_id: contact.id, new_email: email, previous_email: normEmail(contact.email) || null,
    code_hash: await sha256(`${contact.id}:${code}`), status: 'pending', attempts: 0,
    expires_at: new Date(Date.now() + CODE_TTL_MIN * 60_000).toISOString(), requested_ip: ip || null,
  });

  const sent = await sendEmail(email, 'Confirm your Ächtung Kraft notification email',
    `Hello ${contact.name || ''},\n\nYour verification code is: ${code}\n\nEnter this code in the Ächtung Kraft Client Portal to start receiving project notifications at this address. The code expires in ${CODE_TTL_MIN} minutes.\n\nIf you did not request this, you can ignore this email. Your current notification address will not change.`);
  if (!sent.ok) {
    await db.ClientEmailChangeRequest.update(req.id, { status: 'cancelled' });
    console.error('EMAIL_CHANGE_SEND_FAILED', JSON.stringify({ contact_id: contact.id, error: sent.error }));
    return { error: 'We could not send the verification code. Please check the address and try again.', status: 502 };
  }
  await Promise.allSettled(pendings.map((r) => db.ClientEmailChangeRequest.update(r.id, { status: 'superseded' })));
  console.log('EMAIL_CHANGE_REQUESTED', JSON.stringify({ contact_id: contact.id, request_id: req.id }));
  return { pending: req };
}

async function confirmEmailChange(db, contact, rawCode) {
  const code = String(rawCode ?? '').replace(/\D/g, '');
  if (code.length !== 6) return { error: 'Enter the 6-digit code from the email.', status: 400 };
  const req = await pendingChange(db, contact.id);
  if (!req) return { error: 'This code has expired or was already used. Request a new code.', status: 410 };
  if ((req.attempts || 0) >= MAX_ATTEMPTS) {
    await db.ClientEmailChangeRequest.update(req.id, { status: 'expired' });
    return { error: 'Too many incorrect codes. Request a new code.', status: 429 };
  }
  if ((await sha256(`${contact.id}:${code}`)) !== req.code_hash) {
    await db.ClientEmailChangeRequest.update(req.id, { attempts: (req.attempts || 0) + 1 });
    return { error: 'That code is not correct. Please check the email and try again.', status: 400 };
  }
  const oldEmail = normEmail(contact.email);
  // Only the email changes: consent flags, phone, slug and project access are untouched.
  const update = { email: req.new_email, last_opt_in_source: 'client' };
  // First address ever on file and no recorded email consent: alerts stay off until the client turns them on.
  if (!validEmail(oldEmail) && !contact.opt_in_email_date) update.notify_email = false;
  await db.ClientContact.update(contact.id, update);
  await db.ClientEmailChangeRequest.update(req.id, { status: 'verified', verified_at: new Date().toISOString() });
  console.log('EMAIL_CHANGE_VERIFIED', JSON.stringify({ contact_id: contact.id, request_id: req.id }));
  if (validEmail(oldEmail) && oldEmail !== req.new_email) {
    await sendEmail(oldEmail, 'Your Ächtung Kraft notification email was changed',
      `Hello ${contact.name || ''},\n\nThe notification email for your Ächtung Kraft Client Portal was changed to ${maskEmail(req.new_email)}. Future project notifications will go to the new address.\n\nIf you did not make this change, please contact Ächtung Kraft right away.`)
      .catch(() => null);
  }
  return { contact: { ...contact, ...update } };
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, {
      headers: { ...CORS, 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type, Authorization' },
    });
  }

  try {
    const base44 = createClientFromRequest(req);
    const db = base44.asServiceRole.entities;
    const payload = await req.json().catch(() => ({}));
    // Consent provenance (source/method/IP) is set server-side only; client-supplied values are ignored.
    const { clientSlug, shareToken, notify_email, notify_sms, notify_whatsapp, email, code } = payload;
    let phone = payload.phone;
    const action = payload.action || 'save';

    if (!clientSlug && !shareToken) return json({ success: false, error: 'clientSlug or shareToken is required', recoverable: true }, 400);

    const contact = await resolveContact(db, clientSlug, shareToken);
    if (!contact) return json({ success: false, error: 'Client not found', recoverable: true }, 404);

    const clientIp = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || req.headers.get('x-real-ip') || null;

    if (action === 'get') {
      return json({ success: true, contact: contactPayload(contact, await pendingChange(db, contact.id)) });
    }
    if (action === 'confirm_email_change') {
      const r = await confirmEmailChange(db, contact, code);
      if (r.error) return json({ success: false, error: r.error, recoverable: true }, r.status);
      return json({ success: true, message: 'Email address verified and saved.', contact: contactPayload(r.contact, null) });
    }
    if (action === 'cancel_email_change') {
      const p = await pendingChange(db, contact.id);
      if (p) await db.ClientEmailChangeRequest.update(p.id, { status: 'cancelled' });
      return json({ success: true, contact: contactPayload(contact, null) });
    }
    if (action !== 'save') return json({ success: false, error: 'Unknown action', recoverable: true }, 400);

    // ── SAVE (existing behavior preserved) ──
    const resolvedSource = 'client';
    const resolvedMethod = 'portal';
    if (phone !== undefined) {
      const p = normPhone(phone);
      if (p.error) return json({ success: false, error: p.error, field: 'phone', recoverable: true }, 400);
      phone = p.value;
    }
    const now = new Date().toISOString();
    const updateData = {};
    let hasChanges = false;
    let emailChange = null;
    let notice = null;

    const effectiveSms = notify_sms !== undefined ? !!notify_sms : (contact.notify_sms ?? false);
    const effectiveWhatsapp = notify_whatsapp !== undefined ? !!notify_whatsapp : (contact.notify_whatsapp ?? false);
    const effectivePhone = phone !== undefined ? phone : (contact.phone || '');
    if ((effectiveSms || effectiveWhatsapp) && !String(effectivePhone || '').trim()) {
      return json({ success: false, error: 'Phone number is required when SMS or WhatsApp notifications are enabled', field: 'phone', recoverable: true }, 400);
    }

    // Validate everything else first so a rejected save never sends a verification code.
    if (email !== undefined) {
      const r = await startEmailChange(db, contact, email, clientIp);
      if (r.error) return json({ success: false, error: r.error, field: 'email', recoverable: true }, r.status);
      if (r.pending) emailChange = { status: 'verification_sent', email: r.pending.new_email, expires_at: r.pending.expires_at };
      hasChanges = true;
    }

    const hasVerifiedEmail = validEmail(normEmail(contact.email));
    let applyEmailFlag = notify_email !== undefined;
    if (notify_email === true && !hasVerifiedEmail) {
      // Never record email consent without a verified address on file.
      applyEmailFlag = false;
      notice = emailChange
        ? 'Email alerts can be turned on after you confirm the code sent to your new address.'
        : 'Add an email address to turn on email alerts.';
      if (!emailChange && notify_sms === undefined && notify_whatsapp === undefined && phone === undefined) {
        return json({ success: false, error: notice, field: 'email', recoverable: true }, 400);
      }
    }

    if (applyEmailFlag) {
      updateData.notify_email = !!notify_email;
      if (!!notify_email && !contact.opt_in_email_date) updateData.opt_in_email_date = now;
      hasChanges = true;
    }
    if (notify_sms !== undefined) {
      updateData.notify_sms = !!notify_sms;
      if (!!notify_sms && !contact.opt_in_sms_date) updateData.opt_in_sms_date = now;
      hasChanges = true;
    }
    if (notify_whatsapp !== undefined) {
      updateData.notify_whatsapp = !!notify_whatsapp;
      if (!!notify_whatsapp && !contact.opt_in_whatsapp_date) updateData.opt_in_whatsapp_date = now;
      hasChanges = true;
    }
    if (phone !== undefined) {
      updateData.phone = phone;
      hasChanges = true;
    }

    if (!hasChanges) return json({ success: false, error: 'No preferences provided to update', recoverable: true }, 400);

    const anyOptIn = (updateData.notify_email === true && !contact.opt_in_email_date)
      || (notify_sms === true && !contact.opt_in_sms_date)
      || (notify_whatsapp === true && !contact.opt_in_whatsapp_date);
    if (anyOptIn) {
      updateData.opt_in_source = resolvedSource;
      updateData.opt_in_method = resolvedMethod;
      if (clientIp) updateData.opt_in_ip_address = clientIp;
    }

    let saved = contact;
    if (Object.keys(updateData).length) {
      updateData.last_opt_in_source = resolvedSource;
      console.log('PREFS_UPDATE', JSON.stringify({
        contact_id: contact.id,
        changes: Object.keys(updateData).filter((k) => k !== 'last_opt_in_source'),
        notify_email: updateData.notify_email ?? contact.notify_email,
        notify_sms: updateData.notify_sms ?? contact.notify_sms,
        notify_whatsapp: updateData.notify_whatsapp ?? contact.notify_whatsapp,
        new_opt_in_dates: { email: updateData.opt_in_email_date || null, sms: updateData.opt_in_sms_date || null, whatsapp: updateData.opt_in_whatsapp_date || null },
        source: resolvedSource, method: resolvedMethod,
      }));
      await db.ClientContact.update(contact.id, updateData);
      saved = { ...contact, ...updateData };
    }

    const pending = await pendingChange(db, contact.id);
    return json({
      success: true,
      contact_id: contact.id,
      has_completed_consent: true,
      message: emailChange ? `Preferences saved. We sent a 6-digit code to ${emailChange.email} to confirm it.` : 'Preferences saved.',
      notice,
      email_change: emailChange,
      contact: contactPayload(saved, pending),
      updated_preferences: {
        notify_email: saved.notify_email ?? true,
        notify_sms: saved.notify_sms ?? false,
        notify_whatsapp: saved.notify_whatsapp ?? false,
        phone: saved.phone ?? null,
        last_opt_in_source: 'client',
      },
    });
  } catch (error) {
    console.error('PREFS UPDATE FAILURE', { message: error.message, status: error?.status });
    return json({ success: false, error: 'Something went wrong while saving. Please try again.', recoverable: true }, 500);
  }
});