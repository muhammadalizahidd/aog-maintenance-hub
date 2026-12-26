import { Download, Plus, Trash2, X } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router';
import * as S from '@mp/shared';
import type { Aircraft, Attachment, Defect, DocumentDetail, DocumentSummary, DueItem, Handover, PackDetail, Person, Revision, Task, Template } from '@mp/shared';
import { api, ApiError, MAX_UPLOAD_MB, post, toast, upload, useAct, useList, useMe } from '../lib/api.ts';
import { Chips, FormDrawer, RecordForm, type FieldDef } from './RecordForm.tsx';
import { Confirm, opts } from './ui.tsx';

const list = (v: readonly string[]) => v.map((x) => ({ value: x, label: x }));
const today = () => S.ukToday();
/** Saves inside a form: errors go back to the form so they can appear beside the field. */
function useSave() {
  const { run } = useAct();
  return async <T = any,>(fn: () => Promise<T>, done: string | ((r: T) => string), link?: (r: T) => { label: string; href: string } | undefined) => {
    let err: unknown;
    const r = await run(async () => { try { return await fn(); } catch (e) { err = e; return undefined as T; } });
    if (err) throw err;
    toast(typeof done === 'string' ? done : done(r as T), { link: link?.(r as T) });
    return r as T;
  };
}
/** Attaches a file to a record that is already saved. A refused file is reported without failing the form, so saving again cannot create the record twice. */
async function attach(ownerType: string, id: string, file?: File | null) {
  if (!file) return;
  try { await upload(ownerType, id, file); } catch (e) { toast(`The record was saved, but ${file.name} was not attached. ${(e as Error).message}`, { bad: true }); }
}
/** One stored file: download it, or remove it after confirming. */
export function FileLink({ file, canRemove }: { file: Attachment; canRemove: boolean }) {
  const { run, busy } = useAct(), [ask, setAsk] = useState(false);
  return (
    <span className="flex min-w-0 items-center gap-1.5 text-sm">
      <a className="link flex min-w-0 items-center gap-1" href={`/api/v1/attachments/${file.id}/file`}><Download size={13} className="shrink-0" aria-hidden /><span className="truncate">{file.name}</span></a>
      {canRemove && <button type="button" className="btn btn-icon size-8" aria-label={`Remove ${file.name}`} onClick={() => setAsk(true)}><Trash2 size={13} aria-hidden /></button>}
      {ask && <Confirm title="Remove this file?" action="Remove file" danger busy={busy} onClose={() => setAsk(false)} onConfirm={async () => { await run(() => api('DELETE', `/attachments/${file.id}`), 'File removed'); setAsk(false); }}>{file.name} will be deleted. The audit trail keeps a note of it.</Confirm>}
    </span>
  );
}
export const useAircraft = () => useList<Aircraft>('/aircraft').data?.rows ?? [];
export const usePeople = () => useList<Person>('/users').data?.rows ?? [];
export const useDocs = () => useList<DocumentSummary>('/documents', { authority: 'approved' }).data?.rows ?? [];
const planeOpts = (a: Aircraft[], keep?: string) => a.filter((x) => x.active || x.id === keep).map((x) => ({ value: x.id, label: `${x.registration} · ${x.type}` }));
interface P<T> { record?: T; onClose: () => void }

