import { BookOpenCheck, FileClock, FileDiff, FileText, ListChecks, NotebookText, Plus, Upload } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { AUTHORITIES, REVISION_STATUS, TASK_STATUS, type DocumentDetail, type DocumentSummary, type TaskLink } from '@mp/shared';
import { api, fmtDate, plural, post, upload, useAct, useGet, useList, useMe, useUrl } from '../lib/api.ts';
import { DocumentForm, FileLink, RevisionForm } from '../components/forms.tsx';
import { Info, Kpis, useOverview, trend } from '../components/Kpis.tsx';
import { Fab, Toolbar, TopTitle, usePhone } from '../components/mobile.tsx';
import { Item, Work } from '../components/cells.tsx';
import { Badge, Confirm, DataTable, Diff, Filter, FlagBadge, Loading, More, Page, PageHeader, Problem, SearchBox, Status, Tabs, opts, type Column } from '../components/ui.tsx';

const Authority = ({ value }: { value: 'approved' | 'planning' }) => <Badge tone={value === 'approved' ? 'primary' : 'neutral'}>{value === 'approved' ? 'Approved reference' : 'Planning only'}</Badge>;
export function DocumentsPage() {
  const url = useUrl(), nav = useNavigate(), { can } = useMe(), o = useOverview(), [add, setAdd] = useState(false);
  const { data, isPending, error } = useList<DocumentSummary>('/documents', Object.fromEntries(['q', 'authority', 'archived', 'sort', 'dir'].map((k) => [k, url.get(k)])));
  const columns: Column<DocumentSummary>[] = [
    { key: 'number', label: 'Document', render: (d) => <span className="ref whitespace-nowrap">{d.number}</span> }, { key: 'title', label: 'Title', render: (d) => <Work title={d.title} sub={d.type} icon={d.authority === 'approved' ? BookOpenCheck : NotebookText} /> }, { key: 'revision', label: 'Revision', render: (d) => <span className="flex items-center gap-1.5 whitespace-nowrap">{d.revision}{d.draftRevision && <Badge tone="amber">Draft {d.draftRevision}</Badge>}</span> },
    { key: 'effectiveDate', label: 'Effective', render: (d) => <span className="whitespace-nowrap">{fmtDate(d.effectiveDate)}</span> }, { key: 'authority', label: 'Authority', render: (d) => <Authority value={d.authority} /> }, { key: 'openTasks', label: 'Open tasks', right: true }, { key: 'openFlags', label: 'Needs review', right: true, render: (d) => (d.openFlags ? <span className="font-medium text-amber">{d.openFlags}</span> : '0') },
  ];
  return (
    <Page>
      <PageHeader title="Documents" help="documents" create={can('documents.manage') && { label: 'Add document', onClick: () => setAdd(true) }} tools={can('documents.manage') && <button className="btn btn-primary" onClick={() => setAdd(true)}><Plus size={14} aria-hidden />Add document</button>} />
      <Kpis items={[
        { label: 'Approved references', value: o?.documents.approved, note: 'tasks can use these', icon: BookOpenCheck, tone: 'green', graph: trend('Approved references', o, 'docs.approved'), filter: { authority: 'approved' } },
        { label: 'Planning only', value: o?.documents.planning, note: 'for information', icon: NotebookText, tone: 'primary', graph: trend('Planning only', o, 'docs.planning'), filter: { authority: 'planning' } },
        { label: 'Draft revisions', value: o?.documents.drafts, note: 'not published yet', icon: FileClock, tone: 'amber', graph: trend('Draft revisions', o, 'docs.drafts') },
        { label: 'Tasks to review', value: o?.flagged, note: 'after a revision', icon: FileDiff, tone: 'amber', graph: trend('Tasks to review', o, 'flagged'), to: '/progress?flagged=1&view=table' },
      ]} />
      <Toolbar search={<SearchBox placeholder="Search documents" />} keys={['q', 'authority', 'archived']} sorts={columns}><Filter name="authority" label="Authority" options={opts(AUTHORITIES)} /><Filter name="archived" label="Show" value={url.get('archived')} options={[{ value: 'yes', label: 'Archived' }]} /></Toolbar>
      <DataTable card={(d) => <Item top={<span className="ref truncate">{d.number}</span>} badge={<Authority value={d.authority} />} title={d.title}><span>Revision {d.revision}</span><span>{plural(d.openTasks, 'open task')}</span>{d.draftRevision && <Badge tone="amber">Draft {d.draftRevision}</Badge>}{d.openFlags > 0 && <span className="font-medium text-amber">{d.openFlags} to review</span>}</Item>} caption="Documents" rows={data?.rows} columns={columns} loading={isPending} error={error} onOpen={(d) => nav(`/documents/${d.id}`)} openLabel={(d) => d.number} empty="No documents match these filters." />
      {add && <DocumentForm onClose={() => setAdd(false)} />}
    </Page>
  );
}
export function DocumentPage() {
  const { id = '' } = useParams(), url = useUrl(), nav = useNavigate(), { data: d, error } = useGet<DocumentDetail>(`/documents/${id}`), o = useOverview(), { can } = useMe(), { run, busy } = useAct(), phone = usePhone();
  const [open, setOpen] = useState<'edit' | 'rev' | 'publish' | 'delete' | 'delRev' | null>(null), sec = url.get('section');
  const tab = url.get('tab') || 'sections';
  useEffect(() => { if (d && sec) document.getElementById(`s-${sec}`)?.scrollIntoView({ block: 'center' }); }, [!!d, sec, tab]);
  if (error && !d) return <Page><Problem error={error} /><p className="text-center"><Link className="link" to="/documents">Back to documents</Link></p></Page>;
  if (!d) return <Loading />;
  const manage = can('documents.manage'), draft = d.revisions.find((r) => r.status === 'draft'), cur = d.revisions.find((r) => r.status === 'current'), close = () => setOpen(null), flagged = d.tasks.filter((t) => t.openFlag);
  const revId = url.get('rev'), shown = d.revisions.find((r) => r.id === revId) ?? (tab === 'compare' && draft ? draft : cur), i = shown ? d.revisions.indexOf(shown) : -1, prior = d.revisions.slice(i + 1).find((r) => r.status !== 'draft');
  const pick = <select aria-label="Revision" className="input w-auto text-sm phone:w-full" value={shown?.id} onChange={(e) => url.set({ rev: e.target.value })}>{d.revisions.map((r) => <option key={r.id} value={r.id}>Revision {r.revision}, {REVISION_STATUS[r.status].label.toLowerCase()}</option>)}</select>;
  const taskList = (list: TaskLink[]) => <ul className="divide-y divide-line">{list.map((t) => <li key={t.id + t.section} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-1.5 text-sm phone:py-3"><Link className="link min-w-0 flex-1 phone:basis-full phone:text-base" to={`/packs/${t.packId}?task=${t.id}`}>{t.title}</Link><span className="text-muted">{t.packNumber} · <span className="tabular-nums">{t.registration}</span> · {t.section}</span>{t.openFlag && <FlagBadge />}<Status of={TASK_STATUS} value={t.status} /></li>)}</ul>;
  const menu = [{ label: 'Edit document', onSelect: () => setOpen('edit') }, { label: d.archived ? 'Restore' : 'Archive', onSelect: () => run(() => post(`/documents/${id}/archive`, { archived: !d.archived }), d.archived ? 'Document restored' : 'Document archived') }, { label: 'Delete', danger: true, onSelect: () => setOpen('delete') }];
  return (
    <Page>
      {phone ? <>
        <TopTitle title={d.number} back={{ to: '/documents', label: 'Back to documents' }}>{manage && <span className="ml-auto"><More dark items={menu} /></span>}</TopTitle>
        <div><h2 className="text-[23px] leading-7">{d.title}</h2><p className="mt-2 flex flex-wrap gap-2"><Authority value={d.authority} />{d.archived && <Badge tone="amber">Archived</Badge>}</p></div>
        {manage && !draft && !d.archived && <Fab label="Add revision" onClick={() => setOpen('rev')} />}
      </> : (
      <header className="flex flex-wrap items-center justify-between gap-2"><div><div className="flex items-center gap-1.5"><h1 className="text-lg"><Link to="/documents" className="font-medium text-muted hover:text-primary">Documents</Link> <span className="font-medium text-muted" aria-hidden>/</span> {d.number}</h1><Info of="document" /></div><p className="mt-0.5 flex flex-wrap items-center gap-2 text-base font-medium">{d.title}<Authority value={d.authority} />{d.archived && <Badge tone="amber">Archived</Badge>}</p></div>
        <div className="flex items-center gap-2">{manage && !draft && !d.archived && <button className="btn btn-primary" onClick={() => setOpen('rev')}><Plus size={14} aria-hidden />Add revision</button>}{manage && <More items={menu} />}</div></header>
      )}
      <Kpis items={[
        { label: 'Current revision', value: d.revision ?? 'None', note: d.effectiveDate ? `from ${fmtDate(d.effectiveDate)}` : 'not published', icon: FileText, tone: 'green', graph: trend('Current revision', o, `doc:${d.id}:revision`) },
        { label: 'Sections', value: cur?.sections.length ?? 0, note: `${cur?.sections.filter((s) => s.changed).length ?? 0} changed in this revision`, icon: BookOpenCheck, tone: 'primary', graph: trend('Sections', o, `doc:${d.id}:sections`) },
        { label: 'Open tasks', value: d.openTasks, note: 'rely on this document', icon: ListChecks, tone: 'primary', graph: trend('Open tasks', o, `doc:${d.id}:tasks`), to: '?tab=tasks' },
        { label: 'Tasks to review', value: d.openFlags, note: 'after a revision', icon: FileDiff, tone: 'amber', graph: trend('Tasks to review', o, `doc:${d.id}:flags`), to: '?tab=tasks' },
      ]} />
      {draft && <section className="shrink-0 rounded-lg border border-amber/50 bg-amber-tint px-5 py-3.5" aria-label="Draft revision"><div className="flex flex-wrap items-center justify-between gap-2"><div className="min-w-0 flex-1"><h2 className="font-medium">Revision {draft.revision} is a draft. Publishing it will flag {plural(d.impact.length, 'open task')}.</h2><p className="text-sm">{draft.summary}</p></div>{manage && <div className="flex flex-wrap gap-2 phone:w-full phone:*:flex-1"><button className="btn" onClick={() => setOpen('rev')}>Edit draft</button><button className="btn" onClick={() => setOpen('delRev')}>Delete draft</button><button className="btn btn-primary" onClick={() => setOpen('publish')}>Publish revision</button></div>}</div>{d.impact.length > 0 && taskList(d.impact)}</section>}
      {!draft && flagged.length > 0 && <section className="rounded-lg border border-amber/50 bg-amber-tint px-5 py-3.5" aria-label="Tasks to review"><h2 className="font-medium">{plural(flagged.length, 'task')} still {flagged.length === 1 ? 'needs' : 'need'} review after revision {d.revision}</h2>{taskList(flagged)}</section>}
      <Tabs value={tab} tabs={[{ value: 'sections', label: 'Sections' }, ...(d.revisions.length > 1 ? [{ value: 'compare', label: 'Compare revisions' }] : []), { value: 'tasks', label: 'Tasks using it', count: d.openTasks }]} />
      <div className="panel scroll flex-1 px-6 py-5 phone:px-4" tabIndex={0} role="region" aria-label="Document content">
        {tab === 'tasks' ? (d.tasks.length ? taskList(d.tasks) : <p className="text-muted">No open tasks use this document.</p>) : !shown ? <p className="text-muted">There is no revision yet.</p> : <>
          <div className="mb-3 flex flex-wrap items-center gap-3 text-sm">{pick}<Status of={REVISION_STATUS} value={shown.status} /><span className="text-muted">Effective {fmtDate(shown.effectiveDate)}</span>{shown.attachment ? <FileLink file={shown.attachment} canRemove={manage && shown.status !== 'superseded'} /> : manage && shown.status !== 'superseded' && <label className="btn h-8 cursor-pointer px-2 focus-within:outline-2 focus-within:outline-primary"><Upload size={13} aria-hidden />Add file<input type="file" className="sr-only" aria-label={`Add file to revision ${shown.revision}`} accept=".pdf,.png,.jpg,.jpeg" disabled={busy} onChange={(e) => { const f = e.target.files?.[0]; if (f) void run(() => upload('revision', shown.id, f), `${f.name} added`); e.target.value = ''; }} /></label>}</div>
          {shown.status === 'superseded' && <p className="mb-3 rounded-md bg-amber-tint p-2 text-sm text-amber">This revision has been superseded. Do not use it for new work.</p>}
          {tab === 'compare' ? <><p className="mb-3 max-w-prose">{shown.summary}</p>{prior ? shown.sections.filter((s) => s.changed).map((s) => <div key={s.id} id={`s-${s.number}`} className="mb-4"><h2 className="mb-1.5 font-medium"><span className="ref">{s.number}</span> {s.heading}</h2><Diff before={prior.sections.find((x) => x.number === s.number)?.text ?? ''} after={s.text} /></div>) : null}{(!prior || !shown.sections.some((s) => s.changed)) && <p className="text-muted">There is no earlier wording to compare with this revision.</p>}</>
            : shown.sections.map((s) => <article key={s.id} id={`s-${s.number}`} className={`-mx-3 mb-2 max-w-[74ch] rounded-md px-3 py-3 ${s.number === sec ? 'bg-primary-tint' : ''}`}><h2 className="text-md"><span className="ref font-medium text-primary">{s.number}</span> {s.heading}{s.changed && shown.status !== 'superseded' && <span className="ml-2 align-middle"><Badge tone="amber">Changed in this revision</Badge></span>}</h2><p className="mt-1.5 text-[15px] leading-6">{s.text}</p></article>)}
        </>}
      </div>
      {open === 'edit' && <DocumentForm record={d} onClose={close} />}
      {open === 'rev' && <RevisionForm doc={d} draft={draft} onClose={close} />}
      {open === 'publish' && draft && <Confirm title={`Publish revision ${draft.revision}?`} action="Publish revision" busy={busy} onClose={close} onConfirm={async () => { const first = d.impact[0]; await run(() => post(`/revisions/${draft.id}/publish`), (r) => `Revision ${r.revision} published. ${plural(r.flagged, 'task')} flagged for review.`, () => (first ? { label: 'Review tasks', href: `/packs/${first.packId}?task=${first.id}` } : undefined)); close(); }}>{cur && `Revision ${cur.revision} will be superseded. `}{plural(d.impact.length, 'open task')} will need review before {d.impact.length === 1 ? 'its' : 'their'} pack can close.</Confirm>}
      {open === 'delRev' && draft && <Confirm title={`Delete draft revision ${draft.revision}?`} action="Delete draft" danger busy={busy} onClose={close} onConfirm={async () => { await run(() => api('DELETE', `/revisions/${draft.id}`), 'Draft deleted'); close(); }}>The current revision is not affected.</Confirm>}
      {open === 'delete' && <Confirm title={`Delete ${d.number}?`} action="Delete document" danger busy={busy} onClose={close} onConfirm={async () => { if (await run(() => api('DELETE', `/documents/${id}`), `${d.number} deleted`)) nav('/documents'); else close(); }}>All of its revisions will be removed. A document used by maintenance records can only be archived.</Confirm>}
    </Page>
  );
}
