import { and, asc, desc, eq, inArray, max } from 'drizzle-orm';
import type { z } from 'zod';
import { packSchema, returnSchema, taskSchema, can, type Check, type Defect, type PackDetail, type PackStatus, type PackSummary, type Role, type Step, type Task, type User } from '@mp/shared';
import type { DB } from '../db/client.ts';
import * as t from '../db/schema.ts';
import { audit, diff, group, invalid, nextNumber, one, paginate, publicUser, rule, save, today, tx, type Ctx, type Query } from '../lib/core.ts';
import { cachedRead } from '../lib/readCache.ts';
import { getDefects } from './defects.ts';
import { dueRows } from './due.ts';
import { getTasks, missingForms } from './taskData.ts';

const isDone = (k: Task) => k.status === 'signed' || k.status === 'not_required';
const taskHref = (k: { id: string; packId: string }) => `/packs/${k.packId}?task=${k.id}`;
const boardHref = (k: { id: string; packId: string }) => `/progress?pack=${k.packId}&task=${k.id}`;
const n = (count: number, noun: string) => `${count} ${noun}${count === 1 ? '' : 's'}`;

export const eligibleToSign = (u: User, k: Task) => {
  if (!can(u.role, 'task.sign')) return 'Only a certifying engineer can sign a task.';
  if (!u.active) return `${u.name}'s account is inactive.`;
  if (!u.authExpiry || u.authExpiry < today()) return `${u.name}'s authorisation has expired, so they cannot sign.`;
  if (k.skill && !u.skills.includes(k.skill)) return `This task needs ${k.skill} authorisation, which ${u.name} does not hold.`;
  if (k.assigneeId === u.id || k.entries.some((e) => e.userId === u.id)) return 'The person who carried out a task cannot sign it.';
  if (k.signatures.some((s) => !s.superseded && s.userId === u.id)) return 'You have already signed. The second signature must come from someone else.';
  return null;
};

/** Everything that stops a pack from closing. The same list drives the screen and the close rule. */
export function closureChecks(tasks: Task[], defects: Defect[], reviewer?: User): Check[] {
  const live = tasks.filter((k) => k.status !== 'not_required');
  const link = (k: Task, note?: string) => ({ label: note ? `${k.title}: ${note}` : k.title, href: taskHref(k) });
  const unsigned = tasks.filter((k) => !isDone(k));
  const singles = live.filter((k) => k.status === 'signed' && k.signoffType === 'independent' && new Set(k.signatures.filter((s) => !s.superseded).map((s) => s.userId)).size < 2);
  const forms = live.filter((k) => missingForms(k).length);
  const flagged = live.filter((k) => k.openFlags);
  const open = defects.filter((d) => d.status === 'open' || d.status === 'rectified');
  const involved = reviewer ? tasks.filter((k) => k.entries.some((e) => e.userId === reviewer.id) || k.signatures.some((s) => s.userId === reviewer.id)) : [];
  const check = (key: string, label: string, items: Check['items']): Check => ({ key, label, ok: !items.length, items });
  const checks = [
    check('tasks', 'Every task is signed or not required', unsigned.map((k) => link(k))),
    check('independent', 'Independent tasks have two different signatures', singles.map((k) => link(k))),
    check('forms', 'All required forms are attached', forms.map((k) => link(k, missingForms(k).join(', ')))),
    check('flags', 'All document changes are resolved', flagged.map((k) => link(k))),
    check('defects', 'All defects are verified or deferred', open.map((d) => ({ label: `${d.number} ${d.title}`, href: `/review?tab=defects&defect=${d.id}` }))),
  ];
  if (reviewer) checks.push(check('reviewer', 'The reviewer did not work on this pack', involved.map((k) => link(k))));
  return checks;
}

