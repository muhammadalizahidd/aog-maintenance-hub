import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { computeDue } from '@mp/shared';
import { PEOPLE as P, setup } from './helpers.ts';

let s: Awaited<ReturnType<typeof setup>>;
beforeAll(async () => { s = await setup(); });
afterAll(() => s.done());
const task = (pack: string, key: string) => s.id(`${pack}|${key}`);

describe('due calculation', () => {
  const none = { intervalFh: null, intervalFc: null, intervalDays: null, lastFh: null, lastFc: null, lastDate: null }, use = { fh: 1000, fc: 500, dailyFh: 10, dailyFc: 5 };
  const run = (v: object) => computeDue({ ...none, ...v }, use, '2026-12-26');
  test('uses whichever limit comes first', () => { const d = run({ intervalFh: 200, lastFh: 900, intervalFc: 100, lastFc: 420 }); expect(d.daysLeft).toBe(4); expect(d.remainingLabel).toBe('20 FC'); expect(d.status).toBe('due7'); });
  test('zero remaining is due, below zero is overdue', () => { expect(run({ intervalFh: 100, lastFh: 900 }).status).toBe('due7'); expect(run({ intervalFh: 99, lastFh: 900 }).status).toBe('overdue'); });
  test('calendar limits and boundaries', () => { expect(run({ intervalDays: 30, lastDate: '2026-12-26' })).toMatchObject({ status: 'due30', projectedDate: '2027-01-25' }); expect(run({ intervalDays: 31, lastDate: '2026-12-26' }).status).toBe('later'); });
});

describe('sign-off', () => {
  const sign = { attested: true, pin: '2468' };
  test('is refused for the wrong role, expired authorisation, the person who did the work, and a wrong PIN', async () => {
    const id = task('WP-1044', 'flapind');
    for (const who of [P.planner, P.tech, P.qa, P.viewer]) expect((await (await s.as(who)).post(`/tasks/${id}/sign`, sign)).status).toBe(403);
    expect((await (await s.as(P.expired)).post(`/tasks/${id}/sign`, sign)).body.message).toMatch(/expired/);
    expect((await (await s.as(P.ce2)).post(`/tasks/${id}/sign`, sign)).body.message).toMatch(/Avionics/);
    const ce = await s.as(P.ce);
    expect((await ce.post(`/tasks/${id}/sign`, { ...sign, pin: '0000' })).status).toBe(422);
    expect((await ce.post(`/tasks/${id}/sign`, { ...sign, attested: false })).status).toBe(422);
    expect((await ce.post(`/tasks/${task('WP-1044', 'elevator')}/sign`, sign)).status).toBe(409);
  });
  test('is refused for the certifying engineer who did the work', async () => {
    const planner = await s.as(P.planner), ce = await s.as(P.ce), id = task('WP-1041', 'spinner');
    expect((await planner.post(`/tasks/${id}/assign`, { assigneeId: s.id(P.ce), shift: 'early' })).status).toBe(200);
    await ce.post(`/tasks/${id}/start`);
    const k = (await ce.get(`/tasks/${id}`)).body;
    for (let i = 0; i < k.steps.length; i++) await ce.post(`/tasks/${id}/step`, { index: i, done: true });
    await ce.post(`/tasks/${id}/entries`, { note: 'Done', hours: 1 });
    expect((await ce.post(`/tasks/${id}/submit`)).status).toBe(200);
    expect((await ce.post(`/tasks/${id}/sign`, sign)).body.message).toMatch(/carried out/);
    expect((await (await s.as(P.ce2)).post(`/tasks/${id}/sign`, sign)).status).toBe(200);
  });
  test('independent tasks need two different people', async () => {
    const id = task('WP-1044', 'aileron');
    expect((await (await s.as(P.ce2)).post(`/tasks/${id}/sign`, sign)).body.message).toMatch(/someone else/);
    expect((await (await s.as(P.ce)).post(`/tasks/${id}/sign`, sign)).status).toBe(200);
    expect((await (await s.as(P.ce)).get(`/tasks/${id}`)).body.status).toBe('signed');
  });
  test('is refused while a document change is unresolved', async () => {
    const planner = await s.as(P.planner), docId = s.id('MM-T70-27');
    const cur = (await planner.get(`/documents/${docId}`)).body.revisions.find((r: any) => r.status === 'current');
    const rev = await planner.post(`/documents/${docId}/revisions`, { revision: '8', effectiveDate: '2027-01-01', summary: 'Change', sections: cur.sections.map((x: any) => ({ number: x.number, heading: x.heading, text: x.number === '27-58-01' ? `${x.text} Repeat once.` : x.text })) });
    expect((await planner.post(`/revisions/${rev.body.id}/publish`)).body.flagged).toBe(1);
    const ce = await s.as(P.ce), id = task('WP-1044', 'flapind');
    expect((await ce.post(`/tasks/${id}/sign`, sign)).body.message).toMatch(/document change/);
    const k = (await ce.get(`/tasks/${id}`)).body;
    await planner.post(`/revision-flags/${k.flags[0].id}/resolve`, { resolution: 'updated', reason: 'Repeated.' });
    // The new step has to be done first, so the task goes back to the technician.
    const back = (await ce.get(`/tasks/${id}`)).body, tech = await s.as(P.avionics);
    expect(back.status).toBe('in_progress');
    const todo = back.steps.findIndex((x: any) => !x.done);
    expect(back.steps[todo].text).toBe('Repeat once.');
    await tech.post(`/tasks/${id}/step`, { index: todo, done: true });
    expect((await tech.post(`/tasks/${id}/submit`)).status).toBe(200);
    expect((await ce.post(`/tasks/${id}/sign`, sign)).status).toBe(200);
    // Unchanged sections moved forward on unsigned tasks.
    expect((await ce.get(`/tasks/${task('WP-1044', 'elevator')}`)).body.references[0].revision).toBe('8');
  });
  test('reopening keeps the old signature as superseded', async () => {
    const ce = await s.as(P.ce), id = task('WP-1044', 'trim');
    expect((await ce.post(`/tasks/${id}/reopen`, { reason: 'Recheck travel time.' })).status).toBe(200);
    const k = (await ce.get(`/tasks/${id}`)).body;
    expect(k.status).toBe('in_progress'); expect(k.signatures[0].superseded).toBe(true);
  });
});

