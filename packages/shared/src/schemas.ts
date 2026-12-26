import { z } from 'zod';
import { AIRCRAFT_TYPES, AUTHORITIES, DOC_TYPES, FORMS, ROLES, SEVERITIES, SHIFTS, SIGNOFF_TYPES, SKILLS, SOURCES, STATIONS } from './constants.ts';

const keys = <T extends object>(o: T) => Object.keys(o) as [keyof T & string, ...(keyof T & string)[]];
const text = (label: string, max = 160) => z.string(`${label} is required`).trim().min(1, `${label} is required`).max(max, `Use ${max} characters or fewer`);
const longText = (label: string) => text(label, 4000);
const optText = z.preprocess((v) => v ?? '', z.string().trim().max(4000, 'Use 4000 characters or fewer'));
const date = (label: string) => z.string(`${label} is required`).regex(/^\d{4}-\d{2}-\d{2}$/, `Choose a date for ${label.toLowerCase()}`).refine((d) => !Number.isNaN(Date.parse(d)), 'Enter a real date');
const blankToNull = (v: unknown) => (v === '' || v === undefined || (typeof v === 'number' && Number.isNaN(v)) ? null : v);
const optDate = z.preprocess(blankToNull, date('Date').nullable());
const optNum = z.preprocess(blankToNull, z.coerce.number('Enter a number').min(0, 'Use zero or more').max(1e6, 'That value is too large').nullable());
const num = (label: string, min = 0) => z.preprocess((v) => blankToNull(v) ?? undefined, z.coerce.number(`Enter ${label.toLowerCase()}`).min(min, `${label} must be at least ${min}`).max(1e6, 'That value is too large'));
const stepList = <T extends z.ZodType>(inner: T) => z.preprocess((v) => (Array.isArray(v) ? v.map((x) => String(x).trim()).filter(Boolean) : v), inner);
const id = (label: string) => z.uuid(`Choose ${label}`);
const optId = z.preprocess(blankToNull, z.uuid().nullable());
const pick = <T extends readonly [string, ...string[]]>(v: T, label: string) => z.enum(v, `Choose ${label}`);
const version = { version: z.number().int().optional() };

export const aircraftSchema = z.object({
  registration: text('Registration', 12).toUpperCase(),
  type: pick(AIRCRAFT_TYPES, 'an aircraft type'),
  serial: text('Serial number', 30),
  fh: num('Flight hours'), fc: num('Flight cycles'),
  dailyFh: num('Daily hours', 0.1), dailyFc: num('Daily cycles', 0.1),
  base: pick(STATIONS, 'a base'),
  active: z.boolean().default(true), ...version,
});

export const personSchema = z.object({
  name: text('Name', 80),
  role: pick(keys(ROLES), 'a role'),
  skills: z.array(z.enum(SKILLS)).default([]),
  authNo: optText,
  authExpiry: optDate,
  shift: pick(keys(SHIFTS), 'a shift'),
  availableHours: num('Available hours'),
  active: z.boolean().default(true), ...version,
}).superRefine((v, c) => {
  if (['technician', 'certifying_engineer'].includes(v.role) && !v.skills.length) c.addIssue({ code: 'custom', path: ['skills'], message: 'Choose at least one skill' });
  if (v.role === 'certifying_engineer' && !v.authExpiry) c.addIssue({ code: 'custom', path: ['authExpiry'], message: 'An expiry date is required for this role' });
  if (v.role === 'certifying_engineer' && !v.authNo) c.addIssue({ code: 'custom', path: ['authNo'], message: 'An authorisation number is required for this role' });
});

export const dueItemSchema = z.object({
  ref: text('Reference', 40).toUpperCase(),
  title: text('Title'),
  source: pick(keys(SOURCES), 'a source'),
  aircraftId: id('an aircraft'),
  ata: text('ATA chapter', 10),
  skill: pick(SKILLS, 'a skill'),
  estHours: num('Estimated hours', 0.1),
  documentId: optId,
  section: optText,
  intervalFh: optNum, lastFh: optNum,
  intervalFc: optNum, lastFc: optNum,
  intervalDays: optNum, lastDate: optDate, ...version,
}).superRefine((v, c) => {
  if (v.intervalFh == null && v.intervalFc == null && v.intervalDays == null) c.addIssue({ code: 'custom', path: ['intervalFh'], message: 'Enter at least one limit: hours, cycles or days' });
  const need = (i: number | null, l: unknown, p: string) => { if (i != null && l == null) c.addIssue({ code: 'custom', path: [p], message: 'Required with this limit' }); };
  need(v.intervalFh, v.lastFh, 'lastFh'); need(v.intervalFc, v.lastFc, 'lastFc'); need(v.intervalDays, v.lastDate, 'lastDate');
  if (v.documentId && !v.section) c.addIssue({ code: 'custom', path: ['section'], message: 'Choose a section' });
});