export function AircraftForm({ record, onClose }: P<Aircraft>) {
  const save = useSave();
  const fields: FieldDef[] = [
    { name: 'registration', label: 'Registration', half: true, hint: 'For example, G-DM06' }, { name: 'type', label: 'Aircraft type', type: 'select', options: list(S.AIRCRAFT_TYPES), half: true, onPick: (v) => (v === 'Merrow T70' ? { dailyFh: 5.4, dailyFc: 7.1, base: 'Calder Bay' } : v ? { dailyFh: 8, dailyFc: 4.1, base: 'Eastmoor' } : undefined) },
    { name: 'serial', label: 'Serial number', half: true }, { name: 'base', label: 'Base', type: 'select', options: list(S.STATIONS), half: true },
    { name: 'fh', label: 'Flight hours (FH)', type: 'number', half: true }, { name: 'fc', label: 'Flight cycles (FC)', type: 'number', half: true },
    { name: 'dailyFh', label: 'Average hours per day', type: 'number', half: true, hint: 'Used to project due dates' }, { name: 'dailyFc', label: 'Average cycles per day', type: 'number', half: true },
    { name: 'active', label: 'In service', type: 'checkbox' },
  ];
  return <FormDrawer title={record ? `Edit ${record.registration}` : 'Add aircraft'} onClose={onClose} schema={S.aircraftSchema} submit={record ? 'Save changes' : 'Add aircraft'} fields={fields}
    defaults={record ?? { registration: '', type: '', serial: '', base: '', fh: '', fc: '', dailyFh: '', dailyFc: '', active: true }}
    onSubmit={(v) => save(() => (record ? api('PATCH', `/aircraft/${record.id}`, { ...v, version: record.version }) : post('/aircraft', v)), record ? 'Aircraft saved' : `${v.registration} added`)} />;
}

export function PersonForm({ record, onClose }: P<Person>) {
  const save = useSave();
  const works = (v: any) => v.role === 'technician' || v.role === 'certifying_engineer';
  const fields: FieldDef[] = [
    { name: 'name', label: 'Name' }, { name: 'role', label: 'Role', type: 'select', options: opts(S.ROLES), half: true }, { name: 'shift', label: 'Shift', type: 'select', options: opts(S.SHIFTS), half: true, onPick: () => ({ availableHours: 37.5 }) },
    { name: 'skills', label: 'Skills', type: 'chips', options: list(S.SKILLS), when: works, hint: 'People can only be assigned tasks that match a skill' },
    { name: 'authNo', label: 'Authorisation number', half: true, when: works, optional: true }, { name: 'authExpiry', label: 'Authorisation expiry', type: 'date', half: true, when: works, optional: true },
    { name: 'availableHours', label: 'Available hours this week', type: 'number', half: true }, { name: 'active', label: 'Active account', type: 'checkbox' },
  ];
  return <FormDrawer title={record ? `Edit ${record.name}` : 'Add person'} onClose={onClose} schema={S.personSchema} submit={record ? 'Save changes' : 'Add person'} fields={fields}
    defaults={record ?? { name: '', role: '', shift: '', skills: [], authNo: '', authExpiry: '', availableHours: '', active: true }}
    onSubmit={(v) => save(() => (record ? api('PATCH', `/users/${record.id}`, { ...v, version: record.version }) : post('/users', v)), record ? 'Person saved' : `${v.name} added`)} />;
}

