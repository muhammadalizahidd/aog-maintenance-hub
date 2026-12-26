import { boolean, date, doublePrecision, index, integer, jsonb, pgTable, text, timestamp, unique, uuid } from 'drizzle-orm/pg-core';

/**
 * Row level security is on for every table, with no policies. Supabase offers public web access to tables, and this closes it:
 * only this server, which connects as the owner of the tables, can read or change them.
 */
const id = () => uuid('id').primaryKey().defaultRandom();
const version = () => integer('version').notNull().default(1);
const at = (name: string) => timestamp(name, { withTimezone: true });
const created = () => at('created_at').notNull().defaultNow();

export const users = pgTable('users', {
  id: id(), name: text('name').notNull(), role: text('role').notNull(), skills: text('skills').array().notNull().default([]),
  authNo: text('auth_no').notNull().default(''), authExpiry: date('auth_expiry'), shift: text('shift').notNull().default('early'),
  availableHours: doublePrecision('available_hours').notNull().default(0), active: boolean('active').notNull().default(true),
  sort: integer('sort').notNull().default(100), version: version(),
}).enableRLS();

export const aircraft = pgTable('aircraft', {
  id: id(), registration: text('registration').notNull().unique(), type: text('type').notNull(), serial: text('serial').notNull(),
  fh: doublePrecision('fh').notNull(), fc: doublePrecision('fc').notNull(), dailyFh: doublePrecision('daily_fh').notNull(), dailyFc: doublePrecision('daily_fc').notNull(),
  base: text('base').notNull(), active: boolean('active').notNull().default(true), version: version(),
}).enableRLS();

export const documents = pgTable('documents', {
  id: id(), number: text('number').notNull().unique(), title: text('title').notNull(), type: text('type').notNull(),
  authority: text('authority').notNull(), archived: boolean('archived').notNull().default(false), version: version(),
}).enableRLS();
export const documentRevisions = pgTable('document_revisions', {
  id: id(), documentId: uuid('document_id').notNull().references(() => documents.id, { onDelete: 'cascade' }),
  revision: text('revision').notNull(), effectiveDate: date('effective_date').notNull(), summary: text('summary').notNull(),
  status: text('status').notNull(), createdAt: created(),
}, (t) => [unique().on(t.documentId, t.revision)]).enableRLS();
export const documentSections = pgTable('document_sections', {
  id: id(), revisionId: uuid('revision_id').notNull().references(() => documentRevisions.id, { onDelete: 'cascade' }),
  position: integer('position').notNull(), number: text('number').notNull(), heading: text('heading').notNull(), text: text('text').notNull(),
  changed: boolean('changed').notNull().default(false),
}, (t) => [unique().on(t.revisionId, t.number)]).enableRLS();

export const dueItems = pgTable('due_items', {
  id: id(), ref: text('ref').notNull(), title: text('title').notNull(), source: text('source').notNull(),
  aircraftId: uuid('aircraft_id').notNull().references(() => aircraft.id), ata: text('ata').notNull(), skill: text('skill').notNull(), estHours: doublePrecision('est_hours').notNull(),
  documentId: uuid('document_id').references(() => documents.id), section: text('section').notNull().default(''),
  intervalFh: doublePrecision('interval_fh'), intervalFc: doublePrecision('interval_fc'), intervalDays: doublePrecision('interval_days'),
  lastFh: doublePrecision('last_fh'), lastFc: doublePrecision('last_fc'), lastDate: date('last_date'),
  recurring: boolean('recurring').notNull().default(true), completed: boolean('completed').notNull().default(false), version: version(),
}, (t) => [index().on(t.aircraftId)]).enableRLS();

