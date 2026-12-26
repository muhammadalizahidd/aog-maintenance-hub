import { asc, eq, inArray, notInArray, and } from 'drizzle-orm';
import type { z } from 'zod';
import { aircraftSchema, personSchema, templateSchema, type Aircraft, type Person } from '@mp/shared';
import * as t from '../db/schema.ts';
import { audit, diff, one, paginate, publicUser, rule, save, today, tx, type Ctx, type Query } from '../lib/core.ts';
import { dueRows } from './due.ts';

export async function listAircraft(c: Ctx, q: Query) {
  const rows = await c.db.select().from(t.aircraft).orderBy(asc(t.aircraft.registration));
  const packs = await c.db.select().from(t.workPacks).where(notInArray(t.workPacks.status, ['closed', 'cancelled']));
  const due = await dueRows(c.db);
  const out: Aircraft[] = rows.map((a) => ({ ...a, openPacks: packs.filter((p) => p.aircraftId === a.id).length, overdue: due.filter((d) => d.aircraftId === a.id && d.status === 'overdue').length }));
  return paginate(out, q, ['registration', 'type', 'serial', 'base']);
}
export const createAircraft = (c: Ctx, v: z.output<typeof aircraftSchema>) => tx(c, async (c) => {
  const { version: _, ...values } = v;
  const [a] = await c.db.insert(t.aircraft).values(values).returning();
  await audit(c, 'Created', 'Aircraft', a!.id, a!.registration, null, values);
  return a!;
});
export const updateAircraft = (c: Ctx, id: string, v: z.output<typeof aircraftSchema>) => tx(c, async (c) => {
  const old = one(await c.db.select().from(t.aircraft).where(eq(t.aircraft.id, id)), 'Aircraft');
  await save(c, t.aircraft, id, v.version, v);
  await audit(c, 'Updated', 'Aircraft', id, v.registration, ...diff(old, v));
});
export const deleteAircraft = (c: Ctx, id: string) => tx(c, async (c) => {
  const old = one(await c.db.select().from(t.aircraft).where(eq(t.aircraft.id, id)), 'Aircraft');
  await c.db.delete(t.aircraft).where(eq(t.aircraft.id, id));
  await audit(c, 'Deleted', 'Aircraft', id, old.registration, old);
});

export async function listPeople(c: Ctx, q: Query) {
  const rows = await c.db.select().from(t.users).orderBy(asc(t.users.sort), asc(t.users.name));
  const open = await c.db.select({ who: t.tasks.assigneeId, h: t.tasks.estHours }).from(t.tasks).innerJoin(t.workPacks, eq(t.workPacks.id, t.tasks.packId))
    .where(and(inArray(t.tasks.status, ['not_started', 'in_progress', 'blocked']), notInArray(t.workPacks.status, ['closed', 'cancelled'])));
  const out: Person[] = rows.map((u) => {
    const mine = open.filter((o) => o.who === u.id);
    return { ...publicUser(u), assignedHours: Math.round(mine.reduce((s, o) => s + (o.h ?? 0), 0) * 10) / 10, openTasks: mine.length, authExpired: !!u.authExpiry && u.authExpiry < today() };
  });
  return paginate(q.role ? out.filter((p) => p.role === q.role) : out, q, ['name', 'role', 'authNo']);
}
export const createPerson = (c: Ctx, v: z.output<typeof personSchema>) => tx(c, async (c) => {
  const { version: _, ...values } = v;
  const [u] = await c.db.insert(t.users).values(values).returning();
  await audit(c, 'Created', 'Person', u!.id, u!.name, null, values);
  return publicUser(u!);
});
export const updatePerson = (c: Ctx, id: string, v: z.output<typeof personSchema>) => tx(c, async (c) => {
  const old = one(await c.db.select().from(t.users).where(eq(t.users.id, id)), 'Person');
  if (id === c.user.id && (v.role !== old.role || !v.active)) throw rule('You cannot change your own role or deactivate yourself.');
  await save(c, t.users, id, v.version, v);
  await audit(c, 'Updated', 'Person', id, v.name, ...diff(old, v));
});
export const deletePerson = (c: Ctx, id: string) => tx(c, async (c) => {
  if (id === c.user.id) throw rule('You cannot delete the account you are using.');
  const old = one(await c.db.select().from(t.users).where(eq(t.users.id, id)), 'Person');
  await c.db.delete(t.users).where(eq(t.users.id, id));
  await audit(c, 'Deleted', 'Person', id, old.name, publicUser(old));
});

export const listTemplates = async (c: Ctx, q: Query) => paginate(await c.db.select().from(t.taskTemplates).orderBy(asc(t.taskTemplates.title)), q, ['title', 'ata', 'skill']);
export const createTemplate = (c: Ctx, v: z.output<typeof templateSchema>) => tx(c, async (c) => {
  const [r] = await c.db.insert(t.taskTemplates).values(v).returning();
  await audit(c, 'Created', 'Template', r!.id, v.title, null, v);
  return r!;
});
export const updateTemplate = (c: Ctx, id: string, v: z.output<typeof templateSchema>) => tx(c, async (c) => {
  const old = one(await c.db.select().from(t.taskTemplates).where(eq(t.taskTemplates.id, id)), 'Template');
  await c.db.update(t.taskTemplates).set(v).where(eq(t.taskTemplates.id, id));
  await audit(c, 'Updated', 'Template', id, v.title, ...diff(old, v));
});
export const deleteTemplate = (c: Ctx, id: string) => tx(c, async (c) => {
  const old = one(await c.db.delete(t.taskTemplates).where(eq(t.taskTemplates.id, id)).returning(), 'Template');
  await audit(c, 'Deleted', 'Template', id, old.title, old);
});
