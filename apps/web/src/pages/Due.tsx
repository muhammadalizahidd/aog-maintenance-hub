import { CalendarClock, CalendarDays, CalendarX, ClipboardPen, Download, Plus, Upload } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { DUE_STATUS, PACK_STATUS, SOURCES, type DueItem, type PackSummary } from '@mp/shared';
import { api, downloadCsv, fmtDate, parseCsv, plural, post, toast, useAct, useList, useMe, useUrl } from '../lib/api.ts';
import { DueForm, PackForm, useAircraft } from '../components/forms.tsx';
import { Kpis, useOverview, trend } from '../components/Kpis.tsx';
import { Toolbar, usePhone } from '../components/mobile.tsx';
import { Item, Left, Reg, When, Work } from '../components/cells.tsx';
import { Badge, Confirm, DataTable, Drawer, Filter, More, Page, PageHeader, SearchBox, Status, opts, type Column } from '../components/ui.tsx';

export function DuePage() {
  const url = useUrl(), { can } = useMe(), manage = can('planning.manage'), nav = useNavigate(), { run, busy } = useAct(), phone = usePhone();
  const params = Object.fromEntries(['q', 'aircraftId', 'status', 'source', 'planned', 'sort', 'dir'].map((k) => [k, url.get(k)]));
  const { data, isPending, error } = useList<DueItem>('/due-items', params), planes = useAircraft(), o = useOverview();
  const [sel, setSel] = useState(new Set<string>()), [form, setForm] = useState<DueItem | 'new' | null>(null), [pack, setPack] = useState<DueItem[] | null>(null), [add, setAdd] = useState(false), [del, setDel] = useState<DueItem | null>(null), [imp, setImp] = useState(false);
  const rows = data?.rows ?? [], chosen = rows.filter((r) => sel.has(r.id)), plane = chosen[0]?.aircraftId;
  useEffect(() => setSel(new Set()), [url.get('aircraftId'), url.get('planned')]);
  const drafts = useList<PackSummary>('/work-packs', { status: 'draft', aircraftId: plane }, add).data?.rows ?? [];
  const columns: Column<DueItem>[] = [
    { key: 'ref', label: 'Reference', render: (r) => <span className="ref">{r.ref}</span> }, { key: 'registration', label: 'Aircraft', render: (r) => <Reg>{r.registration}</Reg> },
    { key: 'title', label: 'Task', className: 'min-w-60', render: (r) => <Work title={r.title} sub={`ATA ${r.ata}, ${r.skill}`} skill={r.skill} /> }, { key: 'source', label: 'Source', render: (r) => SOURCES[r.source as keyof typeof SOURCES], className: 'max-2xl:hidden whitespace-nowrap' }, { key: 'limitLabel', label: 'Limit', sort: false, className: 'max-lg:hidden whitespace-nowrap' },
    { key: 'daysLeft', label: 'Remaining', right: true, render: (r) => <Left limit={r.limitLabel} left={r.remainingLabel} tone={DUE_STATUS[r.status].tone} /> }, { key: 'projectedDate', label: 'Due', render: (r) => <When date={r.projectedDate} /> },
    { key: 'status', label: 'Status', sort: false, render: (r) => <Status of={DUE_STATUS} value={r.status} /> }, { key: 'packNumber', label: 'Work pack', render: (r) => (r.packId ? <Link className="link ref whitespace-nowrap" to={`/packs/${r.packId}?task=${r.taskId}`}>{r.packNumber}</Link> : <span className="whitespace-nowrap text-muted">Not planned</span>) },
    ...(manage ? [{ key: 'm', label: '', sort: false, className: 'py-0!', render: (r: DueItem) => <More label={`Actions for ${r.ref}`} items={[{ label: 'Edit', onSelect: () => setForm(r) }, { label: 'Duplicate', onSelect: () => run(() => post(`/due-items/${r.id}/duplicate`), 'Due item duplicated') }, { label: 'Delete', danger: true, onSelect: () => setDel(r) }]} /> }] : []),
  ];
  const exportCsv = () => downloadCsv('due-list', rows.map((r) => ({ ref: r.ref, aircraft: r.registration, title: r.title, limit: r.limitLabel, remaining: r.remainingLabel, due: r.projectedDate, status: DUE_STATUS[r.status].label, pack: r.packNumber })));
  return (
    <Page>
      <PageHeader title="Due list" help="due" create={manage && !chosen.length && { label: 'Add due item', onClick: () => setForm('new') }} more={[{ label: 'Export as CSV', onSelect: exportCsv, hidden: !data }, { label: 'Import from CSV', onSelect: () => setImp(true), hidden: !manage }]} tools={<>
        <button className="btn" disabled={!data} onClick={exportCsv}><Download size={14} aria-hidden />Export</button>
        {manage && <><button className="btn" onClick={() => setImp(true)}><Upload size={14} aria-hidden />Import</button><button className="btn" onClick={() => setForm('new')}><Plus size={14} aria-hidden />Add due item</button></>}
      </>} />
      <Kpis items={[
        { label: 'Overdue', value: o?.due.overdue, note: o ? `${o.due.unplannedOverdue} not planned` : '', icon: CalendarX, tone: 'red', graph: trend('Overdue', o, 'overdue'), filter: { status: 'overdue' } },
        { label: 'Due in 7 days', value: o?.due.due7, note: 'this week', icon: CalendarClock, tone: 'amber', graph: trend('Due in 7 days', o, 'due7'), filter: { status: 'due7' } },
        { label: 'Due in 30 days', value: o?.due.due30, note: 'after this week', icon: CalendarDays, tone: 'green', graph: trend('Due in 30 days', o, 'due30'), filter: { status: 'due30' } },
        { label: 'Not planned', value: o?.due.unplanned, note: o ? `of ${o.due.total} due items` : '', icon: ClipboardPen, tone: 'amber', graph: trend('Not planned', o, 'unplanned'), filter: { planned: 'no' } },
      ]} />
      {chosen.length > 0 && phone && <div className="on-dark safe-bottom fixed inset-x-0 bottom-0 z-[35] lacquer px-4 pt-2 text-white shadow-float"><div className="flex items-center justify-between"><p className="font-medium">{plural(chosen.length, 'item')} for <span className="tabular-nums">{chosen[0]!.registration}</span></p><button className="btn btn-quiet -mr-3 text-white! active:bg-white/10!" onClick={() => setSel(new Set())}>Clear selection</button></div><div className="flex gap-2 pt-1 *:flex-1 *:px-2"><button className="btn btn-ghost" onClick={() => setAdd(true)}>Add to draft pack</button><button className="btn btn-invert" onClick={() => setPack(chosen)}>Create work pack</button></div></div>}
      {chosen.length && !phone ? (
        <div className="flex min-h-9 flex-wrap items-center gap-2 on-dark rounded-md lacquer pl-4 text-sm text-white"><span className="flex-1 font-medium">{plural(chosen.length, 'item')} selected for <span className="tabular-nums">{chosen[0]!.registration}</span></span><button className="btn btn-quiet h-8 text-white hover:bg-white/10" onClick={() => setSel(new Set())}>Clear selection</button><button className="btn btn-ghost h-8" onClick={() => setAdd(true)}>Add to draft pack</button><button className="btn btn-invert mr-1 h-8" onClick={() => setPack(chosen)}>Create work pack</button></div>
      ) : (
        <Toolbar search={<SearchBox placeholder="Search due items" />} keys={['q', 'aircraftId', 'status', 'source', 'planned']} sorts={columns} count={data ? plural(data.total, 'item') : ''}><Filter name="aircraftId" label="Aircraft" options={planes.map((a) => ({ value: a.id, label: a.registration }))} /><Filter name="status" label="Status" options={opts(DUE_STATUS)} /><Filter name="source" label="Source" options={opts(SOURCES)} /><Filter name="planned" label="Planned" options={[{ value: 'no', label: 'Not planned' }, { value: 'yes', label: 'In a work pack' }]} /></Toolbar>
      )}
      <DataTable card={(r) => <Item top={<Reg>{r.registration}</Reg>} badge={<Status of={DUE_STATUS} value={r.status} />} title={r.title}><When date={r.projectedDate} inline /><span>{r.packNumber ?? 'Not planned'}</span><span className="w-full"><span className="ref">{r.ref}</span>, {r.remainingLabel}</span></Item>} alert={(r) => r.status === 'overdue'} caption="Due maintenance" rows={data?.rows} columns={columns} loading={isPending} error={error} openLabel={(r) => `${r.ref} ${r.title}`} onOpen={(r) => (manage ? setForm(r) : r.packId ? nav(`/packs/${r.packId}?task=${r.taskId}`) : undefined)}
        {...(manage && { selected: sel, onSelect: (s: Set<string>) => { const first = rows.find((r) => s.has(r.id)); const same = new Set(rows.filter((r) => s.has(r.id) && r.aircraftId === (plane ?? first?.aircraftId)).map((r) => r.id)); if (same.size < s.size) toast('Selected one aircraft only, because a work pack covers one aircraft.'); setSel(same); }, selectable: (r: DueItem) => (r.packId ? `Already in ${r.packNumber}` : plane && r.aircraftId !== plane ? 'A work pack covers one aircraft' : null) })}
        empty={<><p>No due items match these filters.</p>{manage && <button className="btn mt-3" onClick={() => setForm('new')}>Add due item</button>}</>} />
      {form && <DueForm record={form === 'new' ? undefined : form} onClose={() => setForm(null)} />}
      {pack && <PackForm dueItems={pack} onClose={() => setPack(null)} />}
      {add && chosen[0] && <Drawer title="Add to draft pack" description={`Draft packs for ${chosen[0].registration}`} onClose={() => setAdd(false)}><ul className="space-y-1.5 p-4">{drafts.map((p) => <li key={p.id}><button className="flex w-full items-center gap-3 rounded-md border border-line p-3 text-left hover:border-primary" disabled={busy} onClick={async () => { if (await run(() => post(`/work-packs/${p.id}/due-items`, { dueItemIds: [...sel] }), `Added to ${p.number}`)) nav(`/packs/${p.id}`); }}><span className="flex-1"><span className="font-medium">{p.number}</span> {p.title}</span><Badge>{plural(p.taskCount, 'task')}</Badge></button></li>)}{!drafts.length && <li className="text-muted">There is no draft pack for this aircraft. <button className="link" onClick={() => { setAdd(false); setPack(chosen); }}>Create a work pack</button></li>}</ul></Drawer>}
      {del && <Confirm title={`Delete ${del.ref}?`} action="Delete due item" danger busy={busy} onClose={() => setDel(null)} onConfirm={async () => { await run(() => api('DELETE', `/due-items/${del.id}`), `${del.ref} deleted`); setDel(null); }}>{del.title} will be removed from the due list.</Confirm>}
      {imp && <ImportDrawer onClose={() => setImp(false)} />}
    </Page>
  );
}

