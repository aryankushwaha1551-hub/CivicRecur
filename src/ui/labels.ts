import type {
  Classification,
  Decision,
  Department,
  FeedbackReason,
  Outcome,
  Ratio,
  Resolution,
  Status,
  Trend,
} from '../foundation.ts';
import { departmentLabels } from '../foundation.ts';

export type UiLang = 'en' | 'hi';

export type NavTab =
  | 'overview'
  | 'explorer'
  | 'clusters'
  | 'intelligence'
  | 'prevention'
  | 'import-eval';

export const navCopy: Record<NavTab, { en: string; hi: string; short: string }> = {
  overview: { en: 'Overview', hi: 'मुख्य सारांश', short: 'Overview' },
  explorer: { en: 'View Complaints', hi: 'शिकायतें देखें', short: 'Complaints' },
  clusters: { en: 'Repeated Problems', hi: 'दोहराई गई समस्याएँ', short: 'Repeated' },
  intelligence: { en: 'Find the Real Problem', hi: 'असली समस्या समझें', short: 'Real Problem' },
  prevention: { en: 'Prevent Future Complaints', hi: 'आगे की रोकथाम', short: 'Prevent' },
  'import-eval': { en: 'Upload Data & Accuracy', hi: 'डेटा अपलोड और जाँच', short: 'Upload & Check' },
};

export function deptLabel(dept: Department, lang: UiLang = 'en'): string {
  const pair = departmentLabels[dept];
  return lang === 'hi' ? `${pair[1]} (${pair[0]})` : pair[0];
}

export function formatRatio(r: Ratio): string {
  if (r.denominator === 0 || r.value === null) return `N/A (0/${r.denominator})`;
  return `${Math.round(r.value * 100)}% (${r.numerator}/${r.denominator})`;
}

export function formatPct(value: number | null): string {
  if (value === null) return 'N/A';
  return `${Math.round(value * 100)}%`;
}

export function statusLabel(status: Status): string {
  switch (status) {
    case 'open': return 'Open';
    case 'closed': return 'Closed';
    case 'reopened': return 'Reopened';
    case 'unknown': return 'Unknown';
  }
}

export function closureNoteLabel(note: Resolution['note']): string {
  switch (note) {
    case 'contains-detail': return 'Contains detail';
    case 'generic': return 'Generic note';
    case 'missing': return 'Missing note';
    case 'not-assessable': return 'Not assessable';
  }
}

export function classificationReasonLabel(reason: Classification['reason']): string {
  switch (reason) {
    case 'symptom-match': return 'Matched bilingual symptom';
    case 'department-only': return 'Department keyword only';
    case 'unrecognized': return 'Unrecognized wording';
    case 'ambiguous': return 'Ambiguous (multiple candidates)';
    case 'hint-conflict': return 'Service hint conflict';
  }
}

export function trendDirectionLabel(trend: Trend): string {
  if (!trend.coverageComplete) return 'Insufficient coverage';
  switch (trend.direction) {
    case 'increasing': return 'Increasing';
    case 'decreasing': return 'Decreasing';
    case 'stable': return 'Stable';
    case 'unknown': return 'Unknown';
  }
}

export const feedbackReasonLabels: Record<FeedbackReason, string> = {
  'consistent-evidence': 'Consistent with evidence',
  'separate-incidents': 'Separate unrelated incidents',
  'missing-context': 'Missing local context',
  'field-check-needed': 'Needs field verification first',
};

export const decisionLabels: Record<Decision, string> = {
  accept: 'Accept finding',
  dispute: 'Dispute finding',
  insufficient: 'Insufficient evidence',
};

export const outcomeLabels: Record<Outcome, string> = {
  'check-completed': 'Field check completed',
  'issue-persists': 'Issue persists after check',
  'follow-up-required': 'Further follow-up required',
};
