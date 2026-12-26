import { zodResolver } from '@hookform/resolvers/zod';
import { useEffect, useId, useRef, type ReactNode } from 'react';
import { Controller, useForm } from 'react-hook-form';
import type { z } from 'zod';
import { ApiError, toast } from '../lib/api.ts';
import { TakePhoto } from './mobile.tsx';
import { Drawer } from './ui.tsx';

type Values = Record<string, any>;
export interface FieldProps { id: string; value: any; onChange: (v: any) => void; invalid: boolean; describedBy?: string }
export interface FieldDef {
  name: string; label: string; type?: 'text' | 'password' | 'number' | 'date' | 'select' | 'textarea' | 'chips' | 'lines' | 'file' | 'checkbox' | 'custom';
  options?: { value: string; label: string }[]; hint?: ReactNode; half?: boolean; optional?: boolean; /** Offers the camera on a phone. */ photo?: boolean; rows?: number; when?: (v: Values) => boolean;
  /** Related defaults: other fields to fill when this one changes. Typed values are kept. */
  onPick?: (value: any, v: Values) => Values | undefined; render?: (p: FieldProps, v: Values) => ReactNode;
}
export interface FormProps {
  schema: z.ZodType<any, any>; defaults: Values; fields: FieldDef[]; submit: string; onSubmit: (v: any, raw: Values) => Promise<unknown>; onDone?: () => void;
  onCancel?: () => void; focus?: string; note?: ReactNode;
}

