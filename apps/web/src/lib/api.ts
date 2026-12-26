import { keepPreviousData, QueryClient, useQuery } from '@tanstack/react-query';
import { useState, useSyncExternalStore } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { can, type Page, type Permission, type User } from '@mp/shared';

export class ApiError extends Error {
  constructor(public status: number, public code: string, message: string, public fields: Record<string, string> = {}) { super(message); }
}
export async function api<T = any>(method: string, path: string, body?: unknown): Promise<T> {
  let r: Response;
  const form = body instanceof FormData;
  try {
    r = await fetch(`/api/v1${path}`, { method, ...(body !== undefined && { body: form ? body : JSON.stringify(body) }), headers: body !== undefined && !form ? { 'Content-Type': 'application/json' } : {} });
  } catch { throw new ApiError(0, 'offline', 'The server cannot be reached. Check that it is running, then try again.'); }
  const data = await r.json().catch(() => null);
  if (!r.ok) {
    if (r.status === 401 && path !== '/me') queryClient.invalidateQueries({ queryKey: ['/me'] });
    throw new ApiError(r.status, data?.code ?? 'server', data?.message ?? 'The server did not respond as expected. Try again.', data?.fields);
  }
  return data as T;
}
export const get = <T,>(p: string) => api<T>('GET', p);
export const post = <T = any,>(p: string, b: unknown = {}) => api<T>('POST', p, b);
/** Netlify accepts smaller files than a server of our own, so its build sets this. */
export const MAX_UPLOAD_MB = Number(import.meta.env.VITE_MAX_UPLOAD_MB || 10);
/** Phone cameras make large files. A photo over 1.5 MB is resized before it is sent; anything that cannot be read is sent as it is. */
async function shrink(file: File) {
  if (file.size < 1.5e6 || !/^image\/(jpeg|png)$/.test(file.type)) return file;
  try {
    const pic = await createImageBitmap(file), k = Math.min(1, 2400 / Math.max(pic.width, pic.height)), c = document.createElement('canvas');
    c.width = Math.round(pic.width * k); c.height = Math.round(pic.height * k);
    const g = c.getContext('2d')!; g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(pic, 0, 0, c.width, c.height); pic.close();
    const out = await new Promise<Blob | null>((ok) => c.toBlob(ok, 'image/jpeg', 0.86));
    return out && out.size < file.size ? new File([out], file.name.replace(/\.\w+$/, '') + '.jpg', { type: 'image/jpeg' }) : file;
  } catch { return file; }
}
export async function upload(ownerType: string, ownerId: string, original: File, formType = '') {
  const file = await shrink(original);
  if (file.size > MAX_UPLOAD_MB * 1024 * 1024) throw new ApiError(413, 'too_large', `Use a file of ${MAX_UPLOAD_MB} MB or less.`);
  const f = new FormData();
  f.append('ownerType', ownerType); f.append('ownerId', ownerId); f.append('formType', formType); f.append('file', file);
  return api('POST', '/attachments', f);
}
export const queryClient = new QueryClient({ defaultOptions: { queries: { staleTime: 5_000, retry: (n, e) => n < 1 && !(e instanceof ApiError && e.status >= 400 && e.status < 500) } } });

export type Params = Record<string, string | undefined | null>;
const qs = (p: Params) => { const s = new URLSearchParams(Object.entries(p).filter((e): e is [string, string] => !!e[1])).toString(); return s ? `?${s}` : ''; };
export const useGet = <T,>(path: string | null) => useQuery({ queryKey: [path], queryFn: () => get<T>(path!), enabled: !!path });
export const useList = <T,>(path: string, params: Params = {}, enabled = true) => useQuery({ queryKey: [path, params], queryFn: () => get<Page<T>>(`${path}${qs(params)}`), placeholderData: keepPreviousData, enabled });

export function useMe() {
  const q = useQuery({ queryKey: ['/me'], queryFn: () => get<{ user: User }>('/me'), staleTime: 60_000, retry: false });
  const user = q.data?.user;
  return { user, loading: q.isPending, error: q.error, can: (p: Permission) => can(user?.role, p) };
}
export const LANDING = '/dashboard';
export function useSwitchUser() {
  const nav = useNavigate();
  /** Resolves to true once the person is signed in. */
  return async (id: string, href?: string) => {
    try {
      const u = await post<User>('/session', { userId: id });
      queryClient.setQueryData(['/me'], undefined);
      await queryClient.resetQueries({ queryKey: ['/me'] });
      nav(href ?? LANDING);
      queryClient.invalidateQueries();
      toast(`Signed in as ${u.name}`);
      return true;
    } catch (e) { toast((e as Error).message, { bad: true }); return false; }
  };
}

