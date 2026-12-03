/**
 * Project options for the searchable picker. Grouping uses real metadata only:
 * is_system_project = internal Ächtung Kraft project; project status label decides active vs older.
 */
const OLDER = new Set(['completed', 'on hold', 'archived', 'cancelled']);
const NO_CLIENT = 'No client account';

export function buildProjectOptions(projects = [], statuses = [], clients = []) {
  const sLabel = new Map(statuses.map((s) => [s.id, s.label]));
  const cName = new Map(clients.map((c) => [c.id, c.name]));
  return projects.map((p) => {
    const status = sLabel.get(p.status_id) || '';
    const client = cName.get(p.client_account_id) || p.client_name || '';
    const group = p.is_system_project ? 'internal' : OLDER.has(status.toLowerCase()) ? 'older' : 'active';
    return {
      id: p.id, name: p.name || 'Untitled project', client, status, vin: p.vin || '',
      client_account_id: p.client_account_id || null, group,
      haystack: [p.name, client, p.client_name, p.vin, status].filter(Boolean).join(' ').toLowerCase(),
    };
  });
}

const RANK = { active: 0, internal: 1, older: 2 };

export function matchProjects(options, query) {
  const terms = String(query || '').toLowerCase().split(/\s+/).filter(Boolean);
  return options.filter((o) => terms.every((t) => o.haystack.includes(t)))
    .sort((a, b) => RANK[a.group] - RANK[b.group] || a.name.localeCompare(b.name));
}

export function groupByClient(options) {
  const m = new Map();
  options.forEach((o) => { const k = o.client || NO_CLIENT; m.set(k, [...(m.get(k) || []), o]); });
  return [...m.entries()].sort(([a], [b]) => (a === NO_CLIENT ? 1 : b === NO_CLIENT ? -1 : a.localeCompare(b)));
}

export const projectSubtitle = (o) =>
  [o.client, o.status, o.vin && `VIN …${o.vin.slice(-6)}`].filter(Boolean).join(' · ');