export function DueForm({ record, onClose }: P<DueItem>) {
  const save = useSave(), planes = useAircraft(), docs = useDocs();
  const fields: FieldDef[] = [
    { name: 'aircraftId', label: 'Aircraft', type: 'select', options: planeOpts(planes, record?.aircraftId), half: true }, { name: 'ref', label: 'Task reference', half: true },
    { name: 'title', label: 'Title' }, { name: 'source', label: 'Source', type: 'select', options: opts(S.SOURCES), half: true }, { name: 'skill', label: 'Skill', type: 'select', options: list(S.SKILLS), half: true },
    { name: 'documentId', label: 'Procedure document', type: 'select', optional: true, half: true, options: docs.map((d) => ({ value: d.id, label: `${d.number} ${d.title}` })), onPick: () => ({ section: '' }) },
    { name: 'section', label: 'Section', type: 'custom', optional: true, half: true, render: (p, v) => <select id={p.id} aria-label="Section" className="input" aria-invalid={p.invalid} disabled={!v.documentId} value={p.value ?? ''} onChange={(e) => p.onChange(e.target.value)}><option value="">Choose…</option>{docs.find((d) => d.id === v.documentId)?.sections.map((s) => <option key={s.number} value={s.number}>{s.number} {s.heading}</option>)}</select>, onPick: (x) => (x ? { ata: String(x).slice(0, 2) } : undefined) },
    { name: 'ata', label: 'ATA chapter', half: true }, { name: 'estHours', label: 'Estimated hours', type: 'number', half: true },
    { name: 'intervalFh', label: 'Every … flight hours', type: 'number', half: true, optional: true }, { name: 'lastFh', label: 'Last done at (FH)', type: 'number', half: true, optional: true },
    { name: 'intervalFc', label: 'Every … flight cycles', type: 'number', half: true, optional: true }, { name: 'lastFc', label: 'Last done at (FC)', type: 'number', half: true, optional: true },
    { name: 'intervalDays', label: 'Every … days', type: 'number', half: true, optional: true, hint: 'The first limit reached decides the due date' }, { name: 'lastDate', label: 'Last done on', type: 'date', half: true, optional: true },
  ];
  return <FormDrawer title={record ? `Edit ${record.ref}` : 'Add due item'} description="Enter one or more limits: hours, cycles or days." onClose={onClose} schema={S.dueItemSchema} submit={record ? 'Save changes' : 'Add due item'} fields={fields}
    defaults={record ?? { aircraftId: '', ref: '', title: '', source: '', skill: '', documentId: '', section: '', ata: '', estHours: '', intervalFh: '', lastFh: '', intervalFc: '', lastFc: '', intervalDays: '', lastDate: '' }}
    onSubmit={(v) => save(() => (record ? api('PATCH', `/due-items/${record.id}`, { ...v, version: record.version }) : post('/due-items', v)), record ? 'Due item saved' : 'Due item added')} />;
}

export function PackForm({ record, dueItems, onClose }: P<PackDetail> & { dueItems?: DueItem[] }) {
  const save = useSave(), planes = useAircraft(), nav = useNavigate();
  const first = dueItems?.[0], plane = planes.find((a) => a.id === first?.aircraftId);
  const fields: FieldDef[] = [
    { name: 'aircraftId', label: 'Aircraft', type: 'select', options: planeOpts(planes, record?.aircraftId), half: true, onPick: (id) => ({ station: planes.find((a) => a.id === id)?.base ?? '' }) }, { name: 'station', label: 'Station', type: 'select', options: list(S.STATIONS), half: true },
    { name: 'title', label: 'Title' }, { name: 'plannedStart', label: 'Planned start', type: 'date', half: true }, { name: 'plannedEnd', label: 'Planned end', type: 'date', half: true }, { name: 'notes', label: 'Planning notes', type: 'textarea', optional: true },
  ];
  if (dueItems && !plane) return null;
  return <FormDrawer title={record ? `Edit ${record.number}` : 'Create work pack'} description={dueItems ? `${dueItems.length} due item${dueItems.length > 1 ? 's' : ''} for ${first!.registration} will become tasks.` : 'Next, you will add tasks and complete their details.'} onClose={onClose} schema={S.packSchema} submit={record ? 'Save changes' : 'Create work pack'} fields={fields}
    defaults={record ?? { aircraftId: first?.aircraftId ?? '', station: plane?.base ?? '', title: first ? (dueItems!.length > 1 ? `Scheduled maintenance, ${first.registration}` : first.title) : '', plannedStart: '', plannedEnd: '', notes: '', dueItemIds: dueItems?.map((d) => d.id) ?? [] }}
    onSubmit={async (v) => { const r = await save(() => (record ? api('PATCH', `/work-packs/${record.id}`, { ...v, version: record.version }) : post('/work-packs', v)), (r) => (record ? 'Work pack saved' : `${r.number} created. ${dueItems ? 'Complete the missing details to release it.' : 'Add its first task.'}`)); if (!record) nav(`/packs/${r.id}`); }} />;
}