function buildSteps(p: { id: string; status: string }, tasks: Task[], defects: Defect[], people: User[]): Step[] {
  const first = (r: Role, ok: (u: User) => boolean = () => true) => people.find((u) => u.role === r && u.active && ok(u)) ?? null;
  const step = (key: string, label: string, role: Role, href: string, u: User | null = first(role), action?: Step['action']): Step => ({ key, label, role: u?.role ?? role, userId: u?.id ?? null, userName: u?.name ?? null, href, ...(action && { action }) });
  const out: Step[] = [];
  if (p.status === 'draft') {
    const gappy = tasks.filter((k) => k.gaps.length);
    if (!tasks.length) out.push(step('empty', 'Add tasks to this pack', 'planner', `/packs/${p.id}`));
    else if (gappy.length) out.push(step('gaps', `Complete ${n(gappy.reduce((s, k) => s + k.gaps.length, 0), 'missing detail')}`, 'planner', taskHref(gappy[0]!)));
    else out.push(step('release', 'Release pack', 'planner', `/packs/${p.id}`, undefined, 'release'));
    return out;
  }
  if (p.status === 'qa_review') return [step('qa', 'Review the evidence and close', 'qa_reviewer', `/packs/${p.id}`)];
  if (p.status !== 'released' && p.status !== 'in_progress') return out;

  const by = (f: (k: Task) => boolean) => tasks.filter(f);
  const flagged = by((k) => k.openFlags > 0 && !isDone(k)), flaggedSigned = by((k) => k.openFlags > 0 && k.status === 'signed');
  if (flagged[0]) out.push(step('flags', `Review ${n(flagged.length, 'task')} affected by a document change`, 'planner', taskHref(flagged[0])));
  if (flaggedSigned[0]) out.push(step('flags_signed', `Review ${n(flaggedSigned.length, 'signed task')} affected by a document change`, 'certifying_engineer', taskHref(flaggedSigned[0])));
  const unassigned = by((k) => !k.assigneeId && !isDone(k) && k.status !== 'awaiting_signoff');
  if (unassigned[0]) out.push(step('assign', `Assign ${n(unassigned.length, 'task')}`, 'planner', boardHref(unassigned[0])));
  const work = group(by((k) => !!k.assigneeId && !k.openFlags && (k.status === 'not_started' || k.status === 'in_progress')), (k) => k.assigneeId!);
  for (const [who, list] of work) {
    const u = people.find((x) => x.id === who) ?? null, next = list.find((k) => k.status === 'in_progress') ?? list[0]!;
    out.push(step('work', `Carry out ${n(list.length, 'task')}`, 'technician', boardHref(next), u));
  }
  for (const k of by((k) => k.status === 'blocked')) out.push(step('blocked', `Unblock: ${k.title}`, 'technician', boardHref(k), people.find((x) => x.id === k.assigneeId) ?? null));
  const open = defects.filter((d) => d.status === 'open'), rectified = defects.filter((d) => d.status === 'rectified');
  if (open[0]) out.push(step('defects', `Rectify ${n(open.length, 'defect')}`, 'technician', `/review?tab=defects&defect=${open[0].id}`));
  if (rectified[0]) out.push(step('verify', `Verify ${n(rectified.length, 'defect')}`, 'certifying_engineer', `/review?tab=defects&defect=${rectified[0].id}`, first('certifying_engineer', (u) => u.id !== rectified[0]!.rectifiedById)));
  const awaiting = by((k) => k.status === 'awaiting_signoff' && !k.openFlags);
  if (awaiting[0]) out.push(step('sign', `Sign ${n(awaiting.length, 'task')}`, 'certifying_engineer', boardHref(awaiting[0]), first('certifying_engineer', (u) => !eligibleToSign(u, awaiting[0]!))));
  if (!out.length && tasks.length && tasks.every(isDone)) out.push(step('submit', 'Submit to QA', 'planner', `/packs/${p.id}`, undefined, 'submit-review'));
  return out;
}

