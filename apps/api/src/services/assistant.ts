import { and, eq } from 'drizzle-orm';
import { SHIFTS, can, ukToday, type Draft, type SearchHit, type Source } from '@mp/shared';
import * as t from '../db/schema.ts';
import { audit, forbidden, one, rule, tx, type Ctx } from '../lib/core.ts';
import { getDefects } from './defects.ts';
import { getDocument } from './documents.ts';
import { insertHandover } from './handovers.ts';
import { getPack } from './packs.ts';
import { getTasks, missingForms } from './taskData.ts';

/**
 * Turns gathered facts into prose. The built-in provider uses templates and works offline.
 * A language model can implement the same interface: it receives facts and returns text,
 * and has no database handle, so it cannot sign, release or close anything.
 */
export interface AssistantProvider { name: string; write(kind: Draft['type'], facts: Record<string, string[]>): Promise<string> }
const HEADINGS: Record<string, string> = { overview: '', changed: 'What changed', affected: 'Tasks affected', next: 'What to do', evidence: 'Evidence', concerns: 'Open concerns', points: 'Main points', status: 'Status of this document' };
const builtIn: AssistantProvider = {
  name: 'Built-in rules',
  async write(_kind, facts) {
    return Object.entries(facts).filter(([, v]) => v.length).map(([k, v]) => (HEADINGS[k] ? `${HEADINGS[k]}\n${v.map((x) => `• ${x}`).join('\n')}` : v.join(' '))).join('\n\n');
  },
};
const provider = builtIn;

const STOP = new Set('the a an and or of to in on for is are be with what how do i does should when before after which at by from this that it can must check'.split(' '));
const words = (s: string) => (s.toLowerCase().match(/[a-z0-9-]+/g) ?? []).filter((w) => w.length > 1 && !STOP.has(w)).map((w) => (w.length > 4 ? w.replace(/(ing|es|s)$/, '') : w));
const DECISION = /\b(approve|authori[sz]e|sign (it|this|off|the|for)|release (it|this|the|to)|airworth\w*|certif(y|ied) (it|this|the)|safe to fly|close (it|this|the) pack)\b/i;

