import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, expect, test } from 'vitest';
import * as t from '../src/db/schema.ts';
import { PEOPLE as P, setup } from './helpers.ts';

let s: Awaited<ReturnType<typeof setup>>;
beforeAll(async () => { s = await setup(); });
afterAll(() => s.done());
const ok = (r: { status: number; body: any }) => { expect(r.status, JSON.stringify(r.body)).toBe(200); return r.body; };
const uploads = () => path.join(process.env.DATA_DIR!, 'uploads');
const stored = () => (existsSync(uploads()) ? readdirSync(uploads()).length : 0);
const card = (title: string, documentId?: string, section?: string) => ({ title, ata: '32', zone: '', skill: 'Mechanical', estHours: 1, steps: ['Look.', 'Record.'], requiredForms: [], signoffType: 'single', references: documentId ? [{ documentId, section }] : [] });

/** Every address that changes something. A new one has to be added here, or the first test fails. */
const WRITES = ['POST /aircraft', 'PATCH /aircraft/:id', 'DELETE /aircraft/:id', 'POST /users', 'PATCH /users/:id', 'DELETE /users/:id', 'POST /task-templates', 'PATCH /task-templates/:id', 'DELETE /task-templates/:id',
  'POST /due-items', 'POST /due-items/import', 'PATCH /due-items/:id', 'DELETE /due-items/:id', 'POST /due-items/:id/duplicate',
  'POST /work-packs', 'PATCH /work-packs/:id', 'DELETE /work-packs/:id', ...['duplicate', 'due-items', 'tasks', 'reorder', 'release', 'cancel', 'submit-review', 'return', 'close'].map((x) => `POST /work-packs/:id/${x}`),
  'PATCH /tasks/:id', 'DELETE /tasks/:id', ...['duplicate', 'assign', 'not-required', 'start', 'block', 'unblock', 'step', 'entries', 'submit', 'sign', 'reopen'].map((x) => `POST /tasks/:id/${x}`), 'PATCH /task-entries/:id', 'DELETE /task-entries/:id', 'POST /revision-flags/:id/resolve',
  'POST /documents', 'PATCH /documents/:id', 'DELETE /documents/:id', 'POST /documents/:id/archive', 'POST /documents/:id/revisions', 'PATCH /revisions/:id', 'DELETE /revisions/:id', 'POST /revisions/:id/publish',
  'POST /defects', 'PATCH /defects/:id', 'DELETE /defects/:id', 'POST /defects/:id/rectify', 'POST /defects/:id/verify', 'POST /defects/:id/defer',
  'POST /handovers', 'PATCH /handovers/:id', 'DELETE /handovers/:id', 'POST /handovers/:id/issue', 'POST /handovers/:id/acknowledge'];
