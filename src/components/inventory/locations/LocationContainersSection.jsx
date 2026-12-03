import { useMemo, useState } from "react";
import ContainerCard from "../ContainerCard";
import ContainerFilterBar from "./ContainerFilterBar";
import useContainerCounts from "./useContainerCounts";
import { filterContainers, effectiveClientId, EMPTY_FILTERS, hasActiveFilters } from "./containerFilters";
import { useStorageCategories } from "@/components/inventory/labels/useStorageCategories";
import { resolveCategory } from "@/components/inventory/labels/labelDrafts";
import useStorageClients from "@/components/storageMobile/pickers/useStorageClients";

/** Totes at a location (optionally its sublocations) with filters and lightweight counts. */
export default function LocationContainersSection({
  directContainers, descendantContainers, hasSublocations, locations, projects, inventoryItems,
  onSelect, onMove, selectedContainerId, flashId,
}) {
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const { data: categories = [] } = useStorageCategories();
  const { data: clients = [] } = useStorageClients();
  const projectsById = useMemo(() => new Map((projects || []).map((p) => [p.id, p])), [projects]);
  const clientName = useMemo(() => new Map(clients.map((c) => [c.id, c.name])), [clients]);
  const scope = filters.includeSub ? descendantContainers : directContainers;
  const shown = useMemo(() => filterContainers(scope, filters, { categories, projectsById }), [scope, filters, categories, projectsById]);
  const { data: counts } = useContainerCounts(shown.map((c) => c.id));
  const stockCount = useMemo(() => {
    const m = new Map();
    inventoryItems.forEach((i) => { if (i.container_id && (i.quantity_on_hand || 0) > 0) m.set(i.container_id, (m.get(i.container_id) || 0) + 1); });
    return m;
  }, [inventoryItems]);
  const locById = useMemo(() => new Map(locations.map((l) => [l.id, l])), [locations]);

  if (!directContainers.length && !descendantContainers.length) return null;
  return (
    <div className="space-y-2">
      <div className="flex items-baseline justify-between">
        <div className="text-[10px] text-gray-500 uppercase tracking-wide">Totes & containers</div>
        <div className="text-[10px] text-gray-500">{shown.length} of {scope.length} shown</div>
      </div>
      <ContainerFilterBar filters={filters} onChange={setFilters} categories={categories} hasSublocations={hasSublocations} />
      <div className="space-y-1">
        {shown.map((c) => (
          <ContainerCard key={c.id} container={c} itemCount={stockCount.get(c.id) || 0} location={locById.get(c.location_id)}
            homeLocation={c.home_location_id ? locById.get(c.home_location_id) : null}
            project={c.project_id ? projectsById.get(c.project_id) : null} locations={locations}
            category={resolveCategory(categories, c.storage_category_id)}
            clientName={clientName.get(effectiveClientId(c, projectsById)) || null}
            counts={counts?.[c.id] || null}
            onMove={onMove} onReturnHome={onMove} onSelect={onSelect} compact
            isSelected={selectedContainerId === c.id} isFlashing={flashId === c.id} />
        ))}
        {!shown.length && (
          <p className="text-xs text-gray-500 py-2">{hasActiveFilters(filters) ? 'No totes match these filters.' : 'No totes directly here. Include sublocations to see theirs.'}</p>
        )}
      </div>
    </div>
  );
}