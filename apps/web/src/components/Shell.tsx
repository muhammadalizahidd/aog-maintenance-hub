import { ArrowRight, CalendarClock, ChartNoAxesColumn, CircleCheck, ClipboardList, FileText, LayoutDashboard, LogOut, Plane, Search, ShieldCheck, Sparkles, SquareKanban, UserRoundCog, Users } from 'lucide-react';
import { DropdownMenu, Popover } from 'radix-ui';
import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router';
import { ROLES } from '@mp/shared';
import { api, get, queryClient, useGet, useMe, useUrl } from '../lib/api.ts';
import { Assistant } from './Assistant.tsx';
import { TaskPanel } from './TaskPanel.tsx';
import { Logo, Mark } from './Logo.tsx';
import { Avatar } from './cells.tsx';
import { SignInDialog } from './SignInDialog.tsx';
import { Chevron, Drawer, Toaster } from './ui.tsx';

/** Grouped in the order the work happens. */
const NAV = [
  { group: 'Overview', items: [{ to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard }] },
  { group: 'Plan', items: [{ to: '/due', label: 'Due list', icon: CalendarClock }, { to: '/packs', label: 'Work packs', icon: ClipboardList }, { to: '/documents', label: 'Documents', icon: FileText }] },
  { group: 'Carry out', items: [{ to: '/progress', label: 'Progress', icon: SquareKanban }] },
  { group: 'Check', items: [{ to: '/review', label: 'Review', icon: ShieldCheck }, { to: '/reports', label: 'Reports', icon: ChartNoAxesColumn }] },
  { group: 'Set up', items: [{ to: '/aircraft', label: 'Aircraft', icon: Plane }, { to: '/people', label: 'People', icon: Users }] },
];

export function Shell() {
  const [assistant, setAssistant] = useState(false), url = useUrl(), loc = useLocation();
  const taskId = loc.pathname.startsWith('/packs/') ? '' : url.get('task');
  return (
    <div className="grid h-dvh grid-cols-[64px_minmax(0,1fr)] grid-rows-[64px_minmax(0,1fr)] lg:grid-cols-[244px_minmax(0,1fr)]">
      <a href="#main" className="sr-only z-50 rounded-md bg-white p-3 font-medium focus:not-sr-only focus:absolute">Skip to content</a>
      <aside className="on-dark row-span-2 flex min-h-0 flex-col lacquer text-white">
        <Link to="/dashboard" aria-label="Maintenance planning, dashboard" className="flex h-16 shrink-0 items-center px-5 max-lg:justify-center max-lg:px-0"><Logo className="text-[15px]! max-lg:hidden" /><span className="text-gold lg:hidden"><Mark /></span></Link>
        <nav aria-label="Main" className="scroll flex-1 px-3 pt-1">
          {NAV.map((g) => <div key={g.group} className="mb-4"><p className="px-2.5 pb-1 text-xs font-medium text-white/75 max-lg:sr-only">{g.group}</p>{g.items.map((i) => <NavLink key={i.to} to={i.to} title={i.label} className={({ isActive }) => `mb-0.5 flex h-10 items-center gap-3 rounded-md px-2.5 text-base font-medium transition-colors duration-150 max-lg:h-11 max-lg:justify-center max-lg:px-0 ${isActive ? 'bg-gold text-primary-dark' : 'text-white hover:bg-white/10'}`}><i.icon size={18} strokeWidth={1.7} aria-hidden /><span className="max-lg:sr-only">{i.label}</span></NavLink>)}</div>)}
        </nav>
      </aside>
      <header className="flex min-w-0 items-center gap-2.5 px-7 max-md:px-4"><NextForYou /><div className="flex-1" /><GlobalSearch /><button className="btn" aria-pressed={assistant} onClick={() => setAssistant(!assistant)}><Sparkles size={15} className="text-primary" aria-hidden /><span className="max-xl:sr-only">Assistant</span></button><Account /></header>
      <div className="flex min-h-0 min-w-0"><main id="main" tabIndex={-1} className="min-w-0 flex-1 overflow-auto outline-none"><Outlet /></main>{assistant && <Assistant onClose={() => setAssistant(false)} />}</div>
      {taskId && <Drawer title="Task" onClose={() => url.set({ task: null })} width={560}><TaskPanel key={taskId} id={taskId} /></Drawer>}
      <Toaster />
    </div>
  );
}

