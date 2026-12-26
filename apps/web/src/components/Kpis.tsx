import { Info as InfoIcon, X, type LucideIcon } from 'lucide-react';
import { Popover } from 'radix-ui';
import { useId, useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import type { Overview, Tone } from '@mp/shared';
import { fmtDate, useGet, useUrl, type Params } from '../lib/api.ts';
import { HELP, type HelpKey } from '../lib/help.ts';
import { usePhone } from './mobile.tsx';

export const useOverview = () => useGet<Overview>('/overview').data;

/** How a figure has moved, oldest first. */
export interface Graph { about: string; points: { day: string; value: number }[]; unit?: string }
export const trend = (about: string, o: Overview | undefined, key: string, unit?: string): Graph | undefined => { const f = o?.history.figures[key]; return f && { about, unit, points: f.map((value, i) => ({ day: o!.history.days[i]!, value })) }; };

/** Green when all is well, amber when something waits, red when something is late or stopped. */
const INK: Record<Tone, string> = { neutral: 'text-green-mark', primary: 'text-green-mark', green: 'text-green-mark', amber: 'text-amber-mark', red: 'text-red-mark' };
function Line({ g, tone }: { g: Graph; tone: Tone }) {
  const id = useId(), [at, setAt] = useState<number | null>(null), p = g.points.length > 1 ? g.points : [g.points[0]!, g.points[0]!];
  const min = Math.min(...p.map((x) => x.value)), max = Math.max(...p.map((x) => x.value)), n = p.length - 1;
  // A figure that never moved is a level line, a little above the middle.
  const x = (i: number) => (i / n) * 100, y = (v: number) => (max === min ? 45 : 88 - ((v - min) / (max - min)) * 72);
  const line = p.map((d, i) => `${i ? 'L' : 'M'}${x(i).toFixed(2)} ${y(d.value).toFixed(2)}`).join(''), i = at ?? n, say = (d: { day: string; value: number }) => `${d.value}${g.unit ?? ''} on ${fmtDate(d.day)}`;
  const about = `${g.about}: ${say(p[0]!)}, ${say(p[n]!)}. Lowest ${min}${g.unit ?? ''}, highest ${max}${g.unit ?? ''}.`;
  return (
    <span className={`relative block h-11 w-full ${INK[tone]}`} onPointerMove={(e) => { const r = e.currentTarget.getBoundingClientRect(); setAt(Math.max(0, Math.min(n, Math.round(((e.clientX - r.left - 8) / (r.width - 16)) * n)))); }} onPointerLeave={() => setAt(null)}>
      <span className="absolute inset-x-2 inset-y-0"><svg viewBox="0 0 100 100" preserveAspectRatio="none" role="img" aria-label={about} className="block size-full overflow-visible">
        <defs><linearGradient id={id} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="currentColor" stopOpacity=".26" /><stop offset="1" stopColor="currentColor" stopOpacity="0" /></linearGradient></defs>
        <path d={`${line}L100 100L0 100Z`} fill={`url(#${id})`} /><path d={line} fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
      </svg></span>
      <span aria-hidden className="absolute inset-x-2 inset-y-0">
        {at !== null && <span className="absolute inset-y-0 w-px bg-current opacity-40" style={{ left: `${x(i)}%` }} />}
        <span className="absolute size-2 -translate-1/2 rounded-full bg-current" style={{ left: `${x(i)}%`, top: `${y(p[i]!.value)}%` }} />
        {at !== null && <span className={`pointer-events-none absolute bottom-full z-10 mb-1 rounded-md bg-tip px-2 py-1 text-xs whitespace-nowrap text-white ${i > n / 2 ? 'right-0' : 'left-0'}`}>{say(p[i]!)}</span>}
      </span>
    </span>
  );
}

/** `filter` makes the card a filter for the list below it. `to` makes it a link. `tone` colours the line by status: red late or stopped, amber waiting, green on track. A figure of zero is always green. */
export interface Kpi { label: string; value: ReactNode; note: string; icon: LucideIcon; tone?: Tone; graph?: Graph; filter?: Params; to?: string }
export function Kpis({ items }: { items: Kpi[] }) {
  const url = useUrl(), phone = usePhone(), keys = [...new Set(items.flatMap((k) => Object.keys(k.filter ?? {})))];
  const press = (k: Kpi, on: boolean) => url.set({ ...Object.fromEntries(keys.map((x) => [x, null])), ...(on ? {} : k.filter), page: null });
  // One row to swipe, so the work below is on the first screen.
  if (phone) return (
    <ul aria-label="Key figures" tabIndex={items.some((k) => k.filter || k.to) ? undefined : 0} className="no-bar -mx-4 flex shrink-0 snap-x scroll-px-4 gap-2.5 overflow-x-auto px-4 py-0.5">
      {items.map((k) => {
        const on = !!k.filter && keys.every((x) => url.get(x) === (k.filter![x] ?? '')), tone: Tone = k.value === 0 ? 'green' : (k.tone ?? 'green');
        const look = `flex h-full w-[154px] flex-col rounded-[12px] border bg-surface px-3 pt-2.5 pb-2 text-left ${on ? 'border-primary bg-primary-tint ring-1 ring-primary' : 'border-line'}`;
        const body = <><span className="w-full truncate text-xs font-medium">{k.label}</span><span className="mt-0.5 flex w-full items-center gap-2">{k.value === undefined ? <span className="my-2 block h-4 w-8 animate-pulse rounded bg-neutral-tint" /> : <span className="serif text-[27px] leading-8 whitespace-nowrap">{k.value}</span>}{k.graph && <span aria-hidden className="pointer-events-none ml-auto w-14 min-w-0 shrink [&>span]:h-7"><Line g={k.graph} tone={tone} /></span>}</span><span className="w-full truncate text-xs text-muted">{k.note || ' '}</span></>;
        return <li key={k.label} className="shrink-0 snap-start">{k.filter ? <button type="button" aria-pressed={on} className={look} onClick={() => press(k, on)}>{body}</button> : k.to ? <Link to={k.to} className={look}>{body}</Link> : <div className={look}>{body}</div>}</li>;
      })}
    </ul>
  );
  return (
    <ul aria-label="Key figures" className={`grid shrink-0 grid-cols-2 gap-3 ${items.length > 4 ? 'md:grid-cols-3 2xl:grid-cols-6' : 'lg:grid-cols-4'}`}>
      {items.map((k) => {
        const on = !!k.filter && keys.every((x) => url.get(x) === (k.filter![x] ?? '')), tone: Tone = k.value === 0 ? 'green' : (k.tone ?? 'green');
        const body = (
          <>
            <span className="flex w-full items-center gap-2 px-4 text-sm font-medium max-sm:leading-[18px]"><k.icon size={16} strokeWidth={1.8} className="shrink-0 text-gold-ink @max-[170px]:hidden" aria-hidden /><span className="sm:truncate">{k.label}</span></span>
            <span className="mt-1 flex w-full flex-wrap items-baseline gap-x-2.5 px-4">
              {k.value === undefined ? <span className="my-3 block h-5 w-10 animate-pulse rounded bg-neutral-tint" /> : <span className="serif block text-[36px] leading-10 tracking-[-0.01em] whitespace-nowrap @max-[170px]:text-[30px] @max-[170px]:leading-9">{k.value}</span>}
              <span className="text-xs text-muted">{k.note}</span>
            </span>
            <span className="mt-auto block w-full pt-1.5">{k.graph ? <Line g={k.graph} tone={tone} /> : <span className="block h-11" />}</span>
          </>
        );
        const look = `flex h-full w-full flex-col rounded-lg border bg-surface pt-3 pb-2 text-left shadow-sheet transition-[border-color,box-shadow] duration-150 ${on ? 'border-primary ring-1 ring-primary' : 'border-line'}`;
        return <li key={k.label} className="@container min-w-0">{k.filter ? <button type="button" aria-pressed={on} title={on ? 'Clear this filter' : `Show only: ${k.label.toLowerCase()}`} className={`${look} hover:border-primary`} onClick={() => press(k, on)}>{body}</button> : k.to ? <Link to={k.to} className={`${look} hover:border-primary`}>{body}</Link> : <div className={look}>{body}</div>}</li>;
      })}
    </ul>
  );
}

/** The information icon beside a screen's title. */
export function Info({ of, dark }: { of: HelpKey; dark?: boolean }) {
  const h = HELP[of];
  return (
    <Popover.Root>
      <Popover.Trigger aria-label="About this screen" className={`inline-grid size-8 shrink-0 place-items-center rounded-full transition-colors duration-150 pointer-coarse:size-11 phone:size-11 ${dark ? 'text-white/80 hover:bg-white/10 hover:text-white' : 'text-muted hover:bg-primary-tint hover:text-primary data-[state=open]:bg-primary-tint data-[state=open]:text-primary'}`}><InfoIcon size={18} strokeWidth={1.7} aria-hidden /></Popover.Trigger>
      <Popover.Portal><Popover.Content align="start" sideOffset={6} collisionPadding={12} aria-label="About this screen" className="fade-in z-50 w-[380px] max-w-[calc(100vw-24px)] rounded-lg border border-line bg-surface p-5 shadow-float outline-none">
        <div className="flex items-start gap-3"><p className="flex-1 text-base font-medium">{h.purpose}</p><Popover.Close aria-label="Close" className="btn btn-icon -mt-1.5 -mr-2 size-8"><X size={15} aria-hidden /></Popover.Close></div>
        <ul className="mt-3 list-disc space-y-1.5 pl-4 text-sm text-muted marker:text-primary">{h.points.map((p) => <li key={p}>{p}</li>)}</ul>
      </Popover.Content></Popover.Portal>
    </Popover.Root>
  );
}
