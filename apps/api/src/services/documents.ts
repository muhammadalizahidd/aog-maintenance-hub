import { and, asc, desc, eq, inArray, ne, notInArray } from 'drizzle-orm';
import type { z } from 'zod';
import { documentSchema, newDocumentSchema, revisionSchema, type DocumentDetail, type DocumentSummary, type Revision, type TaskLink } from '@mp/shared';
import type { DB } from '../db/client.ts';
import * as t from '../db/schema.ts';
import { audit, diff, group, invalid, one, paginate, rule, save, tx, type Ctx, type Query } from '../lib/core.ts';
import { dropFiles, removeStored } from './attachments.ts';
import { getAttachments } from './taskData.ts';

const OPEN_PACK = notInArray(t.workPacks.status, ['closed', 'cancelled']);

async function taskLinks(db: DB, documentId?: string) {
  const rows = await db.select({ refId: t.taskReferences.id, revisionId: t.taskReferences.revisionId, section: t.taskReferences.section, documentId: t.documentRevisions.documentId, id: t.tasks.id, title: t.tasks.title, status: t.tasks.status, packId: t.workPacks.id, packNumber: t.workPacks.number, registration: t.aircraft.registration })
    .from(t.taskReferences).innerJoin(t.documentRevisions, eq(t.documentRevisions.id, t.taskReferences.revisionId)).innerJoin(t.tasks, eq(t.tasks.id, t.taskReferences.taskId)).innerJoin(t.workPacks, eq(t.workPacks.id, t.tasks.packId)).innerJoin(t.aircraft, eq(t.aircraft.id, t.workPacks.aircraftId))
    .where(and(OPEN_PACK, ne(t.tasks.status, 'not_required'), documentId ? eq(t.documentRevisions.documentId, documentId) : undefined)).orderBy(asc(t.workPacks.number), asc(t.tasks.seq));
  const flags = await db.select({ taskId: t.revisionFlags.taskId, section: t.revisionFlags.section, documentId: t.documentRevisions.documentId }).from(t.revisionFlags).innerJoin(t.documentRevisions, eq(t.documentRevisions.id, t.revisionFlags.newRevisionId)).where(eq(t.revisionFlags.state, 'open'));
  const open = new Set(flags.map((f) => `${f.taskId}|${f.documentId}|${f.section}`));
  return rows.map((r) => ({ ...r, status: r.status as TaskLink['status'], openFlag: open.has(`${r.id}|${r.documentId}|${r.section}`) }));
}
async function revisions(db: DB, documentIds: string[]) {
  if (!documentIds.length) return [];
  const revs = await db.select().from(t.documentRevisions).where(inArray(t.documentRevisions.documentId, documentIds)).orderBy(desc(t.documentRevisions.createdAt));
  const secs = group(revs.length ? await db.select().from(t.documentSections).where(inArray(t.documentSections.revisionId, revs.map((r) => r.id))).orderBy(asc(t.documentSections.position)) : [], (s) => s.revisionId);
  return revs.map((r) => ({ ...r, sections: secs.get(r.id) ?? [] }));
}
type RevRow = Awaited<ReturnType<typeof revisions>>[number];
function summarise(d: typeof t.documents.$inferSelect, revs: RevRow[], links: Awaited<ReturnType<typeof taskLinks>>): DocumentSummary {
  const cur = revs.find((r) => r.status === 'current'), mine = links.filter((l) => l.documentId === d.id);
  return { ...d, authority: d.authority as DocumentSummary['authority'], revision: cur?.revision ?? null, effectiveDate: cur?.effectiveDate ?? null, openTasks: new Set(mine.map((l) => l.id)).size, openFlags: mine.filter((l) => l.openFlag).length,
    draftRevision: revs.find((r) => r.status === 'draft')?.revision ?? null, sections: (cur?.sections ?? []).map((s) => ({ number: s.number, heading: s.heading })) };
}
export async function listDocuments(c: Ctx, q: Query) {
  const docs = await c.db.select().from(t.documents).orderBy(asc(t.documents.number));
  const revs = await revisions(c.db, docs.map((d) => d.id)), links = await taskLinks(c.db);
  const rows = docs.map((d) => summarise(d, revs.filter((r) => r.documentId === d.id), links)).filter((d) => (!q.authority || d.authority === q.authority) && (q.archived === 'yes' ? d.archived : !d.archived));
  return paginate(rows, q, ['number', 'title', 'type']);
}
const changedSections = (r: RevRow, current?: RevRow) => {
  const kept = new Map(r.sections.map((s) => [s.number, s]));
  return new Set([...r.sections.filter((s) => s.changed).map((s) => s.number), ...(current?.sections ?? []).filter((s) => !kept.has(s.number)).map((s) => s.number)]);
};
export async function getDocument(c: Ctx, id: string): Promise<DocumentDetail> {
  const d = one(await c.db.select().from(t.documents).where(eq(t.documents.id, id)), 'Document');
  const revs = await revisions(c.db, [id]), links = await taskLinks(c.db, id);
  const files = await getAttachments(c.db, 'revision', revs.map((r) => r.id));
  const draft = revs.find((r) => r.status === 'draft'), changed = draft && changedSections(draft, revs.find((r) => r.status === 'current'));
  const strip = (l: (typeof links)[number]): TaskLink => ({ id: l.id, title: l.title, status: l.status, packId: l.packId, packNumber: l.packNumber, registration: l.registration, section: l.section, openFlag: l.openFlag });
  return { ...summarise(d, revs, links), revisions: revs.map((r) => ({ id: r.id, revision: r.revision, effectiveDate: r.effectiveDate, summary: r.summary, status: r.status as Revision['status'], sections: r.sections, attachment: files.filter((f) => f.ownerId === r.id).at(-1) ?? null })),
    tasks: links.map(strip), impact: changed ? links.filter((l) => changed.has(l.section)).map(strip) : [] };
}
type RevInput = z.output<typeof revisionSchema>;
async function writeSections(c: Ctx, revisionId: string, v: RevInput, current?: RevRow) {
  const old = new Map((current?.sections ?? []).map((s) => [s.number, s]));
  await c.db.delete(t.documentSections).where(eq(t.documentSections.revisionId, revisionId));
  await c.db.insert(t.documentSections).values(v.sections.map((s, i) => ({ ...s, revisionId, position: i, changed: !!current && (old.get(s.number)?.text !== s.text || old.get(s.number)?.heading !== s.heading) })));
}
export const createDocument = (c: Ctx, v: z.output<typeof newDocumentSchema>) => tx(c, async (c) => {
  const [d] = await c.db.insert(t.documents).values({ number: v.number, title: v.title, type: v.type, authority: v.authority }).returning();
  const [r] = await c.db.insert(t.documentRevisions).values({ documentId: d!.id, revision: v.revision, effectiveDate: v.effectiveDate, summary: v.summary, status: 'current' }).returning();
  await writeSections(c, r!.id, v);
  await audit(c, 'Created', 'Document', d!.id, d!.number, null, { title: v.title, revision: v.revision });
  return { id: d!.id, revisionId: r!.id };
});
const row = async (c: Ctx, id: string) => one(await c.db.select().from(t.documents).where(eq(t.documents.id, id)), 'Document');
export const updateDocument = (c: Ctx, id: string, v: z.output<typeof documentSchema>) => tx(c, async (c) => {
  const old = await row(c, id);
  if (v.authority === 'planning' && old.authority === 'approved' && (await taskLinks(c.db, id)).length) throw rule('Open tasks rely on this document, so it must stay an approved reference.');
  await save(c, t.documents, id, v.version, v);
  await audit(c, 'Updated', 'Document', id, v.number, ...diff(old, v));
});
export const archiveDocument = (c: Ctx, id: string, archived: boolean) => tx(c, async (c) => {
  const old = await row(c, id);
  if (archived && (await taskLinks(c.db, id)).length) throw rule(`Open tasks still use ${old.number}. Finish them or change their reference first.`);
  await save(c, t.documents, id, undefined, { archived });
  await audit(c, archived ? 'Archived' : 'Restored', 'Document', id, old.number);
});
export const deleteDocument = async (c: Ctx, id: string) => removeStored(await tx(c, async (c) => {
  const old = await row(c, id);
  const used = await c.db.select({ id: t.taskReferences.id }).from(t.taskReferences).innerJoin(t.documentRevisions, eq(t.documentRevisions.id, t.taskReferences.revisionId)).where(eq(t.documentRevisions.documentId, id)).limit(1);
  const due = await c.db.select({ id: t.dueItems.id }).from(t.dueItems).where(eq(t.dueItems.documentId, id)).limit(1);
  if (used.length || due.length) throw rule(`${old.number} is used by maintenance records. Archive it instead.`);
  const files = await dropFiles(c, 'revision', (await revisions(c.db, [id])).map((r) => r.id));
  await c.db.delete(t.documents).where(eq(t.documents.id, id));
  await audit(c, 'Deleted', 'Document', id, old.number, old);
  return files;
}));
async function draftRow(c: Ctx, revisionId: string) {
  const r = one(await c.db.select().from(t.documentRevisions).innerJoin(t.documents, eq(t.documents.id, t.documentRevisions.documentId)).where(eq(t.documentRevisions.id, revisionId)), 'Revision');
  if (r.document_revisions.status !== 'draft') throw rule('Only a draft revision can be changed.');
  return { rev: r.document_revisions, doc: r.documents };
}
export const createRevision = (c: Ctx, documentId: string, v: RevInput) => tx(c, async (c) => {
  const d = await row(c, documentId), revs = await revisions(c.db, [documentId]);
  if (d.archived) throw rule('Restore this document before adding a revision.');
  if (revs.some((r) => r.status === 'draft')) throw rule('This document already has a draft revision. Publish or delete it first.');
  if (revs.some((r) => r.revision === v.revision)) throw invalid('revision', `Revision ${v.revision} already exists.`);
  const [r] = await c.db.insert(t.documentRevisions).values({ documentId, revision: v.revision, effectiveDate: v.effectiveDate, summary: v.summary, status: 'draft' }).returning();
  await writeSections(c, r!.id, v, revs.find((x) => x.status === 'current'));
  await audit(c, 'Created revision', 'Document', documentId, d.number, null, { revision: v.revision, summary: v.summary });
  return { id: r!.id, documentId };
});
export const updateRevision = (c: Ctx, id: string, v: RevInput) => tx(c, async (c) => {
  const { rev, doc } = await draftRow(c, id);
  if ((await revisions(c.db, [doc.id])).some((r) => r.id !== id && r.revision === v.revision)) throw invalid('revision', `Revision ${v.revision} already exists.`);
  await c.db.update(t.documentRevisions).set({ revision: v.revision, effectiveDate: v.effectiveDate, summary: v.summary }).where(eq(t.documentRevisions.id, id));
  await writeSections(c, id, v, (await revisions(c.db, [doc.id])).find((x) => x.status === 'current'));
  await audit(c, 'Updated revision', 'Document', doc.id, doc.number, { revision: rev.revision, summary: rev.summary }, { revision: v.revision, summary: v.summary });
  return { id, documentId: doc.id };
});
export const deleteRevision = async (c: Ctx, id: string) => removeStored(await tx(c, async (c) => {
  const { rev, doc } = await draftRow(c, id);
  await c.db.delete(t.documentRevisions).where(eq(t.documentRevisions.id, id));
  await audit(c, 'Deleted revision', 'Document', doc.id, doc.number, { revision: rev.revision });
  return dropFiles(c, 'revision', [id]);
}));
/** Supersedes the old revision, flags every open task that used a changed section, and moves the rest forward. */
export const publishRevision = (c: Ctx, id: string) => tx(c, async (c) => {
  const { rev, doc } = await draftRow(c, id);
  const revs = await revisions(c.db, [doc.id]), current = revs.find((r) => r.status === 'current'), draft = revs.find((r) => r.id === id)!;
  const changed = changedSections(draft, current), links = await taskLinks(c.db, doc.id);
  if (current) await c.db.update(t.documentRevisions).set({ status: 'superseded' }).where(eq(t.documentRevisions.id, current.id));
  await c.db.update(t.documentRevisions).set({ status: 'current' }).where(eq(t.documentRevisions.id, id));
  let flagged = 0, moved = 0;
  for (const l of links) {
    if (l.openFlag) {
      await c.db.update(t.revisionFlags).set({ newRevisionId: id }).where(and(eq(t.revisionFlags.taskId, l.id), eq(t.revisionFlags.section, l.section), eq(t.revisionFlags.newRevisionId, current!.id), eq(t.revisionFlags.state, 'open')));
      flagged++;
    } else if (changed.has(l.section)) {
      await c.db.insert(t.revisionFlags).values({ taskId: l.id, oldRevisionId: l.revisionId, newRevisionId: id, section: l.section });
      await audit(c, 'Flagged for review', 'Task', l.id, l.title, null, { document: doc.number, revision: rev.revision, section: l.section });
      flagged++;
    } else if (l.status !== 'signed' && l.status !== 'awaiting_signoff' && l.revisionId === current?.id) {
      await c.db.update(t.taskReferences).set({ revisionId: id }).where(eq(t.taskReferences.id, l.refId));
      moved++;
    }
  }
  await audit(c, 'Published revision', 'Document', doc.id, doc.number, { revision: current?.revision }, { revision: rev.revision, tasksFlagged: flagged, tasksMovedForward: moved });
  return { documentId: doc.id, revision: rev.revision, flagged };
});