const loadPacks = (db: DB, id?: string) => cachedRead(db, `packs|${id ?? ''}|${today()}`, () => readPacks(db, id));
async function readPacks(db: DB, id?: string) {
  const rows = await db.select().from(t.workPacks).innerJoin(t.aircraft, eq(t.aircraft.id, t.workPacks.aircraftId)).innerJoin(t.users, eq(t.users.id, t.workPacks.plannerId)).where(id ? eq(t.workPacks.id, id) : undefined).orderBy(desc(t.workPacks.number));
  const tasks = group(await getTasks(db, id ? eq(t.tasks.packId, id) : undefined), (k) => k.packId);
  const defects = group((await getDefects(db)).filter((d) => d.packId), (d) => d.packId!);
  const people = (await db.select().from(t.users).orderBy(asc(t.users.sort))).map(publicUser);
  return rows.map(({ work_packs: p, aircraft: a, users: u }) => {
    const ks = tasks.get(p.id) ?? [], ds = defects.get(p.id) ?? [];
    const steps = buildSteps(p, ks, ds, people);
    const sum = (f: (k: Task) => number) => Math.round(ks.reduce((s, k) => s + f(k), 0) * 10) / 10;
    const { createdAt: _c, plannerId: _p, ...pack } = p;
    const summary: PackSummary = {
      ...pack, status: p.status as PackStatus, registration: a.registration, aircraftType: a.type, plannerName: u.name, taskCount: ks.length, doneCount: ks.filter(isDone).length,
      issues: p.status === 'draft' ? sum((k) => k.gaps.length) : ks.filter((k) => k.openFlags || k.status === 'blocked').length + ds.filter((d) => d.status === 'open' || d.status === 'rectified').length,
      plannedHours: sum((k) => k.estHours ?? 0), loggedHours: sum((k) => k.loggedHours), nextStep: steps[0] ?? null,
    };
    return { summary, tasks: ks, defects: ds, steps };
  });
}
export async function listPacks(c: Ctx, q: Query) {
  const rows = (await loadPacks(c.db)).map((p) => p.summary).filter((p) => (!q.status || (q.status === 'open' ? !['closed', 'cancelled'].includes(p.status) : p.status === q.status)) && (!q.aircraftId || p.aircraftId === q.aircraftId));
  return paginate(rows, q, ['number', 'title', 'registration', 'station']);
}
export async function getPack(c: Ctx, id: string): Promise<PackDetail> {
  const p = one(await loadPacks(c.db, id), 'Work pack');
  const reviews = await c.db.select().from(t.qaReviews).innerJoin(t.users, eq(t.users.id, t.qaReviews.reviewerId)).where(eq(t.qaReviews.packId, id)).orderBy(desc(t.qaReviews.createdAt));
  const [draft] = await c.db.select().from(t.assistantDrafts).where(and(eq(t.assistantDrafts.targetId, id), eq(t.assistantDrafts.type, 'review'), eq(t.assistantDrafts.state, 'accepted'))).orderBy(desc(t.assistantDrafts.createdAt)).limit(1);
  return {
    ...p.summary, tasks: p.tasks, steps: p.steps, checks: closureChecks(p.tasks, p.defects, c.user.role === 'qa_reviewer' ? c.user : undefined), reviewSummary: draft?.content ?? null,
    reviews: reviews.map(({ qa_reviews: r, users: u }) => ({ id: r.id, decision: r.decision as 'returned' | 'closed', reviewer: u.name, findings: r.findings, createdAt: r.createdAt.toISOString() })),
  };
}
/** What the signed-in person can do now, across every open pack. */
export async function nextFor(c: Ctx) {
  const packs = (await loadPacks(c.db)).filter((p) => !['closed', 'cancelled'].includes(p.summary.status)).sort((a, b) => (a.summary.status === 'draft' ? 1 : 0) - (b.summary.status === 'draft' ? 1 : 0) || a.summary.number.localeCompare(b.summary.number));
  const out: { label: string; context: string; href: string }[] = [];
  for (const p of packs) for (const s of p.steps) {
    const personal = s.key === 'work' || s.key === 'blocked';
    if (personal ? s.userId === c.user.id : s.role === c.user.role) out.push({ label: s.label, context: `${p.summary.number} · ${p.summary.registration}`, href: s.href });
  }
  const notes = await c.db.select().from(t.handovers).where(and(eq(t.handovers.recipientId, c.user.id), eq(t.handovers.status, 'issued')));
  for (const h of notes) out.push({ label: 'Acknowledge shift handover', context: h.date, href: `/review?tab=handovers&handover=${h.id}` });
  if (c.user.role === 'planner') {
    const overdue = (await dueRows(c.db)).filter((d) => d.status === 'overdue' && !d.packId).length;
    if (overdue) out.unshift({ label: `Plan ${n(overdue, 'overdue item')}`, context: 'Due list', href: '/due?status=overdue&planned=no' });
  }
  return out;
}

