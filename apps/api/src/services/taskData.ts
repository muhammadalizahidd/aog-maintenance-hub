import { and, asc, desc, eq, inArray, sql, type SQL } from 'drizzle-orm';
import type { Attachment, Flag, Gap, Task, TaskRef } from '@mp/shared';
import type { DB } from '../db/client.ts';
import * as t from '../db/schema.ts';
import { group, one } from '../lib/core.ts';
import { cachedRead } from '../lib/readCache.ts';

export async function getAttachments(db: DB, ownerType: string, ids: string[]): Promise<Attachment[]> {
  if (!ids.length) return [];
  const rows = await db.select().from(t.attachments).innerJoin(t.users, eq(t.users.id, t.attachments.uploadedById)).where(and(eq(t.attachments.ownerType, ownerType), inArray(t.attachments.ownerId, ids))).orderBy(asc(t.attachments.createdAt));
  return rows.map(({ attachments: a, users: u }) => ({ id: a.id, ownerType: a.ownerType, ownerId: a.ownerId, name: a.name, mime: a.mime, size: a.size, formType: a.formType, uploadedBy: u.name, createdAt: a.createdAt.toISOString() }));
}

export async function getFlags(db: DB, taskIds: string[]): Promise<Flag[]> {
  if (!taskIds.length) return [];
  const rows = await db.select().from(t.revisionFlags).leftJoin(t.users, eq(t.users.id, t.revisionFlags.resolvedById)).where(inArray(t.revisionFlags.taskId, taskIds)).orderBy(desc(t.revisionFlags.createdAt));
  if (!rows.length) return [];
  const revIds = [...new Set(rows.flatMap((r) => [r.revision_flags.oldRevisionId, r.revision_flags.newRevisionId]))];
  const revs = new Map((await db.select().from(t.documentRevisions).innerJoin(t.documents, eq(t.documents.id, t.documentRevisions.documentId)).where(inArray(t.documentRevisions.id, revIds))).map((r) => [r.document_revisions.id, r]));
  const secs = new Map((await db.select().from(t.documentSections).where(inArray(t.documentSections.revisionId, revIds))).map((s) => [`${s.revisionId}|${s.number}`, s.text]));
  return rows.map(({ revision_flags: f, users: u }) => {
    const o = revs.get(f.oldRevisionId)!, n = revs.get(f.newRevisionId)!;
    return {
      id: f.id, taskId: f.taskId, documentId: n.documents.id, documentNumber: n.documents.number, section: f.section, oldRevision: o.document_revisions.revision, newRevision: n.document_revisions.revision,
      oldText: secs.get(`${f.oldRevisionId}|${f.section}`) ?? '', newText: secs.get(`${f.newRevisionId}|${f.section}`) ?? 'This section was removed.',
      state: f.state as Flag['state'], resolution: f.resolution, reason: f.reason, resolvedBy: u?.name ?? null, resolvedAt: f.resolvedAt?.toISOString() ?? null,
    };
  });
}

type RawTask = Pick<Task, 'id' | 'steps' | 'skill' | 'estHours' | 'requiredForms' | 'signoffType' | 'references' | 'openFlags'>;
export function taskGaps(k: RawTask): Gap[] {
  const g = (field: string, label: string) => ({ taskId: k.id, field, label });
  const out: Gap[] = [];
  if (!k.references.length) out.push(g('references', 'Add a procedure reference'));
  if (!k.steps.length) out.push(g('steps', 'Add at least one step'));
  if (!k.skill) out.push(g('skill', 'Choose the required skill'));
  if (!k.estHours) out.push(g('estHours', 'Enter estimated hours'));
  if (k.requiredForms === null) out.push(g('requiredForms', 'Decide which forms are needed'));
  if (!k.signoffType) out.push(g('signoffType', 'Choose the sign-off type'));
  if (k.openFlags) out.push(g('flag', 'Review the changed procedure'));
  return out;
}
export function missingForms(k: Pick<Task, 'requiredForms' | 'attachments'>) {
  const have = new Set(k.attachments.map((a) => a.formType));
  return (k.requiredForms ?? []).filter((f) => !have.has(f));
}
export function submitBlockers(k: Omit<Task, 'submitBlockers'>) {
  const out: string[] = [];
  const left = k.steps.filter((s) => !s.done).length;
  if (left) out.push(`Complete ${left} remaining step${left > 1 ? 's' : ''}`);
  if (!k.entries.length) out.push('Add a work note');
  if (!k.loggedHours) out.push('Log the hours worked');
  for (const f of missingForms(k)) out.push(`Attach the ${f.toLowerCase()}`);
  if (k.openFlags) out.push('Resolve the document change');
  return out;
}