test('the list of writes above is complete', () => {
  const source = readFileSync(path.join(import.meta.dirname, '../src/app.ts'), 'utf8');
  const found = [...source.matchAll(/route\('(POST|PATCH|DELETE)', '([^']+)'/g)].map((m) => `${m[1]} ${m[2]}`).filter((r) => !/assistant|attachments/.test(r));
  expect(found.sort()).toEqual([...WRITES].sort());
});
test('a viewer can read everything and change nothing', async () => {
  const v = await s.as(P.viewer), id = s.id('WP-1043');
  for (const w of WRITES) {
    const [method, url] = w.split(' ') as [string, string], u = url.replace(':id', id);
    const r = method === 'POST' ? await v.post(u) : method === 'PATCH' ? await v.patch(u, {}) : await v.del(u);
    expect(r.status, w).toBe(403);
  }
  expect((await v.upload('defect', s.id('WP-1043'))).status).not.toBe(200);
  for (const u of ['/aircraft', '/users', '/task-templates', '/due-items', '/work-packs', `/work-packs/${id}`, '/tasks', '/documents', '/defects', '/handovers', '/reports/summary', '/audit-events', '/overview', '/me/next', '/search?q=brake']) expect((await v.get(u)).status, u).toBe(200);
});
test('a stale save is refused on every record that people edit', async () => {
  const p = await s.as(P.planner), tech = await s.as(P.tech);
  const list = async (u: string) => ok(await p.get(u)).rows[0];
  const plane = await list('/aircraft'), person = await list('/users'), pack = ok(await p.get(`/work-packs/${s.id('WP-1043')}`)), doc = await list('/documents'), defect = await list('/defects?status=open');
  const k = pack.tasks[0], h = ok(await tech.post('/handovers', { date: '2026-12-26', shift: 'early', recipientId: s.id(P.tom), completed: 'a', openWork: 'b' }));
  const cases: [string, object][] = [[`/aircraft/${plane.id}`, plane], [`/users/${person.id}`, person], [`/work-packs/${pack.id}`, pack], [`/documents/${doc.id}`, doc], [`/tasks/${k.id}`, { ...k, steps: k.steps.map((x: any) => x.text), references: k.references.map((r: any) => ({ documentId: r.documentId, section: r.section })) }], [`/defects/${defect.id}`, { ...defect }]];
  for (const [u, body] of cases) { const r = await p.patch(u, { ...body, version: 999 }); expect(r.body.code, `${u} ${JSON.stringify(r.body)}`).toBe('conflict'); }
  expect((await tech.patch(`/handovers/${h.id}`, { date: '2026-12-26', shift: 'early', recipientId: s.id(P.tom), completed: 'a', openWork: 'b', version: 999 })).body.code).toBe('conflict');
});
test('due items: a reference is used once per aircraft, also in an import', async () => {
  const p = await s.as(P.planner), v = { ref: 'MP-98-001', title: 'One', source: 'programme', aircraftId: s.id('G-DM01'), ata: '98', skill: 'Cabin', estHours: 1, intervalDays: 10, lastDate: '2026-12-01' };
  const d = ok(await p.post('/due-items', v));
  expect((await p.post('/due-items', v)).body.fields.ref).toMatch(/already on the due list/);
  const other = ok(await p.post('/due-items', { ...v, aircraftId: s.id('G-DM02') }));
  expect((await p.patch(`/due-items/${other.id}`, { ...v, version: 1 })).body.fields.ref).toBeTruthy();
  const a = ok(await p.post(`/due-items/${d.id}/duplicate`)), b = ok(await p.post(`/due-items/${d.id}/duplicate`));
  expect([a.ref, b.ref]).toEqual(['MP-98-001-COPY', 'MP-98-001-COPY2']);
  const row = { ref: 'IMP-7', title: 'Imported', registration: 'G-DM02', source: 'programme', ata: '25', skill: 'Cabin', estHours: '1', intervalDays: '30', lastDate: '2026-12-20' };
  const twice = ok(await p.post('/due-items/import', { rows: [row, row], commit: false }));
  expect(twice.rows.map((r: any) => r.errors.length)).toEqual([0, 1]);
  ok(await p.post('/due-items/import', { rows: [row], commit: true }));
  expect((await p.post('/due-items/import', { rows: [row], commit: true })).status).toBe(409);
});
test('a list longer than 100 records is returned whole', async () => {
  const p = await s.as(P.planner);
  const rows = Array.from({ length: 120 }, (_, i) => ({ ref: `BULK-${i}`, title: `Bulk item ${i}`, registration: 'G-DM05', source: 'programme', ata: '25', skill: 'Cabin', estHours: '1', intervalDays: '300', lastDate: '2026-12-20' }));
  expect(ok(await p.post('/due-items/import', { rows, commit: true })).imported).toBe(120);
  const all = ok(await p.get('/due-items'));
  expect(all.total).toBeGreaterThan(120); expect(all.rows).toHaveLength(all.total);
  expect(ok(await p.get('/due-items?pageSize=25&page=2')).rows).toHaveLength(25);
});
test('work packs: edit, change of aircraft, cancel, and a deleted number is not used again', async () => {
  const p = await s.as(P.planner), v = { title: 'New pack', aircraftId: s.id('G-DM01'), station: 'Eastmoor', plannedStart: '2027-01-04', plannedEnd: '2027-01-05', notes: 'First' };
  const made = ok(await p.post('/work-packs', v));
  ok(await p.patch(`/work-packs/${made.id}`, { ...v, title: 'Renamed', aircraftId: s.id('G-DM02'), notes: '', version: 1 }));
  expect(ok(await p.get(`/work-packs/${made.id}`))).toMatchObject({ title: 'Renamed', registration: 'G-DM02', notes: '' });
  expect((await p.patch(`/work-packs/${made.id}`, { ...v, plannedEnd: '2027-01-01' })).body.fields.plannedEnd).toBeTruthy();
  const k = ok(await p.post(`/work-packs/${made.id}/tasks`, card('Loose task')));
  expect((await p.patch(`/work-packs/${made.id}`, v)).body.fields.aircraftId).toMatch(/Remove the tasks/);
  expect((await p.post(`/work-packs/${made.id}/cancel`, { reason: 'x' })).status).toBe(409);
  ok(await p.del(`/work-packs/${made.id}`));
  expect((await p.get(`/work-packs/${made.id}`)).status).toBe(404); expect((await p.get(`/tasks/${k.id}`)).status).toBe(404);
  const next = ok(await p.post('/work-packs', v));
  expect(Number(next.number.slice(3))).toBe(Number(made.number.slice(3)) + 1);
  ok(await p.del(`/work-packs/${next.id}`));
  expect((await p.patch(`/work-packs/${s.id('WP-1039')}`, v)).status).toBe(409);
});
test('pack tasks: add, view, edit, delete, and take due items once', async () => {
  const p = await s.as(P.planner), due = ok(await p.get('/due-items?planned=no')).rows.find((d: any) => d.documentId);
  const pack = ok(await p.post('/work-packs', { title: 'Tasks', aircraftId: due.aircraftId, station: 'Eastmoor', plannedStart: '2027-01-04', plannedEnd: '2027-01-05' })), u = `/work-packs/${pack.id}`;
  const a = ok(await p.post(`${u}/tasks`, card('First')));
  ok(await p.patch(`/tasks/${a.id}`, { ...card('First, edited', due.documentId, due.section), steps: ['Only step.'], version: 1 }));
  expect(ok(await p.get(`/tasks/${a.id}`))).toMatchObject({ title: 'First, edited', steps: [{ text: 'Only step.', done: false }], references: [{ section: due.section }] });
  ok(await p.post(`${u}/due-items`, { dueItemIds: [due.id] }));
  expect((await p.post(`${u}/due-items`, { dueItemIds: [due.id] })).body.message).toMatch(/already in/);
  expect(ok(await p.get('/due-items?planned=yes')).rows.some((d: any) => d.id === due.id)).toBe(true);
  const linked = ok(await p.get(u)).tasks.find((k: any) => k.id !== a.id);
  ok(await p.del(`/tasks/${linked.id}`));
  expect(ok(await p.get('/due-items?planned=no')).rows.some((d: any) => d.id === due.id)).toBe(true);
  expect((await p.del(`/tasks/${s.id('WP-1042|brake')}`)).status).toBe(409);
  ok(await p.del(u));
});
test('assign, unassign, block, unblock and mark not required', async () => {
  const p = await s.as(P.planner), tech = await s.as(P.tech), due = ok(await p.get('/due-items?planned=no')).rows.find((d: any) => d.documentId && d.skill === 'Mechanical');
  const pack = ok(await p.post('/work-packs', { title: 'Blocked work', aircraftId: due.aircraftId, station: 'Eastmoor', plannedStart: '2027-01-04', plannedEnd: '2027-01-05', dueItemIds: [due.id] })), k = ok(await p.get(`/work-packs/${pack.id}`)).tasks[0], u = `/tasks/${k.id}`;
  ok(await p.patch(u, { ...card(k.title, due.documentId, due.section), version: k.version })); ok(await p.post(`/work-packs/${pack.id}/release`));
  ok(await p.post(`${u}/assign`, { assigneeId: s.id(P.tech), shift: 'early' }));
  ok(await p.post(`${u}/assign`, { assigneeId: null, shift: '' }));
  expect(ok(await p.get(u))).toMatchObject({ assigneeId: null, shift: null });
  expect((await tech.post(`${u}/start`)).status).toBe(403);
  ok(await p.post(`${u}/assign`, { assigneeId: s.id(P.tech), shift: 'early' })); ok(await tech.post(`${u}/start`));
  expect((await p.post(`${u}/assign`, { assigneeId: null, shift: '' })).status).toBe(422);
  expect((await tech.post(`${u}/block`, { reason: '' })).body.fields.reason).toBeTruthy();
  ok(await tech.post(`${u}/block`, { reason: 'No jack available.' }));
  expect(ok(await p.get(u))).toMatchObject({ status: 'blocked', blockReason: 'No jack available.' });
  expect((await tech.post(`${u}/entries`, { note: 'x', hours: 1 })).status).toBe(409);
  ok(await tech.post(`${u}/unblock`)); expect(ok(await p.get(u))).toMatchObject({ status: 'in_progress', blockReason: null });
  ok(await p.post(`${u}/not-required`, { reason: 'Done elsewhere.' }));
  expect(ok(await p.get('/due-items?planned=no')).rows.some((d: any) => d.id === due.id)).toBe(true);
  expect((await p.patch(`${u}`, card('x'))).status).toBe(409);
  ok(await p.post(`/work-packs/${pack.id}/cancel`, { reason: 'Test over.' }));
});
test('defects: raise, edit, fix, verify by a second person, and delete by the author only', async () => {
  const tech = await s.as(P.tech), ce = await s.as(P.ce), ce2 = await s.as(P.ce2), v = { title: 'Loose clip', aircraftId: s.id('G-DM01'), taskId: '', ata: '53', severity: 'minor', description: 'One clip is loose.' };
  const d = ok(await tech.post('/defects', v)), u = `/defects/${d.id}`, read = async () => ok(await tech.get('/defects')).rows.find((x: any) => x.id === d.id);
  ok(await tech.patch(u, { ...v, title: 'Two loose clips', version: 1 })); expect((await read()).title).toBe('Two loose clips');
  expect((await ce.del(u)).status).toBe(403);
  expect((await ce.post(`${u}/verify`)).status).toBe(409);
  ok(await ce.post(`${u}/rectify`, { rectification: 'Clips replaced.' }));
  expect((await tech.del(u)).status).toBe(409); expect((await ce.post(`${u}/verify`)).status).toBe(403);
  ok(await ce2.post(`${u}/verify`)); expect(await read()).toMatchObject({ status: 'verified', verifiedBy: P.ce2, rectifiedBy: P.ce });
  expect((await tech.patch(u, v)).status).toBe(409);
  const gone = ok(await tech.post('/defects', v)); ok(await tech.del(`/defects/${gone.id}`));
  expect(ok(await tech.post('/defects', v)).number).not.toBe(gone.number);
});
test('a defect can still be edited after its pack is cancelled', async () => {
  const p = await s.as(P.planner), task = ok(await p.get(`/work-packs/${s.id('WP-1041')}`)).tasks[0], pack = ok(await p.get(`/work-packs/${s.id('WP-1041')}`));
  const v = { title: 'Mark on panel', aircraftId: pack.aircraftId, taskId: task.id, ata: '53', severity: 'minor', description: 'A mark.' }, d = ok(await p.post('/defects', v));
  ok(await p.post(`/work-packs/${pack.id}/cancel`, { reason: 'Moved.' }));
  ok(await p.patch(`/defects/${d.id}`, { ...v, description: 'A small mark.', version: 1 }));
  expect((await p.post('/defects', v)).body.fields.taskId).toMatch(/cancelled/);
});
test('files: add, open, remove, and nothing is left behind when the record is deleted', async () => {
  const p = await s.as(P.planner), tech = await s.as(P.tech), start = stored(), rows = async (id: string) => (await s.db.select().from(t.attachments).where(eq(t.attachments.ownerId, id))).length;
  const d = ok(await tech.post('/defects', { title: 'With photo', aircraftId: s.id('G-DM01'), ata: '53', severity: 'minor', description: 'See photo.' }));
  const a = ok(await tech.upload('defect', d.id)), b = ok(await tech.upload('defect', d.id));
  const cookie = String((await s.app.inject({ method: 'POST', url: '/api/v1/session', payload: { userId: s.id(P.tech) } })).headers['set-cookie']).split(';')[0]!;
  const file = await s.app.inject({ url: `/api/v1/attachments/${a.id}/file`, headers: { cookie } });
  expect(file.statusCode).toBe(200); expect(file.body).toContain('%PDF'); expect(file.headers['content-disposition']).toContain('f.pdf');
  expect((await s.app.inject({ url: `/api/v1/attachments/${a.id}/file` })).statusCode).toBe(401);
  expect((await (await s.as(P.viewer)).del(`/attachments/${b.id}`)).status).toBe(403);
  ok(await tech.del(`/attachments/${b.id}`)); expect(stored()).toBe(start + 1);
  ok(await tech.del(`/defects/${d.id}`)); expect(await rows(d.id)).toBe(0); expect(stored()).toBe(start);

  const v = { number: 'PL-950', title: 'File note', type: 'Planning note', authority: 'planning', revision: '1', effectiveDate: '2026-12-26', summary: 'First', sections: [{ number: '1', heading: 'A', text: 'B' }] };
  const doc = ok(await p.post('/documents', v)), shown = async () => ok(await p.get(`/documents/${doc.id}`)).revisions[0].attachment;
  ok(await p.upload('revision', doc.revisionId)); const second = ok(await p.upload('revision', doc.revisionId, '', '%PDF-1.4 second', 'second.pdf'));
  expect((await shown()).name).toBe('second.pdf'); expect(await rows(doc.revisionId)).toBe(1); expect(stored()).toBe(start + 1);
  ok(await p.del(`/attachments/${second.id}`)); expect(await shown()).toBeNull();
  ok(await p.upload('revision', doc.revisionId));
  const rev = ok(await p.post(`/documents/${doc.id}/revisions`, { ...v, revision: '2' })); ok(await p.upload('revision', rev.id));
  expect((await p.patch(`/revisions/${rev.id}`, { ...v, revision: '1' })).body.fields.revision).toMatch(/already exists/);
  ok(await p.del(`/revisions/${rev.id}`)); expect(stored()).toBe(start + 1);
  ok(await p.del(`/documents/${doc.id}`)); expect(stored()).toBe(start);
});
test('documents: edit, archive, restore', async () => {
  const p = await s.as(P.planner), v = { number: 'PL-960', title: 'Note', type: 'Planning note', authority: 'planning', revision: '1', effectiveDate: '2026-12-26', summary: 'First', sections: [{ number: '1', heading: 'A', text: 'B' }] };
  const d = ok(await p.post('/documents', v)), listed = async (q = '') => ok(await p.get(`/documents${q}`)).rows.some((x: any) => x.id === d.id);
  expect((await p.post('/documents', v)).body.code).toBe('duplicate');
  ok(await p.patch(`/documents/${d.id}`, { ...v, title: 'Changed', version: 1 })); expect(ok(await p.get(`/documents/${d.id}`)).title).toBe('Changed');
  ok(await p.post(`/documents/${d.id}/archive`, { archived: true })); expect(await listed()).toBe(false); expect(await listed('?archived=yes')).toBe(true);
  expect((await p.post(`/documents/${d.id}/revisions`, { ...v, revision: '2' })).status).toBe(409);
  ok(await p.post(`/documents/${d.id}/archive`, { archived: false })); expect(await listed()).toBe(true);
});
test('handovers: issue locks them, and only the recipient acknowledges', async () => {
  const tech = await s.as(P.tech), v = { date: '2026-12-26', shift: 'early', recipientId: s.id(P.tom), completed: 'a', openWork: 'b' };
  expect((await tech.post('/handovers', { ...v, recipientId: s.id(P.tech) })).body.fields.recipientId).toBeTruthy();
  const h = ok(await tech.post('/handovers', v)), u = `/handovers/${h.id}`;
  ok(await tech.post(`${u}/issue`)); expect((await tech.patch(u, v)).status).toBe(409); expect((await tech.del(u)).status).toBe(409);
  expect((await (await s.as(P.planner)).post(`${u}/acknowledge`)).status).toBe(403);
  ok(await (await s.as(P.tom)).post(`${u}/acknowledge`)); expect((await (await s.as(P.tom)).post(`${u}/acknowledge`)).status).toBe(409);
});
test('a person who is made inactive can no longer sign in or be assigned', async () => {
  const p = await s.as(P.planner), v = { name: 'Temp Worker', role: 'technician', skills: ['Cabin'], shift: 'early', availableHours: 10, authNo: '' }, u = ok(await p.post('/users', v));
  const signIn = async () => (await s.app.inject({ method: 'POST', url: '/api/v1/session', payload: { userId: u.id } })).statusCode;
  expect(await signIn()).toBe(200);
  ok(await p.patch(`/users/${u.id}`, { ...v, active: false, version: 1 })); expect(await signIn()).toBe(404);
  expect((await p.patch(`/users/${s.id(P.planner)}`, { ...v, name: P.planner })).status).toBe(409);
  ok(await p.del(`/users/${u.id}`));
});
test('unknown addresses and records answer clearly', async () => {
  const p = await s.as(P.planner), id = s.id('nothing here');
  for (const u of ['/work-packs/', '/documents/', '/tasks/']) { expect((await p.get(`${u}${id}`)).status).toBe(404); expect((await p.get(`${u}not-an-id`)).status).toBe(404); }
  for (const u of ['/aircraft/', '/users/', '/task-templates/', '/due-items/', '/work-packs/', '/tasks/', '/documents/', '/revisions/', '/defects/', '/handovers/', '/attachments/', '/task-entries/']) { const who = u === '/task-entries/' ? await s.as(P.tech) : p; expect((await who.del(`${u}${id}`)).status, u).toBe(404); }
});
