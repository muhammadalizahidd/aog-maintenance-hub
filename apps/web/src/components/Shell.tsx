import { ArrowLeft, ArrowRight, CalendarClock, ChartNoAxesColumn, CircleCheck, ClipboardList, FileText, House, LayoutDashboard, ListChecks, LogOut, Menu, Palette, Plane, Search, ShieldCheck, Smartphone, Sparkles, SquareKanban, UserRoundCog, Users, Wrench, X, type LucideIcon } from 'lucide-react';
import { Dialog, DropdownMenu, Popover } from 'radix-ui';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate, useNavigationType } from 'react-router';
import { ROLES } from '@mp/shared';
import { api, get, queryClient, useGet, useMe, useUrl } from '../lib/api.ts';
import { phonePlace } from '../lib/framed.ts';
import { Assistant } from './Assistant.tsx';
import { TaskPanel } from './TaskPanel.tsx';
import { Logo, Mark } from './Logo.tsx';
import { Avatar } from './cells.tsx';
import { TopBarSlot, usePhone } from './mobile.tsx';
import { SignInDialog } from './SignInDialog.tsx';
import { ThemeMenu } from './ThemeMenu.tsx';
import { Chevron, Drawer, Toaster } from './ui.tsx';

/** Grouped in the order the work happens. */
const NAV = [
  { group: 'Overview', items: [{ to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard }] },
  { group: 'Plan', items: [{ to: '/due', label: 'Due list', icon: CalendarClock }, { to: '/packs', label: 'Work packs', icon: ClipboardList }, { to: '/documents', label: 'Documents', icon: FileText }] },
  { group: 'Carry out', items: [{ to: '/progress', label: 'Progress', icon: SquareKanban }] },
  { group: 'Check', items: [{ to: '/review', label: 'Review', icon: ShieldCheck }, { to: '/reports', label: 'Reports', icon: ChartNoAxesColumn }] },
  { group: 'Set up', items: [{ to: '/aircraft', label: 'Aircraft', icon: Plane }, { to: '/people', label: 'People', icon: Users }] },
];