type RefV = { documentId: string; section: string };
type Suggestion = RefV & { label: string };
/** The approved section whose heading best matches the task title. The planner decides whether to use it. */
function suggest(title: string, aircraftType: string, docs: DocumentSummary[]): Suggestion | undefined {
  const words = title.toLowerCase().split(/\W+/).filter((w) => w.length > 2);
  const fits = docs.filter((d) => !/T70|M180/.test(d.number) || d.number.includes(aircraftType === 'Merrow T70' ? 'T70' : 'M180'));
  const best = fits.flatMap((d) => d.sections.map((s) => ({ d, s, hits: words.filter((w) => s.heading.toLowerCase().includes(w)).length }))).sort((a, b) => b.hits - a.hits)[0];
  return best && best.hits >= 2 ? { documentId: best.d.id, section: best.s.number, label: `${best.d.number}, ${best.s.number} ${best.s.heading}` } : undefined;
}
function RefPicker({ value, onChange, docs, suggestion }: { value: RefV[]; onChange: (v: RefV[]) => void; docs: DocumentSummary[]; suggestion?: Suggestion }) {
  const rows = value.length ? value : [{ documentId: '', section: '' }];
  const set = (i: number, v: Partial<RefV>) => onChange(rows.map((r, n) => (n === i ? { ...r, ...v } : r)));
  return (
    <div className="space-y-1.5">
      {suggestion && !value.some((r) => r.section) && <button type="button" className="flex w-full items-center gap-3 rounded-md border border-primary/30 bg-primary-tint px-3.5 py-2.5 text-left text-sm transition-colors duration-150 hover:border-primary" onClick={() => onChange([{ documentId: suggestion.documentId, section: suggestion.section }])}><span className="min-w-0 flex-1"><span className="block text-xs text-muted">Suggested from the task title</span>{suggestion.label}</span><span className="font-medium text-primary">Use this</span></button>}
      {rows.map((r, i) => (
        <div key={i} className="flex gap-1.5 phone:flex-wrap">
          <select aria-label="Document" className="input phone:w-auto phone:flex-1" value={r.documentId} onChange={(e) => set(i, { documentId: e.target.value, section: '' })}><option value="">Choose a document…</option>{docs.map((d) => <option key={d.id} value={d.id}>{d.number}</option>)}</select>
          <select aria-label="Section" className="input phone:order-3" disabled={!r.documentId} value={r.section} onChange={(e) => set(i, { section: e.target.value })}><option value="">Section…</option>{docs.find((d) => d.id === r.documentId)?.sections.map((s) => <option key={s.number} value={s.number}>{s.number} {s.heading}</option>)}</select>
          {value.length > 0 && <button type="button" className="btn btn-icon" aria-label="Remove reference" onClick={() => onChange(rows.filter((_, n) => n !== i))}><X size={14} aria-hidden /></button>}
        </div>
      ))}
      {value.length > 0 && <button type="button" className="btn btn-quiet -ml-2" onClick={() => onChange([...value, { documentId: '', section: '' }])}><Plus size={14} aria-hidden />Add another reference</button>}
    </div>
  );
}
function FormsPicker({ value, onChange }: { value: string[] | null; onChange: (v: string[] | null) => void }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      <Chips options={[...S.FORMS]} value={value ?? []} onChange={(v) => onChange(v.length ? v : null)} />
      <button type="button" aria-pressed={value?.length === 0} onClick={() => onChange(value?.length === 0 ? null : [])} className={`h-9 rounded-md border px-3.5 text-sm pointer-coarse:h-11 phone:h-11 ${value?.length === 0 ? 'border-primary bg-primary text-on-primary' : 'border-control bg-surface hover:bg-bg'}`}>No form needed</button>
    </div>
  );
}
/** Used inline in the pack builder and in a panel for a manual task. */
export function TaskForm({ task, packId, aircraftType, focus, onDone, onCancel }: { task?: Task; packId: string; aircraftType: string; focus?: string; onDone: (id: string) => void; onCancel?: () => void }) {
  const save = useSave(), docs = useDocs();
  const fields: FieldDef[] = [
    { name: 'title', label: 'Title' }, { name: 'references', label: 'Procedure references', type: 'custom', hint: 'Only current, approved documents are listed', render: (p, v) => <RefPicker value={p.value} onChange={p.onChange} docs={docs} suggestion={suggest(String(v.title ?? ''), aircraftType, docs)} />, onPick: (v: RefV[]) => (v[0]?.section ? { ata: v[0].section.slice(0, 2) } : undefined) },
    { name: 'skill', label: 'Required skill', type: 'select', options: list(S.SKILLS), half: true }, { name: 'estHours', label: 'Estimated hours', type: 'number', half: true },
    { name: 'requiredForms', label: 'Required forms', type: 'custom', hint: 'Choose the forms, or “No form needed”', render: (p) => <FormsPicker value={p.value} onChange={p.onChange} /> },
    { name: 'signoffType', label: 'Sign-off', type: 'select', options: opts(S.SIGNOFF_TYPES), half: true }, { name: 'ata', label: 'ATA chapter', half: true, optional: true }, { name: 'zone', label: 'Zone', optional: true },
    { name: 'steps', label: 'Steps, one per line', type: 'lines', rows: 5 },
  ];
  const schema = S.taskSchema;
  return <RecordForm key={task?.id ?? 'new'} schema={schema} submit={task ? 'Save task card' : 'Add task'} fields={fields} focus={focus} onCancel={onCancel}
    defaults={task ? { ...task, estHours: task.estHours ?? '', skill: task.skill ?? '', signoffType: task.signoffType ?? '', steps: task.steps.map((s) => s.text), references: task.references.map((r) => ({ documentId: r.documentId, section: r.section })) } : { title: '', references: [], skill: '', estHours: '', requiredForms: null, signoffType: 'single', ata: '', zone: '', steps: [] }}
    onSubmit={async (v) => {
      const body = { ...v, references: v.references.filter((r: RefV) => r.documentId && r.section) };
      const r = await save(() => (task ? api('PATCH', `/tasks/${task.id}`, { ...body, version: task.version }) : post(`/work-packs/${packId}/tasks`, body)), task ? 'Task card saved' : 'Task added');
      onDone(task?.id ?? r.id);
    }} />;
}

