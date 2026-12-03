// Location tote filters: category uses the persisted sticker category (General fallback), client uses the
// tote's own client or its project's client, and filters never touch anything but the tote list.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildSync } from 'esbuild';
import { writeFileSync } from 'node:fs';

const entry = '/tmp/ctr-filters-entry.mjs', out = '/tmp/ctr-filters-bundle.mjs';
writeFileSync(entry, `export * from '/app/src/components/inventory/locations/containerFilters.js';`);
buildSync({ entryPoints: [entry], bundle: true, format: 'esm', platform: 'node', outfile: out, logLevel: 'silent', alias: { '@': '/app/src' } });
const M = await import(out);

const categories = [
  { id: 'c_bl', name: 'BRYAN & LAURA', color: '#860d96' },
  { id: 'c_gen', key: 'general', name: 'General Storage', color: '#6b7280' },
];
const projectsById = new Map([['p1', { id: 'p1', client_account_id: 'clX' }]]);
const totes = [
  { id: 't1', name: 'Garden Tote', short_code: '26_TOTE_000005', storage_category_id: 'c_bl', client_account_id: 'clX' },
  { id: 't2', name: 'Engine bits', short_code: '26_TOTE_000006', storage_category_id: null, project_id: 'p1' },
  { id: 't3', name: 'Spare', short_code: '26_BOX_000007', storage_category_id: null, client_account_id: 'clY' },
];
const run = (f) => M.filterContainers(totes, { ...M.EMPTY_FILTERS, ...f }, { categories, projectsById }).map((t) => t.id);

test('no filters returns every tote', () => assert.deepEqual(run({}), ['t1', 't2', 't3']));
test('category uses the persisted category; unset means General Storage', () => {
  assert.deepEqual(run({ categoryKey: 'c_bl' }), ['t1']);
  assert.deepEqual(run({ categoryKey: 'c_gen' }), ['t2', 't3']);
});
test('client matches the tote client or its project client', () => assert.deepEqual(run({ client: { id: 'clX' } }), ['t1', 't2']));
test('project and text filters', () => {
  assert.deepEqual(run({ project: { id: 'p1' } }), ['t2']);
  assert.deepEqual(run({ text: '000007' }), ['t3']);
  assert.deepEqual(run({ text: 'garden', categoryKey: 'c_bl' }), ['t1']);
});
test('active filter detection', () => {
  assert.equal(M.hasActiveFilters(M.EMPTY_FILTERS), false);
  assert.equal(M.hasActiveFilters({ ...M.EMPTY_FILTERS, includeSub: true }), false);
  assert.equal(M.hasActiveFilters({ ...M.EMPTY_FILTERS, text: ' x ' }), true);
});