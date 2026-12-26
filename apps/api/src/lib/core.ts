import { and, eq, like, sql } from 'drizzle-orm';
import { ukToday, type User } from '@mp/shared';
import type { DB } from '../db/client.ts';
import * as t from '../db/schema.ts';
import { clearReadCache } from './readCache.ts';

export class AppError extends Error {
  constructor(public status: number, public code: string, message: string, public extra: Record<string, unknown> = {}) { super(message); }
}
export const notFound = (what: string) => new AppError(404, 'not_found', `${what} was not found. It may have been removed.`);
export const rule = (message: string, extra = {}) => new AppError(409, 'rule', message, extra);
export const forbidden = (message: string) => new AppError(403, 'forbidden', message);
export const invalid = (field: string, message: string) => new AppError(422, 'validation', message, { fields: { [field]: message } });

export interface Ctx { db: DB; user: User }
export const today = () => ukToday();

export function one<T>(rows: T[], what: string): T {
  if (!rows[0]) throw notFound(what);
  return rows[0];
}
export const group = <T>(rows: T[], key: (r: T) => string) => {
  const m = new Map<string, T[]>();
  for (const r of rows) { const k = key(r); const list = m.get(k); if (list) list.push(r); else m.set(k, [r]); }
  return m;
};

export async function audit(c: Ctx, action: string, recordType: string, recordId: string, recordLabel: string, before: unknown = null, after: unknown = null) {
  await c.db.insert(t.auditEvents).values({ userId: c.user.id, userName: c.user.name, role: c.user.role, action, recordType, recordId, recordLabel, before, after });
}
/** Every write runs here, so a change and its audit event are saved together or not at all. */
export const tx = <T>(c: Ctx, fn: (c: Ctx) => Promise<T>) => c.db.transaction((db) => fn({ ...c, db: db as unknown as DB })).finally(() => clearReadCache(c.db));

/** Only the fields that changed, for a readable audit entry. */
export function diff(before: Record<string, unknown>, after: Record<string, unknown>) {
  const b: Record<string, unknown> = {}, a: Record<string, unknown> = {};
  for (const k of Object.keys(after)) if (k !== 'version' && JSON.stringify(before[k]) !== JSON.stringify(after[k])) { b[k] = before[k]; a[k] = after[k]; }
  return [b, a] as const;
}
type Versioned = typeof t.aircraft | typeof t.users | typeof t.dueItems | typeof t.workPacks | typeof t.tasks | typeof t.documents | typeof t.defects | typeof t.handovers;
/** Saves only if nobody else saved first. */
export async function save(c: Ctx, table: Versioned, id: string, expected: number | undefined, values: Record<string, unknown>) {
  const { version: _v, ...set } = values;
  const where = expected == null ? eq(table.id, id) : and(eq(table.id, id), eq(table.version, expected));
  const rows = await c.db.update(table as typeof t.aircraft).set({ ...set, version: sql`${table.version} + 1` } as never).where(where!).returning({ id: table.id });
  if (!rows.length) throw new AppError(409, 'conflict', 'Someone else changed this record while you were editing. Close the form and open it again to see the latest version.');
}

export type Query = Record<string, string | undefined>;
/** Shared search, sort and paging for list endpoints. */
export function paginate<T extends object>(all: T[], q: Query, searchKeys: (keyof T & string)[]) {
  let rows = all;
  const needle = q.q?.trim().toLowerCase();
  if (needle) rows = rows.filter((r) => searchKeys.some((k) => String(r[k] ?? '').toLowerCase().includes(needle)));
  if (q.sort && rows[0] && q.sort in rows[0]) {
    const k = q.sort as keyof T, d = q.dir === 'desc' ? -1 : 1;
    rows = [...rows].sort((a, b) => d * (typeof a[k] === 'number' && typeof b[k] === 'number' ? (a[k] as number) - (b[k] as number) : String(a[k] ?? '').localeCompare(String(b[k] ?? ''), 'en', { numeric: true })));
  }
  const size = Math.min(Math.max(Number(q.pageSize) || 5000, 1), 5000), page = Math.max(Number(q.page) || 1, 1);
  return { rows: rows.slice((page - 1) * size, page * size), total: rows.length };
}
/** The next free number. The audit trail is checked too, so a deleted record's number is never given to another record. */
export async function nextNumber(c: Ctx, table: typeof t.workPacks | typeof t.defects, prefix: string) {
  const last = (col: typeof table.number | typeof t.auditEvents.recordLabel) => sql<number>`coalesce(max(substring(${col} from '^${sql.raw(prefix)}-([0-9]{1,8})$')::int), 0)::int`;
  const [r] = await c.db.select({ n: last(table.number) }).from(table);
  const [a] = await c.db.select({ n: last(t.auditEvents.recordLabel) }).from(t.auditEvents).where(like(t.auditEvents.recordLabel, `${prefix}-%`));
  return `${prefix}-${Math.max(r?.n ?? 0, a?.n ?? 0) + 1}`;
}
export async function getUser(db: DB, id: string) {
  const [u] = await db.select().from(t.users).where(eq(t.users.id, id));
  return u ? publicUser(u) : null;
}
export const publicUser = ({ sort: _s, ...u }: typeof t.users.$inferSelect) => u as User;