// Toasts
interface Toast { id: number; text: string; bad?: boolean; link?: { label: string; href: string } }
let toasts: Toast[] = [], seq = 0;
const subs = new Set<() => void>(), emit = () => subs.forEach((f) => f());
export const dismiss = (id: number) => { toasts = toasts.filter((t) => t.id !== id); emit(); };
export function toast(text: string, o: { bad?: boolean; link?: Toast['link'] } = {}) {
  const id = ++seq;
  toasts = [...toasts.filter((t) => t.text !== text).slice(-2), { id, text, ...o }]; emit();
  setTimeout(() => dismiss(id), o.bad || o.link ? 9000 : 4500);
}
export const clearToasts = () => { toasts = []; emit(); };
export const useToasts = () => useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => toasts);

/** Runs a change, refreshes every screen that might show it, and confirms the result. */
export function useAct() {
  const [busy, setBusy] = useState(false);
  async function run<T>(fn: () => Promise<T>, done?: string | ((r: T) => string), link?: (r: T) => Toast['link']): Promise<T | undefined> {
    setBusy(true);
    try {
      const r = await fn();
      // Screens that are not open would otherwise show old data for a moment when opened next.
      queryClient.removeQueries({ type: 'inactive' });
      await queryClient.invalidateQueries();
      if (done) toast(typeof done === 'string' ? done : done(r), { link: link?.(r) });
      return r;
    } catch (e) {
      toast((e as Error).message, { bad: true });
      if (e instanceof ApiError && e.status === 409) queryClient.invalidateQueries();
      return undefined;
    } finally { setBusy(false); }
  }
  return { run, busy };
}

export function useUrl() {
  const [sp, setSp] = useSearchParams();
  const set = (v: Params, replace = true) => setSp((old) => { const n = new URLSearchParams(old); for (const [k, x] of Object.entries(v)) x ? n.set(k, x) : n.delete(k); return n; }, { replace });
  return { get: (k: string) => sp.get(k) ?? '', set };
}
const D = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
const DT = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/London' });
export const fmtDate = (d?: string | null) => (d ? D.format(new Date(`${d.slice(0, 10)}T00:00:00Z`)) : '–');
export const fmtTime = (d?: string | null) => (d ? DT.format(new Date(d)) : '–');
export const plural = (n: number, s: string) => `${n} ${s}${n === 1 ? '' : 's'}`;

export function downloadCsv(name: string, rows: Record<string, unknown>[]) {
  if (!rows[0]) return toast('There is nothing to export with these filters.', { bad: true });
  // A leading apostrophe stops spreadsheets running a cell as a formula.
  const cell = (v: unknown) => { const s = v == null ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v); return `"${(typeof v === 'string' && /^[=+\-@\t]/.test(s) ? `'${s}` : s).replaceAll('"', '""')}"`; };
  const keys = Object.keys(rows[0]);
  const url = URL.createObjectURL(new Blob([`\ufeff${[keys, ...rows.map((r) => keys.map((k) => r[k]))].map((r) => r.map(cell).join(',')).join('\r\n')}`], { type: 'text/csv' }));
  const a = document.createElement('a'); a.href = url; a.download = `${name}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
export function parseCsv(text: string): Record<string, string>[] {
  const rows: string[][] = [[]]; let cur = '', quoted = false;
  const t = text.replace(/^\ufeff/, '');
  for (let i = 0; i < t.length; i++) {
    const c = t[i]!;
    if (quoted) { if (c === '"' && t[i + 1] === '"') { cur += '"'; i++; } else if (c === '"') quoted = false; else cur += c; }
    else if (c === '"') quoted = true;
    else if (c === ',') { rows.at(-1)!.push(cur); cur = ''; }
    else if (c === '\n') { rows.at(-1)!.push(cur.replace(/\r$/, '')); cur = ''; rows.push([]); }
    else cur += c;
  }
  rows.at(-1)!.push(cur);
  const [head, ...body] = rows.filter((r) => r.some((x) => x.trim()));
  return body.map((r) => Object.fromEntries((head ?? []).map((h, i) => [h.trim(), (r[i] ?? '').trim()])));
}