export function TemplateForm({ record, onClose }: P<Partial<Template>>) {
  const save = useSave();
  return <FormDrawer title={record?.id ? 'Edit template' : 'Add template'} description="Templates speed up building similar packs." onClose={onClose} schema={S.templateSchema} submit={record?.id ? 'Save changes' : 'Add template'}
    defaults={{ title: '', ata: '', zone: '', skill: '', steps: [], estHours: '', requiredForms: [], signoffType: 'single', ...record }}
    fields={[{ name: 'title', label: 'Title' }, { name: 'skill', label: 'Skill', type: 'select', options: list(S.SKILLS), half: true }, { name: 'estHours', label: 'Estimated hours', type: 'number', half: true }, { name: 'ata', label: 'ATA chapter', half: true, optional: true }, { name: 'zone', label: 'Zone', half: true, optional: true }, { name: 'signoffType', label: 'Sign-off', type: 'select', options: opts(S.SIGNOFF_TYPES) }, { name: 'requiredForms', label: 'Required forms', type: 'chips', options: list(S.FORMS), optional: true }, { name: 'steps', label: 'Steps, one per line', type: 'lines' }]}
    onSubmit={(v) => save(() => (record?.id ? api('PATCH', `/task-templates/${record.id}`, v) : post('/task-templates', v)), 'Template saved')} />;
}

