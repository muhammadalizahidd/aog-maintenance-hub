import { afterAll, beforeAll, expect, test } from 'vitest';
import { EXAMPLE_REVISION } from '@mp/shared';
import { PEOPLE as P, setup } from './helpers.ts';

let s: Awaited<ReturnType<typeof setup>>;
beforeAll(async () => { s = await setup(); });
afterAll(() => s.done());
const ok = (r: { status: number; body: any }) => { expect(r.status, JSON.stringify(r.body)).toBe(200); return r.body; };

test('one job runs from due item to closed pack through the API', async () => {
  const planner = await s.as(P.planner), tech = await s.as(P.tech), ce = await s.as(P.ce), qa = await s.as(P.qa), viewer = await s.as(P.viewer);

  // 1–2: create a pack from due items, fill gaps, release
  const due = ok(await planner.get('/due-items?q=propeller&planned=no')).rows;
  expect(due).toHaveLength(2);
  const made = ok(await planner.post('/work-packs', { title: 'Propeller check', aircraftId: due[0].aircraftId, station: 'Calder Bay', plannedStart: '2027-01-04', plannedEnd: '2027-01-05', dueItemIds: due.map((d: any) => d.id) }));
  let pack = ok(await planner.get(`/work-packs/${made.id}`));
  expect(pack.tasks.flatMap((k: any) => k.gaps.map((g: any) => g.field)).sort()).toEqual(['references', 'requiredForms', 'requiredForms']);
  const blocked = await planner.post(`/work-packs/${made.id}/release`);
  expect(blocked.status).toBe(409); expect(blocked.body.gaps).toHaveLength(3);
  const propDoc = s.id('MM-T70-61');
  for (const k of pack.tasks) ok(await planner.patch(`/tasks/${k.id}`, { ...k, steps: k.steps.map((x: any) => x.text), requiredForms: ['Inspection record'], references: [{ documentId: propDoc, section: k.title.includes('hub') ? '61-12-02' : '61-11-01' }] }));
  ok(await planner.post(`/work-packs/${made.id}/release`));

  // 3: revision flags exactly three tasks
  const docId = s.id(EXAMPLE_REVISION.document);
  const doc = ok(await planner.get(`/documents/${docId}`)), cur = doc.revisions.find((r: any) => r.status === 'current');
  const rev = ok(await planner.post(`/documents/${docId}/revisions`, { revision: '15', effectiveDate: '2027-01-01', summary: EXAMPLE_REVISION.summary, sections: cur.sections.map((x: any) => ({ number: x.number, heading: x.heading, text: x.number === EXAMPLE_REVISION.section ? EXAMPLE_REVISION.text : x.text })) }));
  const impact = ok(await planner.get(`/documents/${docId}`)).impact;
  expect(impact.map((k: any) => `${k.packNumber}|${k.status}`).sort()).toEqual(['WP-1042|in_progress', 'WP-1042|not_started', 'WP-1042|signed']);
  expect(ok(await planner.post(`/revisions/${rev.id}/publish`)).flagged).toBe(3);
  const flagged = ok(await planner.get('/tasks?flagged=1')).rows;
  expect(flagged).toHaveLength(3);
  const wp = s.id('WP-1042');

  // 4: planner resolves unsigned tasks, but not the signed one
  const signed = flagged.find((k: any) => k.status === 'signed');
  expect((await planner.post(`/revision-flags/${signed.flags[0].id}/resolve`, { resolution: 'no_effect', reason: 'x' })).status).toBe(403);
  for (const k of flagged.filter((k: any) => k.status !== 'signed')) ok(await planner.post(`/revision-flags/${k.flags[0].id}/resolve`, { resolution: 'updated', reason: 'Steps reviewed.' }));

  // 5: technician completes both tasks and raises a defect
  for (const { id } of flagged.filter((k: any) => k.status !== 'signed')) {
    const k = ok(await tech.get(`/tasks/${id}`));
    // The card now follows revision 15, and changed steps need doing again.
    expect(k.steps).toHaveLength(6);
    expect(k.steps.map((x: any) => x.text).join(' ')).toBe(EXAMPLE_REVISION.text);
    if (k.status === 'in_progress') expect(k.steps.filter((x: any) => x.done)).toHaveLength(2);
    if (k.status === 'not_started') ok(await tech.post(`/tasks/${k.id}/start`));
    expect((await tech.post(`/tasks/${k.id}/submit`)).status).toBe(409);
    for (let i = 0; i < k.steps.length; i++) ok(await tech.post(`/tasks/${k.id}/step`, { index: i, done: true }));
    ok(await tech.post(`/tasks/${k.id}/entries`, { note: 'Done.', hours: 1 }));
    for (const f of k.requiredForms) ok(await tech.upload('task', k.id, f));
    ok(await tech.post(`/tasks/${k.id}/submit`));
  }
  const df = ok(await tech.post('/defects', { title: 'Loose clip', aircraftId: signed.aircraftId, taskId: flagged.find((k: any) => k.status !== 'signed').id, ata: '32', severity: 'minor', description: 'Clip is loose.' }));
  ok(await tech.post(`/defects/${df.id}/rectify`, { rectification: 'Clip replaced.' }));

  // 6: certifying engineer
  expect((await ce.post(`/revision-flags/${signed.flags[0].id}/resolve`, { resolution: 'updated', reason: 'x' })).status).toBe(409);
  ok(await ce.post(`/revision-flags/${signed.flags[0].id}/resolve`, { resolution: 'no_effect', reason: 'Attachment points were re-examined after settling.' }));
  ok(await ce.post(`/defects/${df.id}/verify`));
  for (const k of ok(await ce.get(`/tasks?pack=${wp}&status=awaiting_signoff`)).rows) ok(await ce.post(`/tasks/${k.id}/sign`, { attested: true, pin: '2468' }));

  // 7: handover drafted by the assistant and accepted
  const draft = ok(await tech.post('/assistant/draft', { type: 'handover', shift: 'early' }));
  expect(draft.provider).toBe('Built-in rules'); expect(draft.sources.length).toBeGreaterThan(0);
  const h = ok(await tech.post(`/assistant/drafts/${draft.id}/accept`, { recipientId: s.id(P.tom) }));
  ok(await tech.post(`/handovers/${h.id}/issue`));
  expect((await tech.post(`/handovers/${h.id}/issue`)).status).toBe(409);

  // 8–9: QA closes, and due items move on
  ok(await planner.post(`/work-packs/${wp}/submit-review`));
  const before = ok(await qa.get('/due-items?q=MP-32-301')).rows[0];
  expect(ok(await qa.get(`/work-packs/${wp}`)).checks.every((x: any) => x.ok)).toBe(true);
  expect(ok(await qa.post(`/work-packs/${wp}/close`)).updated).toBe(5);
  const after = ok(await qa.get('/due-items?q=MP-32-301')).rows[0];
  expect(before.packNumber).toBe('WP-1042'); expect(after.packNumber).toBeNull(); expect(after.daysLeft).toBeGreaterThan(before.daysLeft);
  expect((await planner.patch(`/tasks/${signed.id}`, { title: 'x' })).status).toBe(409);

  // 10: audit trail
  expect(ok(await viewer.get(`/audit-events?packId=${wp}`)).total).toBeGreaterThan(20);

  // The overview counts the same records as the lists it links to
  const o = ok(await viewer.get('/overview')), total = async (u: string) => ok(await viewer.get(u)).total;
  // Each figure has 30 days of history, and the last day is the number on the card
  expect(o.history.days).toHaveLength(30);
  expect(o.history.days.at(-1)).toBe(o.today);
  for (const values of Object.values(o.history.figures) as number[][]) { expect(values).toHaveLength(30); expect(Math.min(...values)).toBeGreaterThanOrEqual(0); }
  expect([o.history.figures.overdue.at(-1), o.history.figures.openPacks.at(-1), o.history.figures['task.awaiting_signoff'].at(-1)]).toEqual([o.due.overdue, o.openPacks, o.tasks.awaiting_signoff]);
  expect(ok(await viewer.get('/overview')).history).toEqual(o.history);
  expect(o.due.overdue).toBe(await total('/due-items?status=overdue')); expect(o.due.unplanned).toBe(await total('/due-items?planned=no')); expect(o.openPacks).toBe(await total('/work-packs?status=open'));
  expect(o.unassigned).toBe(await total('/tasks?person=none')); expect(o.tasks.awaiting_signoff).toBe(await total('/tasks?status=awaiting_signoff')); expect(o.unresolved).toBe(await total('/defects?status=unresolved')); expect(o.flagged).toBe(await total('/tasks?flagged=1'));
  expect(o.due.overdue + o.due.due7 + o.due.due30 + o.due.later).toBe(o.due.total); expect(o.fleet).toHaveLength(5); expect(o.packs.closed).toBe(2);
  // Nothing sends the signing PIN to the browser
  expect(JSON.stringify(ok(await ce.get('/me')))).not.toContain('2468');
});
