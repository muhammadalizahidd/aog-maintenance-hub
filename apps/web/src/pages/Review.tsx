import { ArrowLeftRight, BadgeCheck, Plus, ShieldCheck, Wrench } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import * as S from '@mp/shared';
import type { Defect, Handover, PackSummary } from '@mp/shared';
import { api, fmtDate, fmtTime, post, useAct, useList, useMe, useUrl } from '../lib/api.ts';
import { DefectForm, FileLink, HandoverForm, TextAction, useAircraft } from '../components/forms.tsx';
import { Kpis, useOverview, trend } from '../components/Kpis.tsx';
import { Fab, Toolbar, usePhone } from '../components/mobile.tsx';
import { Item, Person, Reg, Work } from '../components/cells.tsx';
import { Badge, Confirm, DataTable, Drawer, Fact, Filter, Page, PageHeader, SearchBox, Status, Tabs, opts, type Column } from '../components/ui.tsx';

export function ReviewPage() {
  const url = useUrl(), { user } = useMe(), tab = url.get('tab') || (user?.role === 'qa_reviewer' ? 'qa' : 'defects'), o = useOverview();
  const qa = useList<PackSummary>('/work-packs', { status: 'qa_review' }), open = useList<Defect>('/defects', { status: 'unresolved' }), notes = useList<Handover>('/handovers', { status: 'issued' });
  return (
    <Page>
      <PageHeader title="Review" help="review" />
      <Kpis items={[
        { label: 'Packs for QA', value: o?.packs.qa_review, note: 'ready to check', icon: ShieldCheck, tone: 'amber', graph: trend('Packs for QA', o, 'pack.qa_review'), to: '?tab=qa' },
        { label: 'Open defects', value: o?.defects.open, note: o ? `${o.defects.deferred} deferred` : '', icon: Wrench, tone: 'red', graph: trend('Open defects', o, 'defect.open'), to: '?tab=defects&status=open' },
        { label: 'Fixes to verify', value: o?.defects.rectified, note: 'by a second person', icon: BadgeCheck, tone: 'amber', graph: trend('Fixes to verify', o, 'defect.rectified'), to: '?tab=defects&status=rectified' },
        { label: 'Handovers to acknowledge', value: o?.handovers.issued, note: o ? `${o.handovers.draft} in draft` : '', icon: ArrowLeftRight, tone: 'amber', graph: trend('Handovers to acknowledge', o, 'handover.issued'), to: '?tab=handovers' },
      ]} />
      <Tabs value={tab} tabs={[{ value: 'qa', label: 'Packs for QA', count: qa.data?.total }, { value: 'defects', label: 'Defects', count: open.data?.total }, { value: 'handovers', label: 'Shift handovers', count: notes.data?.total }]} />
      {tab === 'qa' ? <Queue data={qa} /> : tab === 'handovers' ? <Handovers /> : <Defects />}
    </Page>
  );
}
function Queue({ data }: { data: ReturnType<typeof useList<PackSummary>> }) {
  const nav = useNavigate();
  return <DataTable card={(p) => <Item top={<><Reg>{p.registration}</Reg><span className="ref">{p.number}</span></>} badge={p.issues ? <Badge tone="amber">{p.issues} to resolve</Badge> : <Badge tone="green">No concerns</Badge>} title={p.title}><span>{p.taskCount} tasks</span><span>{p.loggedHours} of {p.plannedHours} h</span><span>{p.plannerName}</span></Item>} caption="Packs waiting for QA" sortable={false} rows={data.data?.rows} loading={data.isPending} error={data.error} onOpen={(p) => nav(`/packs/${p.id}`)} openLabel={(p) => p.number} empty={<><p>No packs are waiting for QA.</p><p className="mt-1 text-sm">A pack arrives here when every task is signed and the planner submits it.</p><Link className="btn mt-3" to="/packs?status=in_progress">See packs in progress</Link></>}
    columns={[{ key: 'number', label: 'Pack' }, { key: 'registration', label: 'Aircraft', render: (p) => <Reg>{p.registration}</Reg> }, { key: 'title', label: 'Title', render: (p) => <Work title={p.title} icon={ShieldCheck} /> }, { key: 'plannerName', label: 'Planner', render: (p) => <Person name={p.plannerName} /> }, { key: 'taskCount', label: 'Tasks', right: true }, { key: 'loggedHours', label: 'Hours logged', right: true, render: (p) => `${p.loggedHours} of ${p.plannedHours}` }, { key: 'issues', label: 'Open concerns', render: (p) => (p.issues ? <Badge tone="amber">{p.issues} to resolve</Badge> : <Badge tone="green">None</Badge>) }]} />;
}
function Defects() {
  const url = useUrl(), { can } = useMe(), planes = useAircraft(), phone = usePhone(), [add, setAdd] = useState(false);
  const { data, isPending, error } = useList<Defect>('/defects', Object.fromEntries(['q', 'aircraftId', 'status', 'sort', 'dir'].map((k) => [k, url.get(k)]))), all = useList<Defect>('/defects').data?.rows, d = all?.find((x) => x.id === url.get('defect'));
  const columns: Column<Defect>[] = [{ key: 'number', label: 'Defect' }, { key: 'registration', label: 'Aircraft', render: (x) => <Reg>{x.registration}</Reg> }, { key: 'title', label: 'Title', className: 'min-w-60', render: (x) => <Work title={x.title} sub={S.SEVERITIES[x.severity as 'minor']} icon={Wrench} /> }, { key: 'packNumber', label: 'Work pack', render: (x) => (x.packId ? <Link className="link ref" to={`/packs/${x.packId}?task=${x.taskId}`}>{x.packNumber}</Link> : <span className="text-muted">None</span>) }, { key: 'author', label: 'Raised by', render: (x) => <Person name={x.author} /> }, { key: 'createdAt', label: 'Raised', render: (x) => <span className="whitespace-nowrap">{fmtTime(x.createdAt)}</span> }, { key: 'status', label: 'Status', render: (x) => <Status of={S.DEFECT_STATUS} value={x.status} /> }];
  return (
    <>
      <Toolbar search={<SearchBox placeholder="Search defects" />} keys={['q', 'aircraftId', 'status']} sorts={columns} extra={!phone && can('defect.raise') && <button className="btn btn-primary ml-auto" onClick={() => setAdd(true)}><Plus size={14} aria-hidden />Raise defect</button>}><Filter name="aircraftId" label="Aircraft" options={planes.map((a) => ({ value: a.id, label: a.registration }))} /><Filter name="status" label="Status" options={[{ value: 'unresolved', label: 'Needs action' }, ...opts(S.DEFECT_STATUS)]} /></Toolbar>
      {phone && can('defect.raise') && <Fab label="Raise defect" onClick={() => setAdd(true)} />}
      <DataTable card={(x) => <Item top={<><Reg>{x.registration}</Reg><span className="ref">{x.number}</span></>} badge={<Status of={S.DEFECT_STATUS} value={x.status} />} title={x.title}><span>{S.SEVERITIES[x.severity as 'minor']}</span><span>{x.author}, {fmtTime(x.createdAt)}</span></Item>} caption="Defects" rows={data?.rows} columns={columns} loading={isPending} error={error} activeId={d?.id} onOpen={(x) => url.set({ defect: x.id }, false)} openLabel={(x) => x.number} empty="No defects match these filters." />
      {add && <DefectForm onClose={() => setAdd(false)} />}
      {d && <DefectPanel key={d.id} d={d} onClose={() => url.set({ defect: null })} />}
    </>
  );
}
function DefectPanel({ d, onClose }: { d: Defect; onClose: () => void }) {
  const { user, can } = useMe(), { run, busy } = useAct(), [open, setOpen] = useState<'edit' | 'rectify' | 'defer' | 'delete' | null>(null), close = () => setOpen(null);
  const settled = d.status === 'verified' || d.status === 'deferred', self = d.rectifiedById === user?.id;
  return (
    <Drawer title={`${d.number}: ${d.title}`} onClose={onClose}>
      <div className="scroll flex-1 space-y-4 overscroll-contain p-5 phone:px-4">
        <div className="flex gap-1.5"><Status of={S.DEFECT_STATUS} value={d.status} /><Badge>{S.SEVERITIES[d.severity as 'minor']}</Badge></div>
        <dl className="record grid-cols-2 text-sm"><Fact label="Aircraft"><span className="tabular-nums">{d.registration}</span></Fact><Fact label="ATA chapter">{d.ata}</Fact><Fact label="Raised by">{d.author}, {fmtTime(d.createdAt)}</Fact><Fact label="Related task">{d.packId ? <Link className="link" to={`/packs/${d.packId}?task=${d.taskId}`}>{d.packNumber}: {d.taskTitle}</Link> : 'None'}</Fact></dl>
        <div><p className="label">Description</p><p>{d.description}</p></div>
        {d.rectification && <div><p className="label">Rectification by {d.rectifiedBy}</p><p>{d.rectification}</p></div>}
        {d.verifiedBy && <p className="text-sm">Verified by {d.verifiedBy}</p>}
        {d.deferReason && <div><p className="label">Deferred until {fmtDate(d.deferLimit)}, reference {d.deferRef}</p><p>{d.deferReason}</p><Link className="link text-sm" to={`/due?q=${d.number}`}>Look for it on the due list</Link></div>}
        {d.attachments.length > 0 && <div><p className="label">Files</p>{d.attachments.map((a) => <FileLink key={a.id} file={a} canRemove={!settled && can('defect.raise')} />)}</div>}
      </div>
      <div className="foot flex flex-wrap items-center gap-2 border-t border-line bg-bg px-5 py-3.5 text-sm">
        <p className="min-w-0 flex-1 phone:basis-full">{settled ? 'No further action.' : d.status === 'open' ? 'Next: rectify it, or have a certifying engineer defer it.' : self ? 'Someone other than you must verify this.' : 'Next: a certifying engineer verifies the fix.'}</p>
        {!settled && can('defect.raise') && <button className="btn" onClick={() => setOpen('edit')}>Edit</button>}
        {d.status === 'open' && d.authorId === user?.id && <button className="btn" onClick={() => setOpen('delete')}>Delete</button>}
        {d.status === 'open' && can('defect.verify') && <button className="btn" onClick={() => setOpen('defer')}>Defer</button>}
        {d.status === 'open' && can('task.execute') && <button className="btn btn-primary" onClick={() => setOpen('rectify')}>Rectify</button>}
        {d.status === 'rectified' && can('defect.verify') && !self && <button className="btn btn-primary" disabled={busy} onClick={() => run(() => post(`/defects/${d.id}/verify`), `${d.number} verified`, () => (d.packId ? { label: `Back to ${d.packNumber}`, href: `/packs/${d.packId}` } : undefined))}>Verify</button>}
      </div>
      {open === 'edit' && <DefectForm record={d} onClose={close} />}
      {open === 'rectify' && <TextAction title={`Rectify ${d.number}`} label="What was done to fix it?" name="rectification" schema={S.rectifySchema} submit="Record rectification" done="Rectification recorded. A certifying engineer verifies it next." path={`/defects/${d.id}/rectify`} onClose={close} />}
      {open === 'defer' && <TextAction title={`Defer ${d.number}`} description="This adds an item to the due list with the limit you set." label="Why can this wait?" name="reason" schema={S.deferSchema} submit="Defer defect" done={`${d.number} deferred and added to the due list`} link={{ label: 'See due item', href: `/due?q=${d.number}` }} path={`/defects/${d.id}/defer`} extra={[{ name: 'limitDate', label: 'Limit date', type: 'date', half: true }, { name: 'reference', label: 'Deferral reference', half: true }]} onClose={close} />}
      {open === 'delete' && <Confirm title={`Delete ${d.number}?`} action="Delete defect" danger busy={busy} onClose={close} onConfirm={async () => { if (await run(() => api('DELETE', `/defects/${d.id}`), `${d.number} deleted`)) onClose(); }}>{d.title} will be removed.</Confirm>}
    </Drawer>
  );
}
function Handovers() {
  const url = useUrl(), { user, can } = useMe(), phone = usePhone(), { run, busy } = useAct(), { data, isPending, error } = useList<Handover>('/handovers'), [form, setForm] = useState<Handover | 'new' | null>(null), [del, setDel] = useState(false), h = data?.rows.find((x) => x.id === url.get('handover'));
  const close = () => url.set({ handover: null });
  const block = (label: string, text: string) => text && <div><p className="label">{label}</p><p className="whitespace-pre-line">{text}</p></div>;
  return (
    <>
      <div className="flex min-h-8 items-center justify-between gap-2"><p className="text-sm text-muted">The assistant can draft a handover from the current work.</p>{can('handover.write') && (phone ? <Fab label="Write handover" onClick={() => setForm('new')} /> : <button className="btn btn-primary" onClick={() => setForm('new')}><Plus size={14} aria-hidden />Write handover</button>)}</div>
      <DataTable card={(x) => <Item top={<span>{fmtDate(x.date)}</span>} badge={<Status of={S.HANDOVER_STATUS} value={x.status} />} title={`${S.SHIFTS[x.shift]} shift`}><span>{x.author} to {x.recipient}</span><span className="line-clamp-2 w-full">{x.openWork}</span></Item>} caption="Shift handovers" sortable={false} rows={data?.rows} loading={isPending} error={error} activeId={h?.id} onOpen={(x) => url.set({ handover: x.id }, false)} openLabel={(x) => `${x.date} ${x.shift}`} empty="No handovers yet." columns={[{ key: 'date', label: 'Date', render: (x) => <span className="whitespace-nowrap">{fmtDate(x.date)}</span> }, { key: 'shift', label: 'Shift ending', render: (x) => S.SHIFTS[x.shift] }, { key: 'author', label: 'From', render: (x) => <Person name={x.author} /> }, { key: 'recipient', label: 'To', render: (x) => <Person name={x.recipient} /> }, { key: 'openWork', label: 'Open work', render: (x) => <span className="line-clamp-1">{x.openWork}</span> }, { key: 'status', label: 'Status', render: (x) => <Status of={S.HANDOVER_STATUS} value={x.status} /> }]} />
      {form && <HandoverForm record={form === 'new' ? undefined : form} onClose={() => setForm(null)} />}
      {h && <Drawer title={`${S.SHIFTS[h.shift]} shift, ${fmtDate(h.date)}`} description={`From ${h.author} to ${h.recipient}`} onClose={close}>
        <div className="scroll flex-1 space-y-4 p-5"><Status of={S.HANDOVER_STATUS} value={h.status} />{block('Completed work', h.completed)}{block('Open work', h.openWork)}{block('Blockers', h.blockers)}{block('Defects', h.defects)}{block('Cautions', h.cautions)}</div>
        <div className="foot flex flex-wrap items-center gap-2 border-t border-line bg-bg px-5 py-3.5 text-sm"><p className="flex-1 phone:basis-full">{h.status === 'draft' ? (h.authorId === user?.id ? 'Next: issue it to the incoming shift.' : `${h.author} is still writing this.`) : h.status === 'issued' ? `Waiting for ${h.recipient} to acknowledge.` : `Acknowledged ${fmtTime(h.acknowledgedAt)}.`}</p>
          {h.status === 'draft' && h.authorId === user?.id && <><button className="btn" onClick={() => setDel(true)}>Delete</button><button className="btn" onClick={() => setForm(h)}>Edit</button><button className="btn btn-primary" disabled={busy} onClick={() => run(() => post(`/handovers/${h.id}/issue`), `Issued to ${h.recipient}`)}>Issue handover</button></>}
          {h.status === 'issued' && h.recipientId === user?.id && <button className="btn btn-primary" disabled={busy} onClick={() => run(() => post(`/handovers/${h.id}/acknowledge`), 'Handover acknowledged')}>Acknowledge</button>}</div>
        {del && <Confirm title="Delete this draft?" action="Delete draft" danger busy={busy} onClose={() => setDel(false)} onConfirm={async () => { if (await run(() => api('DELETE', `/handovers/${h.id}`), 'Draft deleted')) { setDel(false); close(); } }}>The {S.SHIFTS[h.shift].toLowerCase()} shift handover for {fmtDate(h.date)} will be removed.</Confirm>}
      </Drawer>}
    </>
  );
}
