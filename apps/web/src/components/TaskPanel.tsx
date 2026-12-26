import { ArrowRight, FileCheck2, Paperclip, Plus, Upload } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import * as S from '@mp/shared';
import type { Defect, Flag, Task } from '@mp/shared';
import { api, ApiError, fmtTime, plural, post, upload, useAct, useGet, useList, useMe } from '../lib/api.ts';
import { DefectForm, FileLink, TaskForm, TextAction, useAircraft, usePeople, useSave } from './forms.tsx';
import { TakePhoto } from './mobile.tsx';
import { FormDrawer, RecordForm } from './RecordForm.tsx';
import { Badge, CheckRow, Confirm, Diff, Drawer, Fact, FlagBadge, Loading, More, Problem, Section, Status, opts } from './ui.tsx';

type Detail = Task & { signBlocker: string | null };
const OPEN = ['released', 'in_progress'];

/** One task, wherever it is opened from. The footer always holds the single next action. */
export function TaskPanel({ id, showPack = true }: { id: string; showPack?: boolean }) {
  const { data: k, error } = useGet<Detail>(`/tasks/${id}`), { user, can } = useMe(), { run, busy } = useAct();
  const defects = useList<Defect>('/defects', { taskId: id }).data?.rows ?? [], planes = useAircraft();
  const [open, setOpen] = useState<'assign' | 'block' | 'defect' | 'sign' | 'reopen' | 'na' | 'edit' | null>(null);
  if (error && !k) return <Problem error={error} />;
  if (!k || !user) return <Loading />;
  const close = () => setOpen(null), mine = k.assigneeId === user.id, live = OPEN.includes(k.packStatus), working = live && mine && k.status === 'in_progress';
  const act = (path: string, done: string, body = {}) => run(() => post(`/tasks/${id}/${path}`, body), done);
  const flags = k.flags.filter((f) => f.state === 'open'), past = k.flags.filter((f) => f.state === 'resolved');
  const canAssign = can('planning.manage') && ['not_started', 'in_progress', 'blocked'].includes(k.status) && !['qa_review', 'closed', 'cancelled'].includes(k.packStatus);
  const signed = k.signatures.filter((s) => !s.superseded), needed = k.signoffType === 'independent' ? 2 : 1;
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="scroll flex-1 overscroll-contain">
        <div className="border-b border-line px-6 py-4 phone:px-4">
          <div className="flex items-start justify-between gap-2">
            <h2 className="text-[20px] leading-[26px] font-medium">{k.title}</h2>
            <More label="More task actions" items={[
              { label: 'Edit task card', onSelect: () => setOpen('edit'), hidden: !can('planning.manage') || !['not_started', 'in_progress', 'blocked'].includes(k.status) || !live },
              { label: 'Mark not required', onSelect: () => setOpen('na'), hidden: !can('planning.manage') || !live || ['signed', 'not_required'].includes(k.status) },
              { label: 'Mark as blocked', onSelect: () => setOpen('block'), hidden: !working },
              { label: 'Reopen for rework', onSelect: () => setOpen('reopen'), hidden: !can('task.sign') || !live || !['signed', 'awaiting_signoff'].includes(k.status) },
            ]} />
          </div>
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5"><Status of={S.TASK_STATUS} value={k.status} />{k.openFlags > 0 && <FlagBadge />}{k.openDefects > 0 && <Badge tone="red">{plural(k.openDefects, 'open defect')}</Badge>}{showPack && <Link className="link text-sm" to={`/packs/${k.packId}?task=${k.id}`}>{k.packNumber} on {k.registration}</Link>}</div>
          {k.status === 'blocked' && <p className="mt-2 rounded-md bg-red-tint p-2 text-sm text-red">Blocked: {k.blockReason}</p>}
          {k.status === 'not_required' && <p className="mt-2 rounded-md bg-neutral-tint p-2 text-sm">Not required: {k.notRequiredReason}</p>}
          <dl className="record mt-4 grid-cols-3 text-sm phone:grid-cols-2">
            <Fact label="Assigned to">{k.assigneeName ?? 'Nobody yet'}{canAssign && <button className="link ml-1.5" onClick={() => setOpen('assign')}>{k.assigneeName ? 'Change' : 'Assign'}</button>}</Fact>
            <Fact label="Skill">{k.skill}</Fact><Fact label="Shift">{k.shift ? S.SHIFTS[k.shift] : '–'}</Fact>
            <Fact label="Hours">{k.loggedHours} logged of {k.estHours ?? '–'}</Fact><Fact label="Zone">{k.zone || '–'}</Fact><Fact label="Sign-off">{k.signoffType ? S.SIGNOFF_TYPES[k.signoffType] : '–'}</Fact>
          </dl>
        </div>
        {flags.map((f) => <FlagReview key={f.id} flag={f} task={k} />)}
        <Section title="Procedure">
          {k.references.map((r) => (
            <details key={r.id} className="group rounded-md border border-line not-last:mb-1.5"><summary className="flex cursor-pointer items-center gap-2 px-2.5 py-1.5 text-sm phone:min-h-12 phone:flex-wrap phone:gap-y-0.5 phone:py-2.5"><span className="ref whitespace-nowrap">{r.documentNumber}</span><span className="phone:order-3 phone:basis-full">{r.section} {r.heading}</span><span className="ml-auto text-xs whitespace-nowrap text-muted">Rev {r.revision}{r.revisionStatus === 'superseded' && ', superseded'}</span></summary><div className="border-t border-line px-2.5 py-2 text-sm"><p>{r.text}</p><Link className="link mt-1.5 inline-block phone:py-3" to={`/documents/${r.documentId}?section=${encodeURIComponent(r.section)}`}>Open document</Link></div></details>
          ))}
          {!k.references.length && <p className="text-sm text-muted">No reference yet.</p>}
        </Section>
        <Section title={`Steps (${k.steps.filter((s) => s.done).length} of ${k.steps.length})`}>
          <ol className="space-y-0.5">{k.steps.map((s, i) => <li key={i}><label className={`flex gap-2.5 rounded px-1 py-1 phone:min-h-12 phone:items-center phone:gap-3.5 phone:text-base ${working ? 'cursor-pointer hover:bg-bg' : ''}`}><input type="checkbox" className="mt-0.5 size-4 shrink-0 accent-primary" checked={s.done} disabled={!working || busy} onChange={(e) => run(() => post(`/tasks/${id}/step`, { index: i, done: e.target.checked }))} /><span className={s.done ? 'text-muted' : ''}>{s.text}</span></label></li>)}</ol>
          {live && !working && ['not_started', 'in_progress'].includes(k.status) && <p className="mt-1 text-xs text-muted">{mine ? 'Start the task to tick off steps.' : k.assigneeName ? `Only ${k.assigneeName} can complete these steps.` : 'Assign someone before work starts.'}</p>}
        </Section>
        <Notes task={k} working={working} />
        <Evidence task={k} working={working} />
        <Section title="Defects" action={live && can('defect.raise') && <button className="btn btn-quiet h-8 px-2" onClick={() => setOpen('defect')}><Plus size={13} aria-hidden />Raise defect</button>}>
          {defects.length ? <ul className="space-y-1 text-sm">{defects.map((d) => <li key={d.id} className="flex items-center gap-2"><Link className="link" to={`/review?tab=defects&defect=${d.id}`}>{d.number}</Link><span className="truncate">{d.title}</span><span className="ml-auto"><Status of={S.DEFECT_STATUS} value={d.status} /></span></li>)}</ul> : <p className="text-sm text-muted">None recorded.</p>}
        </Section>
        {(k.signatures.length > 0 || past.length > 0) && <Section title={`Signatures (${signed.length} of ${needed})`}>
          <ul className="space-y-1.5 text-sm">{k.signatures.map((s) => <li key={s.id} className={s.superseded ? 'text-muted' : ''}><span className={s.superseded ? 'line-through' : 'font-medium'}>{s.name}</span> on {fmtTime(s.createdAt)}{s.superseded && ' (superseded)'}<span className="block text-xs text-muted">Against {s.basis}</span></li>)}
            {past.map((f) => <li key={f.id}><span className="font-medium">{f.resolvedBy}</span> reviewed revision {f.newRevision}: {{ updated: 'updated to the new revision', no_effect: 'no effect on this task', reopen: 'reopened for rework' }[f.resolution!]}<span className="block text-xs text-muted">{f.reason}</span></li>)}</ul>
        </Section>}
      </div>
      <Footer k={k} mine={mine} live={live} busy={busy} signed={signed.length} needed={needed} act={act} openFlags={flags.length} onAssign={() => setOpen('assign')} onSign={() => setOpen('sign')} canAssign={canAssign} />

      {open === 'assign' && <AssignForm task={k} onClose={close} />}
      {open === 'defect' && <DefectForm task={k} onClose={close} />}
      {open === 'sign' && <SignForm task={k} onClose={close} />}
      {open === 'edit' && <Drawer title="Edit task card" description="A released pack must stay complete." onClose={close}><TaskForm task={k} packId={k.packId} aircraftType={planes.find((a) => a.id === k.aircraftId)?.type ?? ''} onDone={close} onCancel={close} /></Drawer>}
      {open === 'block' && <TextAction title="Mark as blocked" description="The planner will see this on the board." label="What is stopping the work?" name="reason" schema={S.reasonSchema} submit="Mark as blocked" done="Task blocked" path={`/tasks/${id}/block`} onClose={close} />}
      {open === 'na' && <TextAction title="Mark not required" description="The linked due item returns to the due list." label="Why is this task not required?" name="reason" schema={S.reasonSchema} submit="Mark not required" done="Task marked not required" path={`/tasks/${id}/not-required`} onClose={close} />}
      {open === 'reopen' && <TextAction title="Reopen for rework" description="Existing signatures are kept as superseded." label="Why does it need rework?" name="reason" schema={S.reasonSchema} submit="Reopen task" done="Task reopened" path={`/tasks/${id}/reopen`} onClose={close} />}
    </div>
  );
}