const HEAD = ['ref', 'title', 'registration', 'source', 'ata', 'skill', 'estHours', 'intervalFh', 'lastFh', 'intervalFc', 'lastFc', 'intervalDays', 'lastDate'];
function ImportDrawer({ onClose }: { onClose: () => void }) {
  const [rows, setRows] = useState<Record<string, string>[] | null>(null), [check, setCheck] = useState<{ ok: boolean; rows: { ref: string; title: string; registration: string; errors: string[] }[] } | null>(null), { run, busy } = useAct();
  const read = async (text: string) => { const r = parseCsv(text); setRows(r); setCheck(null); try { setCheck(await post('/due-items/import', { rows: r, commit: false })); } catch (e) { toast((e as Error).message, { bad: true }); } };
  return (
    <Drawer title="Import due items" description="Every row is checked first. Nothing is saved until you confirm." onClose={onClose} width={560}>
      <div className="scroll flex-1 space-y-3 p-4"><div className="flex flex-wrap gap-2"><label className="btn btn-primary cursor-pointer focus-within:outline-2 focus-within:outline-primary">Choose CSV file<input type="file" accept=".csv,text/csv" className="sr-only" onChange={async (e) => { const f = e.target.files?.[0]; if (f) await read(await f.text()); }} /></label><button className="btn" onClick={() => downloadCsv('due-items-template', [Object.fromEntries(HEAD.map((h) => [h, '']))])}><Download size={15} aria-hidden />Download blank template</button></div>
        <p className="text-sm text-muted">Columns: <span className="tabular-nums">{HEAD.join(', ')}</span></p>
        {check && <ul className="panel divide-y divide-line text-sm">{check.rows.map((r, i) => <li key={i} className="px-3 py-2"><div className="flex justify-between gap-2"><span><span className="ref">{r.ref || `Row ${i + 1}`}</span> {r.title}</span>{r.errors.length ? <Badge tone="red">Fix</Badge> : <Badge tone="green">Ready</Badge>}</div>{r.errors.map((x) => <p key={x} className="text-xs text-red">{x}</p>)}</li>)}</ul>}</div>
      <div className="foot flex justify-end gap-2 border-t border-line px-4 py-2.5"><button className="btn" onClick={onClose}>Cancel</button><button className="btn btn-primary" disabled={!check?.ok || busy} onClick={async () => { if (await run(() => post('/due-items/import', { rows, commit: true }), `${plural(rows!.length, 'item')} imported`)) onClose(); }}>Import items</button></div>
    </Drawer>
  );
}
