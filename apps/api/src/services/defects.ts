import { desc, eq } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import type { z } from 'zod';
import { daysBetween, defectSchema, deferSchema, rectifySchema, type Defect } from '@mp/shared';
import type { DB } from '../db/client.ts';
import * as t from '../db/schema.ts';
import { cachedRead } from '../lib/readCache.ts';
import { audit, diff, forbidden, invalid, nextNumber, one, paginate, rule, save, today, tx, type Ctx, type Query } from '../lib/core.ts';
import { dropFiles, removeStored } from './attachments.ts';
import { insertDeferred } from './due.ts';
import { getAttachments } from './taskData.ts';

export const getDefects = (db: DB) => cachedRead(db, 'defects', () => readDefects(db));
async function readDefects(db: DB): Promise<Defect[]> {
  const author = alias(t.users, 'author'), fixer = alias(t.users, 'fixer'), verifier = alias(t.users, 'verifier');
  const rows = await db.select().from(t.defects).innerJoin(t.aircraft, eq(t.aircraft.id, t.defects.aircraftId)).innerJoin(author, eq(author.id, t.defects.authorId)).leftJoin(fixer, eq(fixer.id, t.defects.rectifiedById)).leftJoin(verifier, eq(verifier.id, t.defects.verifiedById))
    .leftJoin(t.tasks, eq(t.tasks.id, t.defects.taskId)).leftJoin(t.workPacks, eq(t.workPacks.id, t.tasks.packId)).orderBy(desc(t.defects.number));
  const files = await getAttachments(db, 'defect', rows.map((r) => r.defects.id));
  return rows.map((r) => {
    const { verifiedById: _v, createdAt, ...d } = r.defects;
    return { ...d, status: d.status as Defect['status'], registration: r.aircraft.registration, author: r.author.name, rectifiedBy: r.fixer?.name ?? null, verifiedBy: r.verifier?.name ?? null, taskTitle: r.tasks?.title ?? null, packId: r.work_packs?.id ?? null, packNumber: r.work_packs?.number ?? null, createdAt: createdAt.toISOString(), attachments: files.filter((f) => f.ownerId === d.id) };
  });
}
export async function listDefects(c: Ctx, q: Query) {
  const rows = (await getDefects(c.db)).filter((d) => (!q.status || (q.status === 'unresolved' ? d.status === 'open' || d.status === 'rectified' : d.status === q.status)) && (!q.aircraftId || d.aircraftId === q.aircraftId) && (!q.taskId || d.taskId === q.taskId));
  return paginate(rows, q, ['number', 'title', 'registration', 'packNumber']);
}
const load = async (c: Ctx, id: string) => one((await getDefects(c.db)).filter((d) => d.id === id), 'Defect');
async function checkTask(c: Ctx, v: z.output<typeof defectSchema>) {
  if (!v.taskId) return;
  const [k] = await c.db.select().from(t.tasks).innerJoin(t.workPacks, eq(t.workPacks.id, t.tasks.packId)).where(eq(t.tasks.id, v.taskId));
  if (!k || k.work_packs.aircraftId !== v.aircraftId) throw invalid('taskId', 'Choose a task on the same aircraft.');
  if (['closed', 'cancelled'].includes(k.work_packs.status)) throw invalid('taskId', `${k.work_packs.number} is ${k.work_packs.status}.`);
}
export const createDefect = (c: Ctx, v: z.output<typeof defectSchema>) => tx(c, async (c) => {
  await checkTask(c, v);
  const { version: _, ...values } = v;
  const [d] = await c.db.insert(t.defects).values({ ...values, number: await nextNumber(c, t.defects, 'DF'), authorId: c.user.id }).returning();
  await audit(c, 'Raised', 'Defect', d!.id, d!.number, null, values);
  return { id: d!.id, number: d!.number };
});
export const updateDefect = (c: Ctx, id: string, v: z.output<typeof defectSchema>) => tx(c, async (c) => {
  const d = await load(c, id);
  if (d.status === 'verified' || d.status === 'deferred') throw rule(`${d.number} is ${d.status} and can no longer be edited.`);
  // A link made earlier stays valid after its pack is closed or cancelled.
  if (v.taskId !== d.taskId || v.aircraftId !== d.aircraftId) await checkTask(c, v);
  await save(c, t.defects, id, v.version, v);
  await audit(c, 'Updated', 'Defect', id, d.number, ...diff({ ...d }, v));
});
export const deleteDefect = async (c: Ctx, id: string) => removeStored(await tx(c, async (c) => {
  const d = await load(c, id);
  if (d.authorId !== c.user.id) throw forbidden(`Only ${d.author}, who raised ${d.number}, can delete it.`);
  if (d.status !== 'open') throw rule('Only an open defect can be deleted.');
  await c.db.delete(t.defects).where(eq(t.defects.id, id));
  await audit(c, 'Deleted', 'Defect', id, d.number, { title: d.title });
  return dropFiles(c, 'defect', [id]);
}));
export const rectifyDefect = (c: Ctx, id: string, v: z.output<typeof rectifySchema>) => tx(c, async (c) => {
  const d = await load(c, id);
  if (d.status !== 'open') throw rule(`${d.number} is not open.`);
  await save(c, t.defects, id, d.version, { status: 'rectified', rectification: v.rectification, rectifiedById: c.user.id });
  await audit(c, 'Rectified', 'Defect', id, d.number, { status: 'open' }, { status: 'rectified', ...v });
});
export const verifyDefect = (c: Ctx, id: string) => tx(c, async (c) => {
  const d = await load(c, id);
  if (d.status !== 'rectified') throw rule(`${d.number} must be rectified before it can be verified.`);
  if (d.rectifiedById === c.user.id) throw forbidden('You rectified this defect, so someone else must verify it.');
  if (!c.user.authExpiry || c.user.authExpiry < today()) throw forbidden('Your authorisation has expired, so you cannot verify defects.');
  await save(c, t.defects, id, d.version, { status: 'verified', verifiedById: c.user.id });
  await audit(c, 'Verified', 'Defect', id, d.number, { status: 'rectified' }, { status: 'verified' });
});
export const deferDefect = (c: Ctx, id: string, v: z.output<typeof deferSchema>) => tx(c, async (c) => {
  const d = await load(c, id);
  if (d.status !== 'open') throw rule('Only an open defect can be deferred.');
  if (!c.user.authExpiry || c.user.authExpiry < today()) throw forbidden('Your authorisation has expired, so you cannot defer defects.');
  if (v.limitDate <= today()) throw invalid('limitDate', 'Choose a date after today.');
  const task = d.taskId ? (await c.db.select().from(t.tasks).where(eq(t.tasks.id, d.taskId)))[0] : undefined;
  await save(c, t.defects, id, d.version, { status: 'deferred', deferReason: v.reason, deferLimit: v.limitDate, deferRef: v.reference });
  await insertDeferred(c, { ref: d.number, title: `Rectify: ${d.title}`, source: 'deferred_defect', aircraftId: d.aircraftId, ata: d.ata, skill: (task?.skill ?? 'Mechanical') as 'Mechanical', estHours: 2, documentId: null, section: '', intervalFh: null, lastFh: null, intervalFc: null, lastFc: null, intervalDays: daysBetween(today(), v.limitDate), lastDate: today() });
  await audit(c, 'Deferred', 'Defect', id, d.number, { status: 'open' }, { status: 'deferred', ...v });
});
