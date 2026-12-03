import { resolveCategory } from "@/components/inventory/labels/labelDrafts";

/** Filters for documented storage totes in a location. Never applied to Parts Tracker stock. */
export const EMPTY_FILTERS = { categoryKey: '', client: null, project: null, text: '', includeSub: false };

export const categoryKey = (cat) => cat.id || 'general';

export const hasActiveFilters = (f) => !!(f.categoryKey || f.client || f.project || f.text.trim());

/** Effective client: the tote's own client, else its project's client. */
export const effectiveClientId = (c, projectsById) => c.client_account_id || projectsById.get(c.project_id)?.client_account_id || null;

export function filterContainers(list, f, { categories, projectsById }) {
  const term = f.text.trim().toLowerCase();
  return list.filter((c) => {
    if (f.categoryKey && categoryKey(resolveCategory(categories, c.storage_category_id)) !== f.categoryKey) return false;
    if (f.client && effectiveClientId(c, projectsById) !== f.client.id) return false;
    if (f.project && c.project_id !== f.project.id) return false;
    if (term && !`${c.name || ''} ${c.short_code || ''}`.toLowerCase().includes(term)) return false;
    return true;
  });
}