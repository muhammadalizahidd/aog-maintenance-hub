export const ROLES = {
  planner: 'Planner',
  technician: 'Technician',
  certifying_engineer: 'Certifying engineer',
  qa_reviewer: 'QA reviewer',
  viewer: 'Operations viewer',
} as const;
export type Role = keyof typeof ROLES;

export const SKILLS = ['Mechanical', 'Avionics', 'Structures', 'Cabin'] as const;
export const FORMS = ['Inspection record', 'Measurement sheet', 'Torque record', 'Functional test record'] as const;
export const STATIONS = ['Eastmoor', 'Calder Bay', 'Thornwick'] as const;
export const AIRCRAFT_TYPES = ['Merrow 180', 'Merrow T70'] as const;
export const SHIFTS = { early: 'Early', late: 'Late' } as const;
export const SIGNOFF_TYPES = { single: 'One qualified signature', independent: 'Two independent signatures' } as const;
export const SOURCES = {
  programme: 'Maintenance programme',
  directive: 'Airworthiness directive',
  bulletin: 'Service bulletin',
  deferred_defect: 'Deferred defect',
  customer: 'Customer request',
} as const;
export const AUTHORITIES = { approved: 'Approved reference', planning: 'Planning only, non-authoritative' } as const;
export const DOC_TYPES = ['Maintenance manual', 'Procedure', 'Planning note', 'Customer letter'] as const;
export const SEVERITIES = { minor: 'Minor', major: 'Major', critical: 'Critical' } as const;

export type Tone = 'neutral' | 'primary' | 'red' | 'amber' | 'green';
type StatusMap = Record<string, { label: string; tone: Tone }>;

export const DUE_STATUS = {
  overdue: { label: 'Overdue', tone: 'red' },
  due7: { label: 'Due in 7 days', tone: 'amber' },
  due30: { label: 'Due in 30 days', tone: 'green' },
  later: { label: 'Later', tone: 'neutral' },
} satisfies StatusMap;
export type DueStatus = keyof typeof DUE_STATUS;

export const PACK_STATUS = {
  draft: { label: 'Draft', tone: 'neutral' },
  released: { label: 'Released', tone: 'primary' },
  in_progress: { label: 'In progress', tone: 'primary' },
  qa_review: { label: 'QA review', tone: 'amber' },
  closed: { label: 'Closed', tone: 'green' },
  cancelled: { label: 'Cancelled', tone: 'neutral' },
} satisfies StatusMap;
export type PackStatus = keyof typeof PACK_STATUS;

export const TASK_STATUS = {
  not_started: { label: 'Not started', tone: 'neutral' },
  in_progress: { label: 'In progress', tone: 'primary' },
  blocked: { label: 'Blocked', tone: 'red' },
  awaiting_signoff: { label: 'Awaiting sign-off', tone: 'amber' },
  signed: { label: 'Signed', tone: 'green' },
  not_required: { label: 'Not required', tone: 'neutral' },
} satisfies StatusMap;
export type TaskStatus = keyof typeof TASK_STATUS;

export const DEFECT_STATUS = {
  open: { label: 'Open', tone: 'red' },
  rectified: { label: 'Rectified', tone: 'amber' },
  verified: { label: 'Verified', tone: 'green' },
  deferred: { label: 'Deferred', tone: 'amber' },
} satisfies StatusMap;
export type DefectStatus = keyof typeof DEFECT_STATUS;

export const HANDOVER_STATUS = {
  draft: { label: 'Draft', tone: 'neutral' },
  issued: { label: 'Issued', tone: 'amber' },
  acknowledged: { label: 'Acknowledged', tone: 'green' },
} satisfies StatusMap;
export type HandoverStatus = keyof typeof HANDOVER_STATUS;

export const REVISION_STATUS = {
  draft: { label: 'Draft', tone: 'neutral' },
  current: { label: 'Current', tone: 'green' },
  superseded: { label: 'Superseded', tone: 'amber' },
} satisfies StatusMap;
export type RevisionStatus = keyof typeof REVISION_STATUS;

const PERMISSIONS = {
  'planning.manage': ['planner'],
  'documents.manage': ['planner'],
  'reference.manage': ['planner'],
  'task.execute': ['technician', 'certifying_engineer'],
  'defect.raise': ['planner', 'technician', 'certifying_engineer', 'qa_reviewer'],
  'task.sign': ['certifying_engineer'],
  'defect.verify': ['certifying_engineer'],
  'flag.resolve': ['planner', 'certifying_engineer'],
  'qa.decide': ['qa_reviewer'],
  'handover.write': ['planner', 'technician', 'certifying_engineer'],
  'assistant.search': ['planner', 'technician', 'certifying_engineer', 'qa_reviewer', 'viewer'],
  'assistant.use': ['planner', 'technician', 'certifying_engineer', 'qa_reviewer'],
} satisfies Record<string, Role[]>;
export type Permission = keyof typeof PERMISSIONS;
export const can = (role: Role | undefined, p: Permission) => !!role && (PERMISSIONS[p] as Role[]).includes(role);
export const rolesFor = (p: Permission) => (PERMISSIONS[p] as Role[]).map((r) => ROLES[r].toLowerCase()).join(' or ');

export const ATTESTATION =
  'I have reviewed the evidence for this task. My signature is not a release to service.';

/** The revision shown as an example on the front page. Only section 32-41-11 changes. */
export const EXAMPLE_REVISION = {
  document: 'MM-M180-32',
  revision: '15',
  section: '32-41-11',
  summary: 'Section 32-41-11 adds a second look at the attachment points after the aircraft has settled, and a lower wear limit for brake discs.',
  text: 'Make sure the aircraft is chocked and the landing gear locking pins are fitted. Clean the gear attachment points and examine them for cracks, corrosion and loose fasteners. Examine the attachment points again after the aircraft has settled for ten minutes. Measure brake disc wear at three points and record the lowest value. Replace the brake pack if any value is below 4.0 units. Check the torque link pins for play and record the result.',
};