const menu = 'fade-in z-50 rounded-[12px] border border-line bg-white shadow-float outline-none';
function NextForYou() {
  const { data } = useGet<{ label: string; context: string; href: string }[]>('/me/next'), [open, setOpen] = useState(false);
  if (!data) return <span className="text-sm text-muted">Checking what needs you…</span>;
  const first = data[0];
  if (!first) return <p className="flex items-center gap-1.5 text-sm text-muted"><CircleCheck size={15} className="text-green" aria-hidden />Nothing is waiting for you</p>;
  return (
    <div className="flex min-w-0 items-center gap-1.5" data-testid="next">
      <span className="label shrink-0 max-xl:sr-only">Next for you</span>
      <Link to={first.href} className="flex h-10 min-w-0 items-center gap-2 rounded-md bg-primary-tint px-3.5 max-sm:shrink-0 max-sm:px-2.5 text-sm font-medium text-primary-dark transition-colors duration-150 hover:bg-primary hover:text-white"><span className="truncate max-sm:sr-only">{first.label}</span><span className="sm:hidden" aria-hidden>Next</span><span className="shrink-0 font-normal max-lg:hidden">{first.context}</span><ArrowRight size={14} className="shrink-0" aria-hidden /></Link>
      {data.length > 1 && <Popover.Root open={open} onOpenChange={setOpen}><Popover.Trigger className="btn btn-quiet px-2">{data.length - 1} more<Chevron /></Popover.Trigger><Popover.Portal><Popover.Content align="start" sideOffset={4} className={`${menu} max-h-96 w-80 overflow-auto p-1`}>{data.slice(1).map((d) => <Link key={d.href + d.label} to={d.href} onClick={() => setOpen(false)} className="flex items-center justify-between gap-3 rounded px-2.5 py-1.5 text-sm hover:bg-primary-tint"><span>{d.label}</span><span className="shrink-0 text-xs text-muted">{d.context}</span></Link>)}</Popover.Content></Popover.Portal></Popover.Root>}
    </div>
  );
}
function GlobalSearch() {
  const [q, setQ] = useState(''), [hits, setHits] = useState<{ kind: string; label: string; note: string; href: string }[] | null>(null), box = useRef<HTMLDivElement>(null), nav = useNavigate();
  useEffect(() => {
    if (q.trim().length < 2) return setHits(null);
    let live = true; const t = setTimeout(() => get<any[]>(`/search?q=${encodeURIComponent(q)}`).then((r) => live && setHits(r)).catch(() => {}), 200);
    return () => { live = false; clearTimeout(t); };
  }, [q]);
  const go = (href: string) => { setQ(''); setHits(null); nav(href); };
  const move = (e: React.KeyboardEvent, d: number) => { e.preventDefault(); const els = [...box.current!.querySelectorAll<HTMLElement>('input,[data-hit]')]; els[(els.indexOf(document.activeElement as HTMLElement) + d + els.length) % els.length]?.focus(); };
  return (
    <div ref={box} className="relative w-52 shrink max-md:hidden 2xl:w-72" onKeyDown={(e) => { if (e.key === 'ArrowDown') move(e, 1); if (e.key === 'ArrowUp') move(e, -1); if (e.key === 'Escape') { setQ(''); setHits(null); } }} onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && setHits(null)}>
      <Search size={14} className="absolute top-1/2 left-2.5 -translate-y-1/2 text-muted" aria-hidden /><input type="search" aria-label="Search everything" placeholder="Search" className="input pl-8 text-sm" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && hits?.[0] && go(hits[0].href)} />
      {hits && <div className={`${menu} absolute top-11 right-0 max-h-96 w-96 overflow-auto p-1`}>{hits.map((h) => <button key={h.kind + h.href} data-hit className="flex w-full items-center gap-2 rounded px-2.5 py-1.5 text-left text-sm hover:bg-primary-tint focus:bg-primary-tint" onClick={() => go(h.href)}><span className="w-20 shrink-0 text-xs text-muted">{h.kind}</span><span className="min-w-0 flex-1 truncate">{h.label}</span><span className="shrink-0 text-xs text-muted">{h.note}</span></button>)}{!hits.length && <p className="p-3 text-sm text-muted">Nothing matches “{q}”.</p>}</div>}
    </div>
  );
}
function Account() {
  const { user } = useMe(), nav = useNavigate(), [change, setChange] = useState(false);
  if (!user) return null;
  const item = 'flex h-10 cursor-pointer items-center gap-3 rounded-[7px] px-3 text-sm outline-none data-highlighted:bg-primary-tint';
  return (
    <>
      <DropdownMenu.Root>
        <DropdownMenu.Trigger className="flex h-10 items-center gap-2.5 rounded-md px-1.5 text-left transition-colors duration-150 hover:bg-neutral-tint"><Avatar name={user.name} size="size-9 text-xs" /><span className="max-md:sr-only"><span className="block text-sm leading-[18px] font-medium whitespace-nowrap">{user.name}</span><span className="block text-xs leading-4 whitespace-nowrap text-muted">{ROLES[user.role]}</span></span><Chevron /></DropdownMenu.Trigger>
        <DropdownMenu.Portal><DropdownMenu.Content align="end" sideOffset={6} className={`${menu} w-56 p-1.5`}>
          <DropdownMenu.Item className={item} onSelect={() => setChange(true)}><UserRoundCog size={16} strokeWidth={1.7} aria-hidden />Switch user</DropdownMenu.Item>
          <DropdownMenu.Item className={item} onSelect={async () => { await api('DELETE', '/session'); nav('/'); queryClient.clear(); location.assign('/'); }}><LogOut size={16} strokeWidth={1.7} aria-hidden />Sign out</DropdownMenu.Item>
        </DropdownMenu.Content></DropdownMenu.Portal>
      </DropdownMenu.Root>
      {change && <SignInDialog current={user.id} onClose={() => setChange(false)} />}
    </>
  );
}
