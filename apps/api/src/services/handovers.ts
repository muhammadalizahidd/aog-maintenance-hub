import { desc, eq } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import type { z } from 'zod';
import { can, handoverSchema, type Handover } from '@mp/shared';
import * as t from '../db/schema.ts';
import { audit, diff, forbidden, getUser, invalid, one, paginate, rule, save, tx, type Ctx, type Query } from '../lib/core.ts';

async function all(c: Ctx): Promise<Handover[]> {
  const a = alias(t.users, 'a'), r = alias(t.users, 'r');
  const rows = await c.db.select().from(t.handovers).innerJoin(a, eq(a.id, t.handovers.authorId)).innerJoin(r, eq(r.id, t.handovers.recipientId)).orderBy(desc(t.handovers.date), desc(t.handovers.createdAt));
  return rows.map((x) => ({ ...x.handovers, status: x.handovers.status as Handover['status'], shift: x.handovers.shift as Handover['shift'], author: x.a.name, recipient: x.r.name, acknowledgedAt: x.handovers.acknowledgedAt?.toISOString() ?? null, createdAt: x.handovers.createdAt.toISOString() }));
}
export const listHandovers = async (c: Ctx, q: Query) => paginate((await all(c)).filter((h) => !q.status || h.status === q.status), q, ['author', 'recipient', 'date', 'openWork']);
const load = async (c: Ctx, id: string) => one((await all(c)).filter((h) => h.id === id), 'Handover');
async function checkRecipient(c: Ctx, id: string) {
  if (id === c.user.id) throw invalid('recipientId', 'Choose someone other than yourself.');
  const u = await getUser(c.db, id);
  if (!u?.active || !can(u.role, 'handover.write')) throw invalid('recipientId', 'Choose an active planner, technician or certifying engineer.');
}
const label = (h: { date: string; shift: string }) => `${h.date} ${h.shift} shift`;
type Input = z.output<typeof handoverSchema>;
export async function insertHandover(c: Ctx, v: Input) {
  await checkRecipient(c, v.recipientId);
  const { version: _, ...values } = v;
  const [h] = await c.db.insert(t.handovers).values({ ...values, authorId: c.user.id }).returning();
  await audit(c, 'Created', 'Handover', h!.id, label(v), null, values);
  return { id: h!.id };
}
export const createHandover = (c: Ctx, v: Input) => tx(c, (c) => insertHandover(c, v));
async function own(c: Ctx, id: string) {
  const h = await load(c, id);
  if (h.status !== 'draft') throw rule('This handover has been issued and is locked.');
  if (h.authorId !== c.user.id) throw forbidden(`Only ${h.author} can change this draft.`);
  return h;
}
export const updateHandover = (c: Ctx, id: string, v: Input) => tx(c, async (c) => {
  const h = await own(c, id); await checkRecipient(c, v.recipientId);
  await save(c, t.handovers, id, v.version, v);
  await audit(c, 'Updated', 'Handover', id, label(v), ...diff({ ...h }, v));
});
export const deleteHandover = (c: Ctx, id: string) => tx(c, async (c) => {
  const h = await own(c, id);
  await c.db.delete(t.handovers).where(eq(t.handovers.id, id));
  await audit(c, 'Deleted', 'Handover', id, label(h));
});
export const issueHandover = (c: Ctx, id: string) => tx(c, async (c) => {
  const h = await own(c, id);
  await save(c, t.handovers, id, h.version, { status: 'issued' });
  await audit(c, 'Issued', 'Handover', id, label(h), { status: 'draft' }, { status: 'issued', to: h.recipient });
});
export const acknowledgeHandover = (c: Ctx, id: string) => tx(c, async (c) => {
  const h = await load(c, id);
  if (h.status !== 'issued') throw rule('Only an issued handover can be acknowledged.');
  if (h.recipientId !== c.user.id) throw forbidden(`Only ${h.recipient} can acknowledge this handover.`);
  await save(c, t.handovers, id, h.version, { status: 'acknowledged', acknowledgedAt: new Date() });
  await audit(c, 'Acknowledged', 'Handover', id, label(h), { status: 'issued' }, { status: 'acknowledged' });
});
