import { and, eq, isNotNull, ne, notInArray } from 'drizzle-orm';
import type { z } from 'zod';
import { computeDue, dueItemSchema, type DueItem, type PackStatus } from '@mp/shared';
import type { DB } from '../db/client.ts';
import * as t from '../db/schema.ts';
import { cachedRead } from '../lib/readCache.ts';
import { audit, diff, invalid, one, paginate, rule, save, today, tx, type Ctx, type Query } from '../lib/core.ts';

export const dueRows = (db: DB) => cachedRead(db, `due|${today()}`, () => readDue(db));
async function readDue(db: DB): Promise<DueItem[]> {
  const rows = await db.select().from(t.dueItems).innerJoin(t.aircraft, eq(t.aircraft.id, t.dueItems.aircraftId)).where(eq(t.dueItems.completed, false));
  const links = await db.select({ due: t.tasks.dueItemId, taskId: t.tasks.id, id: t.workPacks.id, number: t.workPacks.number, status: t.workPacks.status }).from(t.tasks)
    .innerJoin(t.workPacks, eq(t.workPacks.id, t.tasks.packId))
    .where(and(isNotNull(t.tasks.dueItemId), ne(t.tasks.status, 'not_required'), notInArray(t.workPacks.status, ['closed', 'cancelled'])));
  const byDue = new Map(links.map((l) => [l.due, l]));
  return rows.map(({ due_items: d, aircraft: a }) => {
    const l = byDue.get(d.id);
    const { recurring: _r, completed: _c, ...item } = d;
    return { ...item, registration: a.registration, ...computeDue(d, a, today()), packId: l?.id ?? null, packNumber: l?.number ?? null, packStatus: (l?.status as PackStatus) ?? null, taskId: l?.taskId ?? null };
  }).sort((a, b) => a.daysLeft - b.daysLeft);
}
export async function listDue(c: Ctx, q: Query) {
  const all = await dueRows(c.db);
  const rows = all.filter((d) => (!q.status || d.status === q.status) && (!q.aircraftId || d.aircraftId === q.aircraftId) && (!q.source || d.source === q.source)
    && (!q.planned || (q.planned === 'yes') === !!d.packId));
  return paginate(rows, q, ['ref', 'title', 'registration', 'ata', 'packNumber']);
}
type Input = z.output<typeof dueItemSchema>;
async function checkSection(c: Ctx, v: Input) {
  if (!v.documentId) return;
  const s = await c.db.select().from(t.documentSections).innerJoin(t.documentRevisions, eq(t.documentRevisions.id, t.documentSections.revisionId))
    .where(and(eq(t.documentRevisions.documentId, v.documentId), eq(t.documentRevisions.status, 'current'), eq(t.documentSections.number, v.section)));
  if (!s.length) throw rule(`Section ${v.section} is not in the current revision of that document.`);
}
/** A reference identifies one item on one aircraft. */
const sameRef = async (c: Ctx, aircraftId: string, ref: string) => (await dueRows(c.db)).some((d) => d.aircraftId === aircraftId && d.ref === ref);
const taken = (ref: string) => `${ref} is already on the due list for this aircraft`;
async function insert(c: Ctx, v: Input, recurring = true) {
  const { version: _, ...values } = v;
  const [d] = await c.db.insert(t.dueItems).values({ ...values, recurring }).returning();
  await audit(c, 'Created', 'Due item', d!.id, d!.ref, null, values);
  return d!;
}
export const createDue = (c: Ctx, v: Input) => tx(c, async (c) => { await checkSection(c, v); if (await sameRef(c, v.aircraftId, v.ref)) throw invalid('ref', `${taken(v.ref)}.`); return insert(c, v); });
export const insertDeferred = (c: Ctx, v: Input) => insert(c, v, false);
export const updateDue = (c: Ctx, id: string, v: Input) => tx(c, async (c) => {
  const old = one(await c.db.select().from(t.dueItems).where(eq(t.dueItems.id, id)), 'Due item');
  await checkSection(c, v);
  const linked = (await dueRows(c.db)).find((d) => d.id === id);
  if (linked?.packId && v.aircraftId !== old.aircraftId) throw rule(`The aircraft cannot change while this item is in ${linked.packNumber}.`);
  if ((v.ref !== old.ref || v.aircraftId !== old.aircraftId) && (await sameRef(c, v.aircraftId, v.ref))) throw invalid('ref', `${taken(v.ref)}.`);
  await save(c, t.dueItems, id, v.version, v);
  await audit(c, 'Updated', 'Due item', id, v.ref, ...diff(old, v));
});
export const duplicateDue = (c: Ctx, id: string) => tx(c, async (c) => {
  const old = one(await c.db.select().from(t.dueItems).where(eq(t.dueItems.id, id)), 'Due item');
  const { id: _i, version: _v, ...values } = old;
  let ref = `${old.ref}-COPY`;
  for (let i = 2; await sameRef(c, old.aircraftId, ref); i++) ref = `${old.ref}-COPY${i}`;
  const [d] = await c.db.insert(t.dueItems).values({ ...values, ref }).returning();
  await audit(c, 'Created', 'Due item', d!.id, d!.ref, null, { copiedFrom: old.ref });
  return d!;
});
export const deleteDue = (c: Ctx, id: string) => tx(c, async (c) => {
  const old = one(await c.db.select().from(t.dueItems).where(eq(t.dueItems.id, id)), 'Due item');
  const used = await c.db.select({ number: t.workPacks.number, status: t.workPacks.status }).from(t.tasks).innerJoin(t.workPacks, eq(t.workPacks.id, t.tasks.packId)).where(eq(t.tasks.dueItemId, id));
  const released = used.find((u) => u.status !== 'draft');
  if (released) throw rule(`${old.ref} is part of ${released.number}, so its history must be kept.`);
  await c.db.update(t.tasks).set({ dueItemId: null }).where(eq(t.tasks.dueItemId, id));
  await c.db.delete(t.dueItems).where(eq(t.dueItems.id, id));
  await audit(c, 'Deleted', 'Due item', id, old.ref, old);
});