function Footer({ k, mine, live, busy, signed, needed, act, openFlags, onAssign, onSign, canAssign }: { k: Detail; mine: boolean; live: boolean; busy: boolean; signed: number; needed: number; act: (p: string, d: string) => void; openFlags: number; onAssign: () => void; onSign: () => void; canAssign: boolean }) {
  const { can } = useMe();
  let note = '', button: React.ReactNode = null, items: string[] = [];
  if (k.packStatus === 'draft') { note = 'Release the pack before work starts.'; }
  else if (!live) note = k.packStatus === 'qa_review' ? 'This pack is with QA.' : `This pack is ${k.packStatus}.`;
  else if (k.status === 'not_required') note = 'No further action.';
  else if (k.status === 'signed') { note = openFlags ? 'Signed, but the procedure changed. A certifying engineer needs to review it above.' : 'Signed. No further action.'; button = <Link className="btn" to={`/packs/${k.packId}`}>Back to {k.packNumber}<ArrowRight size={14} aria-hidden /></Link>; }
  else if (!k.assigneeId && k.status !== 'awaiting_signoff') { note = canAssign ? 'Next: choose who will do this task.' : 'Waiting for a planner to assign this task.'; button = canAssign && <button className="btn btn-primary" onClick={onAssign}>Assign</button>; }
  else if (k.status === 'awaiting_signoff') {
    note = signed ? `${signed} of ${needed} signatures. A different certifying engineer signs next.` : 'Waiting for a certifying engineer.';
    if (openFlags) note = 'Resolve the document change above before signing.';
    else if (can('task.sign') && !k.signBlocker) { note = 'Review the evidence above, then sign.'; button = <button className="btn btn-primary" onClick={onSign}><FileCheck2 size={15} aria-hidden />Sign task</button>; }
    else if (can('task.sign') && k.signBlocker) note = k.signBlocker;
  }
  else if (!mine) { note = `Waiting for ${k.assigneeName}.`; }
  else if (k.status === 'not_started') { note = 'Ready to start.'; button = <button className="btn btn-primary" disabled={busy} onClick={() => act('start', 'Task started')}>Start task</button>; }
  else if (k.status === 'blocked') { note = 'Continue when the problem is solved.'; button = <button className="btn btn-primary" disabled={busy} onClick={() => act('unblock', 'Task unblocked')}>Unblock task</button>; }
  else { items = k.submitBlockers; note = items.length ? 'Before you can submit:' : 'Everything is complete.'; button = <button className="btn btn-primary" disabled={busy || items.length > 0} onClick={() => act('submit', 'Submitted for sign-off')}>Submit for sign-off</button>; }
  return <div className="foot flex items-end justify-between gap-3 border-t border-line bg-bg px-6 py-3.5 phone:flex-col phone:items-stretch phone:gap-2.5 phone:[&>.btn]:h-12! phone:[&>.btn]:flex-none! phone:[&>.btn]:text-base"><div className="min-w-0 text-sm"><p className={items.length ? 'font-medium' : ''}>{note}</p>{items.length > 0 && <ul className="mt-0.5 list-disc pl-4 text-muted">{items.map((i) => <li key={i}>{i}</li>)}</ul>}</div>{button}</div>;
}

