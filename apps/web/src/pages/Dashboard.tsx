import { Activity, ArrowRight, ChartColumn, Plane, SquareKanban, Users, CalendarClock, CalendarX, CircleCheck, ClipboardList, FileDiff, PenLine, Plus, Wrench } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { DEFECT_STATUS, DUE_STATUS, PACK_STATUS, ROLES, SEVERITIES, TASK_STATUS, type Overview, type TaskStatus } from '@mp/shared';
import { fmtDate, fmtTime, plural, useGet, useMe } from '../lib/api.ts';
import { PackForm } from '../components/forms.tsx';
import { usePhone } from '../components/mobile.tsx';
import { Avatar, Card, Item, Reg, SOLID, When } from '../components/cells.tsx';
import { Kpis, trend } from '../components/Kpis.tsx';
import { Badge, Bar, Loading, PageHeader, Problem, Status } from '../components/ui.tsx';

const None = ({ children }: { children: ReactNode }) => <p className="flex items-center gap-2 py-3 text-sm text-muted"><CircleCheck size={16} className="shrink-0 text-green" aria-hidden />{children}</p>;
const row = '-mx-2 flex items-center gap-3 border-t border-line px-2 py-2.5 text-sm transition-colors duration-150 hover:bg-primary-tint';

export function DashboardPage() {
  const { data: o, error } = useGet<Overview>('/overview'), { user, can } = useMe(), next = useGet<{ label: string; context: string; href: string }[]>('/me/next').data, [create, setCreate] = useState(false), phone = usePhone();
  if (error && !o) return <Problem error={error} />;
  const over = (o?.team ?? []).filter((p) => p.assigned > p.available || p.expired).length;
  const figures = (
      <Kpis items={[
        { label: 'Overdue', value: o?.due.overdue, note: o ? `${o.due.unplannedOverdue} not planned` : '', icon: CalendarX, tone: 'red', graph: trend('Overdue', o, 'overdue'), to: '/due?status=overdue' },
        { label: 'Due in 7 days', value: o?.due.due7, note: o ? `${o.due.due30} more in 30 days` : '', icon: CalendarClock, tone: 'amber', graph: trend('Due in 7 days', o, 'due7'), to: '/due?status=due7' },
        { label: 'Open work packs', value: o?.openPacks, note: o ? (o.latePacks ? `${o.latePacks} past planned end` : 'All on time') : '', icon: ClipboardList, tone: 'green', graph: trend('Open work packs', o, 'openPacks'), to: '/packs?status=open' },
        { label: 'Awaiting sign-off', value: o?.tasks.awaiting_signoff, note: 'tasks to sign', icon: PenLine, tone: 'amber', graph: trend('Awaiting sign-off', o, 'task.awaiting_signoff'), to: '/progress?status=awaiting_signoff' },
        { label: 'Open defects', value: o?.unresolved, note: o ? `${o.majorOpen} major or critical` : '', icon: Wrench, tone: 'red', graph: trend('Open defects', o, 'unresolved'), to: '/review?tab=defects&status=unresolved' },
        { label: 'Document changes', value: o?.flagged, note: 'tasks to review', icon: FileDiff, tone: 'amber', graph: trend('Document changes', o, 'flagged'), to: '/progress?flagged=1&view=table' },
      ]} />
  );
  const header = <PageHeader title="Dashboard" help="dashboard" create={can('planning.manage') && { label: 'Create work pack', onClick: () => setCreate(true) }} tools={<><span className="text-sm text-muted">{o && fmtDate(o.today)}</span>{can('planning.manage') && <button className="btn btn-primary" onClick={() => setCreate(true)}><Plus size={16} aria-hidden />Create work pack</button>}</>} />;
  const signing = o && <Card title="Waiting to sign" icon={PenLine} to="/progress?status=awaiting_signoff">
            {o.toSign.length ? <ul className="-mt-2.5 [&>li:first-child>a]:border-t-0">{o.toSign.slice(0, phone ? 3 : 6).map((k) => <li key={k.id}><Link to={`/progress?task=${k.id}`} className={row}><span className="min-w-0 flex-1"><span className="block truncate text-base">{k.title}</span><span className="text-muted">{k.packNumber}, {k.registration}{k.by && `, by ${k.by}`}</span></span></Link></li>)}</ul> : <None>Nothing is waiting for a signature.</None>}
          </Card>;
  // A phone starts with what this person has to do. The fleet, team and audit trail are one press away.
  if (phone) return (
    <div className="flex flex-col gap-3.5 px-4 pt-3.5 pb-24">
      {header}
      <section aria-label="Next for you" className="on-dark -mx-4 -mt-3.5 bg-frame px-4 pt-2 pb-4 text-white">
        <h2 className="text-[24px] leading-8">{next?.length ? 'Next for you' : next ? 'Nothing is waiting for you' : 'Checking what needs you…'}</h2>
        <p className="text-sm text-white/80">{user && `${user.name}, ${ROLES[user.role].toLowerCase()}`}{o && `, ${fmtDate(o.today)}`}</p>
        {!!next?.length && <ul className="mt-3 overflow-hidden rounded-lg bg-surface text-ink">{next.map((n) => <li key={n.href + n.label} className="border-b border-line last:border-0"><Link to={n.href} className="flex min-h-14 items-center gap-3 px-4 py-2.5 active:bg-primary-tint"><span className="min-w-0 flex-1"><span className="block font-medium">{n.label}</span><span className="block text-sm text-muted">{n.context}</span></span><ArrowRight size={17} className="shrink-0 text-primary" aria-hidden /></Link></li>)}</ul>}
      </section>
      {figures}
      {!o ? <Loading /> : <>
        {o.toSign.length > 0 && signing}
        <Card title="Open work packs" icon={ClipboardList} to="/packs?status=open">{o.livePacks.length ? <ul className="-mt-4 -mb-5">{o.livePacks.map((p) => <li key={p.id} className="-mx-4 border-b border-line last:border-0"><Link to={`/packs/${p.id}`} className="flex px-4 py-3.5 active:bg-primary-tint"><Item top={<><Reg>{p.registration}</Reg><span className="ref">{p.number}</span></>} badge={<Status of={PACK_STATUS} value={p.status} />} title={p.title}><span className="tabular-nums">{p.done} of {p.total} tasks</span><span>Ends <When date={p.plannedEnd} inline /></span></Item></Link></li>)}</ul> : <None>No work packs are open.</None>}</Card>
        <Card title="Due forecast" icon={ChartColumn} to="/due" link="Due list"><Forecast o={o} /></Card>
        <nav aria-label="More" className="panel overflow-hidden">{([['/aircraft', Plane, 'Fleet', `${o.fleet.length} aircraft`], ['/progress?view=team', Users, 'Team load', over ? `${over} to check` : 'All within hours'], ['/review?tab=defects', Wrench, 'Defects', `${o.unresolved} open`], ['/reports?tab=audit', Activity, 'Recent activity', `${o.changesThisWeek} this week`]] as const).map(([to, Icon, label, note]) => <Link key={to} to={to} className="flex min-h-14 items-center gap-3 border-b border-line px-4 last:border-0 active:bg-primary-tint"><Icon size={19} strokeWidth={1.7} className="shrink-0 text-primary" aria-hidden /><span className="flex-1 font-medium">{label}</span><span className="text-sm text-muted">{note}</span><ArrowRight size={16} className="shrink-0 text-primary" aria-hidden /></Link>)}</nav>
      </>}
      {create && <PackForm onClose={() => setCreate(false)} />}
    </div>
  );
  return (
    <div className="flex flex-col gap-4 px-7 pb-7">
      {header}
      {figures}
      {!o ? <Loading /> : <>
        <div className="grid gap-4 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
          <Card title="Next for you" icon={CircleCheck}>
            <p className="pb-3 text-sm text-muted">{user && `${user.name}, ${ROLES[user.role].toLowerCase()}`}</p>
            {next?.length ? <ul>{next.slice(0, 5).map((n) => <li key={n.href + n.label}><Link to={n.href} className={row}><span className="min-w-0 flex-1 text-base">{n.label}</span><span className="text-muted">{n.context}</span><ArrowRight size={15} className="shrink-0 text-primary" aria-hidden /></Link></li>)}</ul> : next && <None>Nothing is waiting for you.</None>}
            {next && next.length > 5 && <p className="border-t border-line pt-3 text-sm text-muted">{next.length - 5} more in the bar at the top</p>}
          </Card>
          <Card title="Due forecast" icon={ChartColumn} to="/due" link="Open due list"><Forecast o={o} /></Card>
        </div>
        <div className="grid gap-4 xl:grid-cols-[minmax(0,8fr)_minmax(0,4fr)]">
          <div className="flex min-w-0 flex-col gap-4">
          <Card title="Open work packs" icon={ClipboardList} to="/packs?status=open">
            {o.livePacks.length ? <Table head={['Pack', 'Work', 'Stage', 'Tasks done', 'Planned end']}>{o.livePacks.map((p) => <tr key={p.id}><Td><Link className="link ref whitespace-nowrap" to={`/packs/${p.id}`}>{p.number}</Link></Td><Td><span className="block font-medium">{p.title}</span><span className="text-xs text-muted">{p.registration}</span></Td><Td><Status of={PACK_STATUS} value={p.status} /></Td><Td><span className="flex items-center gap-2 whitespace-nowrap tabular-nums"><Bar value={p.done} max={p.total} label={`${p.done} of ${p.total} tasks done`} />{p.done} of {p.total}</span></Td><Td>{p.plannedEnd < o.today ? <span className="whitespace-nowrap text-red">{fmtDate(p.plannedEnd)}, late</span> : <span className="whitespace-nowrap">{fmtDate(p.plannedEnd)}</span>}</Td></tr>)}</Table> : <None>No work packs are open.</None>}
          </Card>
          <Card title="Fleet" icon={Plane} to="/aircraft" className="flex-1">
            <Table head={['Aircraft', 'Next due', 'Overdue', 'Due in 7 days', 'Open packs', 'Defects']} right={2}>{o.fleet.map((a) => <tr key={a.id}><Td><Link className="link" to={`/due?aircraftId=${a.id}`}><Reg>{a.registration}</Reg></Link><span className="mt-1 block text-xs whitespace-nowrap text-muted">{a.type}, {a.active ? a.base : 'inactive'}</span></Td><Td>{a.next ? <><span className="block">{a.next.title}</span><span className={`text-xs ${a.next.status === 'overdue' ? 'text-red' : 'text-muted'}`}>{fmtDate(a.next.date)}, {DUE_STATUS[a.next.status].label.toLowerCase()}</span></> : 'Nothing due'}</Td>
              <Num n={a.overdue} to={`/due?aircraftId=${a.id}&status=overdue`} bad /><Num n={a.due7} to={`/due?aircraftId=${a.id}&status=due7`} /><Num n={a.openPacks} to={`/packs?aircraftId=${a.id}&status=open`} /><Num n={a.openDefects} to={`/review?tab=defects&aircraftId=${a.id}&status=unresolved`} /></tr>)}</Table>
          </Card>
          </div>
          <div className="flex min-w-0 flex-col gap-4">
          <Card title="Tasks by status" icon={SquareKanban} to="/progress" link="Open board"><TaskCounts o={o} /></Card>
          {signing}
          <Card title="Defects" icon={Wrench} to="/review?tab=defects" className="flex-1">
            <p className="pb-3 text-sm text-muted">{o.defects.open} open, {o.defects.rectified} to verify, {o.defects.deferred} deferred</p>
            {o.openDefects.length ? <ul>{o.openDefects.slice(0, 5).map((d) => <li key={d.id}><Link to={`/review?tab=defects&defect=${d.id}`} className={row}><span className="min-w-0 flex-1"><span className="block truncate text-base">{d.title}</span><span className="text-muted">{d.number}, {d.registration}, {SEVERITIES[d.severity as 'minor'].toLowerCase()}</span></span><Status of={DEFECT_STATUS} value={d.status} /></Link></li>)}</ul> : <None>Every defect is settled.</None>}
          </Card>
          </div>
        </div>
        <div className="grid gap-4 lg:grid-cols-2">
          <Card title="Team" icon={Users} to="/progress?view=team" link="Team load">
            <p className="pb-3 text-sm text-muted">{over ? `${plural(over, 'person').replace('persons', 'people')} ${over === 1 ? 'needs' : 'need'} attention` : 'Everyone is within their hours'}</p>
            <ul>{o.team.map((p) => <li key={p.id}><Link to={`/progress?person=${p.id}`} className={row}><Avatar name={p.name} size="size-8 text-xs" /><span className="min-w-0 flex-1 truncate text-base">{p.name}</span>{p.expired ? <Badge tone="red">Authorisation expired</Badge> : <><Bar value={p.assigned} max={p.available} label={`${p.assigned} of ${p.available} hours assigned`} /><span className={`w-24 text-right tabular-nums ${p.assigned > p.available ? 'text-amber' : 'text-muted'}`}>{p.assigned} of {p.available} h</span></>}</Link></li>)}</ul>
          </Card>
          <Card title="Recent activity" icon={Activity} to="/reports?tab=audit" link="Audit trail">
            <p className="pb-3 text-sm text-muted">{plural(o.changesThisWeek, 'change')} in the last 7 days</p>
            <ul>{o.activity.slice(0, 5).map((e) => <li key={e.id} className="flex items-center gap-3 border-t border-line py-2.5 text-sm"><Avatar name={e.userName} size="size-8 text-xs" /><span className="min-w-0 flex-1"><span className="block truncate text-base">{e.action}: {e.recordLabel}</span><span className="text-muted">{e.userName}</span></span><span className="shrink-0 text-muted tabular-nums">{fmtTime(e.createdAt)}</span></li>)}</ul>
          </Card>
        </div>
      </>}
      {create && <PackForm onClose={() => setCreate(false)} />}
    </div>
  );
}
const Td = ({ children, right }: { children: ReactNode; right?: boolean }) => <td className={`border-t border-line py-2.5 pr-4 align-middle last:pr-0 ${right ? 'text-right' : ''}`}>{children}</td>;
const Num = ({ n, to, bad }: { n: number; to: string; bad?: boolean }) => <Td right>{n ? <Link to={to} className={`tabular-nums underline-offset-3 hover:underline ${bad ? 'text-red' : 'text-primary'}`}>{n}</Link> : <span className="text-muted">0</span>}</Td>;
/** `right` is the first column of numbers. */
const Table = ({ head, right = 99, children }: { head: string[]; right?: number; children: ReactNode }) => <div className="scroll overflow-x-auto" tabIndex={0} role="region" aria-label={`${head[0]} table`}><table className="w-full text-sm"><thead><tr>{head.map((h, i) => <th key={h} scope="col" className={`pr-4 pb-2 text-xs font-medium whitespace-nowrap text-muted last:pr-0 ${i >= right ? 'text-right' : 'text-left'}`}>{h}</th>)}</tr></thead><tbody className="[&>tr]:transition-colors [&>tr:hover]:bg-primary-tint/60">{children}</tbody></table></div>;