export const workPacks = pgTable('work_packs', {
  id: id(), number: text('number').notNull().unique(), title: text('title').notNull(), aircraftId: uuid('aircraft_id').notNull().references(() => aircraft.id),
  station: text('station').notNull(), plannedStart: date('planned_start').notNull(), plannedEnd: date('planned_end').notNull(), status: text('status').notNull().default('draft'),
  plannerId: uuid('planner_id').notNull().references(() => users.id), notes: text('notes').notNull().default(''), cancelReason: text('cancel_reason'), version: version(), createdAt: created(),
}).enableRLS();
export const taskTemplates = pgTable('task_templates', {
  id: id(), title: text('title').notNull(), ata: text('ata').notNull().default(''), zone: text('zone').notNull().default(''), skill: text('skill').notNull(),
  steps: jsonb('steps').$type<string[]>().notNull(), estHours: doublePrecision('est_hours').notNull(), requiredForms: text('required_forms').array().notNull().default([]), signoffType: text('signoff_type').notNull(),
}).enableRLS();
export const tasks = pgTable('tasks', {
  id: id(), packId: uuid('pack_id').notNull().references(() => workPacks.id, { onDelete: 'cascade' }), dueItemId: uuid('due_item_id').references(() => dueItems.id),
  seq: integer('seq').notNull(), title: text('title').notNull(), ata: text('ata').notNull().default(''), zone: text('zone').notNull().default(''),
  steps: jsonb('steps').$type<{ text: string; done: boolean }[]>().notNull().default([]), skill: text('skill'), estHours: doublePrecision('est_hours'),
  /** null means nobody has decided yet; an empty list means no form is needed. */
  requiredForms: text('required_forms').array(), signoffType: text('signoff_type'), status: text('status').notNull().default('not_started'),
  assigneeId: uuid('assignee_id').references(() => users.id), shift: text('shift'), blockReason: text('block_reason'), notRequiredReason: text('not_required_reason'), version: version(),
}, (t) => [index().on(t.packId), index().on(t.assigneeId), index().on(t.dueItemId)]).enableRLS();
export const taskEntries = pgTable('task_entries', {
  id: id(), taskId: uuid('task_id').notNull().references(() => tasks.id, { onDelete: 'cascade' }), userId: uuid('user_id').notNull().references(() => users.id),
  note: text('note').notNull(), hours: doublePrecision('hours').notNull(), createdAt: created(),
}, (t) => [index().on(t.taskId)]).enableRLS();
export const taskReferences = pgTable('task_references', {
  id: id(), taskId: uuid('task_id').notNull().references(() => tasks.id, { onDelete: 'cascade' }), revisionId: uuid('revision_id').notNull().references(() => documentRevisions.id), section: text('section').notNull(),
}, (t) => [index().on(t.taskId), index().on(t.revisionId)]).enableRLS();
export const revisionFlags = pgTable('revision_flags', {
  id: id(), taskId: uuid('task_id').notNull().references(() => tasks.id, { onDelete: 'cascade' }), oldRevisionId: uuid('old_revision_id').notNull().references(() => documentRevisions.id),
  newRevisionId: uuid('new_revision_id').notNull().references(() => documentRevisions.id), section: text('section').notNull(), state: text('state').notNull().default('open'),
  resolution: text('resolution'), reason: text('reason'), resolvedById: uuid('resolved_by_id').references(() => users.id), resolvedAt: at('resolved_at'), createdAt: created(),
}, (t) => [index().on(t.taskId)]).enableRLS();
export const signatures = pgTable('signatures', {
  id: id(), taskId: uuid('task_id').notNull().references(() => tasks.id, { onDelete: 'cascade' }), userId: uuid('user_id').notNull().references(() => users.id),
  attestation: text('attestation').notNull(), basis: text('basis').notNull(), superseded: boolean('superseded').notNull().default(false), createdAt: created(),
}, (t) => [index().on(t.taskId)]).enableRLS();
export const defects = pgTable('defects', {
  id: id(), number: text('number').notNull().unique(), aircraftId: uuid('aircraft_id').notNull().references(() => aircraft.id), taskId: uuid('task_id').references(() => tasks.id),
  title: text('title').notNull(), description: text('description').notNull(), ata: text('ata').notNull(), severity: text('severity').notNull(), status: text('status').notNull().default('open'),
  rectification: text('rectification'), rectifiedById: uuid('rectified_by_id').references(() => users.id), verifiedById: uuid('verified_by_id').references(() => users.id),
  deferReason: text('defer_reason'), deferLimit: date('defer_limit'), deferRef: text('defer_ref'), authorId: uuid('author_id').notNull().references(() => users.id), version: version(), createdAt: created(),
}, (t) => [index().on(t.taskId)]).enableRLS();
export const handovers = pgTable('handovers', {
  id: id(), date: date('date').notNull(), shift: text('shift').notNull(), status: text('status').notNull().default('draft'), completed: text('completed').notNull(), openWork: text('open_work').notNull(),
  blockers: text('blockers').notNull().default(''), defects: text('defects').notNull().default(''), cautions: text('cautions').notNull().default(''),
  authorId: uuid('author_id').notNull().references(() => users.id), recipientId: uuid('recipient_id').notNull().references(() => users.id), acknowledgedAt: at('acknowledged_at'), version: version(), createdAt: created(),
}).enableRLS();
export const qaReviews = pgTable('qa_reviews', {
  id: id(), packId: uuid('pack_id').notNull().references(() => workPacks.id), reviewerId: uuid('reviewer_id').notNull().references(() => users.id), decision: text('decision').notNull(),
  findings: jsonb('findings').$type<{ taskId: string; title: string; text: string }[]>().notNull().default([]), createdAt: created(),
}).enableRLS();
export const attachments = pgTable('attachments', {
  id: id(), ownerType: text('owner_type').notNull(), ownerId: uuid('owner_id').notNull(), name: text('name').notNull(), mime: text('mime').notNull(), size: integer('size').notNull(),
  storageKey: text('storage_key').notNull(), formType: text('form_type'), uploadedById: uuid('uploaded_by_id').notNull().references(() => users.id), createdAt: created(),
}, (t) => [index().on(t.ownerType, t.ownerId)]).enableRLS();
export const assistantDrafts = pgTable('assistant_drafts', {
  id: id(), type: text('type').notNull(), title: text('title').notNull(), content: text('content').notNull(), fields: jsonb('fields').$type<Record<string, string>>(), sources: jsonb('sources').$type<{ label: string; href: string }[]>().notNull(),
  provider: text('provider').notNull(), state: text('state').notNull().default('draft'), authorId: uuid('author_id').notNull().references(() => users.id), acceptedById: uuid('accepted_by_id').references(() => users.id), targetId: uuid('target_id'), createdAt: created(),
}).enableRLS();
/** Names are copied so the trail stays readable if a person is later renamed. */
export const auditEvents = pgTable('audit_events', {
  id: id(), userId: uuid('user_id'), userName: text('user_name').notNull(), role: text('role').notNull(), action: text('action').notNull(), recordType: text('record_type').notNull(),
  recordId: text('record_id').notNull(), recordLabel: text('record_label').notNull(), before: jsonb('before'), after: jsonb('after'), createdAt: created(),
}, (t) => [index().on(t.createdAt), index().on(t.recordId)]).enableRLS();
/** Each day's key figures, so the cards can show how a number has moved. One row a day, updated until the day ends. */
export const dailyFigures = pgTable('daily_figures', { day: date('day').primaryKey(), figures: jsonb('figures').$type<Record<string, number>>().notNull() }).enableRLS();