function Notes({ task: k, working }: { task: Task; working: boolean }) {
  const { user } = useMe(), { run, busy } = useAct(), save = useSave(), [form, setForm] = useState<{ id?: string; note: string; hours: number | string } | null>(null), [del, setDel] = useState<Task['entries'][number] | null>(null);
  return (
    <Section title="Work notes and hours" action={working && <button className="btn btn-quiet h-8 px-2" onClick={() => setForm({ note: '', hours: '' })}><Plus size={13} aria-hidden />Add note</button>}>
      {k.entries.length ? <ul className="space-y-2 text-sm">{k.entries.map((e) => <li key={e.id}><p>{e.note}</p><p className="text-xs text-muted">{e.name}, {fmtTime(e.createdAt)}, {e.hours} h{working && e.userId === user?.id && <><button className="link ml-2" onClick={() => setForm(e)}>Edit</button><button className="link ml-2" onClick={() => setDel(e)}>Delete</button></>}</p></li>)}</ul> : <p className="text-sm text-muted">No notes yet.</p>}
      {del && <Confirm title="Delete this note?" action="Delete note" danger busy={busy} onClose={() => setDel(null)} onConfirm={async () => { await run(() => api('DELETE', `/task-entries/${del.id}`), 'Note deleted'); setDel(null); }}>“{del.note}” and its {del.hours} hours will be removed from this task.</Confirm>}
      {form && <FormDrawer title={form.id ? 'Edit note' : 'Add work note'} onClose={() => setForm(null)} schema={S.entrySchema} submit="Save note" defaults={form} fields={[{ name: 'note', label: 'What was done?', type: 'textarea', rows: 4 }, { name: 'hours', label: 'Hours worked', type: 'number', half: true }]}
        onSubmit={(v) => save(() => (form.id ? api('PATCH', `/task-entries/${form.id}`, v) : post(`/tasks/${k.id}/entries`, v)), 'Note saved')} />}
    </Section>
  );
}
function Evidence({ task: k, working }: { task: Task; working: boolean }) {
  const { run, busy } = useAct();
  const send = (f: File, form = '') => run(() => upload('task', k.id, f, form), `${form || 'File'} attached`);
  const file = (a: Task['attachments'][number]) => <FileLink key={a.id} file={a} canRemove={working} />;
  const other = k.attachments.filter((a) => !a.formType);
  const pick = (label: string, form = '') => <label className="btn h-8 cursor-pointer px-2 focus-within:outline-2 focus-within:outline-primary"><Upload size={13} aria-hidden />Upload<input type="file" className="sr-only" aria-label={label} accept=".pdf,.png,.jpg,.jpeg" disabled={busy} onChange={(e) => { const f = e.target.files?.[0]; if (f) void send(f, form); e.target.value = ''; }} /></label>;
  return (
    <Section title="Forms and files" action={working && <span className="flex items-center gap-1 text-xs text-muted"><Paperclip size={12} aria-hidden />PDF, PNG or JPG</span>}>
      <ul className="text-sm">{(k.requiredForms ?? []).map((f) => { const have = k.attachments.filter((a) => a.formType === f); return <CheckRow key={f} ok={have.length > 0}><div className="flex min-h-7 flex-wrap items-center gap-x-3 gap-y-1"><span className="phone:basis-full">{f}</span>{have.map(file)}{!have.length && working && <span className="ml-auto flex gap-1.5 phone:ml-0"><TakePhoto label="Photo" name={`Photograph ${f}`} disabled={busy} onPick={(x) => void send(x, f)} />{pick(`Upload ${f}`, f)}</span>}</div></CheckRow>; })}</ul>
      {!(k.requiredForms ?? []).length && <p className="text-sm text-muted">{k.requiredForms ? 'No form is needed.' : 'Required forms have not been decided.'}</p>}
      {(other.length > 0 || working) && <div className="mt-1.5 flex flex-wrap items-center gap-3">{other.map(file)}{working && <span className="flex flex-wrap items-center gap-2 text-sm text-muted">Other files <TakePhoto disabled={busy} onPick={(x) => void send(x)} />{pick('Upload another file')}</span>}</div>}
    </Section>
  );
}
function FlagReview({ flag: f, task: k }: { flag: Flag; task: Task }) {
  const { user, can } = useMe(), save = useSave();
  const signed = k.signatures.some((s) => !s.superseded), allowed = signed ? user?.role === 'certifying_engineer' : can('flag.resolve');
  const options: Record<string, string> = signed ? { no_effect: 'No effect on this task', reopen: 'Reopen for rework' } : { updated: 'Updated to new revision', no_effect: 'No effect on this task' };
  return (
    <section className="border-b border-line bg-amber-tint/50" aria-label="Document change to review">
      <div className="px-6 pt-4 phone:px-4"><h3 className="text-[15px] font-medium">The procedure changed: revision {f.oldRevision} to {f.newRevision}</h3><p className="mb-2 text-sm text-muted"><span className="ref">{f.documentNumber}</span>, section {f.section}. {signed ? 'This task is already signed, so a certifying engineer decides whether the signature still stands.' : 'Compare the wording and record what it means for this task.'}</p><Diff before={f.oldText} after={f.newText} /></div>
      {allowed ? <RecordForm schema={S.resolveFlagSchema} submit="Record outcome" defaults={{ resolution: '', reason: '' }} fields={[{ name: 'resolution', label: 'Outcome', type: 'select', options: opts(options), hint: signed ? 'Reopening replaces the changed steps and needs new signatures' : 'Updating replaces the changed steps, which must then be completed' }, { name: 'reason', label: 'Reason', type: 'textarea', rows: 2 }]}
          onSubmit={(v) => save(() => post(`/revision-flags/${f.id}/resolve`, v), 'Outcome recorded')} />
        : <div className="flex items-center justify-between gap-3 px-4 py-3 text-sm"><p>Waiting for a {signed ? 'certifying engineer' : 'planner'}.</p></div>}
    </section>
  );
}
export function AssignForm({ task: k, onClose }: { task: Task; onClose: () => void }) {
  const save = useSave(), people = usePeople().filter((p) => p.active && (p.role === 'technician' || p.role === 'certifying_engineer'));
  const problem = (p: (typeof people)[number]) => (k.skill && !p.skills.includes(k.skill) ? `does not hold ${k.skill}` : p.authExpired ? 'authorisation expired' : null);
  const ok = people.filter((p) => !problem(p)).sort((a, b) => a.assignedHours / (a.availableHours || 1) - b.assignedHours / (b.availableHours || 1));
  return <FormDrawer title="Assign task" description={`${k.title}. Needs ${k.skill}, about ${k.estHours} hours.`} onClose={onClose} schema={S.assignSchema} submit="Save assignment" defaults={{ assigneeId: k.assigneeId ?? '', shift: k.shift ?? '' }}
    fields={[{ name: 'assigneeId', label: 'Person', type: 'custom', onPick: (id) => ({ shift: people.find((p) => p.id === id)?.shift ?? '' }), render: ({ value, onChange }) => <ul className="space-y-1">{k.status === 'not_started' && k.assigneeId && <li><label className={`flex cursor-pointer items-center gap-2.5 rounded-md border px-2.5 py-1.5 text-sm hover:border-control ${value ? 'border-line' : 'border-primary bg-primary-tint'}`}><input type="radio" name="person" className="accent-primary" checked={!value} onChange={() => onChange('')} /><span><span className="font-medium">Nobody</span><span className="block text-xs text-muted">Remove the assignment</span></span></label></li>}{[...ok, ...people.filter(problem)].map((p) => { const no = problem(p), over = p.assignedHours + (p.id === k.assigneeId ? 0 : k.estHours ?? 0) > p.availableHours; return <li key={p.id}><label className={`flex items-center gap-2.5 rounded-md border px-2.5 py-1.5 text-sm ${value === p.id ? 'border-primary bg-primary-tint' : 'border-line'} ${no ? 'text-muted' : 'cursor-pointer hover:border-control'}`}><input type="radio" name="person" className="accent-primary" disabled={!!no} checked={value === p.id} onChange={() => onChange(p.id)} /><span className="min-w-0 flex-1"><span className="font-medium">{p.name}</span><span className="block text-xs text-muted">{no ? `Cannot be assigned: ${no}` : `${S.ROLES[p.role]}, ${p.skills.join(', ')}`}</span></span><span className={`text-xs tabular-nums ${over && !no ? 'text-red' : 'text-muted'}`}>{p.assignedHours} of {p.availableHours} h</span></label></li>; })}</ul> }, { name: 'shift', label: 'Shift', type: 'select', options: opts(S.SHIFTS), half: true }]}
    onSubmit={async (v) => { if (!v.assigneeId && !k.assigneeId) throw new ApiError(422, 'validation', 'Choose a person', { assigneeId: 'Choose a person' }); await save(() => post(`/tasks/${k.id}/assign`, v), v.assigneeId ? `Assigned to ${people.find((p) => p.id === v.assigneeId)?.name}` : 'Assignment removed'); }} />;
}
/** A person must tick the statement and enter the PIN. Nothing here is filled in for them. */
function SignForm({ task: k, onClose }: { task: Task; onClose: () => void }) {
  const save = useSave(), { user } = useMe();
  return <FormDrawer title="Sign task" description={k.title} onClose={onClose} schema={S.signSchema} submit="Sign task" defaults={{ attested: false, pin: '' }}
    note={<div className="space-y-3 text-sm"><dl className="record grid-cols-2"><Fact label="Work done by">{[...new Set(k.entries.map((e) => e.name))].join(', ')}</Fact><Fact label="Hours">{k.loggedHours}</Fact><Fact label="Procedure">{k.references.map((r) => `${r.documentNumber} rev ${r.revision}, ${r.section}`).join('; ')}</Fact><Fact label="Forms">{k.requiredForms?.join(', ') || 'None needed'}</Fact></dl><div><p className="label">Notes</p>{k.entries.map((e) => <p key={e.id}>{e.note}</p>)}</div>{k.openDefects > 0 && <p className="rounded-md bg-amber-tint p-2 text-amber">{plural(k.openDefects, 'defect')} on this task still need to be settled before the pack can close.</p>}</div>}
    fields={[{ name: 'attested', label: S.ATTESTATION, type: 'checkbox' }, { name: 'pin', label: `PIN for ${user?.name}`, type: 'password', half: true }]}
    onSubmit={(v) => save(() => post(`/tasks/${k.id}/sign`, v), 'Task signed', () => ({ label: `Back to ${k.packNumber}`, href: `/packs/${k.packId}` }))} />;
}
export { Confirm };
