import { ANALYSIS_VERSION, ratio } from '../domain/contracts.ts';
import type { Analysis, AnalyzedComplaint, Dataset, Evidence, Hotspot, IssueCluster, Symptom, Trend } from '../domain/contracts.ts';
import { covers, isCivilDate, shiftDay } from '../domain/dates.ts';
import { classify } from './classification.ts';
import { detectDuplicates } from './duplicates.ts';
import { assessResolution, summarizeResolutions } from './resolution.ts';
import { issues } from './taxonomy.ts';
import { groupRecords } from './groups.ts';

export function groupKey(ticket: AnalyzedComplaint): string | null {
  const { department, symptom } = ticket.classification;
  return ticket.district !== 'Other' && department !== 'unknown' && symptom
    ? [ticket.district, department, symptom].join('/') : null;
}

function selectEvidence(members: AnalyzedComplaint[]): Evidence[] {
  const dates = new Map<string, AnalyzedComplaint>();
  for (const member of members) if (!dates.has(member.reportedOn)) dates.set(member.reportedOn, member);
  const candidates = [...dates.values()];
  const count = Math.min(6, candidates.length);
  return Array.from({ length: count }, (_, index) => {
    const ticket = candidates[Math.round(index * (candidates.length - 1) / Math.max(1, count - 1))]!;
    return { complaintId: ticket.id, reportedOn: ticket.reportedOn, excerpt: [...ticket.text].slice(0, 240).join('') };
  });
}

function trendFor(members: AnalyzedComplaint[], recentStart: string, previousStart: string, coverageComplete: boolean): Trend {
  const recent = members.filter(m => m.reportedOn >= recentStart);
  const previous = members.filter(m => m.reportedOn >= previousStart && m.reportedOn < recentStart);
  const recentDays = new Set(recent.map(m => m.reportedOn)).size;
  const previousDays = new Set(previous.map(m => m.reportedOn)).size;
  const delta = recentDays - previousDays;
  return {
    recentDays, previousDays, recentTickets: recent.length, previousTickets: previous.length, coverageComplete,
    direction: !coverageComplete ? 'unknown' : delta > 0 ? 'increasing' : delta < 0 ? 'decreasing' : 'stable',
    emerging: coverageComplete && recentDays >= 3 && delta >= 2
  };
}

function makeCluster(id: string, members: AnalyzedComplaint[], trend: Trend): IssueCluster {
  const first = members[0]!;
  const symptom = first.classification.symptom as Symptom;
  const issue = issues[symptom];
  const reportingDays = new Set(members.map(m => m.reportedOn)).size;
  const recurring = reportingDays >= 2;
  const reopenedTickets = members.filter(m => m.resolution.reopenEvidence !== 'unknown').length;
  const reasons: string[] = [];
  if (recurring) reasons.push('Reports on at least two distinct dates in the 28-day window.');
  if (trend.emerging) reasons.push('At least three recent reporting days and an increase of two or more over the previous week.');
  if (reopenedTickets) reasons.push('At least one ticket has an explicit reopening signal.');
  const level = trend.emerging && reopenedTickets > 0 ? 'priority' : reasons.length ? 'watch' : 'routine';
  if (!reasons.length) reasons.push('No recurrence, emerging trend or explicit reopening signal in this window.');
  return {
    id, district: first.district as IssueCluster['district'], department: issue.department, symptom,
    memberIds: members.map(m => m.id), reportingDays, recurring, reopenedTickets, trend, urgency: { level, reasons },
    finding: recurring ? {
      source: 'rule-based',
      observation: members.length + ' tickets describe ' + issue.label[0].toLowerCase() + ' in ' + first.district + ' on ' + reportingDays + ' distinct reporting days.',
      hypothesis: issue.mechanism, uncertainty: 'District-level reports cannot establish a common asset or the physical cause.',
      alternative: issue.alternative, verification: issue.action.task, intervention: { ...issue.action },
      evidence: selectEvidence(members)
    } : null
  };
}

