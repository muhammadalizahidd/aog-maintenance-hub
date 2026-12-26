import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { and, eq, inArray, ne } from 'drizzle-orm';
import { can, FORMS } from '@mp/shared';
import * as t from '../db/schema.ts';
import { AppError, audit, forbidden, one, rule, tx, type Ctx } from '../lib/core.ts';
import { storage } from '../lib/storage.ts';
import { getTask } from './taskData.ts';

/** Removes the file records of something being deleted, inside its transaction. Pass the result to removeStored once that has been saved. */
export async function dropFiles(c: Ctx, ownerType: 'task' | 'defect' | 'revision', ownerIds: string[], keepId?: string) {
  if (!ownerIds.length) return [];
  const rows = await c.db.delete(t.attachments).where(and(eq(t.attachments.ownerType, ownerType), inArray(t.attachments.ownerId, ownerIds), keepId ? ne(t.attachments.id, keepId) : undefined)).returning({ key: t.attachments.storageKey });
  return rows.map((r) => r.key);
}
/** The records are already gone by now, so a file that cannot be deleted is noted rather than reported as a failed change. */
export const removeStored = async (keys: string[]) => { await Promise.all(keys.map((k) => storage.remove(k).catch((e) => console.error(`File ${k} was left in storage:`, e.message)))); };
const KINDS: { mime: string; ext: string; test: (b: Buffer) => boolean }[] = [
  { mime: 'application/pdf', ext: 'pdf', test: (b) => b.subarray(0, 5).toString() === '%PDF-' },
  { mime: 'image/png', ext: 'png', test: (b) => b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) },
  { mime: 'image/jpeg', ext: 'jpg', test: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
];
async function checkOwner(c: Ctx, type: string, id: string) {
  if (type === 'task') {
    const k = await getTask(c.db, id);
    if (k.assigneeId !== c.user.id) throw forbidden('Only the assigned person can change the evidence.');
    if (k.status !== 'in_progress' || !['released', 'in_progress'].includes(k.packStatus)) throw rule('Evidence can only change while the task is in progress.');
    return k.title;
  }
  if (type === 'defect') {
    const d = one(await c.db.select().from(t.defects).where(eq(t.defects.id, id)), 'Defect');
    if (!can(c.user.role, 'defect.raise')) throw forbidden('You cannot change this defect.');
    if (d.status === 'verified' || d.status === 'deferred') throw rule(`${d.number} is ${d.status} and locked.`);
    return d.number;
  }
  if (type === 'revision') {
    if (!can(c.user.role, 'documents.manage')) throw forbidden('Only a planner can add document files.');
    const r = one(await c.db.select().from(t.documentRevisions).where(eq(t.documentRevisions.id, id)), 'Revision');
    if (r.status === 'superseded') throw rule('A superseded revision is locked.');
    return `Revision ${r.revision}`;
  }
  throw rule('Files cannot be attached to that record.');
}
export async function addAttachment(c: Ctx, meta: { ownerType: string; ownerId: string; formType: string | null }, name: string, data: Buffer) {
  const kind = KINDS.find((k) => k.test(data));
  if (!kind) throw new AppError(415, 'file_type', 'Use a PDF, PNG or JPG file.');
  if (meta.formType && !(FORMS as readonly string[]).includes(meta.formType)) throw rule('Unknown form type.');
  const key = `${randomUUID()}.${kind.ext}`;
  await storage.put(key, data, kind.mime);
  try {
    const { id, old } = await tx(c, async (c) => {
      const label = await checkOwner(c, meta.ownerType, meta.ownerId);
      const [a] = await c.db.insert(t.attachments).values({ ...meta, name: path.basename(name).slice(0, 120), mime: kind.mime, size: data.length, storageKey: key, uploadedById: c.user.id }).returning();
      await audit(c, 'Attached file', meta.ownerType === 'task' ? 'Task' : meta.ownerType === 'defect' ? 'Defect' : 'Document', meta.ownerId, label, null, { file: a!.name, form: meta.formType });
      // A revision has one file, so a new one takes the place of the old one.
      return { id: a!.id, old: meta.ownerType === 'revision' ? await dropFiles(c, 'revision', [meta.ownerId], a!.id) : [] };
    });
    await removeStored(old);
    return { id };
  } catch (e) { await removeStored([key]); throw e; }
}
export async function readAttachment(c: Ctx, id: string) {
  const a = one(await c.db.select().from(t.attachments).where(eq(t.attachments.id, id)), 'File');
  try { return { ...a, data: await storage.get(a.storageKey) }; } catch { throw new AppError(404, 'not_found', 'The stored file is missing.'); }
}
export async function deleteAttachment(c: Ctx, id: string) {
  const a = await tx(c, async (c) => {
    const a = one(await c.db.select().from(t.attachments).where(eq(t.attachments.id, id)), 'File');
    const label = await checkOwner(c, a.ownerType, a.ownerId);
    await c.db.delete(t.attachments).where(eq(t.attachments.id, id));
    await audit(c, 'Removed file', a.ownerType === 'task' ? 'Task' : a.ownerType === 'defect' ? 'Defect' : 'Document', a.ownerId, label, { file: a.name });
    return a;
  });
  await removeStored([a.storageKey]);
}