type Sec = { number: string; heading: string; text: string };
function SectionsEditor({ value, onChange, base }: { value: Sec[]; onChange: (v: Sec[]) => void; base?: Sec[] }) {
  const set = (i: number, v: Partial<Sec>) => onChange(value.map((s, n) => (n === i ? { ...s, ...v } : s)));
  const old = new Map(base?.map((s) => [s.number, s]));
  return (
    <div className="space-y-2.5">
      {value.map((s, i) => {
        const o = old.get(s.number), changed = !!base && (!o || o.text !== s.text || o.heading !== s.heading);
        return (
          <div key={i} className={`rounded-md border p-2 ${changed ? 'border-amber' : 'border-line'}`}>
            <div className="mb-1.5 flex items-center gap-1.5"><input aria-label="Section number" className="input ref max-w-28 text-sm" placeholder="Number" value={s.number} onChange={(e) => set(i, { number: e.target.value })} /><input aria-label="Section heading" className="input text-sm" placeholder="Heading" value={s.heading} onChange={(e) => set(i, { heading: e.target.value })} />{value.length > 1 && <button type="button" className="btn btn-icon" aria-label={`Remove section ${s.number}`} onClick={() => onChange(value.filter((_, n) => n !== i))}><X size={14} aria-hidden /></button>}</div>
            <textarea aria-label={`Text of section ${s.number}`} rows={changed || !base ? 4 : 2} className="input text-sm" value={s.text} onChange={(e) => set(i, { text: e.target.value })} />
            {changed && <p className="mt-1 text-xs text-amber">Changed from the current revision</p>}
          </div>
        );
      })}
      <button type="button" className="btn btn-quiet -ml-2" onClick={() => onChange([...value, { number: '', heading: '', text: '' }])}><Plus size={14} aria-hidden />Add section</button>
    </div>
  );
}
const revisionFields = (base?: Sec[]): FieldDef[] => [
  { name: 'revision', label: 'Revision', half: true }, { name: 'effectiveDate', label: 'Effective date', type: 'date', half: true }, { name: 'summary', label: 'What changed', type: 'textarea', rows: 2 },
  { name: 'file', label: 'Document file', type: 'file', optional: true, hint: `PDF, PNG or JPG up to ${MAX_UPLOAD_MB} MB. Kept as an attachment; its content is not read.` },
  { name: 'sections', label: 'Sections', type: 'custom', hint: base ? 'Edit the text that changed. Tasks using those sections will be flagged.' : undefined, render: (p) => <SectionsEditor value={p.value} onChange={p.onChange} base={base} /> },
];
export function DocumentForm({ record, onClose }: P<DocumentSummary>) {
  const save = useSave(), nav = useNavigate();
  const basic: FieldDef[] = [{ name: 'number', label: 'Document number', half: true }, { name: 'type', label: 'Type', type: 'select', options: list(S.DOC_TYPES), half: true, onPick: (v) => ({ authority: v === 'Planning note' || v === 'Customer letter' ? 'planning' : 'approved' }) }, { name: 'title', label: 'Title' }, { name: 'authority', label: 'Authority', type: 'select', options: opts(S.AUTHORITIES), hint: 'Tasks and procedure search only use approved references' }];
  return <FormDrawer title={record ? `Edit ${record.number}` : 'Add document'} onClose={onClose} schema={record ? S.documentSchema : S.newDocumentSchema} submit={record ? 'Save changes' : 'Add document'} fields={record ? basic : [...basic, ...revisionFields()]}
    defaults={record ?? { number: '', type: '', title: '', authority: '', revision: '1', effectiveDate: today(), summary: '', file: null, sections: [{ number: '', heading: '', text: '' }] }}
    onSubmit={async (v, raw) => {
      const r = await save(async () => { const r = await (record ? api('PATCH', `/documents/${record.id}`, { ...v, version: record.version }) : post('/documents', v)); if (!record) await attach('revision', r.revisionId, raw.file); return r; }, record ? 'Document saved' : `${v.number} added`);
      if (!record) nav(`/documents/${r.id}`);
    }} />;
}
export function RevisionForm({ doc, draft, onClose }: { doc: DocumentDetail; draft?: Revision; onClose: () => void }) {
  const save = useSave(), cur = doc.revisions.find((r) => r.status === 'current'), base = cur?.sections.map(({ number, heading, text }) => ({ number, heading, text })) ?? [], next = String(Number(doc.revision) + 1 || `${doc.revision}A`);
  return <FormDrawer title={draft ? `Edit draft revision ${draft.revision}` : `Add revision to ${doc.number}`} description="This saves a draft. You will see which tasks are affected before publishing." onClose={onClose} schema={S.revisionSchema} submit={draft ? 'Save draft' : 'Save and check impact'} fields={revisionFields(base)}
    defaults={draft ? { ...draft, file: null, sections: draft.sections.map(({ number, heading, text }) => ({ number, heading, text })) } : { revision: next, effectiveDate: today(), summary: '', file: null, sections: base }}
    onSubmit={(v, raw) => save(async () => { const r = await (draft ? api('PATCH', `/revisions/${draft.id}`, v) : post(`/documents/${doc.id}/revisions`, v)); await attach('revision', r.id, raw.file); return r; }, 'Draft saved. Check the affected tasks, then publish.')} />;
}

