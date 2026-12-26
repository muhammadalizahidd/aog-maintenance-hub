import type { DueStatus } from './constants.ts';

export interface DueInput {
  intervalFh: number | null; intervalFc: number | null; intervalDays: number | null;
  lastFh: number | null; lastFc: number | null; lastDate: string | null;
}
export interface Usage { fh: number; fc: number; dailyFh: number; dailyFc: number }

/** Date-only arithmetic in UTC, so daylight saving never shifts a due date. */
export const addDays = (d: string, n: number) => new Date(Date.parse(d + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
export const daysBetween = (from: string, to: string) =>
  Math.round((Date.parse(to + 'T00:00:00Z') - Date.parse(from + 'T00:00:00Z')) / 864e5);
/** Today's date in the UK. */
export const ukToday = (now = new Date()) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/London', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);

const r1 = (n: number) => Math.round(n * 10) / 10;

/** Whichever limit is reached first decides the projected date and status. */
export function computeDue(i: DueInput, a: Usage, today: string) {
  const parts: { unit: 'FH' | 'FC' | 'days'; limit: number; remaining: number; days: number }[] = [];
  const perDay = (rem: number, rate: number) => (rem < 0 ? Math.min(-1, Math.floor(rem / (rate || 1))) : rate > 0 ? Math.floor(rem / rate) : 9999);
  if (i.intervalFh != null) {
    const remaining = r1((i.lastFh ?? 0) + i.intervalFh - a.fh);
    parts.push({ unit: 'FH', limit: i.intervalFh, remaining, days: perDay(remaining, a.dailyFh) });
  }
  if (i.intervalFc != null) {
    const remaining = r1((i.lastFc ?? 0) + i.intervalFc - a.fc);
    parts.push({ unit: 'FC', limit: i.intervalFc, remaining, days: perDay(remaining, a.dailyFc) });
  }
  if (i.intervalDays != null) {
    const remaining = daysBetween(today, addDays(i.lastDate ?? today, i.intervalDays));
    parts.push({ unit: 'days', limit: i.intervalDays, remaining, days: remaining });
  }
  const first = parts.reduce<(typeof parts)[number] | null>((m, p) => (!m || p.days < m.days ? p : m), null);
  const daysLeft = Math.min(first?.days ?? 9999, 9999);
  const status: DueStatus = parts.some((p) => p.remaining < 0) ? 'overdue' : daysLeft <= 7 ? 'due7' : daysLeft <= 30 ? 'due30' : 'later';
  return {
    status, daysLeft,
    projectedDate: addDays(today, daysLeft),
    limitLabel: parts.map((p) => `${p.limit} ${p.unit}`).join(' or '),
    remainingLabel: first ? `${first.remaining} ${first.unit}` : '',
  };
}
