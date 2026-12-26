import { and, desc, eq, sql } from 'drizzle-orm';
import { addDays } from '@mp/shared';
import * as t from '../db/schema.ts';
import type { DB } from '../db/client.ts';

export type Figures = Record<string, number>;
const DAYS = 30;

/** Records today's figures and returns the last 30 days, oldest first. */
export async function trackFigures(db: DB, day: string, now: Figures): Promise<{ days: string[]; figures: Record<string, number[]> }> {
  let rows = await db.select().from(t.dailyFigures).orderBy(desc(t.dailyFigures.day)).limit(DAYS);
  if (!rows.length) {
    // The invented starting records come with an invented past. A database without them starts from today.
    const [start] = await db.select({ id: t.auditEvents.id }).from(t.auditEvents).where(and(eq(t.auditEvents.recordType, 'System'), eq(t.auditEvents.recordId, 'start'))).limit(1);
    if (start) { rows = inventPast(day, now); await db.insert(t.dailyFigures).values(rows).onConflictDoNothing(); }
  }
  const saved = rows.find((r) => r.day === day);
  if (!saved || JSON.stringify(sorted(saved.figures)) !== JSON.stringify(sorted(now))) await db.insert(t.dailyFigures).values({ day, figures: now }).onConflictDoUpdate({ target: t.dailyFigures.day, set: { figures: sql`excluded.figures` } });
  const all = [...rows.filter((r) => r.day < day).slice(0, DAYS - 1), { day, figures: now }].sort((a, b) => a.day.localeCompare(b.day));
  // A figure that did not exist yet on an early day takes its first known value.
  const first = (k: string) => all.find((r) => r.figures[k] !== undefined)!.figures[k]!;
  return { days: all.map((r) => r.day), figures: Object.fromEntries(Object.keys(now).map((k) => { let last = first(k); return [k, all.map((r) => (last = r.figures[k] ?? last))]; })) };
}
const sorted = (f: Figures) => Object.entries(f).sort(([a], [b]) => a.localeCompare(b));

/** Figures that only ever grow, and figures that hardly move. Everything else rises and falls. */
const GROWS = /^(pack\.closed|logged|pct|pack:.*:(done|logged))$/, STEADY = /^(inService|active|docs\.(approved|planning)|doc:.*:(revision|sections))$/;
function inventPast(day: string, now: Figures): { day: string; figures: Figures }[] {
  const past: Figures[] = Array.from({ length: DAYS - 1 }, () => ({}));
  for (const [key, value] of Object.entries(now)) {
    const next = random(key), fine = /logged|spare/.test(key), round = (n: number) => (fine ? Math.round(n * 2) / 2 : Math.round(n));
    // Work on a single pack happens over days, not weeks.
    const span = key.startsWith('pack:') ? 9 : DAYS + 8, swing = Math.max(1.3, value * 0.2), pull = key.startsWith('pack:') || key.startsWith('doc:') ? 0 : value ? 0.4 : 1.2;
    let at = value;
    for (let i = past.length - 1, back = 1; i >= 0; i--, back++) {
      if (STEADY.test(key)) at = value > 6 && back > 11 && !key.startsWith('doc:') ? value - 1 : value;
      else if (GROWS.test(key)) at = Math.min(at, Math.max(0, value * (1 - back / span) + (next() - 0.5) * value * 0.07));
      else at = Math.max(0, at + (value + pull - at) * 0.24 + (next() - 0.5) * swing * 1.7);
      past[i]![key] = round(at);
    }
  }
  return past.map((figures, i) => ({ day: addDays(day, i - past.length), figures })).reverse();
}
/** The same figure always gets the same past. */
function random(seed: string) {
  let h = [...seed].reduce((n, c) => Math.imul(n ^ c.charCodeAt(0), 16777619), 2166136261);
  return () => { h = Math.imul(h ^ (h >>> 15), 2246822507) + 0x6d2b79f5 | 0; const x = Math.imul(h ^ (h >>> 13), 3266489909); return ((x ^ (x >>> 16)) >>> 0) / 4294967296; };
}
