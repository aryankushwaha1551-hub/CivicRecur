import { isObject, ratio } from './contracts.ts';
import type { Analysis, Dataset, InterventionSuggestion, IssueCluster, Symptom } from './contracts.ts';
import { covers, isCivilDate, shiftDay } from './dates.ts';
import { classify } from '../analysis/classification.ts';
import { issues } from '../analysis/taxonomy.ts';

export const feedbackReasons = ['consistent-evidence', 'separate-incidents', 'missing-context', 'field-check-needed'] as const;
export type FeedbackReason = typeof feedbackReasons[number];
export type Decision = 'accept' | 'dispute' | 'insufficient';
export type Outcome = 'check-completed' | 'issue-persists' | 'follow-up-required';
export interface Feedback { clusterId: string; decision: Decision; reason: FeedbackReason; on: string }
export interface Intervention extends InterventionSuggestion {
  clusterId: string;
  createdOn: string;
  dueOn: string;
  status: 'planned' | 'in-progress' | 'completed';
  startedOn: string | null;
  completedOn: string | null;
  outcome: Outcome | null;
}
export interface Workflow {
  schemaVersion: 1;
  datasetVersion: string;
  feedback: Feedback[];
  actions: Intervention[];
}
export function newWorkflow(datasetVersion: string): Workflow {
  return { schemaVersion: 1, datasetVersion, feedback: [], actions: [] };
}
function requireFinding(state: Workflow, analysis: Analysis, clusterId: string): IssueCluster {
  if (state.datasetVersion !== analysis.datasetVersion) throw new Error('Dataset version mismatch');
  const cluster = analysis.clusters.find(c => c.id === clusterId);
  if (!cluster?.finding) throw new Error('Select a finding with recurring evidence');
  return cluster;
}

export function recordFeedback(state: Workflow, analysis: Analysis, input: Feedback): Workflow {
  requireFinding(state, analysis, input.clusterId);
  if (!isCivilDate(input.on) || !['accept', 'dispute', 'insufficient'].includes(input.decision) || !feedbackReasons.includes(input.reason)) {
    throw new Error('Invalid feedback');
  }
  const { clusterId, decision, reason, on } = input;
  return { ...state, feedback: [...state.feedback.filter(f => f.clusterId !== clusterId), { clusterId, decision, reason, on }] };
}

export function planIntervention(state: Workflow, analysis: Analysis, clusterId: string, createdOn: string, dueOn: string): Workflow {
  const cluster = requireFinding(state, analysis, clusterId);
  if (!isCivilDate(createdOn) || !isCivilDate(dueOn) || dueOn < createdOn) throw new Error('Invalid action dates');
  const existing = state.actions.find(a => a.clusterId === clusterId);
  if (existing) {
    if (existing.dueOn === dueOn) return state;
    if (existing.status === 'completed' || dueOn < (existing.startedOn ?? existing.createdOn)) throw new Error('Cannot reschedule this action');
    return { ...state, actions: state.actions.map(a => a.clusterId === clusterId ? { ...a, dueOn } : a) };
  }
  const action: Intervention = {
    ...issues[cluster.symptom].action, clusterId, createdOn, dueOn, status: 'planned', startedOn: null, completedOn: null, outcome: null
  };
  return { ...state, actions: [...state.actions, action] };
}

export function advanceIntervention(state: Workflow, clusterId: string, status: 'in-progress' | 'completed', on: string, outcome?: Outcome): Workflow {
  const action = state.actions.find(a => a.clusterId === clusterId);
  if (!action || !isCivilDate(on) || on < action.createdOn) throw new Error('Invalid action or event date');
  if (status === 'in-progress' && action.status === status && action.startedOn === on) return state;
  if (status === 'completed' && action.status === status && action.completedOn === on && action.outcome === outcome) return state;
  const next = { ...action };
  if (status === 'in-progress' && action.status === 'planned') {
    next.status = status;
    next.startedOn = on;
  } else if (status === 'completed' && action.status === 'in-progress' && on >= action.startedOn! && isOutcome(outcome)) {
    next.status = status;
    next.completedOn = on;
    next.outcome = outcome;
  } else throw new Error('Invalid transition or missing verification outcome');
  return { ...state, actions: state.actions.map(a => a.clusterId === clusterId ? next : a) };
}
function isOutcome(value: unknown): value is Outcome {
  return value === 'check-completed' || value === 'issue-persists' || value === 'follow-up-required';
}

