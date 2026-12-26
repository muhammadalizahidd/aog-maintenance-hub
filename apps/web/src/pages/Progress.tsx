import { Ban, Clock, PenLine, Play, TriangleAlert, UserRoundX, Wrench } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { ROLES, SHIFTS, SKILLS, TASK_STATUS, type PackSummary, type Task, type TaskStatus } from '@mp/shared';
import { plural, post, toast, useAct, useList, useMe, useUrl } from '../lib/api.ts';
import { usePeople } from '../components/forms.tsx';
import { Kpis, useOverview, trend } from '../components/Kpis.tsx';
import { Toolbar, usePhone } from '../components/mobile.tsx';
import { Avatar, Item, Person, Reg, Work } from '../components/cells.tsx';
import { Badge, Bar, DataTable, Filter, FlagBadge, Loading, Page, PageHeader, Problem, Status, opts, type Column } from '../components/ui.tsx';

const COLS: TaskStatus[] = ['not_started', 'in_progress', 'blocked', 'awaiting_signoff', 'signed'];
const EMPTY: Record<string, string> = { not_started: 'Everything has started', in_progress: 'No work in progress', blocked: 'Nothing is blocked', awaiting_signoff: 'Nothing to sign', signed: 'No signed tasks yet' };

export function ProgressPage() {
  const url = useUrl(), { user } = useMe(), { run } = useAct(), people = usePeople(), o = useOverview(), phone = usePhone(), [over, setOver] = useState<string | null>(null), [col, setCol] = useState<TaskStatus | null>(null);
  const view = url.get('view') || 'board', person = url.get('person') === 'me' ? user?.id : url.get('person');
  const { data, isPending, error } = useList<Task>('/tasks', { pack: url.get('pack'), person, shift: url.get('shift'), skill: url.get('skill'), status: url.get('status'), flagged: url.get('flagged') });
  const packs = useList<PackSummary>('/work-packs').data?.rows.filter((p) => !['draft', 'cancelled'].includes(p.status)) ?? [], pack = packs.find((p) => p.id === url.get('pack'));
  const workers = people.filter((p) => p.role === 'technician' || p.role === 'certifying_engineer'), rows = data?.rows ?? [], open = (k: Task) => url.set({ task: k.id }, false);
  function drop(id: string, to: TaskStatus) {
    setOver(null);
    const k = rows.find((x) => x.id === id);
    if (!k || k.status === to) return;
    const path = k.status === 'not_started' && to === 'in_progress' ? 'start' : k.status === 'blocked' && to === 'in_progress' ? 'unblock' : k.status === 'in_progress' && to === 'awaiting_signoff' ? 'submit' : null;
    if (path) return void run(() => post(`/tasks/${id}/${path}`), `Moved to ${TASK_STATUS[to].label.toLowerCase()}`);
    toast(to === 'signed' ? 'A task is signed from its task panel, never by moving a card.' : to === 'blocked' && k.status === 'in_progress' ? 'Open the task and choose Mark as blocked, so you can give a reason.' : `A task cannot move from ${TASK_STATUS[k.status].label.toLowerCase()} to ${TASK_STATUS[to].label.toLowerCase()}.`, { bad: true });
  }
  const columns: Column<Task>[] = [{ key: 'title', label: 'Task', render: (k) => <Work title={k.title} skill={k.skill} /> }, { key: 'packNumber', label: 'Pack', render: (k) => <Link className="link ref whitespace-nowrap" to={`/packs/${k.packId}`}>{k.packNumber}</Link> }, { key: 'registration', label: 'Aircraft', render: (k) => <Reg>{k.registration}</Reg> }, { key: 'assigneeName', label: 'Assigned to', render: (k) => <Person name={k.assigneeName} /> }, { key: 'shift', label: 'Shift', render: (k) => (k.shift ? SHIFTS[k.shift] : '–') }, { key: 'skill', label: 'Skill' }, { key: 'h', label: 'Hours', right: true, render: (k) => `${k.loggedHours} of ${k.estHours}` }, { key: 'status', label: 'Status', render: (k) => <span className="flex gap-1"><Status of={TASK_STATUS} value={k.status} />{k.openFlags > 0 && <FlagBadge />}</span> }];
  const card = (k: Task) => <Item top={<><Reg>{k.registration}</Reg><span>{k.packNumber}</span></>} badge={k.openFlags > 0 ? <FlagBadge /> : <Status of={TASK_STATUS} value={k.status} />} title={k.title}><span className={`flex items-center gap-1.5 ${k.assigneeName ? '' : 'font-medium text-amber'}`}>{k.assigneeName && <Avatar name={k.assigneeName} size="size-6 text-[10px]" />}{k.assigneeName ?? 'Unassigned'}</span><span className="flex items-center gap-1.5"><Clock size={13} aria-hidden />{k.loggedHours} of {k.estHours} h</span>{k.openDefects > 0 && <span className="flex items-center gap-1.5 text-red"><Wrench size={13} aria-hidden />Defect</span>}</Item>;
  // A phone shows one status at a time: the one filtered for, the one chosen, or the first with work in it.
  const showing = COLS.find((c) => c === url.get('status')) ?? (col && col) ?? ['in_progress' as const, 'not_started' as const, ...COLS].find((c) => rows.some((k) => k.status === c)) ?? 'in_progress';
  return (
    <Page>
      <PageHeader title={phone && url.get('person') === 'me' ? 'My tasks' : 'Progress'} help="progress" note={pack && `${pack.number}, ${pack.title}`}>
        {pack && <Link className="btn" to={`/packs/${pack.id}`}>Open {pack.number}</Link>}
        {!(phone && url.get('person') === 'me') && <div className="flex rounded-[11px] bg-primary-tint p-1 phone:*:h-11 phone:*:flex-1 phone:*:px-2" role="group" aria-label="View">{(phone ? [['board', 'By status'], ['team', 'Team load']] : [['board', 'Board'], ['table', 'Table'], ['team', 'Team load']]).map(([v, l]) => <button key={v} aria-pressed={view === v} onClick={() => url.set({ view: v })} className={`h-8 rounded-[7px] px-3.5 text-sm font-medium ${view === v ? 'bg-primary text-on-primary' : 'text-primary-dark hover:bg-surface'}`}>{l}</button>)}</div>}
      </PageHeader>
      {/* The status buttons below already show these counts on a phone. */}
      {!phone && <Kpis items={[
        { label: 'In progress', value: o?.tasks.in_progress, note: o ? `${o.tasks.not_started} not started` : '', icon: Play, tone: 'green', graph: trend('In progress', o, 'task.in_progress'), filter: { status: 'in_progress' } },
        { label: 'Blocked', value: o?.tasks.blocked, note: 'waiting on something', icon: Ban, tone: 'red', graph: trend('Blocked', o, 'task.blocked'), filter: { status: 'blocked' } },
        { label: 'Awaiting sign-off', value: o?.tasks.awaiting_signoff, note: o ? `${o.tasks.signed} signed` : '', icon: PenLine, tone: 'amber', graph: trend('Awaiting sign-off', o, 'task.awaiting_signoff'), filter: { status: 'awaiting_signoff' } },
        { label: 'Unassigned', value: o?.unassigned, note: 'need a person', icon: UserRoundX, tone: 'amber', graph: trend('Unassigned', o, 'unassigned'), filter: { person: 'none' } },
      ]} />}
      {view !== 'team' && <Toolbar search={phone ? <p className="text-sm text-muted tabular-nums">{data ? plural(data.total, 'task') : ''}</p> : null} keys={['pack', ...(phone && url.get('person') === 'me' ? [] : ['person']), 'shift', 'skill', 'status', 'flagged']}><Filter name="pack" label="Pack" options={packs.map((p) => ({ value: p.id, label: `${p.number} ${p.registration}` }))} /><Filter name="person" label="Person" value={person} onChange={(v) => url.set({ person: v })} options={[{ value: 'none', label: 'Unassigned' }, ...workers.map((p) => ({ value: p.id, label: p.name }))]} /><Filter name="shift" label="Shift" options={opts(SHIFTS)} /><Filter name="skill" label="Skill" options={SKILLS.map((s) => ({ value: s, label: s }))} /><Filter name="status" label="Status" options={opts(TASK_STATUS)} /></Toolbar>}
      {error && !data ? <Problem error={error} /> : view === 'team' ? <Team /> : view === 'table' ? <DataTable card={card} caption="Tasks" sortable={false} rows={data?.rows} columns={columns} loading={isPending} onOpen={open} openLabel={(k) => k.title} empty="No tasks match these filters." /> : isPending ? <Loading /> : phone ? (
        <><div className="no-bar -mx-4 flex gap-2 overflow-x-auto px-4" role="group" aria-label="Status">{COLS.map((c) => <button key={c} aria-pressed={showing === c} onClick={() => { setCol(c); if (url.get('status')) url.set({ status: null }); }} className={`flex h-11 shrink-0 items-center gap-2 rounded-full border px-4 text-sm font-medium ${showing === c ? 'border-primary bg-primary text-on-primary' : 'border-line bg-surface'}`}>{TASK_STATUS[c].label}<span className={`tabular-nums ${showing === c ? 'text-white/80' : 'text-muted'}`}>{rows.filter((k) => k.status === c).length}</span></button>)}</div>
          <DataTable card={card} caption={TASK_STATUS[showing].label} columns={[]} rows={rows.filter((k) => k.status === showing)} onOpen={open} openLabel={(k) => k.title} empty={EMPTY[showing]} /></>
      ) : (
        <div className="scroll grid flex-1 grid-cols-[repeat(5,minmax(176px,1fr))] gap-3" tabIndex={0} role="region" aria-label="Task board">{COLS.map((c) => { const list = rows.filter((k) => k.status === c); return (
          <section key={c} aria-label={TASK_STATUS[c].label} onDragOver={(e) => { e.preventDefault(); setOver(c); }} onDragLeave={() => setOver(null)} onDrop={(e) => drop(e.dataTransfer.getData('text/plain'), c)} className={`flex min-h-0 flex-col rounded-lg border ${over === c ? 'border-primary bg-primary-tint' : 'border-line bg-neutral-tint'}`}>
            <h2 className="flex items-center justify-between px-3 pt-3 pb-2.5"><Status of={TASK_STATUS} value={c} /><span className="serif text-[24px] leading-7">{list.length}</span></h2>
            <ul className="scroll flex-1 space-y-2 px-2 pb-2">{list.map((k) => <li key={k.id}><button draggable onDragStart={(e) => e.dataTransfer.setData('text/plain', k.id)} onClick={() => open(k)} className="w-full rounded-[10px] border border-line bg-surface p-3.5 text-left text-sm transition-[border-color,box-shadow] duration-150 hover:border-primary hover:shadow-sheet"><span className="block text-base leading-[21px] font-medium">{k.title}</span><span className="mt-1 block text-xs text-muted">{k.packNumber} · <span className="tabular-nums">{k.registration}</span></span><span className="mt-2.5 flex items-center justify-between gap-2 text-xs"><span className={`flex min-w-0 items-center gap-1.5 ${k.assigneeName ? '' : 'font-medium text-amber'}`}>{k.assigneeName && <Avatar name={k.assigneeName} size="size-6 text-[10px]" />}<span className="truncate">{k.assigneeName ?? 'Unassigned'}</span></span><span className="flex shrink-0 items-center gap-1.5 text-muted">{k.openFlags > 0 && <TriangleAlert size={13} className="text-amber" aria-label="Needs review" />}{k.openDefects > 0 && <Wrench size={13} className="text-red" aria-label="Open defect" />}<Clock size={12} aria-hidden />{k.estHours} h</span></span></button></li>)}{!list.length && <li className="px-2 py-3 text-center text-xs text-muted">{EMPTY[c]}</li>}</ul>
          </section>); })}</div>
      )}
    </Page>
  );
}
function Team() {
  const people = usePeople().filter((p) => p.active && (p.role === 'technician' || p.role === 'certifying_engineer')), url = useUrl();
  return <DataTable card={(p) => <Item title={<Person name={p.name} sub={`${ROLES[p.role]}, ${SHIFTS[p.shift].toLowerCase()} shift`} />} ><Bar value={p.assignedHours} max={p.availableHours} label={`${p.assignedHours} of ${p.availableHours} hours assigned`} /><span className="tabular-nums">{p.assignedHours} of {p.availableHours} h</span>{p.authExpired ? <Badge tone="red">Authorisation expired</Badge> : p.assignedHours > p.availableHours && <Badge tone="amber">Over capacity</Badge>}</Item>} caption="Assigned hours by person" sortable={false} rows={people} openLabel={(p) => p.name} onOpen={(p) => url.set({ person: p.id, view: 'board' })} empty="No people are available." columns={[{ key: 'name', label: 'Person', render: (p) => <Person name={p.name} /> }, { key: 'role', label: 'Role', render: (p) => ROLES[p.role] }, { key: 'shift', label: 'Shift', render: (p) => SHIFTS[p.shift] }, { key: 'skills', label: 'Skills', render: (p) => p.skills.join(', ') }, { key: 'openTasks', label: 'Open tasks', right: true }, { key: 'load', label: 'Assigned hours', render: (p) => <span className="whitespace-nowrap tabular-nums"><Bar value={p.assignedHours} max={p.availableHours} label={`${p.assignedHours} of ${p.availableHours} hours assigned`} /> {p.assignedHours} of {p.availableHours} h</span> }, { key: 'state', label: 'Availability', render: (p) => (p.authExpired ? <Badge tone="red">Authorisation expired</Badge> : p.assignedHours > p.availableHours ? <Badge tone="amber">Over capacity</Badge> : <Badge tone="green">Available</Badge>) }]} />;
}