function NavList({ onPick }: { onPick?: () => void }) {
  return NAV.map((g) => <div key={g.group} className="mb-4"><p className="px-2.5 pb-1 text-xs font-medium text-white/75">{g.group}</p>{g.items.map((i) => <NavLink key={i.to} to={i.to} onClick={onPick} className={({ isActive }) => `mb-0.5 flex h-10 items-center gap-3 rounded-md px-2.5 text-base font-medium transition-colors duration-150 max-lg:h-12 ${isActive ? 'bg-gold text-on-gold' : 'text-white hover:bg-white/10'}`}><i.icon size={18} strokeWidth={1.7} aria-hidden />{i.label}</NavLink>)}</div>);
}
export function Shell() {
  const [assistant, setAssistant] = useState(false), [side, setSide] = useState(false), [slot, setSlot] = useState<HTMLElement | null>(null), url = useUrl(), loc = useLocation(), phone = usePhone();
  const taskId = loc.pathname.startsWith('/packs/') ? '' : url.get('task');
  useScrollMemory(phone);
  // On a phone the assistant covers the page, so following one of its links puts it away.
  useEffect(() => { if (phone) setAssistant(false); }, [loc.pathname, loc.search]);
  const burger = <button className={`btn btn-icon lg:hidden ${phone ? 'text-white! active:bg-white/10!' : '-ml-2'}`} aria-label="Open menu" aria-haspopup="dialog" onClick={() => setSide(true)}><Menu size={22} aria-hidden /></button>;
  return (
    <TopBarSlot value={slot}>
    <div className="grid h-dvh grid-cols-[minmax(0,1fr)] grid-rows-[64px_minmax(0,1fr)] lg:grid-cols-[244px_minmax(0,1fr)] phone:block phone:h-auto phone:min-h-dvh phone:pb-(--bar)">
      <a href="#main" className="sr-only z-50 rounded-md bg-surface p-3 font-medium focus:not-sr-only focus:absolute">Skip to content</a>
      <aside className="on-dark row-span-2 flex min-h-0 flex-col lacquer text-white max-lg:hidden">
        <Link to="/dashboard" aria-label="Maintenance planning, dashboard" className="flex h-16 shrink-0 items-center px-5"><Logo className="text-[15px]!" /></Link>
        <nav aria-label="Main" className="scroll flex-1 px-3 pt-1"><NavList /></nav>
      </aside>
      {phone
        ? <header className="on-dark safe-top sticky top-0 z-30 bg-frame text-white"><div className="flex h-14 items-center px-1.5">{burger}<div ref={setSlot} className="flex min-w-0 flex-1 items-center pl-1.5" /><PhoneSearch /><Account phone /></div></header>
        : <header className="flex min-w-0 items-center gap-2.5 px-7 max-md:px-4">{burger}<NextForYou /><div className="flex-1" /><GlobalSearch /><button className="btn" aria-pressed={assistant} onClick={() => setAssistant(!assistant)}><Sparkles size={15} className="text-primary" aria-hidden /><span className="max-xl:sr-only">Assistant</span></button><ThemeMenu className="btn w-10 px-0 pointer-coarse:w-11" /><Account /></header>}
      <div className="flex min-h-0 min-w-0"><main id="main" tabIndex={-1} className="min-w-0 flex-1 overflow-auto outline-none phone:overflow-visible"><div key={phone ? loc.pathname : ''} className="contents phone:fade-in phone:block"><Outlet /></div></main>{assistant && <Assistant onClose={() => setAssistant(false)} />}</div>
      {phone && <TabBar />}
      {side && <SideMenu onClose={() => setSide(false)} onAssistant={() => { setSide(false); setAssistant(true); }} />}
      {taskId && <Drawer title="Task" onClose={() => url.set({ task: null })} width={560}><TaskPanel key={taskId} id={taskId} /></Drawer>}
      <Toaster />
    </div>
    </TopBarSlot>
  );
}