export function workflowMetrics(state: Workflow) {
  return {
    closureRate: ratio(state.actions.filter(a => a.status === 'completed').length, state.actions.length),
    acceptanceRate: ratio(state.feedback.filter(f => f.decision === 'accept').length, state.feedback.length)
  };
}
export function compareAfterIntervention(dataset: Dataset, state: Workflow, clusterId: string, asOf: string) {
  if (dataset.version !== state.datasetVersion || !isCivilDate(asOf)) throw new Error('Invalid comparison context');
  const completed = state.actions.find(a => a.clusterId === clusterId)?.completedOn;
  if (!completed) return null;
  const beforeStart = shiftDay(completed, -7);
  const afterEnd = shiftDay(completed, 7);
  if (afterEnd > asOf || !covers(dataset.coverage, beforeStart, afterEnd)) return null;
  const dates = dataset.complaints.filter(t => {
    if (t.reportedOn < beforeStart || t.reportedOn > afterEnd || t.reportedOn === completed) return false;
    const c = classify(t.text, t.serviceHint);
    return [t.district, c.department, c.symptom].join('/') === clusterId;
  }).map(t => t.reportedOn);
  const counts = (days: string[]) => ({ tickets: days.length, reportingDays: new Set(days).size });
  return {
    before: { from: beforeStart, through: shiftDay(completed, -1), ...counts(dates.filter(d => d < completed)) },
    after: { from: shiftDay(completed, 1), through: afterEnd, ...counts(dates.filter(d => d > completed)) }
  };
}

// Read structured local state defensively, including after a version migration.
export function validWorkflow(value: unknown, version: string): value is Workflow {
  if (!isObject(value) || Object.keys(value).length !== 4 || value.schemaVersion !== 1 || value.datasetVersion !== version ||
      !Array.isArray(value.actions) || !Array.isArray(value.feedback)) return false;
  function validCluster(key: unknown): key is string {
    if (typeof key !== 'string') return false;
    const [district, dept, symptom, ...rest] = key.split('/');
    return !rest.length && ['Bhopal', 'Indore', 'Sehore'].includes(district ?? '') && !!symptom &&
      Object.hasOwn(issues, symptom) && issues[symptom as Symptom].department === dept;
  }
  const feedbackOk = value.feedback.every(f => isObject(f) && Object.keys(f).length === 4 && validCluster(f.clusterId) && isCivilDate(f.on) &&
    ['accept', 'dispute', 'insufficient'].includes(String(f.decision)) && feedbackReasons.some(reason => reason === f.reason));
  const actionsOk = value.actions.every(a => {
    if (!isObject(a) || Object.keys(a).length !== 10 || !validCluster(a.clusterId) || !isCivilDate(a.createdOn) || !isCivilDate(a.dueOn) || a.dueOn < a.createdOn) return false;
    const allowed = issues[a.clusterId.split('/')[2] as Symptom].action;
    if (a.task !== allowed.task || a.ownerRole !== allowed.ownerRole || a.measure !== allowed.measure) return false;
    if (a.status === 'planned') return a.startedOn === null && a.completedOn === null && a.outcome === null;
    if (!isCivilDate(a.startedOn) || a.startedOn < a.createdOn) return false;
    if (a.status === 'in-progress') return a.completedOn === null && a.outcome === null;
    return a.status === 'completed' && isCivilDate(a.completedOn) && a.completedOn >= a.startedOn && isOutcome(a.outcome);
  });
  return feedbackOk && actionsOk && [value.feedback, value.actions].every(list => new Set(list.map(item => item.clusterId)).size === list.length);
}