async function packRow(c: Ctx, id: string) { return one(await c.db.select().from(t.workPacks).where(eq(t.workPacks.id, id)), 'Work pack'); }
export async function draftPack(c: Ctx, id: string) {
  const p = await packRow(c, id);
  if (p.status !== 'draft') throw rule(`${p.number} has been released. Tasks can only be added, reordered or removed while a pack is a draft.`);
  return p;
}
export async function setPackStatus(c: Ctx, id: string, status: PackStatus, action: string, extra: Record<string, unknown> = {}) {
  const p = await packRow(c, id);
  await save(c, t.workPacks, id, undefined, { status, ...extra });
  await audit(c, action, 'Work pack', id, p.number, { status: p.status }, { status, ...extra });
}

type TaskValues = z.output<typeof taskSchema>;
export async function currentRevision(db: DB, documentId: string) {
  const [r] = await db.select().from(t.documentRevisions).where(and(eq(t.documentRevisions.documentId, documentId), eq(t.documentRevisions.status, 'current')));
  return r;
}
async function resolveRef(c: Ctx, documentId: string, section: string) {
  const [d] = await c.db.select().from(t.documents).where(eq(t.documents.id, documentId));
  const r = d && (await currentRevision(c.db, documentId));
  if (!d || !r) throw invalid('references', 'That document has no current revision.');
  if (d.authority !== 'approved' || d.archived) throw invalid('references', `${d.number} is not an approved, active reference. Choose an approved document.`);
  const s = await c.db.select().from(t.documentSections).where(and(eq(t.documentSections.revisionId, r.id), eq(t.documentSections.number, section)));
  if (!s.length) throw invalid('references', `Section ${section} is not in ${d.number} revision ${r.revision}.`);
  return { revisionId: r.id, text: s[0]!.text };
}
async function nextSeq(c: Ctx, packId: string) {
  const [r] = await c.db.select({ m: max(t.tasks.seq) }).from(t.tasks).where(eq(t.tasks.packId, packId));
  return (r?.m ?? 0) + 1;
}
async function insertTask(c: Ctx, packId: string, v: TaskValues, dueItemId: string | null = null) {
  const { references, steps, version: _v, ...rest } = v;
  const [k] = await c.db.insert(t.tasks).values({ ...rest, steps: steps.map((text) => ({ text, done: false })), packId, dueItemId, seq: await nextSeq(c, packId) }).returning();
  for (const r of references) await c.db.insert(t.taskReferences).values({ taskId: k!.id, revisionId: (await resolveRef(c, r.documentId, r.section)).revisionId, section: r.section });
  await audit(c, 'Created', 'Task', k!.id, k!.title, null, { ...rest, references });
  return k!;
}
export const toSteps = (text: string) => text.split(/(?<=\.)\s+/).map((s) => s.trim()).filter(Boolean);
async function addDue(c: Ctx, packId: string, aircraftId: string, ids: string[]) {
  if (!ids.length) return;
  const items = (await dueRows(c.db)).filter((d) => ids.includes(d.id));
  if (items.length !== new Set(ids).size) throw rule('Some of the selected items no longer exist. Refresh the due list and try again.');
  for (const d of items) {
    if (d.aircraftId !== aircraftId) throw rule('A work pack covers one aircraft. Select due items for the same aircraft.');
    if (d.packId) throw rule(`${d.ref} is already in ${d.packNumber}.`);
    const ref = d.documentId ? await resolveRef(c, d.documentId, d.section).catch(() => null) : null;
    await insertTask(c, packId, { title: d.title, ata: d.ata, zone: '', skill: d.skill as TaskValues['skill'], estHours: d.estHours, requiredForms: null, signoffType: 'single',
      steps: ref ? toSteps(ref.text) : [`Carry out: ${d.title}.`, 'Record the result.'], references: ref ? [{ documentId: d.documentId!, section: d.section }] : [] }, d.id);
  }
}

