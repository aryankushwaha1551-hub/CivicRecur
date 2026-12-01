import { ratio } from '../domain/contracts.ts';
import type { AnalyzedComplaint, Complaint, Resolution, ResolutionSummary } from '../domain/contracts.ts';
import { dayNumber } from '../domain/dates.ts';
import { normalize } from '../domain/text.ts';

const boilerplate = new Set([
  'closed', 'done', 'resolved', 'issue resolved', 'complaint closed', 'action taken', 'fixed',
  'कार्य पूर्ण', 'समस्या हल', 'समाधान हो गया', 'निस्तारित', 'बंद', 'कार्रवाई की गई'
].map(normalize));

export function assessResolution(ticket: Complaint, asOf: string, snapshotDay: string): Resolution {
  const current = asOf >= snapshotDay;
  const closed = ticket.firstClosedOn && ticket.firstClosedOn <= asOf ? ticket.firstClosedOn : null;
  const reopened = ticket.firstReopenedOn && ticket.firstReopenedOn <= asOf;
  const knownClosure = closed || (current && (ticket.status === 'closed' || ticket.status === 'reopened'));
  // Notes have no independent timestamp. Never backdate an undated current note.
  const note = normalize(ticket.resolutionText);
  return {
    note: !current || !knownClosure ? 'not-assessable' : !note ? 'missing' : boilerplate.has(note) ? 'generic' : 'contains-detail',
    reopenEvidence: reopened ? 'dated-event' : current && ticket.status === 'reopened' && !ticket.firstReopenedOn ? 'reported-status' : 'unknown',
    daysToFirstClosure: closed ? dayNumber(closed) - dayNumber(ticket.reportedOn) : null
  };
}

export function summarizeResolutions(tickets: AnalyzedComplaint[]): ResolutionSummary {
  const assessed = tickets.map(t => t.resolution).filter(r => r.note !== 'not-assessable');
  const durations = tickets.flatMap(t => t.resolution.daysToFirstClosure ?? []);
  return {
    reopenedTickets: tickets.filter(t => t.resolution.reopenEvidence !== 'unknown').length,
    weakClosureRate: ratio(assessed.filter(r => r.note === 'generic' || r.note === 'missing').length, assessed.length),
    meanDaysToFirstClosure: durations.length ? durations.reduce((sum, n) => sum + n, 0) / durations.length : null,
    datedClosures: durations.length
  };
}