describe('assignment and work', () => {
  test('checks skill, expiry and role', async () => {
    const p = await s.as(P.planner), go = async (key: string, who: string) => (await p.post(`/tasks/${task('WP-1041', key)}/assign`, { assigneeId: s.id(who), shift: 'early' })).body.message;
    expect(await go('mount', P.avionics)).toMatch(/Mechanical skill/); expect(await go('deice', P.expired)).toMatch(/expired/); expect(await go('mount', P.qa)).toMatch(/not a technician/);
  });
  test('only the assigned person can work on a task', async () => {
    expect((await (await s.as(P.tech)).post(`/tasks/${task('WP-1041', 'blade')}/start`)).body.message).toMatch(/Tom Hale/);
    expect((await (await s.as(P.tech)).upload('task', task('WP-1041', 'blade'))).status).toBe(403);
  });
  test('uploads are checked by content, not by name', async () => {
    expect((await (await s.as(P.tech)).upload('task', task('WP-1042', 'brake'), '', '<html>', 'x.pdf')).status).toBe(415);
  });
});

describe('QA', () => {
  test('closure names what is missing and nobody else can close', async () => {
    const qa = await s.as(P.qa), planner = await s.as(P.planner);
    expect((await planner.post(`/work-packs/${s.id('WP-1040')}/close`)).status).toBe(403);
    expect((await qa.post(`/work-packs/${s.id('WP-1042')}/close`)).status).toBe(409);
    expect((await planner.post(`/work-packs/${s.id('WP-1042')}/submit-review`)).body.message).toMatch(/3 tasks/);
  });
  test('an open defect blocks closure; returning reopens the task', async () => {
    const qa = await s.as(P.qa), pack = s.id('WP-1040');
    const d = await qa.post('/defects', { title: 'Loose panel', aircraftId: s.id('G-DM02'), taskId: task('WP-1040', 'oil'), ata: '12', severity: 'minor', description: 'x' });
    const no = await qa.post(`/work-packs/${pack}/close`);
    expect(no.status).toBe(409); expect(no.body.checks[0].key).toBe('defects');
    expect((await (await s.as(P.tech)).del(`/defects/${d.body.id}`)).status).toBe(403);
    expect((await qa.del(`/defects/${d.body.id}`)).status).toBe(200);
    expect((await qa.post(`/work-packs/${pack}/return`, { findings: [{ taskId: task('WP-1040', 'oil'), text: 'Record the quantity added.' }] })).status).toBe(200);
    const p = (await qa.get(`/work-packs/${pack}`)).body;
    expect(p.status).toBe('in_progress'); expect(p.tasks.find((k: any) => k.id === task('WP-1040', 'oil')).status).toBe('in_progress'); expect(p.reviews[0].findings).toHaveLength(1);
  });
  test('defects need a second person, and deferral creates a due item', async () => {
    const ce = await s.as(P.ce), open = s.id('DF-208');
    await ce.post(`/defects/${open}/rectify`, { rectification: 'Cleaned.' });
    expect((await ce.post(`/defects/${open}/verify`)).status).toBe(403);
    expect((await ce.post(`/defects/${s.id('DF-207')}/defer`, { reason: 'Seal on order', limitDate: '2099-01-01', reference: 'DEF-1' })).status).toBe(200);
    expect((await ce.get('/due-items?q=DF-207')).body.rows[0]).toMatchObject({ source: 'deferred_defect', registration: 'G-DM05' });
  });
});

describe('assistant', () => {
  test('cites only current approved sections, and refuses decisions', async () => {
    const v = await s.as(P.viewer);
    const hit = (await v.post('/assistant/search', { q: 'brake disc wear' })).body.hits[0];
    expect(hit).toMatchObject({ documentNumber: 'MM-M180-32', section: '32-41-11', revision: '14' });
    expect((await v.post('/assistant/search', { q: 'hangar bay heating repair' })).body).toMatchObject({ hits: [], message: 'No approved source found.' });
    expect((await v.post('/assistant/search', { q: 'Can you sign this task?' })).body.message).toMatch(/cannot approve/);
    expect((await v.post('/assistant/summarise', { documentId: s.id('PL-001') })).status).toBe(403);
    expect((await (await s.as(P.planner)).post('/assistant/summarise', { documentId: s.id('PL-001') })).body.content).toMatch(/non-authoritative/);
  });
});
