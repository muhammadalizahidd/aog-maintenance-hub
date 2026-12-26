import { and, desc, eq, gte, ilike, inArray, lt, or, sql, type SQL } from 'drizzle-orm';
import { addDays, DUE_STATUS, PACK_STATUS, type AuditEvent, type DueStatus, type PackStatus, type Report } from '@mp/shared';
import * as t from '../db/schema.ts';
import type { Ctx, Query } from '../lib/core.ts';
import { getDefects } from './defects.ts';
import { dueRows } from './due.ts';
import { listPacks } from './packs.ts';
import { getTasks } from './taskData.ts';

export async function report(c: Ctx): Promise<Report> {
  const due = await dueRows(c.db), packs = (await listPacks(c, { pageSize: '500' })).rows, defects = await getDefects(c.db);
  const tasks = (await getTasks(c.db)).filter((k) => !['closed', 'cancelled'].includes(k.packStatus));
  const count = <K extends string>(keys: object, f: (k: K) => number) => Object.fromEntries(Object.keys(keys).map((k) => [k, f(k as K)])) as Record<K, number>;
  return {
    due: count<DueStatus>(DUE_STATUS, (s) => due.filter((d) => d.status === s).length), unplannedOverdue: due.filter((d) => d.status === 'overdue' && !d.packId).length,
    packs: count<PackStatus>(PACK_STATUS, (s) => packs.filter((p) => p.status === s).length), awaiting: tasks.filter((k) => k.status === 'awaiting_signoff' && ['released', 'in_progress'].includes(k.packStatus)).length,
    openDefects: defects.filter((d) => d.status === 'open' || d.status === 'rectified').length, openFlags: tasks.filter((k) => k.openFlags).length,
    hours: packs.filter((p) => p.status !== 'cancelled').map((p) => ({ id: p.id, number: p.number, registration: p.registration, status: p.status, planned: p.plannedHours, logged: p.loggedHours, done: p.doneCount, total: p.taskCount })),
  };
}
const isDate = (s?: string) => !!s && /^\d{4}-\d{2}-\d{2}$/.test(s);
export async function listAudit(c: Ctx, q: Query) {
  const w: (SQL | undefined)[] = [];
  if (q.type) w.push(eq(t.auditEvents.recordType, q.type));
  if (q.userId) w.push(eq(t.auditEvents.userId, q.userId));
  if (isDate(q.from)) w.push(gte(t.auditEvents.createdAt, new Date(q.from!)));
  if (isDate(q.to)) w.push(lt(t.auditEvents.createdAt, new Date(addDays(q.to!, 1))));
  if (q.packId) {
    const ks = await c.db.select({ id: t.tasks.id }).from(t.tasks).where(eq(t.tasks.packId, q.packId));
    w.push(inArray(t.auditEvents.recordId, [q.packId, ...ks.map((k) => k.id)]));
  }
  if (q.q) { const like = `%${q.q.replace(/[%_\\]/g, '\\$&')}%`; w.push(or(ilike(t.auditEvents.recordLabel, like), ilike(t.auditEvents.action, like), ilike(t.auditEvents.userName, like))); }
  const where = and(...w), size = Math.min(Number(q.pageSize) || 50, 500), page = Math.max(Number(q.page) || 1, 1);
  const rows = await c.db.select().from(t.auditEvents).where(where).orderBy(desc(t.auditEvents.createdAt)).limit(size).offset((page - 1) * size);
  const [n] = await c.db.select({ n: sql<number>`count(*)::int` }).from(t.auditEvents).where(where);
  return { rows: rows.map((r) => ({ ...r, createdAt: r.createdAt.toISOString() })) as unknown as AuditEvent[], total: n!.n };
}
