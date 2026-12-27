import { existsSync } from 'node:fs';
import path from 'node:path';
import cookie from '@fastify/cookie';
import multipart from '@fastify/multipart';
import fastifyStatic from '@fastify/static';
import { asc, eq } from 'drizzle-orm';
import Fastify, { type FastifyReply } from 'fastify';
import { z, ZodError } from 'zod';
import * as S from '@mp/shared';
import { config } from './config.ts';
import type { DB } from './db/client.ts';
import * as t from './db/schema.ts';
import { AppError, getUser, type Ctx, type Query } from './lib/core.ts';
import * as assistant from './services/assistant.ts';
import * as attachments from './services/attachments.ts';
import * as defects from './services/defects.ts';
import * as docs from './services/documents.ts';
import * as due from './services/due.ts';
import * as handovers from './services/handovers.ts';
import { overview } from './services/overview.ts';
import * as packs from './services/packs.ts';
import * as ref from './services/reference.ts';
import * as reports from './services/reports.ts';
import * as tasks from './services/tasks.ts';

interface Call extends Ctx { id: string; body: any; query: Query }

export async function buildApp(db: DB) {
  const app = Fastify({ logger: false, bodyLimit: 2 * 1024 * 1024 });
  await app.register(cookie, { secret: config.sessionSecret() });
  await app.register(multipart, { limits: { fileSize: config.maxUploadMb * 1024 * 1024, files: 1 } });
  app.addHook('onSend', async (_r, reply) => { reply.header('X-Content-Type-Options', 'nosniff').header('X-Frame-Options', 'SAMEORIGIN').header('Referrer-Policy', 'same-origin'); });

  app.setErrorHandler((err: any, req, reply) => {
    const send = (status: number, code: string, message: string, extra = {}) => reply.status(status).send({ code, message, ...extra });
    if (err instanceof AppError) return send(err.status, err.code, err.message, err.extra);
    if (err instanceof ZodError) {
      const fields: Record<string, string> = {};
      for (const i of err.issues) fields[i.path.join('.') || '_'] ??= i.message;
      return send(422, 'validation', 'Check the highlighted fields.', { fields });
    }
    const pg = err.cause?.code ?? err.code;
    if (pg === '23503') return send(409, 'in_use', 'Other records use this, so it cannot be deleted. Deactivate or archive it instead.');
    if (pg === '23505') return send(409, 'duplicate', 'A record with that number or name already exists. Use a different one.');
    if (pg === '22P02') return send(404, 'not_found', 'That record was not found.');
    if (pg === 'FST_REQ_FILE_TOO_LARGE') return send(413, 'too_large', `Use a file of ${config.maxUploadMb} MB or less.`);
    if (err.statusCode && err.statusCode < 500) return send(err.statusCode, 'bad_request', 'The request could not be read.');
    console.error(req.method, req.url, err);
    return send(500, 'server', 'Something went wrong on the server. Nothing was changed. Try again.');
  });

  async function session(req: any): Promise<S.User | null> {
    const raw = req.cookies.sid && req.unsignCookie(req.cookies.sid);
    const user = raw && raw.valid && raw.value ? await getUser(db, raw.value) : null;
    return user?.active ? user : null;
  }
  const context = async (req: any): Promise<Call> => {
    const user = await session(req);
    if (!user) throw new AppError(401, 'signed_out', 'Sign in to continue.');
    return { db, user, id: req.params?.id, body: req.body ?? {}, query: req.query ?? {} };
  };
  const route = (method: 'GET' | 'POST' | 'PATCH' | 'DELETE', url: string, perm: S.Permission | null, fn: (c: Call) => Promise<unknown>) =>
    app.route({ method, url: `/api/v1${url}`, handler: async (req, reply) => {
      const c = await context(req);
      if (perm && !S.can(c.user.role, perm)) throw new AppError(403, 'forbidden', `This action needs a ${S.rolesFor(perm)}. You are signed in as ${S.ROLES[c.user.role].toLowerCase()}.`);
      return reply.send((await fn(c)) ?? { ok: true });
    } });
  const reason = (c: Call) => S.reasonSchema.parse(c.body).reason;

  // Session
  const signIn = (reply: FastifyReply, id: string) => reply.setCookie('sid', id, { path: '/', httpOnly: true, sameSite: 'lax', signed: true, secure: config.secureCookies, maxAge: 60 * 60 * 24 * 7 });
  app.get('/api/v1/health', async () => ({ ok: true, database: config.driver }));
  app.get('/api/v1/session/accounts', async () => (await db.select().from(t.users).where(eq(t.users.active, true)).orderBy(asc(t.users.sort))).map((u) => ({ id: u.id, name: u.name, role: u.role, skills: u.skills, shift: u.shift })));
  app.post('/api/v1/session', async (req, reply) => {
    const { userId } = z.object({ userId: z.uuid() }).parse(req.body);
    const user = await getUser(db, userId);
    if (!user?.active) throw new AppError(404, 'not_found', 'That account is not available.');
    signIn(reply, user.id);
    return user;
  });
  app.delete('/api/v1/session', async (_req, reply) => { reply.clearCookie('sid', { path: '/' }); return { ok: true }; });
  route('GET', '/me', null, async (c) => ({ user: c.user }));
  route('GET', '/me/next', null, packs.nextFor);
  route('GET', '/overview', null, overview);

  // Reference data
  route('GET', '/aircraft', null, (c) => ref.listAircraft(c, c.query));
  route('POST', '/aircraft', 'reference.manage', (c) => ref.createAircraft(c, S.aircraftSchema.parse(c.body)));
  route('PATCH', '/aircraft/:id', 'reference.manage', (c) => ref.updateAircraft(c, c.id, S.aircraftSchema.parse(c.body)));
  route('DELETE', '/aircraft/:id', 'reference.manage', (c) => ref.deleteAircraft(c, c.id));
  route('GET', '/users', null, (c) => ref.listPeople(c, c.query));
  route('POST', '/users', 'reference.manage', (c) => ref.createPerson(c, S.personSchema.parse(c.body)));
  route('PATCH', '/users/:id', 'reference.manage', (c) => ref.updatePerson(c, c.id, S.personSchema.parse(c.body)));
  route('DELETE', '/users/:id', 'reference.manage', (c) => ref.deletePerson(c, c.id));
  route('GET', '/task-templates', null, (c) => ref.listTemplates(c, c.query));
  route('POST', '/task-templates', 'planning.manage', (c) => ref.createTemplate(c, S.templateSchema.parse(c.body)));
  route('PATCH', '/task-templates/:id', 'planning.manage', (c) => ref.updateTemplate(c, c.id, S.templateSchema.parse(c.body)));
  route('DELETE', '/task-templates/:id', 'planning.manage', (c) => ref.deleteTemplate(c, c.id));

  // Due list
  route('GET', '/due-items', null, (c) => due.listDue(c, c.query));
  route('POST', '/due-items', 'planning.manage', (c) => due.createDue(c, S.dueItemSchema.parse(c.body)));
  route('POST', '/due-items/import', 'planning.manage', (c) => due.importDue(c, c.body.rows, c.body.commit === true));
  route('PATCH', '/due-items/:id', 'planning.manage', (c) => due.updateDue(c, c.id, S.dueItemSchema.parse(c.body)));
  route('DELETE', '/due-items/:id', 'planning.manage', (c) => due.deleteDue(c, c.id));
  route('POST', '/due-items/:id/duplicate', 'planning.manage', (c) => due.duplicateDue(c, c.id));

  // Work packs and tasks
  const ids = (v: unknown) => z.array(z.uuid()).min(1, 'Select at least one item').parse(v);
  route('GET', '/work-packs', null, (c) => packs.listPacks(c, c.query));
  route('GET', '/work-packs/:id', null, (c) => packs.getPack(c, c.id));
  route('POST', '/work-packs', 'planning.manage', (c) => packs.createPack(c, S.packSchema.parse(c.body)));
  route('PATCH', '/work-packs/:id', 'planning.manage', (c) => packs.updatePack(c, c.id, S.packSchema.parse(c.body)));
  route('DELETE', '/work-packs/:id', 'planning.manage', (c) => packs.deletePack(c, c.id));
  route('POST', '/work-packs/:id/duplicate', 'planning.manage', (c) => packs.duplicatePack(c, c.id));
  route('POST', '/work-packs/:id/due-items', 'planning.manage', (c) => packs.addDueToPack(c, c.id, ids(c.body.dueItemIds)));
  route('POST', '/work-packs/:id/tasks', 'planning.manage', (c) => packs.addTask(c, c.id, S.taskSchema.parse(c.body)));
  route('POST', '/work-packs/:id/reorder', 'planning.manage', (c) => packs.reorderTasks(c, c.id, ids(c.body.taskIds)));
  route('POST', '/work-packs/:id/release', 'planning.manage', (c) => packs.releasePack(c, c.id));
  route('POST', '/work-packs/:id/cancel', 'planning.manage', (c) => packs.cancelPack(c, c.id, reason(c)));
  route('POST', '/work-packs/:id/submit-review', 'planning.manage', (c) => packs.submitPack(c, c.id));
  route('POST', '/work-packs/:id/return', 'qa.decide', (c) => packs.returnPack(c, c.id, S.returnSchema.parse(c.body)));
  route('POST', '/work-packs/:id/close', 'qa.decide', (c) => packs.closePack(c, c.id));
  route('GET', '/tasks', null, (c) => tasks.listTasks(c, c.query));
  route('GET', '/tasks/:id', null, (c) => tasks.taskDetail(c, c.id));
  route('PATCH', '/tasks/:id', 'planning.manage', (c) => packs.updateTask(c, c.id, S.taskSchema.parse(c.body)));
  route('DELETE', '/tasks/:id', 'planning.manage', (c) => packs.deleteTask(c, c.id));
  route('POST', '/tasks/:id/duplicate', 'planning.manage', (c) => packs.duplicateTask(c, c.id));
  route('POST', '/tasks/:id/assign', 'planning.manage', (c) => tasks.assignTask(c, c.id, S.assignSchema.parse(c.body)));
  route('POST', '/tasks/:id/not-required', 'planning.manage', (c) => tasks.notRequired(c, c.id, reason(c)));
  route('POST', '/tasks/:id/start', 'task.execute', (c) => tasks.startTask(c, c.id));
  route('POST', '/tasks/:id/block', 'task.execute', (c) => tasks.blockTask(c, c.id, reason(c)));
  route('POST', '/tasks/:id/unblock', 'task.execute', (c) => tasks.unblockTask(c, c.id));
  route('POST', '/tasks/:id/step', 'task.execute', (c) => { const b = z.object({ index: z.number().int().min(0), done: z.boolean() }).parse(c.body); return tasks.setStep(c, c.id, b.index, b.done); });
  route('POST', '/tasks/:id/entries', 'task.execute', (c) => tasks.addEntry(c, c.id, S.entrySchema.parse(c.body)));
  route('PATCH', '/task-entries/:id', 'task.execute', (c) => tasks.editEntry(c, c.id, S.entrySchema.parse(c.body)));
  route('DELETE', '/task-entries/:id', 'task.execute', (c) => tasks.editEntry(c, c.id, null));
  route('POST', '/tasks/:id/submit', 'task.execute', (c) => tasks.submitTask(c, c.id));
  route('POST', '/tasks/:id/sign', 'task.sign', (c) => tasks.signTask(c, c.id, S.signSchema.parse(c.body)));
  route('POST', '/tasks/:id/reopen', 'task.sign', (c) => tasks.reopenTask(c, c.id, reason(c)));
  route('POST', '/revision-flags/:id/resolve', 'flag.resolve', (c) => tasks.resolveFlag(c, c.id, S.resolveFlagSchema.parse(c.body)));

  // Documents
  route('GET', '/documents', null, (c) => docs.listDocuments(c, c.query));
  route('GET', '/documents/:id', null, (c) => docs.getDocument(c, c.id));
  route('POST', '/documents', 'documents.manage', (c) => docs.createDocument(c, S.newDocumentSchema.parse(c.body)));
  route('PATCH', '/documents/:id', 'documents.manage', (c) => docs.updateDocument(c, c.id, S.documentSchema.parse(c.body)));
  route('DELETE', '/documents/:id', 'documents.manage', (c) => docs.deleteDocument(c, c.id));
  route('POST', '/documents/:id/archive', 'documents.manage', (c) => docs.archiveDocument(c, c.id, c.body.archived !== false));
  route('POST', '/documents/:id/revisions', 'documents.manage', (c) => docs.createRevision(c, c.id, S.revisionSchema.parse(c.body)));
  route('PATCH', '/revisions/:id', 'documents.manage', (c) => docs.updateRevision(c, c.id, S.revisionSchema.parse(c.body)));
  route('DELETE', '/revisions/:id', 'documents.manage', (c) => docs.deleteRevision(c, c.id));
  route('POST', '/revisions/:id/publish', 'documents.manage', (c) => docs.publishRevision(c, c.id));

  // Defects and handovers
  route('GET', '/defects', null, (c) => defects.listDefects(c, c.query));
  route('POST', '/defects', 'defect.raise', (c) => defects.createDefect(c, S.defectSchema.parse(c.body)));
  route('PATCH', '/defects/:id', 'defect.raise', (c) => defects.updateDefect(c, c.id, S.defectSchema.parse(c.body)));
  route('DELETE', '/defects/:id', 'defect.raise', (c) => defects.deleteDefect(c, c.id));
  route('POST', '/defects/:id/rectify', 'task.execute', (c) => defects.rectifyDefect(c, c.id, S.rectifySchema.parse(c.body)));
  route('POST', '/defects/:id/verify', 'defect.verify', (c) => defects.verifyDefect(c, c.id));
  route('POST', '/defects/:id/defer', 'defect.verify', (c) => defects.deferDefect(c, c.id, S.deferSchema.parse(c.body)));
  route('GET', '/handovers', null, (c) => handovers.listHandovers(c, c.query));
  route('POST', '/handovers', 'handover.write', (c) => handovers.createHandover(c, S.handoverSchema.parse(c.body)));
  route('PATCH', '/handovers/:id', 'handover.write', (c) => handovers.updateHandover(c, c.id, S.handoverSchema.parse(c.body)));
  route('DELETE', '/handovers/:id', 'handover.write', (c) => handovers.deleteHandover(c, c.id));
  route('POST', '/handovers/:id/issue', 'handover.write', (c) => handovers.issueHandover(c, c.id));
  route('POST', '/handovers/:id/acknowledge', 'handover.write', (c) => handovers.acknowledgeHandover(c, c.id));

  // Files
  app.post('/api/v1/attachments', async (req) => {
    const c = await context(req), part = await req.file();
    if (!part) throw new AppError(422, 'validation', 'Choose a file to upload.');
    const field = (n: string) => { const f = part.fields[n]; return f && 'value' in f ? String(f.value) : ''; };
    const data = await part.toBuffer();
    return attachments.addAttachment(c, { ownerType: field('ownerType'), ownerId: z.uuid().parse(field('ownerId')), formType: field('formType') || null }, part.filename, data);
  });
  app.get('/api/v1/attachments/:id/file', async (req, reply) => {
    const a = await attachments.readAttachment(await context(req), (req.params as { id: string }).id);
    return reply.type(a.mime).header('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(a.name)}`).send(a.data);
  });
  route('DELETE', '/attachments/:id', null, (c) => attachments.deleteAttachment(c, c.id));

  // Assistant: reads records and stores drafts. It has no route or service that signs, releases or closes.
  route('POST', '/assistant/check', 'assistant.use', async (c) => { const p = await packs.getPack(c, z.uuid().parse(c.body.packId)); return { number: p.number, status: p.status, gaps: p.tasks.flatMap((k) => k.gaps.map((g) => ({ ...g, task: k.title }))), checks: p.checks }; });
  route('POST', '/assistant/search', 'assistant.search', (c) => assistant.search(c, z.string().max(300).parse(c.body.q)));
  route('POST', '/assistant/summarise', 'assistant.use', (c) => assistant.summarise(c, z.uuid().parse(c.body.documentId)));
  route('POST', '/assistant/draft', 'assistant.use', (c) => {
    const b = z.discriminatedUnion('type', [z.object({ type: z.literal('impact'), documentId: z.uuid() }), z.object({ type: z.literal('review'), packId: z.uuid() }), z.object({ type: z.literal('handover'), shift: z.enum(['early', 'late']) })]).parse(c.body);
    return b.type === 'impact' ? assistant.impact(c, b.documentId) : b.type === 'review' ? assistant.draftReview(c, b.packId) : assistant.draftHandover(c, b.shift);
  });
  route('POST', '/assistant/drafts/:id/accept', 'assistant.use', (c) => assistant.acceptDraft(c, c.id, z.object({ content: z.string().optional(), recipientId: z.uuid('Choose who takes over').optional() }).parse(c.body)));

  // Reporting and search
  route('GET', '/reports/summary', null, reports.report);
  route('GET', '/audit-events', null, (c) => reports.listAudit(c, c.query));
  route('GET', '/search', null, async (c) => {
    const q = { q: c.query.q ?? '', pageSize: '4' };
    if (q.q.trim().length < 2) return [];
    const needle = q.q.trim().toLowerCase();
    const [p, d, dd, df, ks] = await Promise.all([packs.listPacks(c, q), docs.listDocuments(c, q), due.listDue(c, q), defects.listDefects(c, q), tasks.listTasks(c, {})]);
    return [
      ...p.rows.map((x) => ({ kind: 'Work pack', label: `${x.number} ${x.title}`, note: x.registration, href: `/packs/${x.id}` })),
      ...ks.rows.filter((k) => k.title.toLowerCase().includes(needle)).slice(0, 4).map((k) => ({ kind: 'Task', label: k.title, note: `${k.packNumber} · ${k.registration}`, href: `/packs/${k.packId}?task=${k.id}` })),
      ...d.rows.map((x) => ({ kind: 'Document', label: `${x.number} ${x.title}`, note: `Rev ${x.revision}`, href: `/documents/${x.id}` })),
      ...dd.rows.map((x) => ({ kind: 'Due item', label: `${x.ref} ${x.title}`, note: x.registration, href: `/due?q=${encodeURIComponent(x.ref)}` })),
      ...df.rows.map((x) => ({ kind: 'Defect', label: `${x.number} ${x.title}`, note: x.registration, href: `/review?tab=defects&defect=${x.id}` })),
    ];
  });

  const dist = path.join(config.root, 'apps/web/dist');
  const hasWeb = existsSync(path.join(dist, 'index.html'));
  if (hasWeb) await app.register(fastifyStatic, { root: dist });
  app.setNotFoundHandler((req, reply) => (hasWeb && req.method === 'GET' && !req.url.startsWith('/api/') ? reply.sendFile('index.html') : reply.status(404).send({ code: 'not_found', message: 'That address does not exist.' })));
  return app;
}