function districtTotals(tickets: AnalyzedComplaint[], clusters: IssueCluster[]): Hotspot[] {
  const recurring = new Set(clusters.filter(c => c.recurring).flatMap(c => c.memberIds));
  const districts = ['Bhopal', 'Indore', 'Sehore'] as const;
  return districts.map(district => {
    const all = tickets.filter(t => t.district === district);
    const repeated = all.filter(t => recurring.has(t.id));
    return {
      district, totalTickets: all.length, recurringTickets: repeated.length, recurringDates: new Set(repeated.map(t => t.reportedOn)).size,
      recurringGroups: clusters.filter(c => c.district === district && c.recurring).length
    };
  }).sort((a, b) => b.recurringTickets - a.recurringTickets || a.district.localeCompare(b.district));
}

export function analyzeDataset(dataset: Dataset, selectedDay?: string): Analysis {
  const latestEvent = dataset.complaints.reduce((latest, t) =>
    [latest, t.reportedOn, t.firstClosedOn ?? '', t.firstReopenedOn ?? ''].sort().at(-1)!, '');
  const asOf = selectedDay ?? dataset.coverage?.through ?? latestEvent;
  if (!isCivilDate(asOf)) throw new Error('Select a valid analysis date');
  const snapshotDay = dataset.coverage && dataset.coverage.through > latestEvent ? dataset.coverage.through : latestEvent;
  const windowStart = shiftDay(asOf, -27);
  const lookbackStart = shiftDay(windowStart, -28);
  const recentStart = shiftDay(asOf, -6);
  const previousStart = shiftDay(asOf, -13);
  const coverageComplete = covers(dataset.coverage, previousStart, asOf);
  const history = dataset.complaints.filter(t => t.reportedOn >= lookbackStart && t.reportedOn <= asOf)
    .map(t => ({ ...t, classification: classify(t.text, t.serviceHint), resolution: assessResolution(t, asOf, snapshotDay) }))
    .sort((a, b) => a.reportedOn.localeCompare(b.reportedOn) || a.id.localeCompare(b.id));
  const complaints = history.filter(t => t.reportedOn >= windowStart);
  const groups = groupRecords(complaints, groupKey);
  const clusters = [...groups].map(([id, members]) =>
    makeCluster(id, members, trendFor(members, recentStart, previousStart, coverageComplete)))
    .sort((a, b) => Number(b.trend.emerging) - Number(a.trend.emerging) || b.reportingDays - a.reportingDays || a.id.localeCompare(b.id));
  const datesByGroup = new Map<string, Set<string>>();
  for (const t of history) {
    const key = groupKey(t);
    if (key === null) continue;
    const dates = datesByGroup.get(key) ?? new Set<string>();
    dates.add(t.reportedOn);
    datesByGroup.set(key, dates);
  }
  const eligible = complaints.filter(t => groupKey(t) !== null);
  const repeats = eligible.filter(t => {
    const start = shiftDay(t.reportedOn, -28);
    return [...datesByGroup.get(groupKey(t)!)!].some(date => date >= start && date < t.reportedOn);
  });
  const areas = groupRecords(complaints, t => t.district + '/' + t.classification.department);
  return {
    datasetVersion: dataset.version, analysisVersion: ANALYSIS_VERSION, asOf, windowStart, recentStart, previousStart,
    previousEnd: shiftDay(recentStart, -1), complaints, clusters, alerts: clusters.filter(c => c.trend.emerging),
    hotspots: districtTotals(complaints, clusters), duplicates: detectDuplicates(complaints),
    resolutionByArea: [...areas.values()].map(tickets => ({
      district: tickets[0]!.district, department: tickets[0]!.classification.department,
      tickets: tickets.length, ...summarizeResolutions(tickets)
    })),
    metrics: {
      repeatRate: ratio(repeats.length, eligible.length), repeatLookbackComplete: covers(dataset.coverage, lookbackStart, asOf),
      excludedFromRepeat: complaints.length - eligible.length,
      ...summarizeResolutions(complaints)
    }
  };
}
