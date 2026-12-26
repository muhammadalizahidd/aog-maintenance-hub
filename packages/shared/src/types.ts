import type { DefectStatus, DueStatus, HandoverStatus, PackStatus, RevisionStatus, Role, TaskStatus } from './constants.ts';

export interface Page<T> { rows: T[]; total: number }
export interface User { id: string; name: string; role: Role; skills: string[]; authNo: string; authExpiry: string | null; shift: 'early' | 'late'; availableHours: number; active: boolean; version: number }
export interface Person extends User { assignedHours: number; openTasks: number; authExpired: boolean }
export interface Aircraft { id: string; registration: string; type: string; serial: string; fh: number; fc: number; dailyFh: number; dailyFc: number; base: string; active: boolean; version: number; openPacks: number; overdue: number }
export interface DueItem {
  id: string; ref: string; title: string; source: string; aircraftId: string; registration: string; ata: string; skill: string; estHours: number;
  documentId: string | null; section: string; intervalFh: number | null; intervalFc: number | null; intervalDays: number | null;
  lastFh: number | null; lastFc: number | null; lastDate: string | null; version: number;
  status: DueStatus; daysLeft: number; projectedDate: string; limitLabel: string; remainingLabel: string;
  packId: string | null; packNumber: string | null; packStatus: PackStatus | null; taskId: string | null;
}
export interface Gap { taskId: string | null; field: string; label: string }
export interface TaskRef { id: string; documentId: string; documentNumber: string; documentTitle: string; revisionId: string; revision: string; revisionStatus: RevisionStatus; section: string; heading: string; text: string }
export interface Flag {
  id: string; taskId: string; documentId: string; documentNumber: string; section: string; oldRevision: string; newRevision: string; oldText: string; newText: string;
  state: 'open' | 'resolved'; resolution: string | null; reason: string | null; resolvedBy: string | null; resolvedAt: string | null;
}
export interface Attachment { id: string; ownerType: string; ownerId: string; name: string; mime: string; size: number; formType: string | null; uploadedBy: string; createdAt: string }
export interface Signature { id: string; userId: string; name: string; basis: string; attestation: string; superseded: boolean; createdAt: string }
export interface Entry { id: string; userId: string; name: string; note: string; hours: number; createdAt: string }
export interface Task {
  id: string; packId: string; packNumber: string; packStatus: PackStatus; aircraftId: string; registration: string; dueItemId: string | null; seq: number;
  title: string; ata: string; zone: string; steps: { text: string; done: boolean }[]; skill: string | null; estHours: number | null; requiredForms: string[] | null;
  signoffType: 'single' | 'independent' | null; status: TaskStatus; assigneeId: string | null; assigneeName: string | null; shift: 'early' | 'late' | null;
  blockReason: string | null; notRequiredReason: string | null; version: number;
  loggedHours: number; references: TaskRef[]; flags: Flag[]; openFlags: number; signatures: Signature[]; attachments: Attachment[]; entries: Entry[];
  openDefects: number; gaps: Gap[]; submitBlockers: string[];
}
export interface Step { key: string; label: string; role: Role; userId: string | null; userName: string | null; href: string; action?: 'release' | 'submit-review' }
export interface Check { key: string; label: string; ok: boolean; items: { label: string; href: string }[] }
export interface PackSummary {
  id: string; number: string; title: string; aircraftId: string; registration: string; aircraftType: string; station: string; plannedStart: string; plannedEnd: string; status: PackStatus;
  notes: string; cancelReason: string | null; version: number; plannerName: string; taskCount: number; doneCount: number; issues: number; plannedHours: number; loggedHours: number; nextStep: Step | null;
}
export interface PackDetail extends PackSummary { tasks: Task[]; steps: Step[]; checks: Check[]; reviews: { id: string; decision: 'returned' | 'closed'; reviewer: string; findings: { taskId: string; title: string; text: string }[]; createdAt: string }[]; reviewSummary: string | null }
export interface Section { id: string; number: string; heading: string; text: string; changed: boolean }
export interface Revision { id: string; revision: string; effectiveDate: string; summary: string; status: RevisionStatus; sections: Section[]; attachment: Attachment | null }
export interface DocumentSummary { id: string; number: string; title: string; type: string; authority: 'approved' | 'planning'; archived: boolean; version: number; revision: string | null; effectiveDate: string | null; openTasks: number; openFlags: number; draftRevision: string | null; sections: { number: string; heading: string }[] }
export interface TaskLink { id: string; title: string; status: TaskStatus; packId: string; packNumber: string; registration: string; section: string; openFlag: boolean }
export interface DocumentDetail extends DocumentSummary { revisions: Revision[]; tasks: TaskLink[]; impact: TaskLink[] }
export interface Defect {
  id: string; number: string; aircraftId: string; registration: string; taskId: string | null; taskTitle: string | null; packId: string | null; packNumber: string | null; title: string; description: string; ata: string; severity: string; status: DefectStatus;
  rectification: string | null; rectifiedById: string | null; rectifiedBy: string | null; verifiedBy: string | null; deferReason: string | null; deferLimit: string | null; deferRef: string | null; authorId: string; author: string; createdAt: string; version: number; attachments: Attachment[];
}
export interface Handover { id: string; date: string; shift: 'early' | 'late'; status: HandoverStatus; completed: string; openWork: string; blockers: string; defects: string; cautions: string; authorId: string; author: string; recipientId: string; recipient: string; acknowledgedAt: string | null; createdAt: string; version: number }
export interface AuditEvent { id: string; userName: string; role: Role; action: string; recordType: string; recordId: string; recordLabel: string; before: unknown; after: unknown; createdAt: string }
export interface Template { id: string; title: string; ata: string; zone: string; skill: string; steps: string[]; estHours: number; requiredForms: string[]; signoffType: 'single' | 'independent' }
export interface Report {
  due: Record<DueStatus, number>; unplannedOverdue: number; packs: Record<PackStatus, number>; awaiting: number; openDefects: number; openFlags: number;
  hours: { id: string; number: string; registration: string; status: PackStatus; planned: number; logged: number; done: number; total: number }[];
}
export interface Source { label: string; href: string }
export interface Draft { id: string; type: 'handover' | 'review' | 'impact' | 'summary'; title: string; content: string; fields?: Record<string, string>; sources: Source[]; provider: string }
export interface SearchHit { documentId: string; documentNumber: string; title: string; revision: string; section: string; heading: string; excerpt: string; href: string }
export interface Overview {
  today: string; due: Record<DueStatus, number> & { unplanned: number; unplannedOverdue: number; total: number }; forecast: { from: string; to: string; count: number; planned: number }[];
  packs: Record<PackStatus, number>; openPacks: number; draftGaps: number; latePacks: number; livePacks: { id: string; number: string; title: string; registration: string; status: PackStatus; done: number; total: number; plannedEnd: string; issues: number }[];
  tasks: Record<TaskStatus, number>; unassigned: number; flagged: number; toSign: { id: string; packId: string; title: string; packNumber: string; registration: string; by: string | null }[];
  defects: Record<DefectStatus, number>; unresolved: number; majorOpen: number; openDefects: { id: string; number: string; title: string; registration: string; severity: string; status: DefectStatus }[];
  documents: { approved: number; planning: number; drafts: number }; handovers: Record<HandoverStatus, number>;
  fleet: { id: string; registration: string; type: string; base: string; active: boolean; overdue: number; due7: number; openPacks: number; openDefects: number; next: { ref: string; title: string; date: string; status: DueStatus } | null }[];
  team: { id: string; name: string; role: Role; assigned: number; available: number; expired: boolean }[]; people: { active: number; total: number; over: number; expired: number; spare: number };
  hours: { planned: number; logged: number }; work: { done: number; total: number }; changesThisWeek: number; changesByDay: { date: string; count: number }[]; activity: AuditEvent[];
  /** Up to 30 days of each figure, oldest first. */
  history: { days: string[]; figures: Record<string, number[]> };
}
