import { Armchair, ArrowRight, BookOpen, Cog, Cpu, Layers, Plane, type LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { daysBetween, ukToday, type Tone } from '@mp/shared';
import { fmtDate, plural } from '../lib/api.ts';

/** Pieces that give a row its shape: who, which aircraft, what kind of work, and how soon. */
export const SOLID: Record<Tone, string> = { neutral: 'bg-control', primary: 'bg-primary', red: 'bg-red-mark', amber: 'bg-amber-mark', green: 'bg-green-mark' };
export const initials = (name: string) => name.split(' ').map((w) => w[0]).slice(0, 2).join('');
/** Shades of the brand green, with champagne initials. Status colours are never used here. */
const FACES = ['bg-primary-dark', 'bg-primary', 'bg-[#2c5f4c]'];
export const Avatar = ({ name, size = 'size-7 text-[11px]' }: { name: string; size?: string }) => <span aria-hidden className={`grid shrink-0 place-items-center rounded-full font-medium text-[#f1e2bf] ${size} ${FACES[[...name].reduce((n, c) => n + c.charCodeAt(0), 0) % FACES.length]}`}>{initials(name)}</span>;
export const Person = ({ name, sub }: { name: string | null; sub?: string }) => name ? <span className="flex items-center gap-2.5"><Avatar name={name} /><span className="whitespace-nowrap">{name}{sub && <span className="block text-xs text-muted">{sub}</span>}</span></span> : <span className="font-medium whitespace-nowrap text-amber">Unassigned</span>;
export const Reg = ({ children }: { children: ReactNode }) => <span className="inline-flex h-7 items-center gap-1.5 rounded-md bg-primary-tint px-2 text-[13px] font-medium whitespace-nowrap text-primary-dark tabular-nums"><Plane size={13} className="-rotate-45" aria-hidden />{children}</span>;
const SKILL: Record<string, typeof Cog> = { Mechanical: Cog, Avionics: Cpu, Structures: Layers, Cabin: Armchair };
/** A title with a tile for the kind of work. */
export function Work({ title, sub, skill, icon }: { title: string; sub?: string; skill?: string | null; icon?: typeof Cog }) {
  const Icon = icon ?? SKILL[skill ?? ''] ?? BookOpen;
  return <span className="flex items-center gap-3"><span aria-hidden className={`grid size-9 shrink-0 place-items-center rounded-[9px] bg-primary-tint text-primary max-sm:hidden`}><Icon size={17} strokeWidth={1.7} /></span><span className="min-w-0"><span className="block leading-5 font-medium">{title}</span>{sub && <span className="block text-xs text-muted">{sub}</span>}</span></span>;
}
export function When({ date, late = true, inline }: { date: string; late?: boolean; inline?: boolean }) {
  const n = daysBetween(ukToday(), date);
  return <span className="whitespace-nowrap">{fmtDate(date)}<span className={`${inline ? 'ml-1.5' : 'block text-xs'} ${n < 0 && late ? 'text-red' : n <= 7 && n >= 0 && late ? 'text-amber' : 'text-muted'}`}>{n === 0 ? 'today' : n < 0 ? (late ? `${plural(-n, 'day')} late` : `${plural(-n, 'day')} ago`) : `in ${plural(n, 'day')}`}</span></span>;
}
/** How much of a limit is left, when the limit and the remainder share a unit. */
export function Left({ limit, left, tone }: { limit: string; left: string; tone: Tone }) {
  const a = /^([\d,.]+) (\w+)/.exec(limit), b = /^(-?[\d,.]+) (\w+)/.exec(left), num = (s: string) => Number(s.replaceAll(',', ''));
  const share = a && b && a[2]!.replace(/s$/, '') === b[2]!.replace(/s$/, '') ? Math.max(0, Math.min(1, num(b[1]!) / num(a[1]!))) : null;
  return <span className="inline-block min-w-20 whitespace-nowrap"><span className={`font-medium ${tone === 'red' ? 'text-red' : ''}`}>{left}</span>{share !== null && <span aria-hidden className={`mt-1 block h-1.5 overflow-hidden rounded-full ${tone === 'red' ? 'bg-red/25' : 'bg-neutral-tint'}`}><span className={`block h-full rounded-full ${tone === 'neutral' ? 'bg-primary' : SOLID[tone].split(' ')[0]}`} style={{ width: `${share * 100}%` }} /></span>}</span>;
}

/** One record in a phone list: what it is, its state, its name, then the few facts that matter. */
export const Item = ({ top, badge, title, children }: { top?: ReactNode; badge?: ReactNode; title: ReactNode; children?: ReactNode }) => <span className="flex min-w-0 flex-1 flex-col gap-1.5">{(top || badge) && <span className="flex min-h-7 items-center justify-between gap-2"><span className="flex min-w-0 items-center gap-2 text-sm font-medium text-muted">{top}</span>{badge}</span>}<span className="text-base leading-[21px] font-medium">{title}</span>{children && <span className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-sm text-muted">{children}</span>}</span>;

/** A panel with a tile and a link in its heading. */
export function Card({ title, icon: Icon, to, link = 'View all', className = '', children }: { title: string; icon: LucideIcon; tone?: Tone; to?: string; link?: string; className?: string; children: ReactNode }) {
  return <section aria-label={title} className={`panel flex min-w-0 flex-col overflow-hidden ${className}`}><div className={`flex min-h-15 items-center justify-between gap-3 border-b border-line px-5 phone:px-4`}><h2 className="flex items-center gap-3 text-md phone:text-[19px]"><span aria-hidden className={`grid size-8 place-items-center rounded-[9px] bg-primary-dark text-gold`}><Icon size={16} strokeWidth={1.8} /></span>{title}</h2>{to && <Link to={to} className="flex items-center gap-1.5 rounded text-sm font-medium whitespace-nowrap text-primary-dark hover:underline phone:h-11">{link}<ArrowRight size={14} aria-hidden /></Link>}</div><div className="min-w-0 flex-1 px-5 pt-4 pb-5 phone:px-4">{children}</div></section>;
}