type PackValues = z.output<typeof packSchema>;
export const createPack = (c: Ctx, v: PackValues) => tx(c, async (c) => {
  const { dueItemIds, version: _, ...values } = v;
  const [p] = await c.db.insert(t.workPacks).values({ ...values, number: await nextNumber(c, t.workPacks, 'WP'), plannerId: c.user.id }).returning();
  await audit(c, 'Created', 'Work pack', p!.id, p!.number, null, values);
  await addDue(c, p!.id, v.aircraftId, dueItemIds);
  return { id: p!.id, number: p!.number };
});
export const updatePack = (c: Ctx, id: string, v: PackValues) => tx(c, async (c) => {
  const p = await packRow(c, id);
  if (['closed', 'cancelled'].includes(p.status)) throw rule(`${p.number} is ${p.status} and can no longer be edited.`);
  if (v.aircraftId !== p.aircraftId && (await getTasks(c.db, eq(t.tasks.packId, id))).length) throw invalid('aircraftId', 'Remove the tasks before changing the aircraft.');
  const { dueItemIds: _d, ...values } = v;
  await save(c, t.workPacks, id, v.version, values);
  await audit(c, 'Updated', 'Work pack', id, p.number, ...diff(p, values));
});
export const deletePack = (c: Ctx, id: string) => tx(c, async (c) => {
  const p = await packRow(c, id);
  if (p.status !== 'draft') throw rule(`${p.number} has been released. Cancel it instead, so its history is kept.`);
  await c.db.delete(t.workPacks).where(eq(t.workPacks.id, id));
  await audit(c, 'Deleted', 'Work pack', id, p.number, p);
});
export const duplicatePack = (c: Ctx, id: string) => tx(c, async (c) => {
  const p = await packRow(c, id);
  const [copy] = await c.db.insert(t.workPacks).values({ number: await nextNumber(c, t.workPacks, 'WP'), title: `${p.title} (copy)`, aircraftId: p.aircraftId, station: p.station, plannedStart: p.plannedStart, plannedEnd: p.plannedEnd, notes: p.notes, plannerId: c.user.id }).returning();
  await audit(c, 'Created', 'Work pack', copy!.id, copy!.number, null, { copiedFrom: p.number });
  for (const k of await getTasks(c.db, eq(t.tasks.packId, id))) await copyTask(c, k, copy!.id, k.title);
  return { id: copy!.id, number: copy!.number };
});
async function copyTask(c: Ctx, k: Task, packId: string, title: string) {
  const refs: TaskValues['references'] = [];
  for (const r of k.references) if (await resolveRef(c, r.documentId, r.section).catch(() => null)) refs.push({ documentId: r.documentId, section: r.section });
  return insertTask(c, packId, { title, ata: k.ata, zone: k.zone, skill: k.skill as TaskValues['skill'], estHours: k.estHours, requiredForms: k.requiredForms as TaskValues['requiredForms'], signoffType: k.signoffType, steps: k.steps.map((s) => s.text), references: refs });
}
export const addDueToPack = (c: Ctx, id: string, ids: string[]) => tx(c, async (c) => { const p = await draftPack(c, id); await addDue(c, id, p.aircraftId, ids); return { id, number: p.number }; });
export const addTask = (c: Ctx, packId: string, v: TaskValues) => tx(c, async (c) => { await draftPack(c, packId); return insertTask(c, packId, v); });
export const duplicateTask = (c: Ctx, taskId: string) => tx(c, async (c) => {
  const k = one(await getTasks(c.db, eq(t.tasks.id, taskId)), 'Task');
  await draftPack(c, k.packId);
  return copyTask(c, k, k.packId, `${k.title} (copy)`);
});
export const deleteTask = (c: Ctx, taskId: string) => tx(c, async (c) => {
  const k = one(await getTasks(c.db, eq(t.tasks.id, taskId)), 'Task');
  await draftPack(c, k.packId);
  await c.db.delete(t.tasks).where(eq(t.tasks.id, taskId));
  await audit(c, 'Deleted', 'Task', taskId, k.title, { pack: k.packNumber });
});
export const reorderTasks = (c: Ctx, packId: string, ids: string[]) => tx(c, async (c) => {
  const p = await draftPack(c, packId);
  const rows = await c.db.select({ id: t.tasks.id }).from(t.tasks).where(eq(t.tasks.packId, packId));
  if (!Array.isArray(ids) || rows.length !== ids.length || rows.some((r) => !ids.includes(r.id))) throw rule('The task list changed. Refresh and try again.');
  for (const [i, id] of ids.entries()) await c.db.update(t.tasks).set({ seq: i + 1 }).where(eq(t.tasks.id, id));
  await audit(c, 'Reordered tasks', 'Work pack', packId, p.number);
});
export const updateTask = (c: Ctx, id: string, v: TaskValues) => tx(c, async (c) => {
  const k = one(await getTasks(c.db, eq(t.tasks.id, id)), 'Task');
  if (['awaiting_signoff', 'signed', 'not_required'].includes(k.status) || ['qa_review', 'closed', 'cancelled'].includes(k.packStatus)) throw rule('This task card is locked. Reopen it before making changes.');
  const { references, steps, ...rest } = v;
  const key = (r: { documentId: string; section: string }) => `${r.documentId}|${r.section}`;
  const wanted = new Set(references.map(key)), have = new Set(k.references.map(key));
  const removed = k.references.filter((r) => !wanted.has(key(r)));
  for (const r of removed) {
    await c.db.delete(t.taskReferences).where(eq(t.taskReferences.id, r.id));
    const stale = k.flags.filter((f) => f.state === 'open' && key(f) === key(r)).map((f) => f.id);
    if (stale.length) await c.db.update(t.revisionFlags).set({ state: 'resolved', resolution: 'updated', reason: 'The reference was replaced on the task card.', resolvedById: c.user.id, resolvedAt: new Date() }).where(inArray(t.revisionFlags.id, stale));
  }
  for (const r of references.filter((r) => !have.has(key(r)))) await c.db.insert(t.taskReferences).values({ taskId: id, revisionId: (await resolveRef(c, r.documentId, r.section)).revisionId, section: r.section });
  const done = new Map(k.steps.map((s) => [s.text, s.done]));
  const values = { ...rest, steps: steps.map((text) => ({ text, done: done.get(text) ?? false })) };
  if (k.assigneeId && rest.skill && rest.skill !== k.skill) {
    const [u] = await c.db.select().from(t.users).where(eq(t.users.id, k.assigneeId));
    if (u && !u.skills.includes(rest.skill)) throw invalid('skill', `${u.name} is assigned and does not hold ${rest.skill}. Change the assignment first.`);
  }
  await save(c, t.tasks, id, v.version, values);
  if (k.packStatus !== 'draft') {
    const gap = one(await getTasks(c.db, eq(t.tasks.id, id)), 'Task').gaps.find((g) => g.field !== 'flag');
    if (gap) throw invalid(gap.field, `${gap.label}. A released pack must stay complete.`);
  }
  await audit(c, 'Updated', 'Task', id, v.title, ...diff({ ...k, references: k.references.map(key) }, { ...values, references: references.map(key) }));
});

