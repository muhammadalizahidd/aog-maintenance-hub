import { CalendarClock, ClipboardList, Clock, Download, History, ListChecks, PackageCheck } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { DUE_STATUS, PACK_STATUS, ROLES, type AuditEvent, type DueStatus, type PackStatus, type Report } from '@mp/shared';
import { plural, fmtDate, downloadCsv, fmtTime, useGet, useList, useUrl } from '../lib/api.ts';
import { usePeople } from '../components/forms.tsx';
import { Kpis, useOverview, trend } from '../components/Kpis.tsx';
import { Toolbar } from '../components/mobile.tsx';
import { Card, Item, Person, SOLID } from '../components/cells.tsx';
import { Badge, DataTable, Filter, Loading, Page, PageHeader, Problem, SearchBox, Status, Tabs } from '../components/ui.tsx';

export function ReportsPage() {
  const tab = useUrl().get('tab') || 'summary';
  const o = useOverview(), pct = o?.work.total ? Math.round((o.work.done / o.work.total) * 100) : 0;
  return <Page><PageHeader title="Reports" help="reports" /><Kpis items={[
    { label: 'Packs closed', value: o?.packs.closed, note: o ? `${o.openPacks} still open` : '', icon: PackageCheck, tone: 'green', graph: trend('Packs closed', o, 'pack.closed'), to: '/packs?status=closed' },
    { label: 'Tasks complete', value: o && `${pct}%`, note: o ? `${o.work.done} of ${o.work.total}, drafts excluded` : '', icon: ListChecks, tone: 'green', graph: trend('Tasks complete', o, 'pct', '%'), to: '/progress?view=table' },
    { label: 'Hours logged', value: o?.hours.logged, note: o ? `of ${o.hours.planned} planned` : '', icon: Clock, tone: 'primary', graph: trend('Hours logged', o, 'logged') },
    { label: 'Changes this week', value: o?.changesThisWeek, note: 'in the audit trail', icon: History, tone: 'primary', graph: trend('Changes this week', o, 'changes'), to: '?tab=audit' },
  ]} /><Tabs value={tab} tabs={[{ value: 'summary', label: 'Operations summary' }, { value: 'audit', label: 'Audit trail' }]} />{tab === 'audit' ? <Audit /> : <Summary />}</Page>;
}
function Summary() {
  const { data: r, error } = useGet<Report>('/reports/summary'), [hover, setHover] = useState<string | null>(null);
  if (error && !r) return <Problem error={error} />;
  if (!r) return <Loading />;
  const max = Math.max(...r.hours.map((h) => Math.max(h.planned, h.logged)), 1), dueMax = Math.max(...Object.values(r.due), 1);
  return (
    <div className="scroll flex flex-1 flex-col gap-3" tabIndex={0} role="region" aria-label="Operations summary">
      <div className="grid flex-1 content-start gap-3 md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <div className="space-y-3">
          <Card title="Due items by status" icon={CalendarClock}><ul className="text-sm">{(Object.keys(DUE_STATUS) as DueStatus[]).map((s) => <li key={s}><Link to={`/due?status=${s}`} className="grid grid-cols-[104px_minmax(0,1fr)_28px] items-center gap-2 rounded py-1 phone:min-h-11 hover:text-primary"><span>{DUE_STATUS[s].label}</span><span className="h-3.5"><span className={`block h-full rounded-r ${SOLID[DUE_STATUS[s].tone].split(' ')[0]}`} style={{ width: `${(r.due[s] / dueMax) * 100}%` }} /></span><span className="text-right font-medium tabular-nums">{r.due[s]}</span></Link></li>)}</ul></Card>
          <Card title="Work packs by status" icon={ClipboardList}><ul className="text-sm">{(Object.keys(PACK_STATUS) as PackStatus[]).map((s) => <li key={s}><Link to={`/packs?status=${s}`} className="flex items-center justify-between rounded py-1 phone:min-h-11 hover:text-primary"><Status of={PACK_STATUS} value={s} /><span className="font-medium tabular-nums">{r.packs[s]}</span></Link></li>)}</ul></Card>
        </div>
        <Card title="Planned and logged hours by pack" icon={Clock}><div className="mb-2"><p className="flex gap-3 text-xs text-muted"><span className="flex items-center gap-1.5"><span className="size-2.5 rounded-sm border border-control bg-neutral-tint" />Planned</span><span className="flex items-center gap-1.5"><span className="size-2.5 rounded-sm bg-primary" />Logged</span></p></div>
          <ul className="text-sm">{r.hours.map((h) => <li key={h.id}><Link to={`/packs/${h.id}`} onMouseEnter={() => setHover(h.id)} onMouseLeave={() => setHover(null)} className="grid grid-cols-[92px_minmax(0,1fr)_96px] items-center gap-3 rounded py-1.5 hover:bg-bg"><span className="font-medium">{h.number}<span className="ref block text-xs font-normal text-muted">{h.registration}</span></span>
            <span className="relative block space-y-0.5" role="img" aria-label={`${h.logged} of ${h.planned} hours logged`}><span className="block h-2.5 rounded-r border border-control bg-neutral-tint" style={{ width: `${(h.planned / max) * 100}%` }} /><span className="block h-2.5 rounded-r bg-primary" style={{ width: `${(h.logged / max) * 100}%` }} />{hover === h.id && <span className="absolute -top-7 left-0 z-10 rounded bg-ink px-2 py-1 text-xs whitespace-nowrap text-white">{PACK_STATUS[h.status].label}, {h.done} of {h.total} tasks complete</span>}</span><span className="text-right tabular-nums">{h.logged} of {h.planned} h</span></Link></li>)}</ul></Card>
      </div>
    </div>
  );
}
const DONE = /^(Signed|Closed|Verified|Acknowledged|Released|Resolved)/, BACK = /^(Blocked|Returned|Deleted|Cancelled|Reopened|Removed)/;
const show = (v: unknown) => (v == null ? '' : Object.entries(v as object).slice(0, 4).map(([k, x]) => `${k.replace(/([A-Z])/g, ' $1').toLowerCase()}: ${typeof x === 'object' && x ? (Array.isArray(x) ? plainList(x) : '…') : String(x ?? 'none')}`).join('; '));
const plainList = (a: unknown[]) => (a.every((x) => typeof x !== 'object') ? a.join(', ') || 'none' : `${a.length} entries`);
function Audit() {
  const url = useUrl(), people = usePeople(), page = Number(url.get('page')) || 1, size = 50;
  const params = { q: url.get('q'), type: url.get('type'), userId: url.get('userId'), from: url.get('from'), to: url.get('to'), packId: url.get('pack') };
  const { data, isPending, error } = useList<AuditEvent>('/audit-events', { ...params, page: String(page), pageSize: String(size) }), set = (k: string) => (v: string) => url.set({ [k]: v, page: null });
  const date = (k: string, label: string) => <label className="flex items-center gap-1.5 text-sm text-muted phone:block phone:text-xs phone:font-medium phone:text-ink">{label}<input type="date" className="input w-36 text-sm phone:mt-1.5 phone:w-full" value={url.get(k)} onChange={(e) => set(k)(e.target.value)} /></label>;
  const exportButton = <button className="btn ml-auto" disabled={!data} onClick={() => downloadCsv('audit-trail', (data?.rows ?? []).map((e) => ({ time: e.createdAt, person: e.userName, role: ROLES[e.role], action: e.action, type: e.recordType, record: e.recordLabel, before: show(e.before), after: show(e.after) })))}><Download size={14} aria-hidden />Export page</button>;
  return (
    <>
      <Toolbar search={<SearchBox placeholder="Search record or action" />} keys={['q', 'type', 'userId', 'from', 'to', 'pack']} extra={exportButton} count={data ? plural(data.total, 'event') : ''}><Filter name="type" label="Record" onChange={set('type')} options={['Work pack', 'Task', 'Document', 'Defect', 'Due item', 'Handover', 'Aircraft', 'Person', 'Template', 'System'].map((v) => ({ value: v, label: v }))} /><Filter name="userId" label="Person" onChange={set('userId')} options={people.map((p) => ({ value: p.id, label: p.name }))} />{date('from', 'From')}{date('to', 'To')}</Toolbar>
      {url.get('pack') && <p className="text-sm">Showing events for one work pack and its tasks. <Link className="link" to={`/packs/${url.get('pack')}`}>Open the pack</Link></p>}
      <DataTable card={(e) => <Item top={<span className="tabular-nums">{fmtTime(e.createdAt)}</span>} badge={<Badge tone={DONE.test(e.action) ? 'green' : BACK.test(e.action) ? 'red' : 'primary'}>{e.action}</Badge>} title={e.recordLabel}><span>{e.recordType}</span><span>{e.userName}</span>{show(e.after) && <span className="line-clamp-2 w-full">{show(e.after)}</span>}</Item>} caption="Audit trail" sortable={false} rows={data?.rows} loading={isPending} error={error} empty="No events match these filters." columns={[{ key: 'createdAt', label: 'Time', render: (e) => <span className="whitespace-nowrap tabular-nums">{fmtTime(e.createdAt)}</span> }, { key: 'userName', label: 'Person', render: (e) => <Person name={e.userName} sub={ROLES[e.role]} /> }, { key: 'action', label: 'Action', render: (e) => <Badge tone={DONE.test(e.action) ? 'green' : BACK.test(e.action) ? 'red' : 'primary'}>{e.action}</Badge> }, { key: 'recordLabel', label: 'Record', render: (e) => <>{e.recordLabel}<span className="block text-xs text-muted">{e.recordType}</span></> }, { key: 'before', label: 'Before', render: (e) => <span className="line-clamp-2 text-muted" title={show(e.before)}>{show(e.before)}</span> }, { key: 'after', label: 'After', render: (e) => <span className="line-clamp-2" title={show(e.after)}>{show(e.after)}</span> }]} />
      {data && data.total > size && <div className="flex items-center justify-end gap-2 text-sm"><span className="text-muted tabular-nums phone:mr-auto">{(page - 1) * size + 1} to {Math.min(page * size, data.total)} of {data.total}</span><button className="btn" disabled={page < 2} onClick={() => url.set({ page: String(page - 1) })}>Previous</button><button className="btn" disabled={page * size >= data.total} onClick={() => url.set({ page: String(page + 1) })}>Next</button></div>}
    </>
  );
}