function TaskCounts({ o }: { o: Overview }) {
  const keys = (Object.keys(TASK_STATUS) as TaskStatus[]).filter((s) => s !== 'not_required'), max = Math.max(...keys.map((s) => o.tasks[s]), 1);
  return <ul>{keys.map((s) => <li key={s}><Link to={`/progress?status=${s}`} className="grid grid-cols-[136px_minmax(0,1fr)_28px] items-center gap-3 border-t border-line py-[11px] text-sm hover:text-primary"><span><Status of={TASK_STATUS} value={s} /></span><span className="h-2.5"><span className={`block h-full rounded-r ${SOLID[TASK_STATUS[s].tone].split(' ')[0]}`} style={{ width: `${(o.tasks[s] / max) * 100}%` }} /></span><span className="text-right text-base tabular-nums">{o.tasks[s]}</span></Link></li>)}
    <li><Link to="/progress?person=none" className="flex items-center justify-between border-t border-line pt-3 text-sm hover:text-primary"><span>Not assigned to anyone</span><span className={`text-base tabular-nums ${o.unassigned ? 'text-amber' : ''}`}>{o.unassigned}</span></Link></li></ul>;
}

/** Bars by week. The filled part is already in a work pack; the pale part still needs planning. */
function Forecast({ o }: { o: Overview }) {
  const [at, setAt] = useState<number | null>(null);
  const bars = [{ label: 'Overdue', full: 'Overdue', count: o.due.overdue, planned: o.due.overdue - o.due.unplannedOverdue, late: true, to: '/due?status=overdue' },
    ...o.forecast.map((w, i) => ({ label: i ? fmtDate(w.from).replace(/ \d{4}$/, '') : '7 days', full: i ? `${fmtDate(w.from)} to ${fmtDate(w.to)}` : `Today to ${fmtDate(w.to)}`, count: w.count, planned: w.planned, late: false, to: i ? '/due?sort=projectedDate&dir=asc' : '/due?status=due7' }))];
  const max = Math.max(...bars.map((b) => b.count), 1);
  return (
    <div>
      <div className="flex flex-wrap gap-x-5 gap-y-1 pb-3 text-sm text-muted"><span className="flex items-center gap-2"><span className="size-2.5 rounded-sm bg-primary" />In a work pack</span><span className="flex items-center gap-2"><span className="size-2.5 rounded-sm border border-primary bg-primary-tint" />Not planned yet</span></div>
      <ul className="grid h-[208px] grid-cols-9 items-end gap-2 max-sm:gap-1">{bars.map((b, i) => (
        <li key={b.label} className="relative h-full">
          <Link to={b.to} onMouseEnter={() => setAt(i)} onMouseLeave={() => setAt(null)} onFocus={() => setAt(i)} onBlur={() => setAt(null)} className="flex h-full flex-col justify-end rounded-md px-0.5 transition-colors duration-150 hover:bg-bg">
            <span className={`text-center text-sm tabular-nums ${b.late && b.count ? 'text-red' : ''}`}>{b.count}</span>
            <span className="mx-auto mt-1 flex w-full max-w-9 flex-col gap-0.5" style={{ height: `${(b.count / max) * 138}px` }}>{b.count > b.planned && <span className={`min-h-0 rounded-t border ${b.late ? 'border-red bg-red-tint' : 'border-primary bg-primary-tint'}`} style={{ flex: b.count - b.planned }} />}{b.planned > 0 && <span className={`min-h-0 ${b.count === b.planned ? 'rounded-t' : ''} ${b.late ? 'bg-red' : 'bg-primary'}`} style={{ flex: b.planned }} />}</span>
            <span className="h-7 truncate border-t border-control pt-1.5 text-center text-xs text-muted">{b.label}</span>
            <span className="sr-only">: {b.count - b.planned} not planned</span>
          </Link>
          {at === i && <span role="presentation" className={`pointer-events-none absolute top-0 z-10 rounded-md bg-tip px-3 py-2 text-xs whitespace-nowrap text-white shadow-float ${i > 5 ? 'right-0' : 'left-0'}`}><span className="block">{b.full}</span>{b.planned} in a work pack, {b.count - b.planned} not planned</span>}
        </li>))}</ul>
    </div>
  );
}
