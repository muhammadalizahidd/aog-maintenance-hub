import { afterAll, beforeAll, expect, test } from 'vitest';
import { PEOPLE as P, setup } from './helpers.ts';

let s: Awaited<ReturnType<typeof setup>>;
beforeAll(async () => { s = await setup(); });
afterAll(() => s.done());

test('seed matches the PRD quantities', async () => {
  const p = await s.as(P.planner), n = async (u: string) => (await p.get(u)).body.total;
  expect(await n('/aircraft')).toBe(5); expect(await n('/users')).toBe(12); expect(await n('/due-items')).toBe(40); expect(await n('/work-packs')).toBe(6); expect(await n('/task-templates')).toBe(10);
  expect(await n('/documents')).toBe(14); expect(await n('/defects')).toBe(9); expect(await n('/handovers')).toBe(6);
  const statuses = new Set((await p.get('/due-items')).body.rows.map((d: any) => d.status)); expect(statuses.size).toBe(4);
  let k = 0; for (const x of (await p.get('/work-packs')).body.rows) k += x.taskCount; expect(k).toBe(48);
});
test('requires a session and refuses other roles', async () => {
  expect((await s.app.inject({ url: '/api/v1/due-items' })).statusCode).toBe(401);
  const v = await s.as(P.viewer);
  for (const u of ['/due-items', '/work-packs', '/documents', '/aircraft', '/users', '/defects', '/handovers']) expect((await v.post(u, {})).status, u).toBe(403);
});
test('due items: create, edit, stale save, duplicate, delete', async () => {
  const p = await s.as(P.planner);
  const v = { ref: 'MP-99-001', title: 'Test item', source: 'programme', aircraftId: s.id('G-DM01'), ata: '99', skill: 'Cabin', estHours: 1, intervalDays: 10, lastDate: '2026-12-01' };
  const d = (await p.post('/due-items', v)).body;
  expect((await p.patch(`/due-items/${d.id}`, { ...v, title: 'Changed', version: 1 })).status).toBe(200);
  expect((await p.patch(`/due-items/${d.id}`, { ...v, version: 1 })).body.code).toBe('conflict');
  const copy = (await p.post(`/due-items/${d.id}/duplicate`)).body;
  for (const id of [d.id, copy.id]) expect((await p.del(`/due-items/${id}`)).status).toBe(200);
  expect((await p.post('/due-items', { ...v, intervalDays: '', lastDate: '' })).body.fields.intervalFh).toBeTruthy();
  expect((await p.post('/due-items', { ...v, estHours: '' })).body.fields.estHours).toBeTruthy();
  expect((await p.del(`/due-items/${s.id('due|G-DM03|attach')}`)).status).toBe(409);
});
test('due items: CSV import checks every row first', async () => {
  const p = await s.as(P.planner), row = { ref: 'IMP-1', title: 'Imported', registration: 'G-DM02', source: 'programme', ata: '25', skill: 'Cabin', estHours: '1', intervalDays: '30', lastDate: '2026-12-20' };
  const bad = await p.post('/due-items/import', { rows: [row, { ...row, registration: 'G-NOPE' }], commit: true });
  expect(bad.status).toBe(409); expect((await p.get('/due-items?q=IMP-1')).body.total).toBe(0);
  expect((await p.post('/due-items/import', { rows: [row], commit: true })).body.imported).toBe(1);
});
test('work packs: draft editing, reorder, duplicate, delete and cancel', async () => {
  const p = await s.as(P.planner), id = s.id('WP-1043');
  const pack = (await p.get(`/work-packs/${id}`)).body;
  const order = pack.tasks.map((k: any) => k.id).reverse();
  expect((await p.post(`/work-packs/${id}/reorder`, { taskIds: order })).status).toBe(200);
  expect((await p.get(`/work-packs/${id}`)).body.tasks[0].id).toBe(order[0]);
  const dup = (await p.post(`/tasks/${order[0]}/duplicate`)).body; expect((await p.del(`/tasks/${dup.id}`)).status).toBe(200);
  const copy = (await p.post(`/work-packs/${id}/duplicate`)).body; expect(copy.number).toBe('WP-1045');
  expect((await p.del(`/work-packs/${copy.id}`)).status).toBe(200);
  expect((await p.del(`/work-packs/${s.id('WP-1041')}`)).status).toBe(409);
  expect((await p.post(`/work-packs/${s.id('WP-1041')}/cancel`, { reason: 'Aircraft moved.' })).status).toBe(200);
  expect((await p.get(`/due-items?aircraftId=${s.id('G-DM04')}&planned=yes`)).body.total).toBe(0);
});
test('documents: create, revise, delete, archive', async () => {
  const p = await s.as(P.planner);
  const v = { number: 'PL-900', title: 'Test note', type: 'Planning note', authority: 'planning', revision: '1', effectiveDate: '2026-12-26', summary: 'First issue', sections: [{ number: '1', heading: 'A', text: 'B' }] };
  const d = (await p.post('/documents', v)).body;
  const rev = (await p.post(`/documents/${d.id}/revisions`, { ...v, revision: '2' })).body;
  expect((await p.post(`/documents/${d.id}/revisions`, { ...v, revision: '3' })).status).toBe(409);
  expect((await p.patch(`/revisions/${rev.id}`, { ...v, revision: '2A' })).status).toBe(200);
  expect((await p.del(`/revisions/${rev.id}`)).status).toBe(200);
  expect((await p.del(`/documents/${d.id}`)).status).toBe(200);
  expect((await p.del(`/documents/${s.id('MM-M180-32')}`)).status).toBe(409);
  expect((await p.post(`/documents/${s.id('MM-M180-32')}/archive`, { archived: true })).status).toBe(409);
  expect((await p.post(`/documents/${s.id('PL-004')}/archive`, { archived: true })).status).toBe(200);
});
test('aircraft and people: create, edit, delete, and protect records in use', async () => {
  const p = await s.as(P.planner);
  const a = { registration: 'G-DM09', type: 'Merrow 180', serial: 'X', fh: 1, fc: 1, dailyFh: 1, dailyFc: 1, base: 'Eastmoor' };
  const made = (await p.post('/aircraft', a)).body;
  expect((await p.post('/aircraft', a)).body.code).toBe('duplicate');
  expect((await p.patch(`/aircraft/${made.id}`, { ...a, fh: 5, version: 1 })).status).toBe(200);
  expect((await p.del(`/aircraft/${made.id}`)).status).toBe(200);
  expect((await p.del(`/aircraft/${s.id('G-DM01')}`)).body.code).toBe('in_use');
  const u = (await p.post('/users', { name: 'New Person', role: 'viewer', shift: 'early', availableHours: 10, authNo: '', skills: [] })).body;
  expect((await p.del(`/users/${u.id}`)).status).toBe(200);
  expect((await p.del(`/users/${s.id(P.tech)}`)).body.code).toBe('in_use');
  expect((await p.del(`/users/${s.id(P.planner)}`)).status).toBe(409);
});
test('notes, templates and handovers can be edited and removed at the right time', async () => {
  const t = await s.as(P.tech), p = await s.as(P.planner), id = s.id('WP-1042|brake');
  await t.post(`/tasks/${id}/entries`, { note: 'Second note', hours: 0.25 });
  const e = (await t.get(`/tasks/${id}`)).body.entries.at(-1);
  expect((await t.patch(`/task-entries/${e.id}`, { note: 'Edited', hours: 0.5 })).status).toBe(200);
  expect((await p.del(`/task-entries/${e.id}`)).status).toBe(403);
  expect((await t.del(`/task-entries/${e.id}`)).status).toBe(200);
  const tpl = { title: 'T', skill: 'Cabin', steps: ['One.'], estHours: 1, requiredForms: [], signoffType: 'single' };
  const made = (await p.post('/task-templates', tpl)).body;
  expect((await p.patch(`/task-templates/${made.id}`, { ...tpl, title: 'T2' })).status).toBe(200);
  expect((await p.del(`/task-templates/${made.id}`)).status).toBe(200);
  const h = { date: '2026-12-26', shift: 'early', recipientId: s.id(P.tom), completed: 'a', openWork: 'b' };
  const ho = (await t.post('/handovers', h)).body;
  expect((await t.patch(`/handovers/${ho.id}`, { ...h, openWork: 'c', version: 1 })).status).toBe(200);
  expect((await p.del(`/handovers/${ho.id}`)).status).toBe(403);
  expect((await t.del(`/handovers/${ho.id}`)).status).toBe(200);
  expect((await (await s.as(P.tom)).post(`/handovers/${s.id('handover|1|early')}/acknowledge`)).status).toBe(200);
});