/** Checks every row. Nothing is saved unless commit is true and all rows are valid. */
export async function importDue(c: Ctx, rows: Record<string, unknown>[], commit: boolean) {
  if (!Array.isArray(rows) || !rows.length) throw rule('The file has no rows to import.');
  if (rows.length > 500) throw rule('Import up to 500 rows at a time.');
  const planes = new Map((await c.db.select().from(t.aircraft)).map((a) => [a.registration, a.id]));
  const listed = new Set((await dueRows(c.db)).map((d) => `${d.aircraftId}|${d.ref}`));
  const results = rows.map((r) => {
    const reg = String(r.registration ?? '').trim().toUpperCase();
    const p = dueItemSchema.safeParse({ ...r, aircraftId: planes.get(reg), documentId: null, section: '' });
    const errors = p.success ? [] : [...new Set(p.error.issues.map((i) => (i.path[0] === 'aircraftId' ? `Aircraft ${reg || '(blank)'} does not exist` : `${String(i.path[0])}: ${i.message}`)))];
    if (p.success) { const key = `${p.data.aircraftId}|${p.data.ref}`; if (listed.has(key)) errors.push(taken(p.data.ref)); listed.add(key); }
    return { ref: String(r.ref ?? ''), title: String(r.title ?? ''), registration: reg, errors, value: p.success && !errors.length ? p.data : null };
  });
  const ok = results.every((r) => r.value);
  if (commit && !ok) throw rule('Fix the rows marked with errors before importing.');
  if (commit) await tx(c, async (c) => { for (const r of results) await insert(c, r.value!); });
  return { rows: results.map(({ value: _v, ...r }) => r), ok, imported: commit ? results.length : 0 };
}
