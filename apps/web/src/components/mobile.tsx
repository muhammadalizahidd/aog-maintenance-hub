import { ArrowLeft, ArrowUpDown, Camera, Plus, SlidersHorizontal, Smartphone, X } from 'lucide-react';
import { Dialog } from 'radix-ui';
import { createContext, useContext, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Link, useLocation } from 'react-router';
import { useUrl } from '../lib/api.ts';
import { phonePlace } from '../lib/framed.ts';

/** Phones, upright or on their side. The `phone:` variant in styles.css uses the same rule. */
const query = matchMedia('(max-width: 767px), (max-height: 500px) and (pointer: coarse)');
const watch = (f: () => void) => { query.addEventListener('change', f); return () => query.removeEventListener('change', f); };
export const usePhone = () => useSyncExternalStore(watch, () => query.matches);

/** Opens /mobile at the screen now showing. Phones already have that layout, so they never see this. */
export function MobileLink({ className }: { className: string }) {
  const { pathname, search } = useLocation();
  return <Link to="/mobile" className={`${className} phone:hidden!`} onClick={() => phonePlace.set(pathname + search)}><Smartphone size={16} aria-hidden />Mobile view</Link>;
}

/** On a phone, each screen puts its title in the bar at the top of the window. */
export const TopBarSlot = createContext<HTMLElement | null>(null);
export function TopTitle({ title, back, children }: { title: ReactNode; back?: { to: string; label: string }; children?: ReactNode }) {
  const slot = useContext(TopBarSlot);
  return slot && createPortal(
    <>{back && <Link to={back.to} aria-label={back.label} className="-ml-1.5 grid size-11 shrink-0 place-items-center rounded-md active:bg-white/10"><ArrowLeft size={20} aria-hidden /></Link>}
      <h1 className="truncate text-[21px] leading-7">{title}</h1>{children}</>, slot);
}
/** The one thing people add on this screen, within reach of a thumb. */
export function Fab({ label, onClick }: { label: string; onClick: () => void }) {
  // Once the list is moving, only the plus stays, so it hides less of what is being read.
  const low = useSyncExternalStore((f) => { addEventListener('scroll', f, { passive: true }); return () => removeEventListener('scroll', f); }, () => scrollY > 60);
  return <button className="btn btn-primary above-bar fixed right-4 z-20 h-13! gap-0! rounded-full! px-4! shadow-float!" onClick={onClick}><Plus size={20} aria-hidden /><span className={`overflow-hidden transition-[max-width,opacity,padding] duration-200 ease-out ${low ? 'max-w-0 opacity-0' : 'max-w-48 pr-1 pl-2'}`}>{label}</span></button>;
}