/** Phones scroll the whole page. A new screen starts at the top, and Back returns to the same place in the list. */
function useScrollMemory(on: boolean) {
  const { pathname, key } = useLocation(), type = useNavigationType(), at = useRef(new Map<string, number>()), now = useRef(key), path = useRef('');
  useLayoutEffect(() => {
    now.current = key;
    if (!on) return;
    if (path.current !== pathname) scrollTo({ top: type === 'POP' ? at.current.get(key) ?? 0 : 0, behavior: 'instant' });
    else at.current.set(key, scrollY);
    path.current = pathname;
  }, [on, pathname, key]);
  useEffect(() => { if (!on) return; history.scrollRestoration = 'manual'; const f = () => at.current.set(now.current, scrollY); addEventListener('scroll', f, { passive: true }); return () => { removeEventListener('scroll', f); history.scrollRestoration = 'auto'; }; }, [on]);
}
/** The four places each person uses most. The menu button has everything. */
const TABS: { to: string; label: string; icon: LucideIcon }[] = [{ to: '/dashboard', label: 'Home', icon: House }, { to: '/due', label: 'Due', icon: CalendarClock }, { to: '/packs', label: 'Packs', icon: ClipboardList }, { to: '/progress', label: 'Progress', icon: SquareKanban }];
const WORK_TABS: typeof TABS = [TABS[0]!, { to: '/progress?person=me', label: 'My tasks', icon: ListChecks }, TABS[2]!, { to: '/review?tab=defects', label: 'Defects', icon: Wrench }];
function TabBar() {
  const { user } = useMe(), loc = useLocation(), waiting = useGet<unknown[]>('/me/next').data?.length ?? 0;
  const active = (to: string) => { const [path, want] = to.split('?'); const has = new URLSearchParams(loc.search); return (loc.pathname === path || loc.pathname.startsWith(`${path}/`)) && [...new URLSearchParams(want)].every(([k, v]) => has.get(k) === v); };
  return (
    <nav aria-label="Shortcuts" className="fixed inset-x-0 bottom-0 z-30 grid h-(--bar) grid-cols-4 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)]">
      {(user?.role === 'technician' ? WORK_TABS : TABS).map((t) => { const on = active(t.to); return (
        <Link key={t.to} to={t.to} aria-current={on ? 'page' : undefined} onClick={() => on && scrollTo({ top: 0 })} className={`flex flex-col items-center justify-center gap-0.5 landscape:flex-row landscape:gap-2 text-xs font-medium ${on ? 'text-primary-dark' : 'text-muted'}`}>
          <span className={`relative grid h-7 w-14 place-items-center rounded-full transition-colors duration-150 ${on ? 'bg-gold text-on-gold' : ''}`}><t.icon size={20} strokeWidth={on ? 2 : 1.7} aria-hidden />{t.to === '/dashboard' && waiting > 0 && <span className="absolute -top-0.5 right-1.5 grid h-[18px] min-w-[18px] place-items-center rounded-full border-2 border-surface bg-primary px-0.5 text-[11px] leading-none text-on-primary tabular-nums"><span className="sr-only">, waiting for you: </span>{waiting}</span>}</span>{t.label}</Link>); })}
    </nav>
  );
}
/** The whole menu, behind the button at the top left. */
function SideMenu({ onClose, onAssistant }: { onClose: () => void; onAssistant: () => void }) {
  return (
    <Dialog.Root open onOpenChange={(o) => !o && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fade-in fixed inset-0 z-40 bg-frame/55" />
        <Dialog.Content aria-describedby={undefined} className="slide-in-left on-dark safe-top fixed inset-y-0 left-0 z-50 flex w-[min(300px,86vw)] flex-col lacquer text-white shadow-float outline-none">
          <Dialog.Title className="sr-only">Menu</Dialog.Title>
          <div className="flex h-16 shrink-0 items-center justify-between pr-2 pl-5"><Logo className="text-[15px]!" /><Dialog.Close className="btn btn-icon text-white! hover:bg-white/10!" aria-label="Close menu"><X size={20} aria-hidden /></Dialog.Close></div>
          <nav aria-label="Main" className="scroll flex-1 overscroll-contain px-3 pt-1"><NavList onPick={onClose} /></nav>
          <div className="safe-bottom border-t border-white/20 px-3 pt-3"><button className="flex h-12 w-full items-center gap-3 rounded-md px-2.5 text-base font-medium hover:bg-white/10" onClick={onAssistant}><Sparkles size={18} strokeWidth={1.7} className="text-gold" aria-hidden />Assistant</button><ThemeMenu side="top" align="start" className="flex h-12 w-full items-center gap-3 rounded-md px-2.5 text-base font-medium hover:bg-white/10"><Palette size={18} strokeWidth={1.7} className="text-gold" aria-hidden />Theme</ThemeMenu></div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

const menu = 'fade-in z-50 rounded-[12px] border border-line bg-surface shadow-float outline-none';
function NextForYou() {
  const { data } = useGet<{ label: string; context: string; href: string }[]>('/me/next'), [open, setOpen] = useState(false);
  if (!data) return <span className="text-sm text-muted">Checking what needs you…</span>;
  const first = data[0];
  if (!first) return <p className="flex items-center gap-1.5 text-sm text-muted"><CircleCheck size={15} className="text-green" aria-hidden />Nothing is waiting for you</p>;
  return (
    <div className="flex min-w-0 items-center gap-1.5" data-testid="next">
      <span className="label shrink-0 max-xl:sr-only">Next for you</span>
      <Link to={first.href} className="flex h-10 min-w-0 items-center gap-2 rounded-md bg-primary-tint px-3.5 max-sm:shrink-0 max-sm:px-2.5 text-sm font-medium text-primary-dark transition-colors duration-150 hover:bg-primary hover:text-on-primary"><span className="truncate max-sm:sr-only">{first.label}</span><span className="sm:hidden" aria-hidden>Next</span><span className="shrink-0 font-normal max-lg:hidden">{first.context}</span><ArrowRight size={14} className="shrink-0" aria-hidden /></Link>
      {data.length > 1 && <Popover.Root open={open} onOpenChange={setOpen}><Popover.Trigger className="btn btn-quiet px-2">{data.length - 1} more<Chevron /></Popover.Trigger><Popover.Portal><Popover.Content align="start" sideOffset={4} className={`${menu} max-h-96 w-80 overflow-auto p-1`}>{data.slice(1).map((d) => <Link key={d.href + d.label} to={d.href} onClick={() => setOpen(false)} className="flex items-center justify-between gap-3 rounded px-2.5 py-1.5 text-sm hover:bg-primary-tint"><span>{d.label}</span><span className="shrink-0 text-xs text-muted">{d.context}</span></Link>)}</Popover.Content></Popover.Portal></Popover.Root>}
    </div>
  );
}
function useSearch() {
  const [q, setQ] = useState(''), [hits, setHits] = useState<{ kind: string; label: string; note: string; href: string }[] | null>(null);
  useEffect(() => {
    if (q.trim().length < 2) return setHits(null);
    let live = true; const t = setTimeout(() => get<any[]>(`/search?q=${encodeURIComponent(q)}`).then((r) => live && setHits(r)).catch(() => {}), 200);
    return () => { live = false; clearTimeout(t); };
  }, [q]);
  return { q, setQ, hits, setHits };
}
function PhoneSearch() {
  const [open, setOpen] = useState(false), { q, setQ, hits } = useSearch(), nav = useNavigate(), close = () => { setOpen(false); setQ(''); };
  return (
    <Dialog.Root open={open} onOpenChange={(o) => (o ? setOpen(true) : close())}>
      <Dialog.Trigger className="btn btn-icon text-white! active:bg-white/10!" aria-label="Search everything"><Search size={20} aria-hidden /></Dialog.Trigger>
      <Dialog.Portal><Dialog.Content aria-describedby={undefined} className="fade-in fixed inset-0 z-50 flex flex-col bg-surface outline-none" style={{ bottom: 'var(--kb)' }}>
        <Dialog.Title className="sr-only">Search everything</Dialog.Title>
        <div className="on-dark safe-top bg-frame"><div className="flex h-14 items-center gap-1 pr-4 pl-1.5"><Dialog.Close className="btn btn-icon text-white! active:bg-white/10!" aria-label="Close search"><ArrowLeft size={20} aria-hidden /></Dialog.Close><input type="search" enterKeyHint="search" aria-label="Search everything" placeholder="Packs, tasks, documents, aircraft" className="input" autoFocus value={q} onChange={(e) => setQ(e.target.value)} /></div></div>
        <div className="scroll flex-1 overscroll-contain" aria-live="polite">{hits?.map((h) => <button key={h.kind + h.href} className="flex min-h-15 w-full items-center gap-3 border-b border-line px-5 py-2.5 text-left active:bg-primary-tint" onClick={() => { close(); nav(h.href); }}><span className="min-w-0 flex-1"><span className="block font-medium">{h.label}</span><span className="block text-sm text-muted">{h.kind}{h.note && `, ${h.note}`}</span></span><ArrowRight size={16} className="shrink-0 text-primary" aria-hidden /></button>)}
          {hits && !hits.length && <p className="p-5 text-muted">Nothing matches “{q}”.</p>}{!hits && <p className="p-5 text-muted">Type two or more letters of a pack, task, document or aircraft.</p>}</div>
      </Dialog.Content></Dialog.Portal>
    </Dialog.Root>
  );
}
function GlobalSearch() {
  const { q, setQ, hits, setHits } = useSearch(), box = useRef<HTMLDivElement>(null), nav = useNavigate();
  const go = (href: string) => { setQ(''); setHits(null); nav(href); };
  const move = (e: React.KeyboardEvent, d: number) => { e.preventDefault(); const els = [...box.current!.querySelectorAll<HTMLElement>('input,[data-hit]')]; els[(els.indexOf(document.activeElement as HTMLElement) + d + els.length) % els.length]?.focus(); };
  return (
    <div ref={box} className="relative w-52 shrink max-md:hidden 2xl:w-72" onKeyDown={(e) => { if (e.key === 'ArrowDown') move(e, 1); if (e.key === 'ArrowUp') move(e, -1); if (e.key === 'Escape') { setQ(''); setHits(null); } }} onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && setHits(null)}>
      <Search size={14} className="absolute top-1/2 left-2.5 -translate-y-1/2 text-muted" aria-hidden /><input type="search" aria-label="Search everything" placeholder="Search" className="input pl-8 text-sm" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && hits?.[0] && go(hits[0].href)} />
      {hits && <div className={`${menu} absolute top-11 right-0 max-h-96 w-96 overflow-auto p-1`}>{hits.map((h) => <button key={h.kind + h.href} data-hit className="flex w-full items-center gap-2 rounded px-2.5 py-1.5 text-left text-sm hover:bg-primary-tint focus:bg-primary-tint" onClick={() => go(h.href)}><span className="w-20 shrink-0 text-xs text-muted">{h.kind}</span><span className="min-w-0 flex-1 truncate">{h.label}</span><span className="shrink-0 text-xs text-muted">{h.note}</span></button>)}{!hits.length && <p className="p-3 text-sm text-muted">Nothing matches “{q}”.</p>}</div>}
    </div>
  );
}
function Account({ phone }: { phone?: boolean }) {
  const { user } = useMe(), nav = useNavigate(), loc = useLocation(), [change, setChange] = useState(false);
  if (!user) return null;
  const item = 'flex h-10 phone:h-12 cursor-pointer items-center gap-3 rounded-[7px] px-3 text-sm outline-none data-highlighted:bg-primary-tint';
  return (
    <>
      <DropdownMenu.Root>
        <DropdownMenu.Trigger className={phone ? 'grid size-11 shrink-0 place-items-center rounded-full' : 'flex h-10 items-center gap-2.5 rounded-md px-1.5 text-left transition-colors duration-150 hover:bg-neutral-tint'}><span className={phone ? 'rounded-full ring-1 ring-gold' : 'contents'}><Avatar name={user.name} size={phone ? 'size-8 text-xs' : 'size-9 text-xs'} /></span><span className={phone ? 'sr-only' : ''}><span className="block text-sm leading-[18px] font-medium whitespace-nowrap">{user.name}</span><span className="block text-xs leading-4 whitespace-nowrap text-muted">{ROLES[user.role]}</span></span>{!phone && <Chevron />}</DropdownMenu.Trigger>
        <DropdownMenu.Portal><DropdownMenu.Content align="end" sideOffset={6} className={`${menu} w-56 p-1.5`}>
          {phone && <DropdownMenu.Label className="mb-1 border-b border-line px-3 pt-1.5 pb-2.5"><span className="block font-medium">{user.name}</span><span className="block text-sm text-muted">{ROLES[user.role]}</span></DropdownMenu.Label>}
          <DropdownMenu.Item className={item} onSelect={() => setChange(true)}><UserRoundCog size={16} strokeWidth={1.7} aria-hidden />Switch user</DropdownMenu.Item>
          {!phone && <DropdownMenu.Item className={item} onSelect={() => { phonePlace.set(loc.pathname + loc.search); nav('/mobile'); }}><Smartphone size={16} strokeWidth={1.7} aria-hidden />Mobile view</DropdownMenu.Item>}
          <DropdownMenu.Item className={item} onSelect={async () => { await api('DELETE', '/session'); nav('/'); queryClient.clear(); location.assign('/'); }}><LogOut size={16} strokeWidth={1.7} aria-hidden />Sign out</DropdownMenu.Item>
        </DropdownMenu.Content></DropdownMenu.Portal>
      </DropdownMenu.Root>
      {change && <SignInDialog current={user.id} onClose={() => setChange(false)} />}
    </>
  );
}
