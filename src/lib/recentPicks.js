/** Per-device "recently used" ids for Storage Mobile pickers (project, client, location). */
const key = (kind) => `ak_recent_pick_${kind}`;

export function getRecentPicks(kind) {
  try {
    const v = JSON.parse(localStorage.getItem(key(kind)));
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}

export function rememberPick(kind, id, max = 8) {
  if (!id) return;
  const next = [id, ...getRecentPicks(kind).filter((x) => x !== id)].slice(0, max);
  try { localStorage.setItem(key(kind), JSON.stringify(next)); } catch { /* storage full or disabled */ }
}