export const releasePack = (c: Ctx, id: string) => tx(c, async (c) => {
  await draftPack(c, id);
  const tasks = await getTasks(c.db, eq(t.tasks.packId, id));
  if (!tasks.length) throw rule('Add at least one task before releasing this pack.');
  const gaps = tasks.flatMap((k) => k.gaps.map((g) => ({ ...g, task: k.title })));
  if (gaps.length) throw rule(`Complete ${n(gaps.length, 'missing detail')} before releasing this pack.`, { gaps });
  await setPackStatus(c, id, 'released', 'Released');
});
export const cancelPack = (c: Ctx, id: string, reason: string) => tx(c, async (c) => {
  const p = await packRow(c, id);
  if (p.status === 'draft') throw rule('Delete a draft pack instead of cancelling it.');
  if (['closed', 'cancelled'].includes(p.status)) throw rule(`${p.number} is already ${p.status}.`);
  await setPackStatus(c, id, 'cancelled', 'Cancelled', { cancelReason: reason });
});
export const submitPack = (c: Ctx, id: string) => tx(c, async (c) => {
  const p = await packRow(c, id);
  if (p.status !== 'in_progress' && p.status !== 'released') throw rule(`${p.number} is not in progress.`);
  const tasks = await getTasks(c.db, eq(t.tasks.packId, id));
  const left = tasks.filter((k) => !isDone(k));
  if (left.length) throw rule(`${n(left.length, 'task')} still need${left.length === 1 ? 's' : ''} to be signed or marked not required.`);
  await setPackStatus(c, id, 'qa_review', 'Submitted to QA');
});
export const returnPack = (c: Ctx, id: string, v: z.output<typeof returnSchema>) => tx(c, async (c) => {
  const p = await packRow(c, id);
  if (p.status !== 'qa_review') throw rule(`${p.number} is not in QA review.`);
  const tasks = new Map((await getTasks(c.db, eq(t.tasks.packId, id))).map((k) => [k.id, k]));
  const findings = v.findings.map((f) => { const k = tasks.get(f.taskId); if (!k) throw rule('A finding refers to a task outside this pack.'); return { ...f, title: k.title }; });
  await c.db.insert(t.qaReviews).values({ packId: id, reviewerId: c.user.id, decision: 'returned', findings });
  for (const tid of new Set(findings.map((f) => f.taskId))) await reopen(c, tasks.get(tid)!, `QA finding: ${findings.filter((f) => f.taskId === tid).map((f) => f.text).join(' ')}`);
  await setPackStatus(c, id, 'in_progress', 'Returned by QA');
});
/** Earlier signatures stay in the history, marked superseded. */
export async function reopen(c: Ctx, k: Task, reason: string) {
  await c.db.update(t.signatures).set({ superseded: true }).where(eq(t.signatures.taskId, k.id));
  await save(c, t.tasks, k.id, undefined, { status: k.assigneeId ? 'in_progress' : 'not_started', notRequiredReason: null });
  await audit(c, 'Reopened', 'Task', k.id, k.title, { status: k.status }, { status: 'in_progress', reason });
}
export const closePack = (c: Ctx, id: string) => tx(c, async (c) => {
  const p = await packRow(c, id);
  if (p.status !== 'qa_review') throw rule(`${p.number} must be in QA review before it can close.`);
  const tasks = await getTasks(c.db, eq(t.tasks.packId, id));
  const failed = closureChecks(tasks, (await getDefects(c.db)).filter((d) => d.packId === id), c.user).filter((x) => !x.ok);
  if (failed.length) throw rule(`${p.number} cannot close yet: ${failed.map((f) => f.label.toLowerCase()).join('; ')} is not met.`, { checks: failed });
  const [a] = await c.db.select().from(t.aircraft).where(eq(t.aircraft.id, p.aircraftId));
  let updated = 0;
  for (const k of tasks) if (k.dueItemId && k.status === 'signed') {
    const [d] = await c.db.select().from(t.dueItems).where(eq(t.dueItems.id, k.dueItemId));
    const after = { lastFh: a!.fh, lastFc: a!.fc, lastDate: today(), completed: !d!.recurring };
    await save(c, t.dueItems, d!.id, undefined, after);
    await audit(c, 'Completed', 'Due item', d!.id, d!.ref, { lastFh: d!.lastFh, lastFc: d!.lastFc, lastDate: d!.lastDate }, after);
    updated++;
  }
  await c.db.insert(t.qaReviews).values({ packId: id, reviewerId: c.user.id, decision: 'closed' });
  await setPackStatus(c, id, 'closed', 'Closed');
  return { updated };
});
