import { CircleCheck, Search, X } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { PACK_STATUS, SHIFTS, type Check, type DocumentDetail, type Draft, type Gap, type PackDetail, type PackStatus, type SearchHit } from '@mp/shared';
import { post, toast, useAct, useGet, useMe, useUrl } from '../lib/api.ts';
import { usePeople } from './forms.tsx';
import { Badge, Loading } from './ui.tsx';

type Result = { kind: 'search'; q: string; hits: SearchHit[]; message: string | null } | { kind: 'draft'; draft: Draft } | { kind: 'check'; number: string; status: PackStatus; gaps: (Gap & { task: string })[]; checks: Check[]; packId: string };

/** Docked beside the page, so results can be compared with the record they describe. */
export function Assistant({ onClose }: { onClose: () => void }) {
  const loc = useLocation(), url = useUrl(), { can, user } = useMe(), [q, setQ] = useState(''), [busy, setBusy] = useState(false), [result, setResult] = useState<Result | null>(null);
  const packId = loc.pathname.match(/^\/packs\/([\w-]+)$/)?.[1] ?? (url.get('pack') || null), docId = loc.pathname.match(/^\/documents\/([\w-]+)$/)?.[1] ?? null;
  const pack = useGet<PackDetail>(packId ? `/work-packs/${packId}` : null).data, doc = useGet<DocumentDetail>(docId ? `/documents/${docId}` : null).data;
  const ask = async (fn: () => Promise<Result>) => { setBusy(true); try { setResult(await fn()); } catch (e) { toast((e as Error).message, { bad: true }); } finally { setBusy(false); } };
  const draft = (path: string, body: object) => ask(async () => ({ kind: 'draft', draft: await post<Draft>(path, body) }));
  const actions: { label: string; note: string; go: () => void }[] = [];
  if (can('assistant.use')) {
    if (pack) actions.push({ label: 'Check completeness', note: `Find gaps in ${pack.number}`, go: () => ask(async () => ({ ...(await post<any>('/assistant/check', { packId: pack.id })), kind: 'check' as const, packId: pack.id })) }, { label: 'Draft review summary', note: `Evidence and concerns in ${pack.number}`, go: () => draft('/assistant/draft', { type: 'review', packId: pack.id }) });
    if (doc) { if (doc.revisions.length > 1) actions.push({ label: 'Explain what changed', note: 'Latest revision and affected tasks', go: () => draft('/assistant/draft', { type: 'impact', documentId: doc.id }) }); actions.push({ label: 'Summarise this document', note: doc.authority === 'planning' ? 'Planning only' : `Revision ${doc.revision}`, go: () => draft('/assistant/summarise', { documentId: doc.id }) }); }
    if (can('handover.write')) actions.push({ label: 'Draft shift handover', note: `${SHIFTS[user!.shift]} shift, all open packs`, go: () => draft('/assistant/draft', { type: 'handover', shift: user!.shift }) });
  }
  return (
    <aside aria-label="Assistant" className="slide-in flex mr-2.5 mb-2.5 w-[372px] shrink-0 flex-col overflow-hidden rounded-lg border border-line bg-surface shadow-sheet max-lg:m-0 max-lg:rounded-none max-lg:fixed max-lg:inset-y-0 max-lg:right-0 max-lg:z-30 max-lg:shadow-xl phone:z-40 phone:w-full phone:border-0">
      <div className="flex items-center gap-2 on-dark safe-top lacquer px-4 py-2 text-white phone:pt-[calc(6px+env(safe-area-inset-top))]"><h2 className="text-md">Assistant</h2><button className="btn btn-icon -mr-2 ml-auto text-white hover:bg-white/10 hover:text-white" aria-label="Close assistant" onClick={onClose}><X size={16} aria-hidden /></button></div>
      <form className="border-b border-line px-4 py-3" onSubmit={(e) => { e.preventDefault(); if (q.trim()) void ask(async () => ({ ...(await post<any>('/assistant/search', { q })), kind: 'search' as const, q })); }}>
        <label htmlFor="ask" className="label mb-1 block">Find an approved procedure</label>
        <div className="flex gap-1.5"><input id="ask" className="input" placeholder="For example, brake disc wear" value={q} onChange={(e) => setQ(e.target.value)} /><button className="btn btn-primary px-2.5" aria-label="Search procedures"><Search size={15} aria-hidden /></button></div>
      </form>
      {actions.length > 0 && <div className="border-b border-line p-2">{actions.map((a) => <button key={a.label} disabled={busy} onClick={a.go} className="flex w-full items-baseline justify-between gap-2 rounded-md px-2.5 py-2 phone:min-h-11 text-left text-sm hover:bg-primary-tint"><span className="font-medium text-primary">{a.label}</span><span className="truncate text-xs text-muted">{a.note}</span></button>)}</div>}
      <div className="scroll flex-1 px-4 py-3 text-sm" aria-live="polite" aria-busy={busy}>
        {busy ? <Loading /> : !result ? <p className="text-muted">The assistant finds, checks and drafts. It cannot approve work, sign or close a pack.{!pack && !doc && ' Open a work pack or document for more options.'}</p> : result.kind === 'search' ? <SearchResult r={result} /> : result.kind === 'check' ? <CheckResult r={result} /> : <DraftResult key={result.draft.id} d={result.draft} onDone={() => setResult(null)} />}
      </div>
    </aside>
  );
}
function SearchResult({ r }: { r: Extract<Result, { kind: 'search' }> }) {
  if (r.message) return <p>{r.message}</p>;
  return <ul className="space-y-3">{r.hits.map((h) => <li key={h.href}><Link className="link" to={h.href}>{h.section} {h.heading}</Link><p className="text-xs text-muted"><span className="ref">{h.documentNumber}</span>, revision {h.revision}</p><blockquote className="mt-1 rounded-md bg-bg p-2">{h.excerpt}</blockquote></li>)}</ul>;
}
const Row = ({ ok, children }: { ok?: boolean; children: ReactNode }) => <li className="py-1">{ok && <CircleCheck size={14} className="mr-1.5 inline text-green" aria-hidden />}{children}</li>;
function CheckResult({ r }: { r: Extract<Result, { kind: 'check' }> }) {
  const open = r.checks.filter((c) => !c.ok);
  if (r.status === 'draft') return <><h3 className="mb-1 font-medium">{r.gaps.length ? `${r.gaps.length} missing details in ${r.number}` : `${r.number} is ready to release`}</h3><ul>{r.gaps.map((g) => <Row key={g.taskId + g.field}><Link className="link" to={`/packs/${r.packId}?task=${g.taskId}&field=${g.field}`}>{g.label}</Link><span className="block text-xs text-muted">{g.task}</span></Row>)}</ul></>;
  return <><h3 className="mb-1 font-medium">{open.length ? `${r.number} (${PACK_STATUS[r.status].label.toLowerCase()}) is not ready to close` : `${r.number} passes every closure check`}</h3><ul>{r.checks.map((c) => <Row key={c.key} ok={c.ok}>{c.label}{c.items.map((i) => <Link key={i.href + i.label} className="link block pl-3" to={i.href}>{i.label}</Link>)}</Row>)}</ul></>;
}
const FIELD: Record<string, string> = { completed: 'Completed work', openWork: 'Open work', blockers: 'Blockers', defects: 'Defects', cautions: 'Cautions' };
function DraftResult({ d, onDone }: { d: Draft; onDone: () => void }) {
  const [text, setText] = useState(d.content), [to, setTo] = useState(''), { run, busy } = useAct(), { user } = useMe(), nav = useNavigate();
  const people = usePeople().filter((p) => p.active && p.id !== user?.id && ['planner', 'technician', 'certifying_engineer'].includes(p.role));
  const accept = async (body: object, done: string, href: (r: any) => string) => { const r = await run(() => post(`/assistant/drafts/${d.id}/accept`, body), done); if (r) { onDone(); nav(href(r)); } };
  return (
    <>
      <h3 className="font-medium">{d.title}</h3><p className="mb-2 mt-1"><Badge tone="amber">Draft, needs human review</Badge></p>
      {d.fields ? <dl className="space-y-2">{Object.entries(FIELD).map(([k, l]) => <div key={k}><dt className="label">{l}</dt><dd className="whitespace-pre-line">{d.fields![k]}</dd></div>)}</dl>
        : d.type === 'review' && user?.role === 'qa_reviewer' ? <textarea aria-label="Review summary" rows={12} className="input text-sm" value={text} onChange={(e) => setText(e.target.value)} /> : <p className="whitespace-pre-line">{d.content}</p>}
      {d.type === 'handover' && <div className="mt-3 space-y-2 rounded-md bg-bg p-2.5"><label className="label block" htmlFor="to">Handing over to</label><select id="to" className="input" value={to} onChange={(e) => setTo(e.target.value)}><option value="">Choose…</option>{people.map((p) => <option key={p.id} value={p.id}>{p.name}, {p.shift} shift</option>)}</select><button className="btn btn-primary w-full" disabled={!to || busy} onClick={() => accept({ recipientId: to }, 'Handover draft saved. Edit it, then issue it.', (r) => `/review?tab=handovers&handover=${r.id}`)}>Accept and edit</button></div>}
      {d.type === 'review' && user?.role === 'qa_reviewer' && <button className="btn btn-primary mt-2 w-full" disabled={busy} onClick={() => accept({ content: text }, 'Summary saved to the pack', (r) => `/packs/${r.id}`)}>Accept summary</button>}
      {d.sources.length > 0 && <details className="mt-3" open={d.sources.length < 6}><summary className="label cursor-pointer">Sources ({d.sources.length})</summary><ul className="mt-1 space-y-0.5">{d.sources.map((s) => <li key={s.href + s.label}><Link className="link" to={s.href}>{s.label}</Link></li>)}</ul></details>}
    </>
  );
}
