import { ArrowDown, ArrowRight, ArrowUp, CalendarCheck, Check, ChevronLeft, ChevronRight, CircleAlert, CircleCheck, ClipboardList, Clock, ListChecks, PencilLine, Plus, Printer, ShieldCheck, TriangleAlert, Wrench } from 'lucide-react';
import { useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { Toolbar, TopTitle, usePhone } from '../components/mobile.tsx';
import { PACK_STATUS, SIGNOFF_TYPES, TASK_STATUS, addDays, daysBetween, reasonSchema, ukToday, type DueItem, type PackDetail, type PackSummary, type Step, type Task, type Template } from '@mp/shared';
import { api, fmtDate, fmtTime, plural, post, useAct, useGet, useList, useMe, useUrl } from '../lib/api.ts';
import { PackForm, ReturnForm, TaskForm, TemplateForm, TextAction, useAircraft } from '../components/forms.tsx';
import { TaskPanel } from '../components/TaskPanel.tsx';
import { Info, Kpis, useOverview, trend } from '../components/Kpis.tsx';
import { Item, Reg, When, Work } from '../components/cells.tsx';
import { Badge, Bar, CheckRow, Confirm, DataTable, Drawer, Fact, Filter, Loading, More, Page, PageHeader, Problem, SearchBox, Status, opts, type Column } from '../components/ui.tsx';

export function PacksPage() {
  const url = useUrl(), nav = useNavigate(), { can } = useMe(), manage = can('planning.manage'), planes = useAircraft(), o = useOverview(), [create, setCreate] = useState(false), [tpl, setTpl] = useState(false);
  const { data, isPending, error } = useList<PackSummary>('/work-packs', Object.fromEntries(['q', 'aircraftId', 'status', 'sort', 'dir'].map((k) => [k, url.get(k)])));
  const columns: Column<PackSummary>[] = [
    { key: 'number', label: 'Pack', render: (p) => <span className="ref whitespace-nowrap">{p.number}</span> }, { key: 'registration', label: 'Aircraft', render: (p) => <Reg>{p.registration}</Reg> }, { key: 'title', label: 'Title', className: 'min-w-52', render: (p) => <Work title={p.title} sub={plural(p.taskCount, 'task')} icon={ClipboardList} /> }, { key: 'station', label: 'Station', className: 'max-2xl:hidden whitespace-nowrap' },
    { key: 'plannedEnd', label: 'Planned end', render: (p) => <When date={p.plannedEnd} late={!['closed', 'cancelled'].includes(p.status)} /> }, { key: 'doneCount', label: 'Progress', render: (p) => <span className="whitespace-nowrap tabular-nums"><Bar value={p.doneCount} max={p.taskCount} label={`${p.doneCount} of ${p.taskCount} tasks complete`} /> {p.doneCount}/{p.taskCount}</span> },
    { key: 'issues', label: 'Issues', right: true, render: (p) => (p.issues ? <span className="font-medium text-amber">{p.issues}</span> : '0') }, { key: 'status', label: 'Status', render: (p) => <Status of={PACK_STATUS} value={p.status} /> },
    { key: 'next', label: 'Next step', sort: false, render: (p) => (p.nextStep ? <span className="block min-w-36"><span className="block leading-5 font-medium">{p.nextStep.label}</span><span className="text-xs text-muted">{p.nextStep.userName}</span></span> : <span className="text-muted">None</span>) },
  ];
  return (
    <Page>
      <PageHeader title="Work packs" help="packs" create={manage && { label: 'Create work pack', onClick: () => setCreate(true) }} more={[{ label: 'Task templates', onSelect: () => setTpl(true), hidden: !manage }]} tools={manage && <><button className="btn" onClick={() => setTpl(true)}>Task templates</button><button className="btn btn-primary" onClick={() => setCreate(true)}><Plus size={14} aria-hidden />Create work pack</button></>} />
      <Kpis items={[
        { label: 'Open packs', value: o?.openPacks, note: o ? (o.latePacks ? `${o.latePacks} past planned end` : 'all on time') : '', icon: ClipboardList, tone: 'green', graph: trend('Open packs', o, 'openPacks'), filter: { status: 'open' } },
        { label: 'Draft', value: o?.packs.draft, note: o ? `${plural(o.draftGaps, 'missing detail')}` : '', icon: PencilLine, tone: 'primary', graph: trend('Draft', o, 'pack.draft'), filter: { status: 'draft' } },
        { label: 'In progress', value: o?.packs.in_progress, note: o ? `${o.packs.released} released, not started` : '', icon: Wrench, tone: 'green', graph: trend('In progress', o, 'pack.in_progress'), filter: { status: 'in_progress' } },
        { label: 'With QA', value: o?.packs.qa_review, note: 'waiting for a decision', icon: ShieldCheck, tone: 'amber', graph: trend('With QA', o, 'pack.qa_review'), filter: { status: 'qa_review' } },
      ]} />
      <Toolbar search={<SearchBox placeholder="Search work packs" />} keys={['q', 'aircraftId', 'status']} sorts={columns}><Filter name="aircraftId" label="Aircraft" options={planes.map((a) => ({ value: a.id, label: a.registration }))} /><Filter name="status" label="Status" options={[{ value: 'open', label: 'All open' }, ...opts(PACK_STATUS)]} /></Toolbar>
      <DataTable card={(p) => <Item top={<><Reg>{p.registration}</Reg><span className="ref">{p.number}</span></>} badge={<Status of={PACK_STATUS} value={p.status} />} title={p.title}><span className="tabular-nums">{p.doneCount} of {p.taskCount} tasks</span><span>Ends <When date={p.plannedEnd} late={!['closed', 'cancelled'].includes(p.status)} inline /></span>{p.nextStep && <span className="w-full text-ink">Next: {p.nextStep.label}</span>}</Item>} caption="Work packs" rows={data?.rows} columns={columns} loading={isPending} error={error} onOpen={(p) => nav(`/packs/${p.id}`)} openLabel={(p) => p.number} empty={<><p>No work packs match these filters.</p>{manage && <Link className="btn mt-3" to="/due?planned=no">Choose due items</Link>}</>} />
      {create && <PackForm onClose={() => setCreate(false)} />}
      {tpl && <Templates onClose={() => setTpl(false)} />}
    </Page>
  );
}
function Templates({ onClose, onPick }: { onClose: () => void; onPick?: (t: Template) => void }) {
  const { data } = useList<Template>('/task-templates'), { run } = useAct(), [edit, setEdit] = useState<Template | 'new' | null>(null), [del, setDel] = useState<Template | null>(null);
  return (
    <Drawer title={onPick ? 'Add from template' : 'Task templates'} description={onPick ? 'You can change the details after adding it.' : 'Reusable task cards for new packs.'} onClose={onClose}>
      <ul className="scroll flex-1 divide-y divide-line">{data ? data.rows.map((t) => <li key={t.id} className="flex items-center gap-3 px-4 py-2 text-sm"><span className="min-w-0 flex-1"><span className="font-medium">{t.title}</span><span className="block text-xs text-muted">{t.skill}, {t.estHours} h, {plural(t.steps.length, 'step')}</span></span>{onPick ? <button className="btn" onClick={() => onPick(t)}>Add</button> : <More label={`Actions for ${t.title}`} items={[{ label: 'Edit', onSelect: () => setEdit(t) }, { label: 'Delete', danger: true, onSelect: () => setDel(t) }]} />}</li>) : <Loading />}</ul>
      {!onPick && <div className="foot flex justify-end border-t border-line px-4 py-2.5"><button className="btn btn-primary" onClick={() => setEdit('new')}>Add template</button></div>}
      {edit && <TemplateForm record={edit === 'new' ? undefined : edit} onClose={() => setEdit(null)} />}
      {del && <Confirm title="Delete this template?" action="Delete template" danger onClose={() => setDel(null)} onConfirm={async () => { await run(() => api('DELETE', `/task-templates/${del.id}`), 'Template deleted'); setDel(null); }}>{del.title} will no longer be offered. Existing tasks are not affected.</Confirm>}
    </Drawer>
  );
}

const STAGES = [{ label: 'Plan', on: ['draft'] }, { label: 'Carry out', on: ['released', 'in_progress'] }, { label: 'QA review', on: ['qa_review'] }, { label: 'Closed', on: ['closed'] }];
function StageTrack({ status }: { status: string }) {
  const at = STAGES.findIndex((s) => s.on.includes(status));
  if (at < 0) return <Status of={PACK_STATUS} value={status} />;
  if (usePhone()) return <ol className="grid grid-cols-4 gap-1.5" aria-label="Pack stage">{STAGES.map((s, i) => { const done = i < at || status === 'closed', now = i === at && !done; return <li key={s.label} aria-current={now ? 'step' : undefined} className={`text-xs font-medium whitespace-nowrap ${now ? 'text-white' : 'text-white/75'}`}><span aria-hidden className={`mb-1.5 block h-1.5 rounded-full ${now ? 'bg-gold' : done ? 'bg-white' : 'bg-white/25'}`} />{s.label}{done && <span className="sr-only">, done</span>}</li>; })}</ol>;
  return <ol className="flex items-center" aria-label="Pack stage">{STAGES.map((s, i) => { const done = i < at || status === 'closed', now = i === at && !done; return <li key={s.label} aria-current={now ? 'step' : undefined} className="flex items-center">{i > 0 && <span className={`mx-1 h-0.5 w-4 rounded-full lg:w-8 ${i <= at ? 'bg-white' : 'bg-white/35'}`} aria-hidden />}<span className={`flex h-8 items-center gap-1.5 rounded-[7px] px-2.5 text-sm font-medium whitespace-nowrap ${now ? 'bg-white text-frame' : done ? 'text-white' : 'text-white/80'}`}>{done && <Check size={14} aria-label="Done" />}{s.label}</span></li>; })}</ol>;
}
function NextStep({ pack, onAction, busy }: { pack: PackDetail; onAction: (s: Step) => void; busy: boolean }) {
  const { user } = useMe(), nav = useNavigate();
  const mine = pack.steps.find((s) => (s.key === 'work' || s.key === 'blocked' ? s.userId === user?.id : s.role === user?.role)), s = mine ?? pack.steps[0];
  if (!s) return pack.status === 'closed' ? <div className="flex items-center gap-3 text-sm"><span className="flex items-center gap-1.5"><CircleCheck size={16} aria-hidden />Closed, and the due list is updated</span><Link className="btn btn-invert" to={`/reports?tab=audit&pack=${pack.id}`}>See audit trail<ArrowRight size={14} aria-hidden /></Link></div> : <span className="text-sm text-white/90">{pack.cancelReason ? `Cancelled: ${pack.cancelReason}` : ''}</span>;
  if (s.key === 'empty' || s.key === 'qa') { if (mine) return <p className="text-sm"><span className="text-white/80">Next step: </span><span className="font-medium">{s.label}</span></p>; }
  return (
    <div className="flex min-w-0 items-center gap-3 text-sm phone:flex-col phone:items-stretch phone:gap-2.5 phone:text-base" data-testid="next-step"><p className="min-w-0"><span className="text-white/80">Next step: </span><span className="font-medium">{s.label}</span>{!mine && <span className="text-white/80"> ({s.userName})</span>}</p>
      {mine ? (s.action ? <button className="btn btn-invert" disabled={busy} onClick={() => onAction(s)}>{s.label}</button> : <button className="btn btn-invert" onClick={() => nav(s.href)}>Go<ArrowRight size={14} aria-hidden /></button>) : null}</div>
  );
}

export function PackPage() {
  const { id = '' } = useParams(), url = useUrl(), nav = useNavigate(), { data: p, error } = useGet<PackDetail>(`/work-packs/${id}`), o = useOverview(), { can, user } = useMe(), { run, busy } = useAct(), phone = usePhone(), pushed = useRef(false);
  const [open, setOpen] = useState<'edit' | 'delete' | 'cancel' | 'return' | 'close' | 'due' | 'template' | 'delTask' | null>(null);
  if (error && !p) return <Page><Problem error={error} /><p className="text-center"><Link className="link" to="/packs">Back to work packs</Link></p></Page>;
  if (!p) return <Loading />;
  const manage = can('planning.manage'), draft = p.status === 'draft' && manage, sel = url.get('task'), task = p.tasks.find((k) => k.id === sel), adding = sel === 'new' && draft, field = url.get('field');
  const select = (t: string | null, f?: string) => url.set({ task: t, field: f ?? null }, phone);
  const action = (s: Step) => (s.action === 'release' ? run(() => post(`/work-packs/${id}/release`), `${p.number} released`, () => ({ label: 'Assign engineers', href: `/progress?pack=${id}` })) : run(() => post(`/work-packs/${id}/submit-review`), `${p.number} is with QA`, () => ({ label: 'Back to work packs', href: '/packs' })));
  const move = (i: number, d: number) => { const ids = p.tasks.map((k) => k.id); [ids[i], ids[i + d]] = [ids[i + d]!, ids[i]!]; void run(() => post(`/work-packs/${id}/reorder`, { taskIds: ids })); };
  // After saving a card, go straight to the next one that still has gaps.
  const saved = (from: string) => { const i = p.tasks.findIndex((k) => k.id === from), rest = [...p.tasks.slice(i + 1), ...p.tasks.slice(0, Math.max(i, 0))].filter((k) => k.id !== from && k.gaps.length); select(rest[0]?.id ?? null, rest[0]?.gaps[0]?.field); };
  const close = () => setOpen(null), at = task ? p.tasks.indexOf(task) : -1;
  // On a phone a task opens over the pack. Back, or the arrow, returns to the list where it was.
  const openTask = (t: string, f?: string) => { pushed.current = true; url.set({ task: t, field: f ?? null }, false); }, leaveTask = () => { if (pushed.current) { pushed.current = false; nav(-1); } else url.set({ task: null, field: null }); };
  const menu = [{ label: 'Edit pack details', onSelect: () => setOpen('edit'), hidden: !manage || ['closed', 'cancelled'].includes(p.status) }, { label: 'Duplicate pack', hidden: !manage, onSelect: async () => { const r = await run(() => post(`/work-packs/${id}/duplicate`), 'Pack duplicated'); if (r) nav(`/packs/${r.id}`); } }, { label: 'Delete draft', danger: true, hidden: !draft, onSelect: () => setOpen('delete') }, { label: 'Cancel pack', danger: true, hidden: !manage || ['draft', 'closed', 'cancelled'].includes(p.status), onSelect: () => setOpen('cancel') }];
  const summary = <Overview p={p} onReturn={() => setOpen('return')} onClose={() => setOpen('close')} canDecide={can('qa.decide') && p.status === 'qa_review'} onGap={manage ? (k, f) => (phone ? openTask(k, f) : select(k, f)) : undefined} isQa={user?.role === 'qa_reviewer'} />;
  const card = <>
          {adding ? <><h2 className="border-b border-line px-4 py-2 font-medium">New task</h2><TaskForm key="new" packId={id} aircraftType={p.aircraftType} onDone={saved} onCancel={() => select(null)} /></>
            : task && draft ? <><div className="flex items-center justify-between border-b border-line px-4 py-1.5"><h2 className="text-md">Task card {p.tasks.indexOf(task) + 1}</h2><More label="More task actions" items={[{ label: 'Duplicate task', onSelect: () => run(() => post(`/tasks/${task.id}/duplicate`), 'Task duplicated') }, { label: 'Delete task', danger: true, onSelect: () => setOpen('delTask') }]} /></div>
                {task.openFlags > 0 ? <TaskPanel key={`${task.id}f`} id={task.id} showPack={false} /> : <TaskForm key={`${task.id}|${task.version}|${field}`} task={task} packId={id} aircraftType={p.aircraftType} focus={field || undefined} onDone={saved} />}</>
            : task ? <TaskPanel key={task.id} id={task.id} showPack={false} /> : summary}
  </>;
  return (
    <Page>
      {phone ? <>
        <TopTitle title={p.number} back={{ to: '/packs', label: 'Back to work packs' }}><span className="ml-auto"><More dark items={[{ label: 'Print', onSelect: () => nav(`/packs/${id}/print`) }, { label: 'Progress board', hidden: ['draft', 'cancelled'].includes(p.status), onSelect: () => nav(`/progress?pack=${id}`) }, ...menu]} /></span></TopTitle>
        <div className="on-dark -mx-4 -mt-3.5 bg-frame px-4 pt-1 pb-4 text-white"><h2 className="text-[23px] leading-7">{p.title}</h2><p className="mt-1 text-sm text-white/85">{p.registration} at {p.station}, {fmtDate(p.plannedStart)} to {fmtDate(p.plannedEnd)}</p><div className="mt-4 mb-4"><StageTrack status={p.status} /></div><NextStep pack={p} onAction={action} busy={busy} /></div>
      </> : (
      <div className="on-dark shrink-0 rounded-lg lacquer text-white"><header className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2 px-5 pt-3.5 pb-3">
        <div className="min-w-0"><div className="flex items-center gap-1.5"><h1 className="text-lg"><Link to="/packs" className="text-white/75 hover:text-white">Work packs</Link> <span className="font-medium text-white/50" aria-hidden>/</span> {p.number}</h1><Info of="pack" dark /></div><p className="text-base text-white/85"><span className="font-medium text-white">{p.title}</span> on <span className="tabular-nums">{p.registration}</span> at {p.station}, {fmtDate(p.plannedStart)} to {fmtDate(p.plannedEnd)}</p></div>
        <div className="flex items-center gap-2"><Link className="btn btn-ghost" to={`/packs/${id}/print`} target="_blank"><Printer size={14} aria-hidden />Print</Link>{!['draft', 'cancelled'].includes(p.status) && <Link className="btn btn-ghost" to={`/progress?pack=${id}`}>Progress board</Link>}
          <More dark items={menu} /></div>
      </header>
      <div className="flex min-h-12 flex-wrap items-center justify-between gap-x-4 gap-y-1.5 border-t border-white/20 px-3 py-1.5 pr-5"><StageTrack status={p.status} /><NextStep pack={p} onAction={action} busy={busy} /></div></div>
      )}
      <Kpis items={[
        { label: 'Tasks done', value: `${p.doneCount} of ${p.taskCount}`, note: p.taskCount ? `${Math.round((p.doneCount / p.taskCount) * 100)}% complete` : 'no tasks yet', icon: ListChecks, tone: 'green', graph: trend('Tasks done', o, `pack:${p.id}:done`) },
        { label: 'Hours logged', value: p.loggedHours, note: `of ${p.plannedHours} planned`, icon: Clock, tone: 'primary', graph: trend('Hours logged', o, `pack:${p.id}:logged`) },
        { label: p.status === 'draft' ? 'Missing details' : 'To resolve', value: p.issues, note: p.status === 'draft' ? 'before release' : 'blocks and defects', icon: CircleAlert, tone: 'amber', graph: trend(p.status === 'draft' ? 'Missing details' : 'To resolve', o, `pack:${p.id}:issues`) },
        { label: 'Planned end', value: fmtDate(p.plannedEnd).replace(/ \d{4}$/, ''), note: p.status === 'closed' ? 'closed' : p.status === 'cancelled' ? 'cancelled' : p.plannedEnd < ukToday() ? plural(-daysBetween(ukToday(), p.plannedEnd), 'day') + ' late' : p.plannedEnd === ukToday() ? 'today' : `in ${plural(daysBetween(ukToday(), p.plannedEnd), 'day')}`, icon: CalendarCheck, tone: ['closed', 'cancelled'].includes(p.status) ? 'neutral' : p.plannedEnd < ukToday() ? 'red' : 'green', graph: { about: 'Days left', points: Array.from({ length: 15 }, (_, i) => addDays(ukToday(), i - 14)).map((day) => ({ day, value: daysBetween(day, p.plannedEnd) })), unit: ' days left' } },
      ]} />
      <div className="grid min-h-[380px] flex-1 gap-4 phone:block phone:min-h-0 phone:space-y-3.5 phone:overflow-visible md:grid-cols-[minmax(260px,5fr)_minmax(0,8fr)]">
        <section aria-label="Tasks" className="panel flex min-h-0 flex-col overflow-hidden">
          {phone ? <h2 className="flex items-center justify-between border-b border-line px-4 py-3 text-[19px]">Tasks<span className="font-sans text-sm text-muted tabular-nums">{p.doneCount} of {p.taskCount} done</span></h2> : <button onClick={() => select(null)} aria-current={!sel || undefined} className={`flex shrink-0 items-center justify-between border-b border-line px-4 py-2.5 text-left text-base font-medium ${!sel ? 'bg-primary-tint text-primary' : 'hover:bg-bg'}`}><span>{p.status === 'closed' ? 'Closure record' : 'What’s left'}</span><span className="tabular-nums">{p.doneCount}/{p.taskCount} done</span></button>}
          <ol className="scroll flex-1">{p.tasks.map((k, i) => (
            <li key={k.id} className={`group flex items-center border-b border-line ${k.id === sel ? 'bg-primary-tint' : 'hover:bg-bg'}`}>
              <button className="flex min-w-0 flex-1 items-start gap-3 px-4 py-2.5 text-left text-sm phone:py-3.5 phone:active:bg-primary-tint" aria-current={k.id === sel || undefined} onClick={() => (phone ? openTask(k.id) : select(k.id))}><span className="w-4 shrink-0 text-right text-muted tabular-nums">{i + 1}</span><span className="min-w-0 flex-1"><span className="block truncate font-medium phone:text-base phone:leading-[21px] phone:whitespace-normal">{k.title}</span><span className="block truncate text-xs text-muted phone:mt-0.5 phone:text-sm phone:whitespace-normal">{k.references[0] ? `${k.references[0].documentNumber} ${k.references[0].section}` : 'No reference'}{p.status !== 'draft' && ` · ${k.assigneeName ?? 'Unassigned'}`}</span></span>
                <span className="flex shrink-0 flex-col items-end gap-0.5">{p.status === 'draft' ? (k.gaps.length ? <Badge tone="amber">{plural(k.gaps.length, 'gap')}</Badge> : <CircleCheck size={15} className="text-green" aria-label="Complete" />) : <Status of={TASK_STATUS} value={k.status} />}{k.openFlags > 0 && p.status !== 'draft' && <TriangleAlert size={13} className="text-amber" aria-label="Needs review" />}</span></button>
              {draft && k.id === sel && <span className="flex pr-1"><button className="btn btn-icon size-8" aria-label="Move up" disabled={!i || busy} onClick={() => move(i, -1)}><ArrowUp size={13} aria-hidden /></button><button className="btn btn-icon size-8" aria-label="Move down" disabled={i === p.tasks.length - 1 || busy} onClick={() => move(i, 1)}><ArrowDown size={13} aria-hidden /></button></span>}
            </li>))}{!p.tasks.length && <li className="p-6 text-center text-sm text-muted">{draft ? 'No tasks yet. Add the first one below.' : 'No tasks yet.'}</li>}</ol>
          {draft && <div className="flex flex-wrap items-center gap-1.5 border-t border-line p-2 text-sm"><span className="label mx-1">Add task</span><button className="btn h-8 px-2" onClick={() => setOpen('due')}>From due list</button><button className="btn h-8 px-2" onClick={() => setOpen('template')}>From template</button><button className="btn h-8 px-2" onClick={() => (phone ? openTask('new') : select('new'))}>Blank</button></div>}
        </section>
        {/* On a phone the summary always stays under the task list, and a task opens over both. */}
        <section aria-label={task && !phone ? 'Task card' : 'Summary'} className="panel flex min-h-0 flex-col overflow-hidden">{phone ? summary : card}</section>
      </div>
      {phone && (task || adding) && <Drawer title={adding ? 'New task' : `Task ${at + 1} of ${p.tasks.length}`} onClose={leaveTask} extra={task && <span className="flex"><button className="btn btn-icon" aria-label="Previous task" disabled={at < 1} onClick={() => url.set({ task: p.tasks[at - 1]!.id, field: null })}><ChevronLeft size={20} aria-hidden /></button><button className="btn btn-icon" aria-label="Next task" disabled={at === p.tasks.length - 1} onClick={() => url.set({ task: p.tasks[at + 1]!.id, field: null })}><ChevronRight size={20} aria-hidden /></button></span>}>{card}</Drawer>}
      {open === 'edit' && <PackForm record={p} onClose={close} />}
      {open === 'return' && <ReturnForm pack={p} onClose={close} />}
      {open === 'due' && <DuePicker pack={p} onClose={close} />}
      {open === 'template' && <Templates onClose={close} onPick={async (t) => { const r = await run(() => post(`/work-packs/${id}/tasks`, { ...t, references: [] }), 'Task added. Choose its procedure reference.'); if (r) { close(); select(r.id, 'references'); } }} />}
      {open === 'cancel' && <TextAction title={`Cancel ${p.number}`} description="Its due items return to the due list. This cannot be undone." label="Why is this pack cancelled?" name="reason" schema={reasonSchema} submit="Cancel pack" done={`${p.number} cancelled`} path={`/work-packs/${id}/cancel`} onClose={close} />}
      {open === 'delete' && <Confirm title={`Delete ${p.number}?`} action="Delete draft" danger busy={busy} onClose={close} onConfirm={async () => { if (await run(() => api('DELETE', `/work-packs/${id}`), `${p.number} deleted`)) nav('/packs'); }}>The draft and its {plural(p.taskCount, 'task card')} will be removed. Due items return to the due list.</Confirm>}
      {open === 'delTask' && task && <Confirm title="Delete this task?" action="Delete task" danger busy={busy} onClose={close} onConfirm={async () => { await run(() => api('DELETE', `/tasks/${task.id}`), 'Task deleted'); close(); select(null); }}>{task.title} will be removed from {p.number}.</Confirm>}
      {open === 'close' && <Confirm title={`Close ${p.number}?`} action="Close pack" busy={busy} onClose={close} onConfirm={async () => { await run(() => post<{ updated: number }>(`/work-packs/${id}/close`), (r) => `${p.number} closed. ${plural(r.updated, 'due item')} updated.`, () => ({ label: 'See audit trail', href: `/reports?tab=audit&pack=${id}` })); close(); }}>The pack becomes read-only and its due items move to their next due point. Closing it is not a release to service.</Confirm>}
    </Page>
  );
}
function Overview({ p, onReturn, onClose, canDecide, onGap, isQa }: { p: PackDetail; onReturn: () => void; onClose: () => void; canDecide: boolean; /** Planners only: opens the field. */ onGap?: (k: string, f: string) => void; isQa: boolean }) {
  const gaps = p.tasks.filter((k) => k.gaps.length), ready = p.checks.every((c) => c.ok);
  return (
    <>
      <div className="scroll flex-1 px-6 py-5 phone:px-4" tabIndex={0} role="region" aria-label="Closure checks">
        {p.status === 'draft' ? (
          <><h2 className="text-[20px] leading-7 font-medium">{!p.tasks.length ? onGap ? 'Add tasks to begin' : 'No tasks yet' : gaps.length ? onGap ? 'Complete these details to release the pack' : 'Details still missing' : 'Ready to release'}</h2><p className="mb-2 text-sm text-muted">{!p.tasks.length ? !onGap ? 'A planner adds the tasks.' : 'Use the buttons under the task list.' : gaps.length ? !onGap ? 'A planner completes these before the pack is released.' : 'Choose an item to go straight to the field. A procedure is suggested where one matches.' : 'Every task card is complete. Release the pack so engineers can be assigned.'}</p>
            <ul className="divide-y divide-line">{gaps.map((k) => <CheckRow key={k.id} ok={false}><span className="font-medium">{k.title}</span><span className="block text-sm">{k.gaps.map((g) => (onGap ? <button key={g.field} className="link mr-3 phone:mr-4 phone:min-h-11" onClick={() => onGap(k.id, g.field)}>{g.label}</button> : <span key={g.field} className="mr-3 text-muted">{g.label}</span>))}</span></CheckRow>)}</ul></>
        ) : (
          <><h2 className="text-[20px] leading-7 font-medium">{p.status === 'closed' ? 'Closed with every check passed' : p.status === 'cancelled' ? 'This pack was cancelled' : canDecide ? (ready ? 'Every closure check passes' : 'Resolve these before closing') : 'Before this pack can close'}</h2><p className="mb-2 text-sm text-muted">{p.status === 'cancelled' ? p.cancelReason : canDecide ? 'Open any task to inspect its evidence.' : 'This list updates as work is completed. Choose a link to go to the record.'}</p>
            {p.status !== 'cancelled' && <ul className="divide-y divide-line">{p.checks.map((c) => <CheckRow key={c.key} ok={c.ok}><span className={c.ok ? '' : 'font-medium'}>{c.label}</span>{c.items.length > 0 && <span className="block text-sm">{c.items.map((i) => <Link key={i.href + i.label} className="link mr-3 inline-block phone:mr-4 phone:py-3" to={i.href}>{i.label}</Link>)}</span>}</CheckRow>)}</ul>}</>
        )}
        {p.reviewSummary && <div className="mt-4 rounded-md border border-line p-3 text-sm"><h3 className="mb-1 font-medium">Review summary</h3><p className="whitespace-pre-line">{p.reviewSummary}</p></div>}
        {p.reviews.length > 0 && <div className="mt-4"><h3 className="font-medium">QA decisions</h3><ul className="text-sm">{p.reviews.map((r) => <li key={r.id} className="py-1.5">{r.decision === 'closed' ? 'Closed' : 'Returned'} by {r.reviewer}, {fmtTime(r.createdAt)}{r.findings.map((f, i) => <span key={i} className="block text-muted">{f.title}: {f.text}</span>)}</li>)}</ul></div>}
        <dl className="record mt-5 grid-cols-3 text-sm"><Fact label="Planner">{p.plannerName}</Fact><Fact label="Planned hours">{p.plannedHours}</Fact><Fact label="Logged hours">{p.loggedHours}</Fact>{p.notes && <Fact wide label="Planning notes">{p.notes}</Fact>}</dl>
      </div>
      {canDecide && <div className="foot flex items-center justify-end gap-2 border-t border-line bg-bg px-5 py-3 phone:flex-wrap">{!ready && <p className="mr-auto text-sm phone:w-full">Closing is available when every check passes.</p>}<button className="btn" onClick={onReturn}>Return with findings</button><button className="btn btn-primary" disabled={!ready} onClick={onClose}>Close pack</button></div>}
      {!canDecide && isQa && ['released', 'in_progress'].includes(p.status) && <p className="border-t border-line bg-bg px-4 py-2.5 text-sm text-muted">This pack comes to QA when the planner submits it.</p>}
    </>
  );
}
function DuePicker({ pack, onClose }: { pack: PackDetail; onClose: () => void }) {
  const rows = useList<DueItem>('/due-items', { aircraftId: pack.aircraftId, planned: 'no' }).data?.rows, [sel, setSel] = useState(new Set<string>()), { run, busy } = useAct();
  return <Drawer title="Add from due list" description={`Unplanned items for ${pack.registration}`} onClose={onClose}><ul className="scroll flex-1 divide-y divide-line">{!rows ? <Loading /> : rows.map((r) => <li key={r.id}><label className="flex cursor-pointer items-center gap-3 px-4 py-2 text-sm hover:bg-bg"><input type="checkbox" className="size-4 accent-primary" checked={sel.has(r.id)} onChange={() => { const n = new Set(sel); if (!n.delete(r.id)) n.add(r.id); setSel(n); }} /><span className="flex-1"><span className="font-medium">{r.title}</span><span className="block text-xs text-muted">{r.ref}, due {fmtDate(r.projectedDate)}</span></span></label></li>)}{rows && !rows.length && <li className="p-4 text-muted">Every due item for this aircraft is already planned.</li>}</ul><div className="foot flex justify-end gap-2 border-t border-line px-4 py-2.5"><button className="btn" onClick={onClose}>Cancel</button><button className="btn btn-primary" disabled={!sel.size || busy} onClick={async () => { if (await run(() => post(`/work-packs/${pack.id}/due-items`, { dueItemIds: [...sel] }), `${plural(sel.size, 'task')} added`)) onClose(); }}>Add tasks</button></div></Drawer>;
}

export function PrintPack() {
  const { id = '' } = useParams(), { data: p, error } = useGet<PackDetail>(`/work-packs/${id}`);
  if (error) return <Problem error={error} />;
  if (!p) return <Loading />;
  const note = <p className="border-y border-line py-1 text-xs">This record is not a release to service.</p>;
  const card = (k: Task, i: number) => <section key={k.id} className="break-before-page pt-4">{note}<h2 className="mt-3 text-md">{i + 1}. {k.title}</h2><p className="text-sm">{p.number}, {p.registration}. {TASK_STATUS[k.status].label}. {k.skill ?? 'No skill set'}, {k.estHours ?? '–'} h. {k.signoffType && SIGNOFF_TYPES[k.signoffType]}.</p><p className="text-sm">Procedure: {k.references.map((r) => `${r.documentNumber} rev ${r.revision}, ${r.section}`).join('; ') || 'none'}</p><ol className="mt-2 list-decimal space-y-1 pl-6">{k.steps.map((s, n) => <li key={n}>{s.text} {s.done && '(done)'}</li>)}</ol>{k.entries.map((e) => <p key={e.id} className="mt-2 text-sm">Note by {e.name}: {e.note} ({e.hours} h)</p>)}<p className="mt-2 text-sm">Signatures: {k.signatures.filter((s) => !s.superseded).map((s) => `${s.name}, ${fmtTime(s.createdAt)}`).join('; ') || 'none'}</p></section>;
  return <main className="mx-auto max-w-3xl bg-surface p-8 phone:p-4 print:p-0"><div className="no-print mb-6 flex flex-wrap justify-between gap-2"><Link className="btn" to={`/packs/${id}`}>Back to {p.number}</Link><button className="btn btn-primary" onClick={() => window.print()}><Printer size={14} aria-hidden />Print or save as PDF</button></div>{note}<h1 className="mt-4 text-lg">{p.number}: {p.title}</h1><p>{p.registration} ({p.aircraftType}) at {p.station}, {fmtDate(p.plannedStart)} to {fmtDate(p.plannedEnd)}. {PACK_STATUS[p.status].label}.</p><ol className="mt-4 list-decimal pl-6">{p.tasks.map((k) => <li key={k.id}>{k.title}, {TASK_STATUS[k.status].label.toLowerCase()}</li>)}</ol>{p.tasks.map(card)}</main>;
}
