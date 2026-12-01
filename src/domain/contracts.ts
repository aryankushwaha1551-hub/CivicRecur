export const DEPARTMENTS = ['water', 'electricity', 'roads', 'sanitation', 'unknown'] as const;
export type Department = typeof DEPARTMENTS[number];
export type KnownDepartment = Exclude<Department, 'unknown'>;
export type District = 'Bhopal' | 'Indore' | 'Sehore' | 'Other';
export type Language = 'hi' | 'en' | 'mixed' | 'unknown';
export type Status = 'open' | 'closed' | 'reopened' | 'unknown';
export type Symptom = 'low-pressure' | 'supply-interruption' | 'pipe-leak' | 'discolored-water'
  | 'power-outage' | 'voltage-fluctuation' | 'potholes' | 'broken-surface'
  | 'missed-collection' | 'blocked-drain';
export interface Coverage { from: string; through: string }

export interface Complaint {
  id: string;
  reportedOn: string;
  district: District;
  text: string;
  language: Language;
  languageSource: 'declared' | 'script-estimate';
  serviceHint: Department | null;
  status: Status;
  firstClosedOn: string | null;
  firstReopenedOn: string | null;
  resolutionText: string;
}

export interface Dataset {
  version: string;
  origin: 'synthetic-demo' | 'local-import';
  coverage: Coverage | null;
  complaints: Complaint[];
}

export interface Classification {
  department: Department;
  symptom: Symptom | null;
  matched: string[];
  details: string[];
  reason: 'symptom-match' | 'department-only' | 'unrecognized' | 'ambiguous' | 'hint-conflict';
}
export interface Resolution {
  note: 'missing' | 'generic' | 'contains-detail' | 'not-assessable';
  reopenEvidence: 'dated-event' | 'reported-status' | 'unknown';
  daysToFirstClosure: number | null;
}

export interface AnalyzedComplaint extends Complaint {
  classification: Classification;
  resolution: Resolution;
}
export interface Ratio { numerator: number; denominator: number; value: number | null }
export interface ResolutionSummary {
  reopenedTickets: number;
  weakClosureRate: Ratio;
  meanDaysToFirstClosure: number | null;
  datedClosures: number;
}
export interface DuplicatePair {
  left: string;
  right: string;
  kind: 'exact' | 'near';
  similarity: number;
  shared: string[];
}
export interface Evidence { complaintId: string; reportedOn: string; excerpt: string }
export interface InterventionSuggestion { ownerRole: string; task: string; measure: string }
export interface Finding {
  source: 'rule-based' | 'human-reviewed-gemini';
  provenance?: { model: string; promptVersion: string; generatedAt: string; reviewedAt: string; reviewerType: 'human'; evidenceDigest: string };
  observation: string;
  hypothesis: string;
  uncertainty: string;
  alternative: string;
  verification: string;
  evidence: Evidence[];
  intervention: InterventionSuggestion;
}
export interface Trend {
  recentDays: number;
  previousDays: number;
  recentTickets: number;
  previousTickets: number;
  coverageComplete: boolean;
  direction: 'increasing' | 'stable' | 'decreasing' | 'unknown';
  emerging: boolean;
}
export interface IssueCluster {
  id: string;
  district: Exclude<District, 'Other'>;
  department: KnownDepartment;
  symptom: Symptom;
  memberIds: string[];
  reportingDays: number;
  recurring: boolean;
  reopenedTickets: number;
  trend: Trend;
  urgency: { level: 'routine' | 'watch' | 'priority'; reasons: string[] };
  finding: Finding | null;
}
export interface Hotspot {
  district: Exclude<District, 'Other'>;
  totalTickets: number;
  recurringTickets: number;
  recurringGroups: number;
  recurringDates: number;
}
export interface Analysis {
  datasetVersion: string;
  analysisVersion: string;
  asOf: string;
  windowStart: string;
  recentStart: string;
  previousStart: string;
  previousEnd: string;
  complaints: AnalyzedComplaint[];
  clusters: IssueCluster[];
  alerts: IssueCluster[];
  hotspots: Hotspot[];
  duplicates: { exact: number; near: number; pairs: DuplicatePair[]; truncated: boolean };
  resolutionByArea: (ResolutionSummary & { district: District; department: Department; tickets: number })[];
  metrics: ResolutionSummary & {
    repeatRate: Ratio;
    repeatLookbackComplete: boolean;
    excludedFromRepeat: number;
  };
}
export const ANALYSIS_VERSION = 'concepts-1.0';
export const DEMO_LABEL = 'Synthetic demo';
export const IMPORT_LABEL = 'Local import · provenance unverified';

export function ratio(numerator: number, denominator: number): Ratio {
  return { numerator, denominator, value: denominator ? numerator / denominator : null };
}

export function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
