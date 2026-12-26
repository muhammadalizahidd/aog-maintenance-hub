import { and, eq, isNull, notInArray, type SQL } from 'drizzle-orm';
import type { z } from 'zod';
import { ATTESTATION, assignSchema, entrySchema, resolveFlagSchema, signSchema, type Task } from '@mp/shared';
import { config } from '../config.ts';
import * as t from '../db/schema.ts';
import { audit, forbidden, getUser, invalid, one, rule, save, today, tx, type Ctx, type Query } from '../lib/core.ts';
import { currentRevision, eligibleToSign, reopen, setPackStatus, toSteps } from './packs.ts';
import { getTask, getTasks } from './taskData.ts';

export async function listTasks(c: Ctx, q: Query) {
  const w: SQL[] = [];
  if (q.pack) w.push(eq(t.tasks.packId, q.pack));
  if (q.person === 'none') w.push(isNull(t.tasks.assigneeId), notInArray(t.tasks.status, ['awaiting_signoff', 'signed', 'not_required']));
  else if (q.person) w.push(eq(t.tasks.assigneeId, q.person));
  if (q.shift) w.push(eq(t.tasks.shift, q.shift));
  if (q.skill) w.push(eq(t.tasks.skill, q.skill));
  if (q.status) w.push(eq(t.tasks.status, q.status));
  let rows = await getTasks(c.db, and(...w));
  if (!q.pack) rows = rows.filter((k) => k.packStatus === 'released' || k.packStatus === 'in_progress');
  if (q.flagged) rows = rows.filter((k) => k.openFlags);
  return { rows, total: rows.length };
}
/** Adds the reason the current person cannot sign, so the screen can explain it. */
export async function taskDetail(c: Ctx, id: string) {
  const k = await getTask(c.db, id);
  return { ...k, signBlocker: k.status === 'awaiting_signoff' ? eligibleToSign(c.user, k) : null };
}
function active(k: Task) {
  if (k.packStatus !== 'released' && k.packStatus !== 'in_progress') throw rule(k.packStatus === 'draft' ? `Release ${k.packNumber} before work starts.` : `${k.packNumber} is no longer open for work.`);
}
function mine(c: Ctx, k: Task) {
  if (k.assigneeId !== c.user.id) throw forbidden(k.assigneeName ? `This task is assigned to ${k.assigneeName}.` : 'Assign this task before work starts.');
}
const change = (id: string, c: Ctx, fn: (c: Ctx, k: Task) => Promise<unknown>) => tx(c, async (c) => { const k = await getTask(c.db, id); await fn(c, k); return { id }; });
async function setStatus(c: Ctx, k: Task, status: Task['status'], action: string, extra: Record<string, unknown> = {}) {
  await save(c, t.tasks, k.id, k.version, { status, ...extra });
  await audit(c, action, 'Task', k.id, k.title, { status: k.status }, { status, ...extra });
}