/** A panel that rises from the bottom edge. Drag it down, press outside or use Close to dismiss it. */
export function Sheet({ title, onClose, children, footer }: { title: string; onClose: () => void; children: ReactNode; footer?: ReactNode }) {
  const [y, setY] = useState(0), from = useRef<number | null>(null);
  return (
    <Dialog.Root open onOpenChange={(o) => !o && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fade-in fixed inset-0 z-40 bg-frame/45" />
        <Dialog.Content aria-describedby={undefined} className="rise-in fixed inset-x-0 bottom-0 z-50 flex max-h-[88dvh] flex-col rounded-t-xl bg-surface shadow-float outline-none" style={{ translate: `0 ${y}px`, transition: from.current === null ? 'translate 0.2s var(--ease-out)' : 'none' }}>
          <div className="touch-none px-5 pt-2" onPointerDown={(e) => { if ((e.target as HTMLElement).closest('button')) return; from.current = e.clientY; e.currentTarget.setPointerCapture(e.pointerId); }} onPointerMove={(e) => from.current !== null && setY(Math.max(0, e.clientY - from.current))} onPointerUp={() => { const far = y > 90; from.current = null; if (far) onClose(); else setY(0); }} onPointerCancel={() => { from.current = null; setY(0); }}>
            <span aria-hidden className="mx-auto block h-1 w-10 rounded-full bg-control/50" />
            <div className="flex items-center justify-between py-1.5"><Dialog.Title className="serif text-md">{title}</Dialog.Title><Dialog.Close className="btn btn-icon -mr-2.5" aria-label="Close"><X size={18} aria-hidden /></Dialog.Close></div>
          </div>
          <div className="scroll flex-1 overscroll-contain px-5 pt-1 pb-5">{children}</div>
          {footer && <div className="safe-bottom flex gap-2 border-t border-line px-5 pt-3 *:flex-1">{footer}</div>}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
/** Opens the camera on a phone or tablet. Computers have no use for it, so they do not see it. */
export function TakePhoto({ onPick, label = 'Take photo', name, disabled }: { onPick: (f: File) => void; label?: string; name?: string; disabled?: boolean }) {
  if (!matchMedia('(pointer: coarse)').matches) return null;
  return <label className="btn cursor-pointer focus-within:outline-2 focus-within:outline-primary"><Camera size={16} aria-hidden />{label}<input type="file" className="sr-only" aria-label={name ?? label} accept="image/jpeg,image/png" capture="environment" disabled={disabled} onChange={(e) => { const f = e.target.files?.[0]; if (f) onPick(f); e.target.value = ''; }} /></label>;
}
/** True inside the filter sheet, where each filter shows its label and fills the width. */
export const InSheet = createContext(false);

/** Search, filters and order for a list. A row of controls on a computer; a search box and one button on a phone. */
export function Toolbar({ search, keys, children, sorts, count, extra }: { search: ReactNode; keys: string[]; children?: ReactNode; sorts?: { key: string; label: string; sort?: boolean }[]; count?: string; extra?: ReactNode }) {
  const url = useUrl(), phone = usePhone(), [open, setOpen] = useState(false), clear = () => url.set({ ...Object.fromEntries(keys.map((k) => [k, null])), page: null });
  const used = keys.filter((k) => url.get(k)), n = used.filter((k) => k !== 'q').length, by = sorts?.filter((s) => s.sort !== false && s.label) ?? [];
  if (!phone) return <div className="flex flex-wrap items-center gap-2">{search}{children}{used.length > 0 && <button className="btn btn-quiet" onClick={clear}>Clear filters</button>}{count !== undefined && <span className="ml-auto text-sm text-muted tabular-nums">{count}</span>}{extra}</div>;
  return (
    <div>
      <div className="flex items-center gap-2"><div className="min-w-0 flex-1">{search}</div>{(children || by.length > 0) && <button className={`btn ${n ? 'border-primary bg-primary-tint text-primary-dark' : ''}`} onClick={() => setOpen(true)}><SlidersHorizontal size={16} aria-hidden />Filters{n > 0 && <span className="grid size-5 place-items-center rounded-full bg-primary text-xs text-on-primary tabular-nums">{n}</span>}</button>}</div>
      {(count || used.length > 0 || extra) && <div className="mt-1.5 flex min-h-6 items-center justify-between gap-3 text-sm text-muted"><span className="tabular-nums">{count}</span>{used.length > 0 && <button className="-my-2 py-2 font-medium text-primary underline underline-offset-3" onClick={clear}>Clear filters</button>}{extra}</div>}
      {open && <Sheet title="Filters" onClose={() => setOpen(false)} footer={<><button className="btn" disabled={!used.length} onClick={clear}>Clear all</button><button className="btn btn-primary" onClick={() => setOpen(false)}>{count ? `Show ${count}` : 'Show results'}</button></>}>
        <InSheet value={true}><div className="grid gap-4">{children}
          {by.length > 0 && <div><label htmlFor="order" className="label mb-1.5 block text-ink">Order by</label><div className="flex gap-2"><select id="order" className="input" value={url.get('sort')} onChange={(e) => url.set({ sort: e.target.value, dir: e.target.value ? url.get('dir') || 'asc' : null })}><option value="">Usual order</option>{by.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}</select>
            <button type="button" className="btn" disabled={!url.get('sort')} aria-label="Reverse the order" aria-pressed={url.get('dir') === 'desc'} onClick={() => url.set({ dir: url.get('dir') === 'desc' ? 'asc' : 'desc' })}><ArrowUpDown size={16} aria-hidden /></button></div></div>}
        </div></InSheet></Sheet>}
    </div>
  );
}