/** Searches only current sections of approved, active documents. */
export async function search(c: Ctx, q: string): Promise<{ hits: SearchHit[]; message: string | null }> {
  if (DECISION.test(q)) return { hits: [], message: 'I cannot approve work, sign for anyone or judge airworthiness. Ask a certifying engineer, or QA for pack closure.' };
  const terms = [...new Set(words(q))];
  if (!terms.length) return { hits: [], message: 'Enter a few words from the procedure you need.' };
  const rows = await c.db.select().from(t.documentSections).innerJoin(t.documentRevisions, eq(t.documentRevisions.id, t.documentSections.revisionId)).innerJoin(t.documents, eq(t.documents.id, t.documentRevisions.documentId))
    .where(and(eq(t.documentRevisions.status, 'current'), eq(t.documents.authority, 'approved'), eq(t.documents.archived, false)));
  const need = Math.min(terms.length, Math.max(1, Math.ceil(terms.length * 0.6)));
  const hits = rows.map((r) => {
    const s = r.document_sections, head = words(`${s.number} ${s.heading}`), body = words(s.text);
    const found = terms.filter((w) => head.includes(w) || body.includes(w)).length;
    return { r, found, score: terms.reduce((n, w) => n + (head.includes(w) ? 4 : 0) + Math.min(body.filter((b) => b === w).length, 3), 0) };
  }).filter((h) => h.found >= need).sort((a, b) => b.score - a.score).slice(0, 4).map(({ r }) => ({
    documentId: r.documents.id, documentNumber: r.documents.number, title: r.documents.title, revision: r.document_revisions.revision, section: r.document_sections.number, heading: r.document_sections.heading, excerpt: r.document_sections.text,
    href: `/documents/${r.documents.id}?section=${encodeURIComponent(r.document_sections.number)}`,
  }));
  return { hits, message: hits.length ? null : 'No approved source found.' };
}
async function store(c: Ctx, type: Draft['type'], title: string, facts: Record<string, string[]>, sources: Source[], targetId: string | null, fields?: Record<string, string>): Promise<Draft> {
  const content = fields ? '' : await provider.write(type, facts);
  const [d] = await c.db.insert(t.assistantDrafts).values({ type, title, content, fields, sources, provider: provider.name, authorId: c.user.id, targetId }).returning();
  return { id: d!.id, type, title, content, fields, sources, provider: provider.name };
}
export async function summarise(c: Ctx, documentId: string) {
  const d = await getDocument(c, documentId), cur = d.revisions.find((r) => r.status === 'current');
  if (!cur) throw rule('This document has no current revision to summarise.');
  return store(c, 'summary', `Summary of ${d.number}`, {
    points: cur.sections.map((s) => `${s.heading}: ${s.text.split(/(?<=\.)\s/)[0]}`),
    status: [d.authority === 'planning' ? 'Planning only and non-authoritative. Do not use it as a maintenance procedure.' : `Approved reference, revision ${cur.revision}. Always read the full section before working.`],
  }, cur.sections.map((s) => ({ label: `${d.number} rev ${cur.revision}, ${s.number}`, href: `/documents/${d.id}?section=${encodeURIComponent(s.number)}` })), documentId);
}
export async function impact(c: Ctx, documentId: string) {
  const d = await getDocument(c, documentId);
  const isDraft = d.revisions.some((r) => r.status === 'draft');
  const rev = d.revisions.find((r) => r.status === (isDraft ? 'draft' : 'current')), old = d.revisions.find((r) => r.status === (isDraft ? 'current' : 'superseded'));
  if (!rev || !old) throw rule('There is no earlier revision to compare with.');
  const changed = rev.sections.filter((s) => s.changed), before = new Map(old.sections.map((s) => [s.number, s.text]));
  const added = (s: { number: string; text: string }) => s.text.split(/(?<=\.)\s/).filter((x) => !(before.get(s.number) ?? '').includes(x));
  const tasks = isDraft ? d.impact : d.tasks.filter((k) => k.openFlag);
  return store(c, 'impact', `${d.number}: revision ${old.revision} to ${rev.revision}`, {
    overview: [rev.summary],
    changed: changed.flatMap((s) => added(s).map((x) => `${s.number} now reads: “${x}”`)),
    affected: tasks.length ? tasks.map((k) => `${k.packNumber}, ${k.title} (${k.status.replaceAll('_', ' ')})`) : ['No open tasks need review.'],
    next: tasks.length ? ['Open each task, compare the wording and record an outcome.', ...(tasks.some((k) => k.status === 'signed') ? ['A certifying engineer must review the signed task.'] : [])] : [],
  }, [...changed.map((s) => ({ label: `${d.number} rev ${rev.revision}, ${s.number}`, href: `/documents/${d.id}?tab=compare&section=${encodeURIComponent(s.number)}` })), ...tasks.map((k) => ({ label: `${k.packNumber}: ${k.title}`, href: `/packs/${k.packId}?task=${k.id}` }))], documentId);
}
export async function draftHandover(c: Ctx, shift: 'early' | 'late') {
  if (!can(c.user.role, 'handover.write')) throw forbidden('Your role does not write shift handovers.');
  const tasks = (await getTasks(c.db, eq(t.tasks.shift, shift))).filter((k) => ['released', 'in_progress'].includes(k.packStatus));
  const defects = (await getDefects(c.db)).filter((d) => d.status === 'open' || d.status === 'rectified');
  const line = (k: (typeof tasks)[number]) => `${k.packNumber} ${k.registration}: ${k.title}`;
  const done = tasks.filter((k) => k.status === 'signed' || k.status === 'awaiting_signoff'), open = tasks.filter((k) => k.status === 'in_progress' || k.status === 'not_started'), blocked = tasks.filter((k) => k.status === 'blocked');
  const list = (v: string[], none: string) => (v.length ? v.map((x) => `- ${x}`).join('\n') : none);
  return store(c, 'handover', `${SHIFTS[shift]} shift handover`, {}, [...tasks.map((k) => ({ label: line(k), href: `/progress?pack=${k.packId}&task=${k.id}` })), ...defects.map((d) => ({ label: `${d.number} ${d.title}`, href: `/review?tab=defects&defect=${d.id}` }))], null, {
    shift,
    completed: list(done.map((k) => `${line(k)} (${k.status === 'signed' ? 'signed' : 'awaiting sign-off'})`), 'No tasks completed.'),
    openWork: list(open.map((k) => `${line(k)}, ${k.steps.filter((s) => s.done).length} of ${k.steps.length} steps done`), 'No open tasks.'),
    blockers: list(blocked.map((k) => `${line(k)}: ${k.blockReason}`), 'None.'),
    defects: list(defects.map((d) => `${d.number} ${d.registration}: ${d.title} (${d.status})`), 'None.'),
    cautions: list(tasks.filter((k) => k.openFlags).map((k) => `${line(k)}: procedure changed, review before continuing`), 'None recorded.'),
  });
}
export async function draftReview(c: Ctx, packId: string) {
  const p = await getPack(c, packId), live = p.tasks.filter((k) => k.status !== 'not_required');
  const forms = live.flatMap(missingForms).length;
  return store(c, 'review', `Review summary for ${p.number}`, {
    overview: [`${p.number}, ${p.title}, on ${p.registration}. ${p.doneCount} of ${p.taskCount} tasks are complete.`],
    evidence: [`${live.reduce((n, k) => n + k.signatures.filter((s) => !s.superseded).length, 0)} active signatures recorded.`, `${p.loggedHours} hours logged against ${p.plannedHours} planned.`, forms ? `${forms} required forms are missing.` : 'All required forms are attached.'],
    concerns: p.checks.filter((x) => !x.ok).map((x) => `${x.label}: ${x.items.map((i) => i.label).join(', ')}.`),
    next: [p.checks.every((x) => x.ok) ? 'All closure checks pass. QA decides whether to close or return the pack.' : 'Resolve the open concerns before closure.'],
  }, p.tasks.map((k) => ({ label: k.title, href: `/packs/${p.id}?task=${k.id}` })), packId);
}
export const acceptDraft = (c: Ctx, id: string, body: { content?: string; recipientId?: string }) => tx(c, async (c) => {
  const d = one(await c.db.select().from(t.assistantDrafts).where(eq(t.assistantDrafts.id, id)), 'Draft');
  if (d.authorId !== c.user.id || d.state !== 'draft') throw rule('This draft is no longer available.');
  if (d.type !== 'handover' && d.type !== 'review') throw rule('This result is for reading only.');
  if (d.type === 'review' && c.user.role !== 'qa_reviewer') throw forbidden('Only a QA reviewer can save a review summary.');
  const content = typeof body.content === 'string' && body.content.trim() ? body.content.trim().slice(0, 8000) : d.content;
  await c.db.update(t.assistantDrafts).set({ state: 'accepted', acceptedById: c.user.id, content }).where(eq(t.assistantDrafts.id, id));
  await audit(c, 'Accepted assistant draft', d.type === 'review' ? 'Work pack' : 'Handover', d.targetId ?? d.id, d.title, null, { provider: d.provider, sources: d.sources.map((s) => s.label) });
  if (d.type === 'handover') {
    const f = d.fields!;
    return insertHandover(c, { date: ukToday(), shift: f.shift as 'early', recipientId: String(body.recipientId ?? ''), completed: f.completed!, openWork: f.openWork!, blockers: f.blockers!, defects: f.defects!, cautions: f.cautions! });
  }
  return { id: d.targetId! };
});