export const assignTask = (c: Ctx, id: string, v: z.output<typeof assignSchema>) => change(id, c, async (c, k) => {
  if (!['not_started', 'in_progress', 'blocked'].includes(k.status) || ['qa_review', 'closed', 'cancelled'].includes(k.packStatus)) throw rule('This task can no longer be reassigned.');
  let name: string | null = null;
  if (v.assigneeId) {
    const u = await getUser(c.db, v.assigneeId);
    if (!u || !u.active) throw invalid('assigneeId', 'Choose an active person.');
    if (u.role !== 'technician' && u.role !== 'certifying_engineer') throw invalid('assigneeId', `${u.name} is not a technician or certifying engineer.`);
    if (k.skill && !u.skills.includes(k.skill)) throw invalid('assigneeId', `${u.name} does not hold the ${k.skill} skill this task needs.`);
    if (u.authExpiry && u.authExpiry < today()) throw invalid('assigneeId', `${u.name}'s authorisation expired on ${u.authExpiry}.`);
    name = u.name;
  } else if (k.status !== 'not_started') throw invalid('assigneeId', 'Work has started. Choose another person rather than leaving it unassigned.');
  await save(c, t.tasks, id, k.version, { assigneeId: v.assigneeId, shift: v.shift });
  await audit(c, v.assigneeId ? 'Assigned' : 'Unassigned', 'Task', id, k.title, { assignee: k.assigneeName, shift: k.shift }, { assignee: name, shift: v.shift });
});
export const startTask = (c: Ctx, id: string) => change(id, c, async (c, k) => {
  active(k); mine(c, k);
  if (k.status !== 'not_started') throw rule('This task has already started.');
  await setStatus(c, k, 'in_progress', 'Started');
  if (k.packStatus === 'released') await setPackStatus(c, k.packId, 'in_progress', 'Work started');
});
export const blockTask = (c: Ctx, id: string, reason: string) => change(id, c, async (c, k) => {
  active(k); mine(c, k);
  if (k.status !== 'in_progress') throw rule('Only a task in progress can be blocked.');
  await setStatus(c, k, 'blocked', 'Blocked', { blockReason: reason });
});
export const unblockTask = (c: Ctx, id: string) => change(id, c, async (c, k) => {
  active(k); mine(c, k);
  if (k.status !== 'blocked') throw rule('This task is not blocked.');
  await setStatus(c, k, 'in_progress', 'Unblocked', { blockReason: null });
});
export const setStep = (c: Ctx, id: string, index: number, done: boolean) => change(id, c, async (c, k) => {
  active(k); mine(c, k);
  if (k.status !== 'in_progress') throw rule('Start the task before completing steps.');
  if (!k.steps[index]) throw rule('That step no longer exists.');
  await save(c, t.tasks, id, k.version, { steps: k.steps.map((s, i) => (i === index ? { ...s, done } : s)) });
  await audit(c, done ? 'Completed step' : 'Reopened step', 'Task', id, k.title, null, { step: k.steps[index]!.text });
});
export const addEntry = (c: Ctx, id: string, v: z.output<typeof entrySchema>) => change(id, c, async (c, k) => {
  active(k); mine(c, k);
  if (k.status !== 'in_progress') throw rule('Start the task before adding notes.');
  await c.db.insert(t.taskEntries).values({ taskId: id, userId: c.user.id, ...v });
  await audit(c, 'Added note', 'Task', id, k.title, null, v);
});
export const editEntry = (c: Ctx, entryId: string, v: z.output<typeof entrySchema> | null) => tx(c, async (c) => {
  const e = one(await c.db.select().from(t.taskEntries).where(eq(t.taskEntries.id, entryId)), 'Note');
  const k = await getTask(c.db, e.taskId);
  active(k);
  if (e.userId !== c.user.id) throw forbidden('Only the author can change a note.');
  if (k.status !== 'in_progress') throw rule('Notes are locked once a task is submitted.');
  if (v) await c.db.update(t.taskEntries).set(v).where(eq(t.taskEntries.id, entryId));
  else await c.db.delete(t.taskEntries).where(eq(t.taskEntries.id, entryId));
  await audit(c, v ? 'Edited note' : 'Deleted note', 'Task', k.id, k.title, { note: e.note, hours: e.hours }, v);
});
export const submitTask = (c: Ctx, id: string) => change(id, c, async (c, k) => {
  active(k); mine(c, k);
  if (k.status !== 'in_progress') throw rule('Only a task in progress can be submitted.');
  if (k.submitBlockers.length) throw rule(`Before submitting: ${k.submitBlockers.join('; ').toLowerCase()}.`, { blockers: k.submitBlockers });
  await setStatus(c, k, 'awaiting_signoff', 'Submitted for sign-off');
});
export const signTask = (c: Ctx, id: string, v: z.output<typeof signSchema>) => change(id, c, async (c, k) => {
  active(k);
  if (k.status !== 'awaiting_signoff') throw rule('This task is not awaiting sign-off.');
  const blocker = eligibleToSign(c.user, k);
  if (blocker) throw forbidden(blocker);
  if (k.openFlags) throw rule('Resolve the document change before signing.');
  if (k.submitBlockers.length) throw rule(`Evidence is incomplete: ${k.submitBlockers.join('; ').toLowerCase()}.`);
  if (v.pin !== config.signingPin) throw invalid('pin', 'That PIN is not correct.');
  const basis = k.references.map((r) => `${r.documentNumber} rev ${r.revision}, ${r.section}`).join('; ');
  await c.db.insert(t.signatures).values({ taskId: id, userId: c.user.id, attestation: ATTESTATION, basis });
  const needed = k.signoffType === 'independent' ? 2 : 1, have = k.signatures.filter((s) => !s.superseded).length + 1;
  // The version check in save() stops two people completing the same signature at once.
  await save(c, t.tasks, id, k.version, { status: have >= needed ? 'signed' : 'awaiting_signoff' });
  await audit(c, 'Signed', 'Task', id, k.title, null, { signature: `${have} of ${needed}`, basis });
});
export const reopenTask = (c: Ctx, id: string, reason: string) => change(id, c, async (c, k) => {
  active(k);
  if (k.status !== 'signed' && k.status !== 'awaiting_signoff') throw rule('Only a submitted or signed task can be reopened.');
  await reopen(c, k, reason);
});
export const notRequired = (c: Ctx, id: string, reason: string) => change(id, c, async (c, k) => {
  active(k);
  if (k.status === 'signed' || k.status === 'not_required') throw rule('This task is already complete.');
  await setStatus(c, k, 'not_required', 'Marked not required', { notRequiredReason: reason });
  await c.db.update(t.revisionFlags).set({ state: 'resolved', resolution: 'no_effect', reason: 'Task marked not required.', resolvedById: c.user.id, resolvedAt: new Date() }).where(and(eq(t.revisionFlags.taskId, id), eq(t.revisionFlags.state, 'open')));
});
/** Swaps the steps copied from the old section for the new wording. Unchanged steps keep their tick; steps added by a planner stay. */
export function updateSteps(steps: Task['steps'], oldText: string, newText: string) {
  const old = new Set(toSteps(oldText)), at = steps.findIndex((s) => old.has(s.text));
  if (at < 0) return steps;
  const done = new Map(steps.map((s) => [s.text, s.done])), own = (s: Task['steps'][number]) => !old.has(s.text);
  return [...steps.slice(0, at).filter(own), ...toSteps(newText).map((text) => ({ text, done: done.get(text) ?? false })), ...steps.slice(at).filter(own)];
}
export const resolveFlag = (c: Ctx, flagId: string, v: z.output<typeof resolveFlagSchema>) => tx(c, async (c) => {
  const f = one(await c.db.select().from(t.revisionFlags).where(eq(t.revisionFlags.id, flagId)), 'Review flag');
  const k = await getTask(c.db, f.taskId);
  if (f.state !== 'open') throw rule('This change has already been reviewed.');
  if (['closed', 'cancelled'].includes(k.packStatus)) throw rule(`${k.packNumber} is ${k.packStatus}.`);
  const signed = k.status === 'signed' || k.signatures.some((s) => !s.superseded);
  if (signed && c.user.role !== 'certifying_engineer') throw forbidden('This task is signed, so a certifying engineer must review the change.');
  if (signed && v.resolution === 'updated') throw rule('A signature cannot cover new instructions. Reopen the task or record that the change has no effect.');
  if (!signed && v.resolution === 'reopen') throw rule('This task is not signed, so there is nothing to reopen.');
  if (v.resolution !== 'no_effect') {
    const ref = k.references.find((r) => r.documentId === k.flags.find((x) => x.id === flagId)!.documentId && r.section === f.section);
    const rev = ref && (await currentRevision(c.db, ref.documentId));
    const exists = rev && (await c.db.select().from(t.documentSections).where(and(eq(t.documentSections.revisionId, rev.id), eq(t.documentSections.number, f.section)))).length;
    if (!exists) throw rule('That section is not in the current revision. Change the reference on the task card instead.');
    await c.db.update(t.taskReferences).set({ revisionId: rev.id }).where(eq(t.taskReferences.id, ref.id));
    const flag = k.flags.find((x) => x.id === flagId)!;
    const steps = updateSteps(k.steps, flag.oldText, flag.newText);
    // New steps still have to be carried out, so a task waiting for sign-off goes back to the person doing it.
    const redo = k.status === 'awaiting_signoff' && steps.some((s) => !s.done);
    await save(c, t.tasks, k.id, k.version, { steps, ...(redo && { status: 'in_progress' }) });
    if (redo) await audit(c, 'Returned to work', 'Task', k.id, k.title, { status: k.status }, { status: 'in_progress', reason: 'The procedure has new steps.' });
  }
  await c.db.update(t.revisionFlags).set({ state: 'resolved', resolution: v.resolution, reason: v.reason, resolvedById: c.user.id, resolvedAt: new Date() }).where(eq(t.revisionFlags.id, flagId));
  await audit(c, 'Resolved document change', 'Task', k.id, k.title, null, { section: f.section, outcome: v.resolution, reason: v.reason });
  if (v.resolution === 'reopen') {
    await reopen(c, k, v.reason);
    if (k.packStatus === 'qa_review') await setPackStatus(c, k.packId, 'in_progress', 'Returned to work');
  }
  return { taskId: k.id };
});
