import { desc, gte, sql } from 'drizzle-orm';
import { addDays, DEFECT_STATUS, DUE_STATUS, HANDOVER_STATUS, PACK_STATUS, TASK_STATUS, type AuditEvent, type DefectStatus, type DueStatus, type HandoverStatus, type Overview, type PackStatus, type TaskStatus } from '@mp/shared';
import * as t from '../db/schema.ts';
import { today, type Ctx } from '../lib/core.ts';
import { getDefects } from './defects.ts';
import { trackFigures, type Figures } from './history.ts';
import { listDocuments } from './documents.ts';
import { dueRows } from './due.ts';
import { listPacks } from './packs.ts';
import { listAircraft, listPeople } from './reference.ts';
import { getTasks } from './taskData.ts';

const ALL = { pageSize: '500' }, WEEKS = 8;
const count = <K extends string>(keys: object, rows: { status: string }[]) => Object.fromEntries(Object.keys(keys).map((k) => [k, rows.filter((r) => r.status === k).length])) as Record<K, number>;
const r1 = (n: number) => Math.round(n * 10) / 10;

/** Everything on the dashboard, and the numbers on every screen's cards. One source, so they always agree. */
export async function overview(c: Ctx): Promise<Overview> {
  const now = today(), weekAgo = new Date(Date.now() - 7 * 864e5);
  const [due, packs, defects, docs, planes, people] = [await dueRows(c.db), (await listPacks(c, ALL)).rows, await getDefects(c.db), (await listDocuments(c, ALL)).rows, (await listAircraft(c, ALL)).rows, (await listPeople(c, ALL)).rows];
  const tasks = (await getTasks(c.db)).filter((k) => k.packStatus === 'released' || k.packStatus === 'in_progress');
  const notes = await c.db.select({ status: t.handovers.status }).from(t.handovers);
  const recent = await c.db.select().from(t.auditEvents).orderBy(desc(t.auditEvents.createdAt)).limit(8);
  const [week] = await c.db.select({ n: sql<number>`count(*)::int` }).from(t.auditEvents).where(gte(t.auditEvents.createdAt, weekAgo));
  const day = sql<string>`to_char(${t.auditEvents.createdAt} at time zone 'Europe/London', 'YYYY-MM-DD')`;
  const byDay = new Map((await c.db.select({ day, n: sql<number>`count(*)::int` }).from(t.auditEvents).where(gte(t.auditEvents.createdAt, weekAgo)).groupBy(sql`1`)).map((r) => [r.day, r.n]));
  const live = packs.filter((p) => !['closed', 'cancelled'].includes(p.status)), kept = packs.filter((p) => p.status !== 'cancelled' && p.status !== 'draft');
  const unresolved = defects.filter((d) => d.status === 'open' || d.status === 'rectified'), workers = people.filter((p) => p.active && (p.role === 'technician' || p.role === 'certifying_engineer'));
  const current = docs.filter((d) => !d.archived), sum = <T>(rows: T[], f: (r: T) => number) => r1(rows.reduce((n, r) => n + f(r), 0));
  const o: Omit<Overview, 'history'> = {
    today: now,
    due: { ...count<DueStatus>(DUE_STATUS, due), unplanned: due.filter((d) => !d.packId).length, unplannedOverdue: due.filter((d) => d.status === 'overdue' && !d.packId).length, total: due.length },
    forecast: Array.from({ length: WEEKS }, (_, i) => { const from = i ? addDays(now, i * 7 + 1) : now, to = addDays(now, i * 7 + 7), hit = due.filter((d) => d.status !== 'overdue' && d.projectedDate >= from && d.projectedDate <= to); return { from, to, count: hit.length, planned: hit.filter((d) => d.packId).length }; }),
    packs: count<PackStatus>(PACK_STATUS, packs), openPacks: live.length, draftGaps: sum(live.filter((p) => p.status === 'draft'), (p) => p.issues), latePacks: live.filter((p) => p.plannedEnd < now).length,
    livePacks: live.map((p) => ({ id: p.id, number: p.number, title: p.title, registration: p.registration, status: p.status, done: p.doneCount, total: p.taskCount, plannedEnd: p.plannedEnd, issues: p.issues })),
    tasks: count<TaskStatus>(TASK_STATUS, tasks), unassigned: tasks.filter((k) => !k.assigneeId && !['awaiting_signoff', 'signed', 'not_required'].includes(k.status)).length, flagged: tasks.filter((k) => k.openFlags).length,
    toSign: tasks.filter((k) => k.status === 'awaiting_signoff').map((k) => ({ id: k.id, packId: k.packId, title: k.title, packNumber: k.packNumber, registration: k.registration, by: k.assigneeName })),
    defects: count<DefectStatus>(DEFECT_STATUS, defects), unresolved: unresolved.length, majorOpen: unresolved.filter((d) => d.severity !== 'minor').length,
    openDefects: unresolved.map((d) => ({ id: d.id, number: d.number, title: d.title, registration: d.registration, severity: d.severity, status: d.status })),
    documents: { approved: current.filter((d) => d.authority === 'approved').length, planning: current.filter((d) => d.authority === 'planning').length, drafts: current.filter((d) => d.draftRevision).length },
    handovers: count<HandoverStatus>(HANDOVER_STATUS, notes),
    fleet: planes.map((a) => { const mine = due.filter((d) => d.aircraftId === a.id), next = mine[0]; return { id: a.id, registration: a.registration, type: a.type, base: a.base, active: a.active, overdue: a.overdue, due7: mine.filter((d) => d.status === 'due7').length, openPacks: a.openPacks, openDefects: unresolved.filter((d) => d.aircraftId === a.id).length, next: next ? { ref: next.ref, title: next.title, date: next.projectedDate, status: next.status } : null }; }),
    team: workers.map((p) => ({ id: p.id, name: p.name, role: p.role, assigned: p.assignedHours, available: p.availableHours, expired: p.authExpired })),
    people: { active: people.filter((p) => p.active).length, total: people.length, over: workers.filter((p) => p.assignedHours > p.availableHours).length, expired: people.filter((p) => p.active && p.authExpired).length, spare: sum(workers.filter((p) => !p.authExpired), (p) => Math.max(0, p.availableHours - p.assignedHours)) },
    hours: { planned: sum(kept, (p) => p.plannedHours), logged: sum(kept, (p) => p.loggedHours) }, work: { done: kept.reduce((n, p) => n + p.doneCount, 0), total: kept.reduce((n, p) => n + p.taskCount, 0) },
    changesThisWeek: week!.n, changesByDay: Array.from({ length: 7 }, (_, i) => { const date = addDays(now, i - 6); return { date, count: byDay.get(date) ?? 0 }; }), activity: recent.map((r) => ({ ...r, createdAt: r.createdAt.toISOString() })) as unknown as AuditEvent[],
  };
  const under = (name: string, counts: Record<string, number>): Figures => Object.fromEntries(Object.entries(counts).map(([k, n]) => [`${name}.${k}`, n]));
  return { ...o, history: await trackFigures(c.db, now, {
    overdue: o.due.overdue, due7: o.due.due7, due30: o.due.due30, unplanned: o.due.unplanned, openPacks: o.openPacks, unassigned: o.unassigned, flagged: o.flagged, unresolved: o.unresolved,
    ...under('pack', o.packs), ...under('task', o.tasks), ...under('defect', o.defects), ...under('handover', o.handovers), ...under('docs', o.documents),
    pct: o.work.total ? Math.round((o.work.done / o.work.total) * 100) : 0, logged: o.hours.logged, changes: o.changesThisWeek,
    inService: planes.filter((a) => a.active).length, active: o.people.active, spare: o.people.spare, over: o.people.over, expired: o.people.expired,
    ...Object.fromEntries(packs.flatMap((p) => [[`pack:${p.id}:done`, p.doneCount], [`pack:${p.id}:logged`, p.loggedHours], [`pack:${p.id}:issues`, p.issues]])),
    ...Object.fromEntries(docs.flatMap((d) => [[`doc:${d.id}:revision`, Number(d.revision) || 0], [`doc:${d.id}:sections`, d.sections.length], [`doc:${d.id}:tasks`, d.openTasks], [`doc:${d.id}:flags`, d.openFlags]])),
  }) };
}