export const packSchema = z.object({
  title: text('Title'),
  aircraftId: id('an aircraft'),
  station: pick(STATIONS, 'a station'),
  plannedStart: date('Start date'), plannedEnd: date('End date'),
  notes: optText,
  dueItemIds: z.array(z.uuid()).default([]), ...version,
}).refine((v) => v.plannedEnd >= v.plannedStart, { path: ['plannedEnd'], message: 'End date must be on or after the start date' });

export const referenceSchema = z.object({ documentId: z.uuid(), section: z.string().min(1) });
/** Gaps are allowed while a pack is a draft; the completeness check reports them. */
export const taskSchema = z.object({
  title: text('Title'),
  ata: optText, zone: optText,
  steps: stepList(z.array(z.string()).max(40).default([])),
  estHours: optNum,
  skill: z.preprocess(blankToNull, z.enum(SKILLS).nullable()),
  requiredForms: z.array(z.enum(FORMS)).nullable().default(null),
  signoffType: z.preprocess(blankToNull, z.enum(keys(SIGNOFF_TYPES)).nullable()),
  references: z.array(referenceSchema).default([]), ...version,
});

export const documentSchema = z.object({
  number: text('Document number', 40).toUpperCase(),
  title: text('Title'),
  type: pick(DOC_TYPES, 'a type'),
  authority: pick(keys(AUTHORITIES), 'an authority'), ...version,
});
export const sectionSchema = z.object({ number: text('Section number', 30), heading: text('Heading'), text: longText('Section text') });
const uniqueSections = (s: { number: string }[]) => new Set(s.map((x) => x.number)).size === s.length;
export const revisionSchema = z.object({
  revision: text('Revision', 12),
  effectiveDate: date('Effective date'),
  summary: longText('Change summary'),
  sections: z.array(sectionSchema).min(1, 'Add at least one section').refine(uniqueSections, 'Section numbers must be different'),
});
export const newDocumentSchema = documentSchema.extend(revisionSchema.shape);

export const defectSchema = z.object({
  title: text('Title'),
  aircraftId: id('an aircraft'),
  taskId: optId,
  ata: text('ATA chapter', 10),
  severity: pick(keys(SEVERITIES), 'a severity'),
  description: longText('Description'), ...version,
});
export const rectifySchema = z.object({ rectification: longText('Rectification') });
export const deferSchema = z.object({ reason: longText('Reason'), limitDate: date('Limit date'), reference: text('Reference', 60) });

export const handoverSchema = z.object({
  date: date('Date'),
  shift: pick(keys(SHIFTS), 'a shift'),
  recipientId: id('who takes over'),
  completed: longText('Completed work'),
  openWork: longText('Open work'),
  blockers: optText, defects: optText, cautions: optText, ...version,
});

export const assignSchema = z.object({ assigneeId: optId, shift: z.preprocess(blankToNull, z.enum(keys(SHIFTS)).nullable()) });
export const entrySchema = z.object({ note: longText('Note'), hours: num('Hours') });
export const reasonSchema = z.object({ reason: longText('Reason') });
export const signSchema = z.object({ attested: z.literal(true, 'Tick the statement to continue'), pin: text('PIN', 12) });
export const resolveFlagSchema = z.object({ resolution: z.enum(['updated', 'no_effect', 'reopen'], 'Choose an outcome'), reason: longText('Reason') });
export const returnSchema = z.object({ findings: z.array(z.object({ taskId: z.uuid(), text: longText('Finding') })).min(1, 'Add at least one finding') });
export const templateSchema = z.object({
  title: text('Title'), ata: optText, zone: optText, skill: pick(SKILLS, 'a skill'),
  steps: stepList(z.array(z.string()).min(1, 'Add at least one step').max(40)), estHours: num('Estimated hours', 0.1),
  requiredForms: z.array(z.enum(FORMS)).default([]), signoffType: pick(keys(SIGNOFF_TYPES), 'a sign-off'),
});
