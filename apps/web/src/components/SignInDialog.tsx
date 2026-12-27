import { X } from 'lucide-react';
import { Dialog } from 'radix-ui';
import { useEffect, useState } from 'react';
import { ROLES, SHIFTS, type Role, type User } from '@mp/shared';
import { clearToasts, useGet, useSwitchUser } from '../lib/api.ts';
import { Avatar } from './cells.tsx';
import { Loading, Problem } from './ui.tsx';

const WHAT: Record<Role, string> = { planner: 'Plans due work, builds packs and manages documents', technician: 'Carries out tasks and records evidence', certifying_engineer: 'Reviews evidence and signs tasks', qa_reviewer: 'Checks finished packs and closes them', viewer: 'Reads status, reports and the audit trail' };
type Account = Pick<User, 'id' | 'name' | 'role' | 'skills' | 'shift'>;

/** One click on a name signs in. Used on the front page and for switching user inside the system. */
export function SignInDialog({ onClose, current, to }: { onClose: () => void; current?: string; to?: string }) {
  const { data, error } = useGet<Account[]>('/session/accounts'), signIn = useSwitchUser(), [busy, setBusy] = useState<string | null>(null);
  useEffect(clearToasts, []); // an old notification could cover a name
  const go = async (id: string) => { setBusy(id); if (await signIn(id, to)) onClose(); else setBusy(null); };
  return (
    <Dialog.Root open onOpenChange={(o) => !o && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fade-in fixed inset-0 z-50 bg-frame/60" />
        <Dialog.Content className="fade-in fixed top-1/2 left-1/2 z-50 flex max-h-[calc(100dvh-32px-2*var(--safe-top))] w-[min(780px,calc(100vw-24px))] -translate-1/2 flex-col overflow-hidden rounded-lg bg-surface text-ink shadow-float outline-none">
          <div className="flex items-start justify-between gap-4 px-6 pt-5 pb-4 max-sm:px-4"><div><Dialog.Title className="serif text-[26px] leading-8">{current ? 'Switch user' : 'Sign in'}</Dialog.Title><Dialog.Description className="text-muted">Choose your name to open the system.</Dialog.Description></div><Dialog.Close className="btn btn-icon -mr-2" aria-label="Close"><X size={18} aria-hidden /></Dialog.Close></div>
          <div className="scroll border-t border-line">
            {error ? <Problem error={error} /> : !data ? <Loading /> : (Object.keys(ROLES) as Role[]).map((r) => { const who = data.filter((u) => u.role === r); return !who.length ? null : (
              <section key={r} aria-label={ROLES[r]} className="grid gap-x-6 gap-y-2.5 border-b border-line px-6 py-4 last:border-0 max-sm:px-4 sm:grid-cols-[210px_minmax(0,1fr)]">
                <div><h3 className="font-medium">{ROLES[r]}</h3><p className="text-sm text-muted">{WHAT[r]}</p></div>
                <ul className="grid content-start gap-2 sm:grid-cols-2">{who.map((u) => <li key={u.id}><button type="button" disabled={!!busy || u.id === current} onClick={() => go(u.id)} className="flex w-full items-center gap-3 rounded-md border border-line px-3 py-2 text-left transition-colors duration-150 hover:border-primary hover:bg-primary-tint disabled:opacity-55"><Avatar name={u.name} size="size-9 text-sm" /><span className="min-w-0"><span className="block truncate font-medium">{u.name}</span><span className="block truncate text-xs text-muted">{busy === u.id ? 'Signing in…' : u.id === current ? 'Signed in now' : `${SHIFTS[u.shift]} shift`}</span></span></button></li>)}</ul>
              </section>); })}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