export function DefectForm({ record, task, onClose }: P<Defect> & { task?: Task }) {
  const save = useSave(), planes = useAircraft(), tasks = useList<Task>('/tasks').data?.rows ?? [];
  return <FormDrawer title={record ? `Edit ${record.number}` : 'Raise defect'} description={task ? `Found during: ${task.title}` : undefined} onClose={onClose} schema={S.defectSchema} submit={record ? 'Save changes' : 'Raise defect'}
    defaults={record ? { ...record, taskId: record.taskId ?? '', file: null } : { title: '', aircraftId: task?.aircraftId ?? '', taskId: task?.id ?? '', ata: task?.ata ?? '', severity: '', description: '', file: null }}
    fields={[
      { name: 'title', label: 'Title' }, { name: 'aircraftId', label: 'Aircraft', type: 'select', options: planeOpts(planes, record?.aircraftId), half: true, onPick: () => ({ taskId: '' }) }, { name: 'severity', label: 'Severity', type: 'select', options: opts(S.SEVERITIES), half: true },
      { name: 'taskId', label: 'Related task', type: 'custom', optional: true, hint: 'A related task links the defect to its work pack', render: (p, v) => <select id={p.id} aria-label="Related task" className="input" aria-invalid={p.invalid} value={p.value ?? ''} onChange={(e) => p.onChange(e.target.value)}><option value="">None</option>{record?.taskId && record.aircraftId === v.aircraftId && !tasks.some((k) => k.id === record.taskId) && <option value={record.taskId}>{record.packNumber}: {record.taskTitle}</option>}{[...(task && !tasks.some((k) => k.id === task.id) ? [task] : []), ...tasks].filter((k) => k.aircraftId === v.aircraftId).map((k) => <option key={k.id} value={k.id}>{k.packNumber}: {k.title}</option>)}</select>, onPick: (id) => { const k = tasks.find((x) => x.id === id); return k ? { ata: k.ata } : undefined; } },
      { name: 'ata', label: 'ATA chapter', half: true }, { name: 'description', label: 'Description', type: 'textarea' }, { name: 'file', label: 'Photo or document', type: 'file', photo: true, optional: true },
    ]}
    onSubmit={(v, raw) => save(async () => { const r = await (record ? api('PATCH', `/defects/${record.id}`, { ...v, version: record.version }) : post('/defects', v)); await attach('defect', record?.id ?? r.id, raw.file); return r; }, (r: any) => (record ? 'Defect saved' : `${r.number} raised`), (r: any) => (record ? undefined : { label: 'Open defect', href: `/review?tab=defects&defect=${r.id}` }))} />;
}
export function TextAction({ title, description, label, name, schema, submit, done, path, onClose, extra = [], link }: { title: string; description?: string; label: string; name: string; schema: any; submit: string; done: string; path: string; onClose: () => void; extra?: FieldDef[]; link?: { label: string; href: string } }) {
  const save = useSave();
  return <FormDrawer title={title} description={description} onClose={onClose} schema={schema} submit={submit} defaults={{ [name]: '', ...Object.fromEntries(extra.map((e) => [e.name, ''])) }} fields={[{ name, label, type: 'textarea' }, ...extra]} onSubmit={(v) => save(() => post(path, v), done, () => link)} />;
}

