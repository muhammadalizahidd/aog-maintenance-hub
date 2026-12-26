import { createHash } from 'node:crypto';
import { sql } from 'drizzle-orm';
import { addDays, ATTESTATION, ukToday } from '@mp/shared';
import { clearReadCache } from '../lib/readCache.ts';
import { storage } from '../lib/storage.ts';
import type { DB } from './client.ts';
import * as t from './schema.ts';
import { samplePdf } from './samplePdf.ts';
import { JOBS, M180_DUE, PLANNING, SECTIONS, T70_DUE } from './seedData.ts';

/** Stable ids, so links to seeded records stay the same in every installation. */
const uid = (key: string) => { const h = createHash('sha256').update(key).digest('hex'); return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20, 32)}`; };

export async function loadStartingRecords(outer: DB) {
  if ((await outer.select({ id: t.users.id }).from(t.users).limit(1)).length) throw new Error('This database already has records, so the starting records were not added.');
  const files: { key: string; text: string }[] = [];
  await outer.transaction(async (raw) => {
    const db = raw as unknown as DB, today = ukToday(), day = (n: number) => addDays(today, n), ago = (days: number, hours = 0) => new Date(Date.now() - days * 864e5 - hours * 36e5 - 6e4);
    await db.execute(sql`truncate table audit_events, assistant_drafts, attachments, qa_reviews, handovers, defects, signatures, revision_flags, task_references, task_entries, tasks, task_templates, work_packs, due_items, document_sections, document_revisions, documents, aircraft, users cascade`);

    const person = (name: string, role: string, skills: string[], shift: string, hours: number, sort: number, auth: [string, number] | null = null) => ({ id: uid(name), name, role, skills, shift, availableHours: hours, sort, authNo: auth?.[0] ?? '', authExpiry: auth ? day(auth[1]) : null });
    const people = [
      person('Helen Marsh', 'planner', [], 'early', 37.5, 1), person('Sam Whitlock', 'technician', ['Mechanical', 'Cabin'], 'early', 37.5, 2),
      person('Priya Nair', 'certifying_engineer', ['Mechanical', 'Avionics', 'Structures', 'Cabin'], 'early', 37.5, 3, ['CE-014', 420]), person('Ruth Calder', 'qa_reviewer', [], 'early', 37.5, 4), person('George Lane', 'viewer', [], 'early', 37.5, 5),
      person('Daniel Frost', 'certifying_engineer', ['Mechanical', 'Structures', 'Cabin'], 'late', 37.5, 6, ['CE-021', 210]), person('Marta Zielinska', 'certifying_engineer', ['Avionics'], 'late', 30, 7, ['CE-009', -12]),
      person('Aisha Rahman', 'technician', ['Avionics'], 'early', 37.5, 8), person('Tom Hale', 'technician', ['Mechanical', 'Structures'], 'late', 37.5, 9), person('Leah Booth', 'technician', ['Cabin', 'Mechanical'], 'late', 24, 10),
      person('Owen Pryce', 'planner', [], 'late', 37.5, 11), person('Imran Sadiq', 'qa_reviewer', [], 'late', 37.5, 12),
    ];
    await db.insert(t.users).values(people);
    const who = (n: string) => people.find((p) => p.name.startsWith(n))!;

    const plane = (registration: string, type: string, serial: string, fh: number, fc: number, dailyFh: number, dailyFc: number, base: string) => ({ id: uid(registration), registration, type, serial, fh, fc, dailyFh, dailyFc, base });
    const planes = [
      plane('G-DM01', 'Merrow 180', 'SYN-1801', 18240, 9620, 8.2, 4.1, 'Eastmoor'), plane('G-DM02', 'Merrow 180', 'SYN-1807', 14115, 7480, 7.6, 4, 'Eastmoor'), plane('G-DM03', 'Merrow 180', 'SYN-1812', 11980, 6210, 8, 4.2, 'Eastmoor'),
      plane('G-DM04', 'Merrow T70', 'SYN-7003', 9450, 12310, 5.5, 7.2, 'Calder Bay'), plane('G-DM05', 'Merrow T70', 'SYN-7009', 7225, 9860, 5.2, 7, 'Calder Bay'),
    ];
    await db.insert(t.aircraft).values(planes);

    const revId = (n: string, r: string) => uid(`${n}|${r}`);
    const docs: (typeof t.documents.$inferInsert)[] = [], revs: (typeof t.documentRevisions.$inferInsert)[] = [], secs: (typeof t.documentSections.$inferInsert)[] = [];
    const file = (ownerType: string, ownerId: string, name: string, title: string, lines: string[], uploadedById: string, createdAt: Date, formType: string | null = null) => {
      const text = samplePdf(title, lines), key = `seed-${uid(`${ownerId}|${name}|${formType}`)}.pdf`;
      files.push({ key, text });
      atts.push({ ownerType, ownerId, name, mime: 'application/pdf', size: text.length, storageKey: key, uploadedById, createdAt, formType });
    };
    const atts: (typeof t.attachments.$inferInsert)[] = [];
    const add = (number: string, title: string, type: string, authority: string, rev: string, prior: string | undefined, sections: [string, string, string][]) => {
      docs.push({ id: uid(number), number, title, type, authority });
      if (prior) {
        revs.push({ id: revId(number, prior), documentId: uid(number), revision: prior, effectiveDate: day(-400), summary: 'Earlier issue.', status: 'superseded', createdAt: ago(400) });
        sections.forEach(([n, heading, text], i) => secs.push({ revisionId: revId(number, prior), position: i, number: n, heading, text: i ? text : text.split(/(?<=\.)\s/).slice(0, -1).join(' ') }));
      }
      revs.push({ id: revId(number, rev), documentId: uid(number), revision: rev, effectiveDate: day(-90), summary: prior ? `Adds a final recording step to section ${sections[0]![0]}.` : 'First issue in this system.', status: 'current', createdAt: ago(90) });
      sections.forEach(([n, heading, text], i) => secs.push({ revisionId: revId(number, rev), position: i, number: n, heading, text, changed: !!prior && !i }));
      file('revision', revId(number, rev), `${number}-rev-${rev}.pdf`, `${number} revision ${rev}`, sections.map((s) => `${s[0]}  ${s[1]}`), who('Helen').id, ago(90));
    };
    for (const d of Object.values(SECTIONS)) add(d.number, d.title, d.number.startsWith('PR') ? 'Procedure' : 'Maintenance manual', 'approved', d.rev, d.prior, d.sections);
    for (const [n, d] of Object.entries(PLANNING)) add(n, d.title, d.type, 'planning', d.rev, undefined, d.sections);
    await db.insert(t.documents).values(docs); await db.insert(t.documentRevisions).values(revs); await db.insert(t.documentSections).values(secs);

    // Days until each item is due, by aircraft. Negative means overdue.
    const targets: Record<string, number[]> = { 'G-DM01': [48, 21, 96, 14, 9, 62, 25, 6], 'G-DM02': [120, 34, 75, 18, 55, 3, 140, 28], 'G-DM03': [4, 5, 6, 5, 7, 40, 88, 66], 'G-DM04': [3, 8, 16, 12, 70, 110, 45, 22], 'G-DM05': [-2, 2, 35, 26, 5, 11, 13, 6] };
    const due: (typeof t.dueItems.$inferInsert)[] = [];
    planes.forEach((a, ai) => (a.type === 'Merrow 180' ? M180_DUE : T70_DUE).forEach((key, i) => {
      const job = JOBS[key]!, [unit, interval, source] = job.due!, left = targets[a.registration]![i]!;
      const last = (now: number, rate: number) => Math.round((now + left * rate + (left < 0 ? -1 : rate / 2) - interval) * 10) / 10;
      const noRef = a.registration === 'G-DM05' && key === 'hub';
      due.push({ id: uid(`due|${a.registration}|${key}`), ref: `${{ programme: 'MP', directive: 'AD', bulletin: 'SB', customer: 'CR' }[source] ?? 'MP'}-${job.section.slice(0, 2)}-${String(ai + 1)}${String(i + 1).padStart(2, '0')}`, title: job.title, source, aircraftId: a.id, ata: job.section.slice(0, 2), skill: job.skill, estHours: job.hours, documentId: noRef ? null : uid(job.doc), section: noRef ? '' : job.section,
        ...(unit === 'fh' ? { intervalFh: interval, lastFh: last(a.fh, a.dailyFh) } : unit === 'fc' ? { intervalFc: interval, lastFc: Math.round(last(a.fc, a.dailyFc)) } : { intervalDays: interval, lastDate: day(left - interval) }) });
    }));
    await db.insert(t.dueItems).values(due);

    await db.insert(t.taskTemplates).values(['brake', 'steering', 'elight', 'vhf', 'battery', 'blade', 'mount', 'flap', 'tyre', 'seat'].map((k) => { const x = JOBS[k]!; return { title: x.title, ata: x.section.slice(0, 2), zone: x.zone, skill: x.skill, steps: stepsOf(x.doc, x.section), estHours: x.hours, requiredForms: x.forms, signoffType: x.independent ? 'independent' : 'single' }; }));
    function stepsOf(d: string, s: string) { return SECTIONS[d]!.sections.find((x) => x[0] === s)![2].split(/(?<=\.)\s+/); }

    type Spec = [key: string, status: string, who: string | null, opts?: { signer?: string; second?: string; noRef?: boolean; noForms?: boolean; steps?: number; reason?: string }];
    const packs: { number: string; title: string; reg: string; station: string; start: number; end: number; status: string; planner: string; notes: string; tasks: Spec[] }[] = [
      { number: 'WP-1039', title: 'Cabin and safety equipment check', reg: 'G-DM01', station: 'Eastmoor', start: -16, end: -14, status: 'closed', planner: 'Helen', notes: '', tasks: [['elight', 'signed', 'Leah'], ['seat', 'signed', 'Leah'], ['galley', 'signed', 'Sam'], ['vest', 'signed', 'Sam'], ['exting', 'signed', 'Sam'], ['oil', 'signed', 'Tom'], ['hyd', 'signed', 'Tom'], ['cvr', 'signed', 'Aisha']] },
      { number: 'WP-1040', title: 'Weekly line check', reg: 'G-DM02', station: 'Eastmoor', start: -4, end: -2, status: 'qa_review', planner: 'Owen', notes: 'Combined with the cabin inspection at the customer’s request.', tasks: [['steering', 'signed', 'Tom'], ['elight', 'signed', 'Leah'], ['oil', 'signed', 'Sam'], ['hyd', 'signed', 'Sam'], ['seat', 'signed', 'Leah'], ['exting', 'signed', 'Leah'], ['extpwr', 'signed', 'Aisha'], ['galley', 'not_required', null, { reason: 'Galley was replaced last week and inspected at installation.' }]] },
      { number: 'WP-1041', title: 'Propeller and engine inspection', reg: 'G-DM04', station: 'Calder Bay', start: 1, end: 3, status: 'released', planner: 'Helen', notes: '', tasks: [['blade', 'not_started', 'Tom'], ['hub', 'not_started', 'Tom'], ['scope', 'not_started', 'Sam'], ['mount', 'not_started', null], ['deice', 'not_started', 'Aisha'], ['spinner', 'not_started', null], ['filter', 'not_started', 'Tom'], ['wash', 'not_started', null]] },
      { number: 'WP-1042', title: 'Scheduled landing gear inspection', reg: 'G-DM03', station: 'Eastmoor', start: -1, end: 2, status: 'in_progress', planner: 'Helen', notes: 'Bay 2 is booked. Turning plates arrive on day one.', tasks: [['attach', 'signed', 'Tom', { signer: 'Priya', second: 'Daniel' }], ['brake', 'in_progress', 'Sam', { steps: 2 }], ['torque', 'not_started', 'Sam'], ['steering', 'signed', 'Tom'], ['gearind', 'awaiting_signoff', 'Aisha']] },
      { number: 'WP-1043', title: 'Avionics bay and antenna inspection', reg: 'G-DM01', station: 'Eastmoor', start: 5, end: 8, status: 'draft', planner: 'Helen', notes: 'Waiting for two task details before release.', tasks: [['gearind', 'not_started', null], ['vhf', 'not_started', null, { noForms: true }], ['battery', 'not_started', null], ['steering', 'not_started', null], ['cvr', 'not_started', null], ['extpwr', 'not_started', null, { noRef: true }], ['wiring', 'not_started', null], ['xpdr', 'not_started', null], ['exting', 'not_started', null]] },
      { number: 'WP-1044', title: 'Flight control and flap inspection', reg: 'G-DM05', station: 'Calder Bay', start: -2, end: 3, status: 'in_progress', planner: 'Owen', notes: '', tasks: [['flap', 'signed', 'Tom'], ['aileron', 'awaiting_signoff', 'Tom', { signer: 'Daniel' }], ['trim', 'signed', 'Leah'], ['tyre', 'signed', 'Leah'], ['rudder', 'blocked', 'Tom', { steps: 1, reason: 'Waiting for a replacement hinge bolt from stores.' }], ['stall', 'in_progress', 'Aisha', { steps: 1 }], ['flapind', 'awaiting_signoff', 'Aisha'], ['door', 'in_progress', 'Tom', { steps: 2 }], ['elevator', 'not_started', 'Tom'], ['strut', 'not_started', 'Leah']] },
    ];
    const audits: (typeof t.auditEvents.$inferInsert)[] = [];
    const log = (at: Date, name: string, action: string, recordType: string, recordId: string, recordLabel: string, after: unknown = null) => { const u = who(name); audits.push({ createdAt: at, userId: u.id, userName: u.name, role: u.role, action, recordType, recordId, recordLabel, after }); };
    const rows = { tasks: [] as (typeof t.tasks.$inferInsert)[], refs: [] as (typeof t.taskReferences.$inferInsert)[], entries: [] as (typeof t.taskEntries.$inferInsert)[], sigs: [] as (typeof t.signatures.$inferInsert)[] };
    await db.insert(t.workPacks).values(packs.map((p) => ({ id: uid(p.number), number: p.number, title: p.title, aircraftId: uid(p.reg), station: p.station, plannedStart: day(p.start), plannedEnd: day(p.end), status: p.status, plannerId: who(p.planner).id, notes: p.notes, createdAt: ago(20 - Number(p.number.slice(-2)) + 39) })));
    for (const p of packs) {
      const began = Math.max(-p.start, 0);
      log(ago(began + 3), p.planner, 'Created', 'Work pack', uid(p.number), p.number);
      if (p.status !== 'draft') log(ago(began + 2), p.planner, 'Released', 'Work pack', uid(p.number), p.number);
      p.tasks.forEach(([key, status, assignee, o = {}], i) => {
        const x = JOBS[key]!, id = uid(`${p.number}|${key}`), finished = status === 'signed' || status === 'awaiting_signoff', worked = finished || status === 'in_progress' || status === 'blocked';
        const steps = stepsOf(x.doc, x.section), dueId = uid(`due|${p.reg}|${key}`), rev = SECTIONS[x.doc]!.rev, at = ago(began, -4 + i * 0.4), type = x.independent ? 'independent' : 'single';
        rows.tasks.push({ id, packId: uid(p.number), dueItemId: x.due && due.some((d) => d.id === dueId) ? dueId : null, seq: i + 1, title: x.title, ata: x.section.slice(0, 2), zone: x.zone, skill: x.skill, estHours: x.hours, requiredForms: o.noForms ? null : x.forms, signoffType: type, status,
          steps: steps.map((text, n) => ({ text, done: finished || n < (o.steps ?? 0) })), assigneeId: assignee ? who(assignee).id : null, shift: assignee ? who(assignee).shift : null, blockReason: status === 'blocked' ? o.reason! : null, notRequiredReason: status === 'not_required' ? o.reason! : null });
        if (!o.noRef) rows.refs.push({ taskId: id, revisionId: revId(x.doc, rev), section: x.section });
        if (worked && assignee) {
          rows.entries.push({ taskId: id, userId: who(assignee).id, note: finished ? 'Completed to the referenced procedure. No further findings.' : 'Area prepared and first steps completed.', hours: finished ? Math.round((x.hours + (i % 3 === 0 ? 0.5 : i % 3 === 1 ? 0 : -0.25)) * 100) / 100 : 0.5, createdAt: at });
          log(at, assignee, 'Started', 'Task', id, x.title);
        }
        if (finished) for (const f of x.forms) file('task', id, `${f.toLowerCase().replaceAll(' ', '-')}.pdf`, `${f}: ${x.title}`, [`${p.number}  ${p.reg}`], who(assignee!).id, at, f);
        const signers = status === 'signed' ? [o.signer ?? 'Priya', ...(x.independent ? [o.second ?? 'Daniel'] : [])] : o.signer ? [o.signer] : [];
        for (const s of signers) { rows.sigs.push({ taskId: id, userId: who(s).id, attestation: ATTESTATION, basis: `${x.doc} rev ${rev}, ${x.section}`, createdAt: new Date(at.getTime() + 72e5) }); log(new Date(at.getTime() + 72e5), s, 'Signed', 'Task', id, x.title); }
      });
    }
    await db.insert(t.tasks).values(rows.tasks); await db.insert(t.taskReferences).values(rows.refs); await db.insert(t.taskEntries).values(rows.entries); await db.insert(t.signatures).values(rows.sigs);
    await db.insert(t.qaReviews).values({ packId: uid('WP-1039'), reviewerId: who('Ruth').id, decision: 'closed', createdAt: ago(13) });
    log(ago(13), 'Ruth', 'Closed', 'Work pack', uid('WP-1039'), 'WP-1039');
    log(ago(2), 'Owen', 'Submitted to QA', 'Work pack', uid('WP-1040'), 'WP-1040');

    const defect = (n: number, title: string, reg: string, task: string | null, status: string, severity: string, ata: string, author: string, days: number, description: string, x: Partial<typeof t.defects.$inferInsert> = {}) => {
      log(ago(days), author, 'Raised', 'Defect', uid(`DF-${n}`), `DF-${n}`);
      return { id: uid(`DF-${n}`), number: `DF-${n}`, title, aircraftId: uid(reg), taskId: task && uid(task), status, severity, ata, authorId: who(author).id, description, createdAt: ago(days), ...x };
    };
    const fixed = (by: string, text: string, verifier?: string) => ({ rectification: text, rectifiedById: who(by).id, verifiedById: verifier ? who(verifier).id : null });
    await db.insert(t.defects).values([
      defect(201, 'Seat 12C recline does not lock', 'G-DM01', 'WP-1039|seat', 'verified', 'minor', '25', 'Leah', 15, 'The recline moves back under light load.', fixed('Leah', 'Recline mechanism replaced and tested.', 'Priya')),
      defect(202, 'Forward galley drain is slow', 'G-DM01', 'WP-1039|galley', 'verified', 'minor', '25', 'Sam', 15, 'Water takes more than a minute to clear.', fixed('Sam', 'Drain cleaned and flow checked.', 'Daniel')),
      defect(203, 'External power door latch is worn', 'G-DM02', 'WP-1040|extpwr', 'verified', 'minor', '24', 'Aisha', 3, 'The latch closes but has visible wear.', fixed('Aisha', 'Latch replaced. Door closes flush.', 'Priya')),
      defect(204, 'Reading light at 7A does not work', 'G-DM02', 'WP-1040|seat', 'deferred', 'minor', '33', 'Leah', 3, 'The light stays off after a lamp change.', { deferReason: 'Replacement unit is on order. The seat can be used.', deferLimit: day(24), deferRef: 'DEF-33' }),
      defect(205, 'Corrosion on flap track fairing screw', 'G-DM05', 'WP-1044|flap', 'rectified', 'minor', '27', 'Tom', 1, 'Light surface corrosion on one screw head.', fixed('Tom', 'Screw replaced and surface treated.')),
      defect(206, 'Play in upper rudder hinge', 'G-DM05', 'WP-1044|rudder', 'open', 'major', '27', 'Tom', 1, 'Measured play is above the limit. The hinge bolt needs replacement.'),
      defect(207, 'Gear door seal is torn', 'G-DM05', 'WP-1044|door', 'open', 'minor', '32', 'Tom', 0.3, 'A 40 mm tear at the forward edge of the left door seal.'),
      defect(208, 'Intermittent flight deck fan noise', 'G-DM04', null, 'open', 'minor', '21', 'Aisha', 2, 'The noise is heard for the first few minutes after power-up.'),
      defect(209, 'Scratched window at row 9', 'G-DM03', null, 'deferred', 'minor', '56', 'Sam', 6, 'A surface scratch on the inner pane.', { deferReason: 'The inner pane is not a structural part.', deferLimit: day(50), deferRef: 'DEF-56' }),
    ]);
    const hand = (d: number, shift: string, status: string, from: string, to: string, completed: string, openWork: string, blockers = '', cautions = '') => ({ id: uid(`handover|${d}|${shift}`), date: day(-d), shift, status, authorId: who(from).id, recipientId: who(to).id, completed, openWork, blockers, cautions, defects: '', acknowledgedAt: status === 'acknowledged' ? ago(d) : null, createdAt: ago(d, 1) });
    await db.insert(t.handovers).values([
      hand(4, 'early', 'acknowledged', 'Sam', 'Tom', 'WP-1040: engine oil and hydraulic levels.', 'WP-1040: seat inspection.'), hand(3, 'late', 'acknowledged', 'Tom', 'Sam', 'WP-1040: steering check.', 'None.'), hand(2, 'early', 'acknowledged', 'Aisha', 'Leah', 'WP-1040: external power receptacle.', 'WP-1044: opening checks.'),
      hand(1, 'early', 'issued', 'Aisha', 'Tom', 'WP-1042: gear indication test, awaiting sign-off.', 'WP-1044: stall warning test.', '', 'The test set is shared with Calder Bay.'), hand(1, 'late', 'issued', 'Tom', 'Sam', 'WP-1042: attachment inspection and steering check.', 'WP-1042: brake wear and torque link checks.', 'WP-1044: rudder hinge bolt on order.', 'Keep the gear locking pins fitted until all checks are complete.'), hand(0, 'early', 'draft', 'Priya', 'Daniel', 'WP-1044: flap track signed.', 'WP-1044: aileron cable needs a second signature.'),
    ]);
    await db.insert(t.attachments).values(atts);
    audits.push({ createdAt: new Date(), userId: who('Helen').id, userName: who('Helen').name, role: 'planner', action: 'Created', recordType: 'System', recordId: 'start', recordLabel: 'Starting records', after: null });
    await db.insert(t.auditEvents).values(audits);
  });
  clearReadCache(outer);
  await storage.ready();
  for (let i = 0; i < files.length; i += 8) await Promise.all(files.slice(i, i + 8).map((f) => storage.put(f.key, Buffer.from(f.text), 'application/pdf')));
}
export const seedId = uid;