export const getTasks = (db: DB, where?: SQL) => (where ? readTasks(db, where) : cachedRead(db, 'tasks', () => readTasks(db)));
async function readTasks(db: DB, where?: SQL): Promise<Task[]> {
  const rows = await db.select().from(t.tasks).innerJoin(t.workPacks, eq(t.workPacks.id, t.tasks.packId)).innerJoin(t.aircraft, eq(t.aircraft.id, t.workPacks.aircraftId)).leftJoin(t.users, eq(t.users.id, t.tasks.assigneeId))
    .where(where).orderBy(asc(t.workPacks.number), asc(t.tasks.seq));
  const ids = rows.map((r) => r.tasks.id);
  if (!ids.length) return [];
  const refRows = await db.select({ id: t.taskReferences.id, taskId: t.taskReferences.taskId, section: t.taskReferences.section, revisionId: t.documentRevisions.id, revision: t.documentRevisions.revision, revisionStatus: t.documentRevisions.status,
    documentId: t.documents.id, documentNumber: t.documents.number, documentTitle: t.documents.title, heading: t.documentSections.heading, text: t.documentSections.text })
    .from(t.taskReferences).innerJoin(t.documentRevisions, eq(t.documentRevisions.id, t.taskReferences.revisionId)).innerJoin(t.documents, eq(t.documents.id, t.documentRevisions.documentId))
    .leftJoin(t.documentSections, and(eq(t.documentSections.revisionId, t.documentRevisions.id), eq(t.documentSections.number, t.taskReferences.section))).where(inArray(t.taskReferences.taskId, ids));
  const refs = group(refRows, (r) => r.taskId);
  const flags = group(await getFlags(db, ids), (f) => f.taskId);
  const sigs = group(await db.select().from(t.signatures).innerJoin(t.users, eq(t.users.id, t.signatures.userId)).where(inArray(t.signatures.taskId, ids)).orderBy(asc(t.signatures.createdAt)), (s) => s.signatures.taskId);
  const entries = group(await db.select().from(t.taskEntries).innerJoin(t.users, eq(t.users.id, t.taskEntries.userId)).where(inArray(t.taskEntries.taskId, ids)).orderBy(asc(t.taskEntries.createdAt)), (e) => e.task_entries.taskId);
  const atts = group(await getAttachments(db, 'task', ids), (a) => a.ownerId);
  const defs = new Map((await db.select({ id: t.defects.taskId, n: sql<number>`count(*)::int` }).from(t.defects).where(and(inArray(t.defects.taskId, ids), inArray(t.defects.status, ['open', 'rectified']))).groupBy(t.defects.taskId)).map((d) => [d.id, d.n]));
  return rows.map(({ tasks: k, work_packs: p, aircraft: a, users: u }) => {
    const f = flags.get(k.id) ?? [];
    const e = (entries.get(k.id) ?? []).map((x) => ({ id: x.task_entries.id, userId: x.users.id, name: x.users.name, note: x.task_entries.note, hours: x.task_entries.hours, createdAt: x.task_entries.createdAt.toISOString() }));
    const base = {
      ...k, packNumber: p.number, packStatus: p.status, aircraftId: p.aircraftId, registration: a.registration, assigneeName: u?.name ?? null,
      references: (refs.get(k.id) ?? []).map(({ taskId: _t, ...r }) => ({ ...r, heading: r.heading ?? '', text: r.text ?? '' })) as TaskRef[],
      flags: f, openFlags: f.filter((x) => x.state === 'open').length, entries: e, loggedHours: Math.round(e.reduce((s, x) => s + x.hours, 0) * 10) / 10,
      signatures: (sigs.get(k.id) ?? []).map((s) => ({ id: s.signatures.id, userId: s.users.id, name: s.users.name, basis: s.signatures.basis, attestation: s.signatures.attestation, superseded: s.signatures.superseded, createdAt: s.signatures.createdAt.toISOString() })),
      attachments: atts.get(k.id) ?? [], openDefects: defs.get(k.id) ?? 0,
    } as Omit<Task, 'gaps' | 'submitBlockers'>;
    const full = { ...base, gaps: taskGaps(base) };
    return { ...full, submitBlockers: submitBlockers(full) };
  });
}
export const getTask = async (db: DB, id: string) => one(await getTasks(db, eq(t.tasks.id, id)), 'Task');