export function HandoverForm({ record, onClose }: P<Handover>) {
  const save = useSave(), { user } = useMe(), people = usePeople().filter((p) => p.active && p.id !== user?.id && S.can(p.role, 'handover.write'));
  const area = (name: string, label: string, optional = false): FieldDef => ({ name, label, type: 'textarea', rows: 3, optional });
  return <FormDrawer title={record ? 'Edit shift handover' : 'Write shift handover'} description="Saved as a draft until you issue it." onClose={onClose} schema={S.handoverSchema} submit={record ? 'Save draft' : 'Save draft'}
    defaults={record ?? { date: today(), shift: user?.shift ?? '', recipientId: '', completed: '', openWork: '', blockers: '', defects: '', cautions: '' }}
    fields={[{ name: 'date', label: 'Date', type: 'date', half: true }, { name: 'shift', label: 'Shift ending', type: 'select', options: opts(S.SHIFTS), half: true }, { name: 'recipientId', label: 'Handing over to', type: 'select', options: people.map((p) => ({ value: p.id, label: `${p.name}, ${S.ROLES[p.role].toLowerCase()}, ${p.shift} shift` })) }, area('completed', 'Completed work'), area('openWork', 'Open work'), area('blockers', 'Blockers', true), area('defects', 'Defects', true), area('cautions', 'Cautions', true)]}
    onSubmit={(v) => save(() => (record ? api('PATCH', `/handovers/${record.id}`, { ...v, version: record.version }) : post('/handovers', v)), 'Draft saved. Issue it when it is ready.', (r: any) => (record ? undefined : { label: 'Open draft', href: `/review?tab=handovers&handover=${r.id}` }))} />;
}

export function ReturnForm({ pack, onClose }: { pack: PackDetail; onClose: () => void }) {
  const save = useSave(), tasks = pack.tasks.filter((k) => k.status === 'signed');
  return <FormDrawer title={`Return ${pack.number}`} description="Each finding reopens its task. Existing signatures are kept as superseded." onClose={onClose} schema={S.returnSchema} submit="Return pack" defaults={{ findings: [{ taskId: '', text: '' }] }}
    fields={[{ name: 'findings', label: 'Findings', type: 'custom', render: ({ value, onChange }) => { const rows = value as { taskId: string; text: string }[], set = (i: number, v: object) => onChange(rows.map((r, n) => (n === i ? { ...r, ...v } : r))); return (
      <div className="space-y-2.5">{rows.map((r, i) => <div key={i} className="space-y-1.5 rounded-md border border-line p-2"><div className="flex gap-1.5"><select aria-label="Task" className="input" value={r.taskId} onChange={(e) => set(i, { taskId: e.target.value })}><option value="">Choose a task…</option>{tasks.map((k) => <option key={k.id} value={k.id}>{k.seq}. {k.title}</option>)}</select>{rows.length > 1 && <button type="button" className="btn btn-icon" aria-label="Remove finding" onClick={() => onChange(rows.filter((_, n) => n !== i))}><X size={14} aria-hidden /></button>}</div><textarea aria-label="What needs to be corrected" placeholder="What needs to be corrected?" rows={2} className="input" value={r.text} onChange={(e) => set(i, { text: e.target.value })} /></div>)}
        <button type="button" className="btn btn-quiet -ml-2" onClick={() => onChange([...rows, { taskId: '', text: '' }])}><Plus size={14} aria-hidden />Add finding</button></div>); } }]}
    onSubmit={(v) => save(() => post(`/work-packs/${pack.id}/return`, v), `${pack.number} returned. The tasks are open again.`)} />;
}
export { useSave, ApiError };
