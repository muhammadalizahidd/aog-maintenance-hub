import { ArrowDown, ArrowLeft, ArrowUp, Check, ChevronDown, Circle, CircleCheck, Ellipsis, TriangleAlert, X } from 'lucide-react';
import { AlertDialog, Dialog, DropdownMenu } from 'radix-ui';
import { Children, useContext, useEffect, useId, useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router';
import type { Tone } from '@mp/shared';
import { dismiss, useToasts, useUrl } from '../lib/api.ts';
import type { HelpKey } from '../lib/help.ts';
import { SOLID } from './cells.tsx';
import { Info } from './Kpis.tsx';
import { Fab, InSheet, TopTitle, usePhone } from './mobile.tsx';

const TONES: Record<Tone, string> = { neutral: 'border-neutral/20 bg-neutral-tint text-neutral', primary: 'border-primary/25 bg-primary-tint text-primary', red: 'border-red/25 bg-red-tint text-red', amber: 'border-amber/30 bg-amber-tint text-amber', green: 'border-green/25 bg-green-tint text-green' };
export const Badge = ({ tone = 'neutral', children }: { tone?: Tone; children: ReactNode }) => <span className={`inline-flex h-[26px] items-center font-sans tracking-normal gap-1.5 rounded-full border px-2.5 text-xs font-medium whitespace-nowrap ${TONES[tone]}`}><span aria-hidden className={`size-1.5 rounded-full ${SOLID[tone].split(' ')[0]}`} />{children}</span>;
export const Status = ({ of, value }: { of: Record<string, { label: string; tone: Tone }>; value: string }) => <Badge tone={of[value]?.tone}>{of[value]?.label ?? value}</Badge>;
export const FlagBadge = () => <Badge tone="amber">Needs review</Badge>;

/** `tools` are buttons for a computer. On a phone, `create` becomes the button above the bottom bar and `more` the menu beside the title. */
export function PageHeader({ title, help, note, children, tools, create, more = [] }: { title: ReactNode; help: HelpKey; note?: ReactNode; children?: ReactNode; tools?: ReactNode; create?: { label: string; onClick: () => void } | false; more?: MenuItem[] }) {
  if (usePhone()) return (
    <>
      <TopTitle title={title}><Info of={help} dark /><span className="ml-auto"><More dark label="More for this screen" items={more} /></span></TopTitle>
      {(note || Children.toArray(children).length > 0) && <div className="flex flex-col gap-2">{note && <p className="text-sm text-muted">{note}</p>}{children}</div>}
      {create && <Fab {...create} />}
    </>
  );
  return (
    <header className="flex min-h-10 flex-wrap items-center justify-between gap-x-6 gap-y-2">
      <div className="flex min-w-0 flex-wrap items-center gap-x-1.5"><h1 className="text-lg">{title}</h1><Info of={help} />{note && <p className="ml-2 text-sm text-muted">{note}</p>}</div>
      <div className="flex flex-wrap items-center gap-2">{children}{tools}</div>
    </header>
  );
}
/** Page frame: the content area scrolls. On a short window the whole page scrolls too, so the area never gets too small. */
export const Page = ({ children }: { children: ReactNode }) => <div className="flex h-full min-h-[700px] flex-col gap-4 px-7 pb-5 phone:h-auto phone:min-h-0 phone:gap-3.5 phone:px-4 phone:pt-3.5 phone:pb-24">{children}</div>;

export interface Column<T> { key: string; label: string; render?: (r: T) => ReactNode; sort?: boolean; right?: boolean; className?: string }
interface TableProps<T> {
  rows?: T[]; columns: Column<T>[]; loading?: boolean; error?: Error | null; onOpen?: (r: T) => void; openLabel?: (r: T) => string; empty: ReactNode; caption: string;
  selected?: Set<string>; onSelect?: (s: Set<string>) => void; selectable?: (r: T) => string | null; activeId?: string; sortable?: boolean; /** Washes a row that needs attention. */ alert?: (r: T) => boolean; /** What a phone shows for each row, in place of the columns. */ card: (r: T) => ReactNode;
}
/** A long list draws this many rows at a time, so it stays quick. */
const STEP = 100;
export function DataTable<T extends { id: string }>({ rows, columns, loading, error, onOpen, openLabel, empty, caption, selected, onSelect, selectable, activeId, sortable = true, alert, card }: TableProps<T>) {
  const url = useUrl(), sort = url.get('sort'), dir = url.get('dir'), [limit, setLimit] = useState(STEP), shown = rows?.slice(0, limit);
  const free = shown?.filter((r) => !selectable?.(r)) ?? [];
  const toggle = (id: string) => { const n = new Set(selected); if (!n.delete(id)) n.add(id); onSelect!(n); };
  const phone = usePhone(), menu = columns.find((c) => c.key === 'm');
  const more = rows && rows.length > limit && <div className="flex items-center justify-center gap-3 px-4 py-4 text-sm"><span className="text-muted tabular-nums">Showing {limit} of {rows.length}</span><button className="btn" onClick={() => setLimit(limit + STEP)}>Show {Math.min(STEP, rows.length - limit)} more</button></div>;
  const state = <>{loading && !rows && <Loading />}{error && !rows && <Problem error={error} />}{rows && !rows.length && <div className="px-4 py-14 text-center text-muted">{empty}</div>}</>;
  if (phone) return (
    <section aria-label={caption} className="panel overflow-hidden">
      <ul>{shown?.map((r) => {
        const off = selectable?.(r), look = 'flex min-w-0 flex-1 py-3.5 text-left', on = selected?.has(r.id) || activeId === r.id;
        return (
          <li key={r.id} className={`flex items-stretch border-b border-line pl-4 last:border-0 ${menu ? '' : 'pr-4'} ${on ? 'bg-primary-tint' : alert?.(r) ? 'bg-red-tint/60' : ''} ${onOpen ? 'has-[>button:active]:bg-primary-tint' : ''}`}>
            {onSelect && <label className="-ml-4 grid w-13 shrink-0 place-items-center"><input type="checkbox" className="accent-primary disabled:opacity-35" aria-label={`Select ${openLabel?.(r) ?? r.id}`} disabled={!!off} checked={selected!.has(r.id)} onChange={() => toggle(r.id)} /></label>}
            {onOpen ? <button className={look} onClick={() => onOpen(r)}>{card(r)}</button> : <div className={look}>{card(r)}</div>}
            {menu && <span className="shrink-0 self-start pt-1">{menu.render!(r)}</span>}
          </li>
        );
      })}</ul>
      {more}{state}
    </section>
  );
  return (
    <div className="panel scroll flex-1" tabIndex={0} role="region" aria-label={caption}>
      <table className="w-full border-separate border-spacing-0 text-sm">
        <caption className="sr-only">{caption}</caption>
        <thead className="on-dark"><tr>
          {onSelect && <th className="sticky top-0 z-10 h-11 w-10 lacquer-bar pl-4 text-left"><input type="checkbox" className="size-4 align-middle accent-white" aria-label="Select all available rows" checked={free.length > 0 && free.every((r) => selected!.has(r.id))} disabled={!free.length} onChange={(e) => onSelect(new Set(e.target.checked ? free.map((r) => r.id) : []))} /></th>}
          {columns.map((c) => (
            <th key={c.key} scope="col" aria-sort={sort === c.key ? (dir === 'desc' ? 'descending' : 'ascending') : undefined} className={`sticky top-0 z-10 h-11 lacquer-bar px-3 text-[13px] font-medium whitespace-nowrap text-white ${c.right ? 'text-right' : 'text-left'} ${c.className?.split(' ').filter((x) => x.endsWith(':hidden')).join(' ') ?? ''}`}>
              {sortable && c.sort !== false && c.label ? <button className="inline-flex items-center gap-1 rounded underline-offset-4 hover:underline" onClick={() => url.set({ sort: c.key, dir: sort === c.key && dir !== 'desc' ? 'desc' : 'asc' })}>{c.label}{sort === c.key && (dir === 'desc' ? <ArrowDown size={12} aria-hidden /> : <ArrowUp size={12} aria-hidden />)}</button> : c.label || <span className="sr-only">Actions</span>}
            </th>
          ))}
        </tr></thead>
        <tbody>
          {shown?.map((r) => {
            const off = selectable?.(r);
            return (
              <tr key={r.id} onClick={onOpen && ((e) => { const el = e.target as HTMLElement; /* Menus and dialogs render outside the row but still bubble to it. */ if (e.currentTarget.contains(el) && !el.closest('a,button,input')) onOpen(r); })} className={`${onOpen ? 'cursor-pointer' : ''} transition-colors duration-150 ${selected?.has(r.id) || activeId === r.id ? 'bg-primary-tint' : alert?.(r) ? 'bg-red-tint/60 hover:bg-red-tint' : 'even:bg-bg hover:bg-primary-tint/70'}`}>
                {onSelect && <td className="border-b border-line pl-4"><input type="checkbox" className="size-4 align-middle accent-primary" aria-label={`Select ${openLabel?.(r) ?? r.id}`} title={off ?? undefined} disabled={!!off} checked={selected!.has(r.id)} onChange={() => toggle(r.id)} /></td>}
                {columns.map((c, i) => <td key={c.key} className={`h-14 border-b border-line px-3 py-2 ${c.right ? 'text-right tabular-nums' : ''} ${c.className ?? ''}`}>{i === 0 && onOpen ? <button className="text-left font-medium text-primary underline-offset-3 hover:underline" onClick={() => onOpen(r)}>{c.render ? c.render(r) : String((r as any)[c.key] ?? '–')}</button> : c.render ? c.render(r) : String((r as any)[c.key] ?? '–')}</td>)}
              </tr>
            );
          })}
        </tbody>
      </table>
      {more}{state}
    </div>
  );
}
export const Loading = () => <div role="status" className="p-4"><span className="sr-only">Loading</span>{(usePhone() ? [80, 60, 70, 85, 55, 75, 65, 80] : [80, 60, 70]).map((w, i) => <div key={i} className="mb-3 h-3.5 animate-pulse rounded bg-neutral-tint phone:h-4 phone:even:mb-7" style={{ width: `${w}%` }} />)}</div>;
export const Problem = ({ error }: { error: Error }) => <div role="alert" className="p-6 text-center"><p className="serif text-md">This could not be loaded</p><p className="mt-1 text-muted">{error.message}</p></div>;

export function Filter({ name, label, options, value, onChange }: { name: string; label: string; options: { value: string; label: string }[]; value?: string; onChange?: (v: string) => void }) {
  const url = useUrl(), sheet = useContext(InSheet), id = useId();
  const pick = (
    <select id={id} aria-label={label} className={`input text-sm font-medium ${sheet ? '' : 'w-auto max-w-44'}`} value={value ?? url.get(name)} onChange={(e) => (onChange ? onChange(e.target.value) : url.set({ [name]: e.target.value }))}>
      <option value="">{sheet ? 'All' : `${label}: all`}</option>{options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
    </select>
  );
  return sheet ? <div><label htmlFor={id} className="label mb-1.5 block text-ink">{label}</label>{pick}</div> : pick;
}
export const opts = (o: Record<string, string | { label: string }>) => Object.entries(o).map(([value, l]) => ({ value, label: typeof l === 'string' ? l : l.label }));
export function SearchBox({ placeholder }: { placeholder: string }) {
  const url = useUrl(), q = url.get('q'), [v, setV] = useState(q);
  useEffect(() => setV(q), [q]);
  useEffect(() => { if (v === q) return; const t = setTimeout(() => url.set({ q: v }), 250); return () => clearTimeout(t); }, [v]);
  return <input type="search" aria-label={placeholder} placeholder={placeholder} className="input w-60 text-sm phone:w-full" value={v} onChange={(e) => setV(e.target.value)} />;
}
export function ClearFilters({ keys }: { keys: string[] }) {
  const url = useUrl();
  return keys.some((k) => url.get(k)) ? <button className="btn btn-quiet" onClick={() => url.set(Object.fromEntries(keys.map((k) => [k, null])))}>Clear filters</button> : null;
}
export function Tabs({ tabs, value }: { tabs: { value: string; label: string; count?: number }[]; value: string }) {
  return (
    <nav className="no-bar flex gap-6 border-b border-line phone:-mx-4 phone:overflow-x-auto phone:overflow-y-hidden phone:px-4" aria-label="Sections of this page">
      {tabs.map((t) => <Link key={t.value} to={`?tab=${t.value}`} aria-current={t.value === value ? 'page' : undefined} className={`-mb-px flex h-11 shrink-0 items-center gap-2 border-b-2 whitespace-nowrap text-base font-medium ${t.value === value ? 'border-primary text-primary' : 'border-transparent text-muted hover:text-ink'}`}>{t.label}{!!t.count && <span className="rounded-full bg-primary px-2 text-xs text-white tabular-nums">{t.count}</span>}</Link>)}
    </nav>
  );
}

/** `extra` sits beside the title. A phone shows the whole panel full screen, above the keyboard. */
export function Drawer({ title, description, onClose, children, extra, width = 520 }: { title: ReactNode; description?: ReactNode; onClose: () => void; children: ReactNode; extra?: ReactNode; width?: number }) {
  const phone = usePhone();
  return (
    <Dialog.Root open onOpenChange={(o) => !o && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fade-in fixed inset-0 z-40 bg-primary-dark/45" />
        <Dialog.Content className="slide-in fixed inset-y-0 right-0 z-50 flex w-full flex-col overflow-hidden bg-white shadow-float outline-none md:inset-y-2.5 md:right-2.5 md:rounded-lg phone:inset-y-0 phone:right-0 phone:rounded-none" style={phone ? { bottom: 'var(--kb)' } : { maxWidth: width }} onInteractOutside={(e) => { /* A link in a confirmation must not count as closing the panel. */ if ((e.detail.originalEvent.target as HTMLElement | null)?.closest?.('[data-toasts]')) e.preventDefault(); }} {...(!description && { 'aria-describedby': undefined })}>
          <div className="flex items-start justify-between gap-3 border-b border-line px-6 py-4 phone:items-center phone:gap-1 phone:px-2 phone:pt-[calc(6px+env(safe-area-inset-top))] phone:pb-1.5">
            {phone && <Dialog.Close className="btn btn-icon" aria-label="Close"><ArrowLeft size={20} aria-hidden /></Dialog.Close>}
            <div className="min-w-0 phone:flex-1 phone:py-1"><Dialog.Title className="serif text-md phone:text-[19px] phone:leading-6">{title}</Dialog.Title>{description && <Dialog.Description className="text-sm text-muted">{description}</Dialog.Description>}</div>
            {extra}
            {!phone && <Dialog.Close className="btn btn-icon -mr-1.5" aria-label="Close"><X size={16} aria-hidden /></Dialog.Close>}
          </div>
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
export function Confirm({ title, children, action, danger, onConfirm, onClose, busy }: { title: string; children?: ReactNode; action: string; danger?: boolean; onConfirm: () => void; onClose: () => void; busy?: boolean }) {
  return (
    <AlertDialog.Root open onOpenChange={(o) => !o && onClose()}>
      <AlertDialog.Portal>
        <AlertDialog.Overlay className="fade-in fixed inset-0 z-50 bg-primary-dark/55" />
        <AlertDialog.Content className="fade-in fixed top-1/2 left-1/2 z-50 w-[min(440px,calc(100vw-32px))] -translate-1/2 rounded-lg bg-white p-6 shadow-float outline-none">
          <AlertDialog.Title className="serif text-md">{title}</AlertDialog.Title>
          <AlertDialog.Description asChild><div className="mt-1.5 text-muted">{children}</div></AlertDialog.Description>
          <div className="mt-6 flex justify-end gap-2 phone:flex-col-reverse"><AlertDialog.Cancel className="btn">Keep as is</AlertDialog.Cancel><button className={`btn ${danger ? 'btn-danger' : 'btn-primary'}`} disabled={busy} onClick={onConfirm}>{action}</button></div>
        </AlertDialog.Content>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}
export interface MenuItem { label: string; onSelect: () => void; danger?: boolean; hidden?: boolean }
export function More({ items, label = 'More actions', dark }: { items: MenuItem[]; label?: string; dark?: boolean }) {
  const shown = items.filter((i) => !i.hidden);
  if (!shown.length) return null;
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger className={`btn btn-icon ${dark ? 'text-white hover:bg-white/10 hover:text-white' : ''}`} aria-label={label}><Ellipsis size={16} aria-hidden /></DropdownMenu.Trigger>
      <DropdownMenu.Portal><DropdownMenu.Content align="end" sideOffset={4} className="fade-in z-50 min-w-48 rounded-[12px] border border-line bg-white p-1.5 shadow-float">
        {shown.map((i) => <DropdownMenu.Item key={i.label} onSelect={i.onSelect} className={`flex h-10 cursor-pointer items-center rounded-[7px] px-3 text-sm font-medium outline-none data-highlighted:bg-primary-tint phone:h-12 phone:text-base ${i.danger ? 'text-red' : ''}`}>{i.label}</DropdownMenu.Item>)}
      </DropdownMenu.Content></DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
export function Toaster() {
  const list = useToasts(), nav = useNavigate();
  return (
    <div aria-live="polite" data-toasts onPointerDown={(e) => e.stopPropagation() /* Radix acts on an outside press after the click, when the toast is already gone. */} className="no-print pointer-events-none fixed bottom-4 left-4 z-[60] flex w-[min(440px,calc(100vw-32px))] flex-col lg:left-65 gap-2 phone:bottom-[calc(var(--bar)+10px)]">
      {list.map((t) => (
        <div key={t.id} role={t.bad ? 'alert' : undefined} className={`fade-in pointer-events-auto flex items-center gap-3 rounded-[12px] py-3 pr-2.5 pl-4 text-sm font-medium text-white shadow-float ${t.bad ? 'bg-red' : 'bg-ink'}`}>
          {t.bad ? <TriangleAlert size={15} className="shrink-0" aria-hidden /> : <Check size={15} className="shrink-0" aria-hidden />}<span className="flex-1">{t.text}</span>
          {t.link && <button className="rounded px-2 py-1 font-medium underline underline-offset-2" onClick={() => { nav(t.link!.href); dismiss(t.id); }}>{t.link.label}</button>}
          <button aria-label="Dismiss" className="rounded p-1" onClick={() => dismiss(t.id)}><X size={14} aria-hidden /></button>
        </div>
      ))}
    </div>
  );
}
export function CheckRow({ ok, children }: { ok: boolean; children: ReactNode }) {
  return <li className="flex gap-3 py-2.5">{ok ? <CircleCheck size={16} className="mt-0.5 shrink-0 text-green" aria-label="Done" /> : <Circle size={16} className="mt-0.5 shrink-0 text-amber" aria-label="Not done" />}<div className="min-w-0 flex-1">{children}</div></li>;
}
export const Fact = ({ label, children, wide }: { label: string; children: ReactNode; wide?: boolean }) => <div className={`min-w-0 ${wide ? 'col-span-full' : ''}`}><dt className="label">{label}</dt><dd className="break-words">{children}</dd></div>;
export function Bar({ value, max, label }: { value: number; max: number; label: string }) {
  return <span role="img" aria-label={label} className="inline-block h-2 w-20 overflow-hidden rounded-full bg-neutral/15 align-middle"><span className={`block h-full rounded-full ${max && value >= max ? 'bg-green' : 'bg-primary'}`} style={{ width: `${max ? Math.min(100, (value / max) * 100) : 0}%` }} /></span>;
}
export function Section({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return <section className="border-b border-line px-6 py-5 last:border-0 phone:px-4"><div className="mb-2 flex min-h-6 items-center justify-between gap-2"><h3 className="text-base font-medium">{title}</h3>{action}</div>{children}</section>;
}
export const Chevron = () => <ChevronDown size={14} aria-hidden />;
/** Word-level comparison of two procedure texts. */
export function Diff({ before, after }: { before: string; after: string }) {
  const a = before.split(/(\s+)/), b = after.split(/(\s+)/);
  const m = Array.from({ length: a.length + 1 }, () => new Uint16Array(b.length + 1));
  for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--) m[i]![j] = a[i] === b[j] ? m[i + 1]![j + 1]! + 1 : Math.max(m[i + 1]![j]!, m[i]![j + 1]!);
  const left: ReactNode[] = [], right: ReactNode[] = []; let i = 0, j = 0;
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && a[i] === b[j]) { left.push(a[i]); right.push(b[j]); i++; j++; }
    else if (j < b.length && (i >= a.length || m[i]![j + 1]! >= m[i + 1]![j]!)) { right.push(<ins key={`r${j}`} className="rounded-sm bg-green-tint text-green no-underline">{b[j]}</ins>); j++; }
    else { left.push(<del key={`l${i}`} className="rounded-sm bg-red-tint text-red">{a[i]}</del>); i++; }
  }
  return <div className="grid gap-3 text-sm sm:grid-cols-2"><div className="rounded-md border border-line bg-white p-3"><p className="label mb-1">Before</p><p>{left}</p></div><div className="rounded-md border border-line bg-white p-3"><p className="label mb-1">Now</p><p>{right}</p></div></div>;
}