export function RecordForm({ schema, defaults, fields, submit, onSubmit, onDone, onCancel, focus, note }: FormProps) {
  const uid = useId(), typed = useRef(new Set<string>());
  const { control, handleSubmit, setValue, getValues, setError, watch, clearErrors, setFocus, formState } = useForm<Values>({ resolver: zodResolver(schema as any), defaultValues: defaults });
  const v = watch();
  const wrap = useRef<HTMLFormElement>(null);
  useEffect(() => { if (focus) setTimeout(() => { const el = wrap.current?.querySelector<HTMLElement>(`[data-field="${focus}"]`); el?.scrollIntoView({ block: 'center' }); el?.querySelector<HTMLElement>('input,select,textarea,button')?.focus(); }, 60); }, [focus]);

  const apply = (values: Values) => { for (const [k, x] of Object.entries(values)) setValue(k, x); };
  const save = handleSubmit(async (out) => {
    try { await onSubmit(out, getValues()); onDone?.(); }
    catch (e) {
      if (!(e instanceof ApiError)) throw e;
      const known = Object.entries(e.fields).filter(([k]) => fields.some((f) => f.name === k.split('.')[0]));
      for (const [k, m] of known) setError(k.split('.')[0]!, { message: m });
      if (known[0]) setFocus(known[0][0].split('.')[0]!); else toast(e.message, { bad: true });
    }
  });
  const errorOf = (e: any): string | undefined => (!e ? undefined : typeof e.message === 'string' ? e.message : Object.values(e).map(errorOf).find(Boolean));

  return (
    <form ref={wrap} onSubmit={(e) => { e.stopPropagation(); void save(e); }} noValidate className="flex min-h-0 flex-1 flex-col">
      <div className="scroll grid flex-1 grid-cols-2 content-start gap-x-4 gap-y-5 overscroll-contain px-6 py-5 phone:grid-cols-1 phone:px-4">
        {note && <div className="col-span-full">{note}</div>}
        {fields.filter((f) => !f.when || f.when(v)).map((f) => {
          const id = `${uid}-${f.name}`, err = errorOf(formState.errors[f.name]), help = err || f.hint ? `${id}-help` : undefined;
          const group = f.type === 'chips' || f.type === 'custom';
          return (
            <div key={f.name} data-field={f.name} className={f.half ? 'col-span-1 min-w-0' : 'col-span-full min-w-0'} {...(group && { role: 'group', 'aria-labelledby': `${id}-l` })}>
              <Controller name={f.name} control={control} render={({ field }) => {
                const change = (x: any) => { typed.current.add(f.name); field.onChange(x); clearErrors(f.name); const more = f.onPick?.(x, getValues()); if (more) apply(Object.fromEntries(Object.entries(more).filter(([k]) => !typed.current.has(k)))); };
                const p = { id, 'aria-invalid': !!err, 'aria-describedby': help, name: field.name, ref: field.ref, onBlur: field.onBlur };
                const val = field.value ?? '';
                return (
                  <>
                    {f.type === 'checkbox' ? null : group ? <p id={`${id}-l`} className="label mb-1.5 text-ink">{f.label}{f.optional && <span className="font-normal"> (optional)</span>}</p> : <label htmlFor={id} className="label mb-1.5 block text-ink">{f.label}{f.optional && <span className="font-normal"> (optional)</span>}</label>}
                    {f.type === 'select' ? <select {...p} className="input" value={val} onChange={(e) => change(e.target.value)}><option value="">{f.optional ? 'None' : 'Choose…'}</option>{f.options!.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select>
                      : f.type === 'textarea' ? <textarea {...p} rows={f.rows ?? 3} className="input" value={val} onChange={(e) => change(e.target.value)} />
                      : f.type === 'lines' ? <textarea {...p} rows={f.rows ?? 5} className="input" value={(field.value ?? []).join('\n')} onChange={(e) => change(e.target.value === '' ? [] : e.target.value.split('\n'))} />
                      : f.type === 'chips' ? <Chips options={f.options!.map((o) => o.value)} value={field.value ?? []} onChange={change} />
                      : f.type === 'checkbox' ? <label className="flex items-center gap-2 phone:min-h-11 phone:gap-3"><input {...p} type="checkbox" className="size-4 accent-primary" checked={!!field.value} onChange={(e) => change(e.target.checked)} />{f.label}</label>
                      : f.type === 'file' ? <div className="flex flex-wrap items-center gap-2"><label className="btn cursor-pointer focus-within:outline-2 focus-within:outline-primary">Choose file<input id={id} type="file" accept=".pdf,.png,.jpg,.jpeg" className="sr-only" aria-label={f.label} onChange={(e) => change(e.target.files?.[0] ?? null)} /></label>{f.photo && <TakePhoto onPick={change} />}<span className="min-w-0 truncate text-sm text-muted">{field.value?.name ?? 'No file chosen'}</span></div>
                      : f.type === 'custom' ? f.render!({ id, value: field.value, onChange: change, invalid: !!err, describedBy: help }, v)
                      : <input {...p} type={f.type ?? 'text'} inputMode={f.type === 'number' ? 'decimal' : f.type === 'password' ? 'numeric' : undefined} step={f.type === 'number' ? 'any' : undefined} className="input" value={val} onChange={(e) => change(e.target.value)} autoComplete="off" />}
                    {err ? <p id={help} role="alert" className="mt-1 text-xs text-red">{err}</p> : f.hint ? <p id={help} className="mt-1 text-xs text-muted">{f.hint}</p> : null}
                  </>
                );
              }} />
            </div>
          );
        })}
      </div>
      <div className="foot flex justify-end gap-2 border-t border-line px-6 py-4">
        {onCancel && <button type="button" className="btn" onClick={onCancel}>Cancel</button>}
        <button className="btn btn-primary" disabled={formState.isSubmitting}>{formState.isSubmitting ? 'Saving…' : submit}</button>
      </div>
    </form>
  );
}
export function Chips({ options, value, onChange }: { options: string[]; value: string[]; onChange: (v: string[]) => void }) {
  return <div className="flex flex-wrap gap-1.5">{options.map((o) => { const on = value.includes(o); return <button key={o} type="button" aria-pressed={on} onClick={() => onChange(on ? value.filter((x) => x !== o) : [...value, o])} className={`h-9 rounded-md border px-3.5 pointer-coarse:h-11 phone:h-11 text-sm font-medium ${on ? 'border-primary bg-primary text-on-primary' : 'border-control bg-surface hover:bg-bg'}`}>{o}</button>; })}</div>;
}
export function FormDrawer({ title, description, onClose, ...form }: FormProps & { title: string; description?: string; onClose: () => void }) {
  return <Drawer title={title} description={description} onClose={onClose}><RecordForm {...form} onCancel={onClose} onDone={form.onDone ?? onClose} /></Drawer>;
}
