import type { Analysis, AnalyzedComplaint, DuplicatePair } from '../domain/contracts.ts';
import { dayNumber } from '../domain/dates.ts';
import { normalize } from '../domain/text.ts';
import { conceptVector, cosine } from './classification.ts';
import { groupRecords } from './groups.ts';

const MAX_EXAMPLES = 200;
export const NEAR_THRESHOLD = 0.85;

export function detectDuplicates(records: AnalyzedComplaint[]): Analysis['duplicates'] {
  const entries = records.map(ticket => ({
    ticket, day: dayNumber(ticket.reportedOn), vector: conceptVector(ticket.classification),
    text: normalize(ticket.text.replaceAll('[redacted]', ''))
  })).sort((a, b) => a.day - b.day || a.ticket.id.localeCompare(b.ticket.id));
  const blocks = groupRecords(entries, ({ ticket }) => ticket.district === 'Other' ? null :
    ticket.district + '/' + ticket.classification.department);
  const pairs: DuplicatePair[] = [];
  let exact = 0;
  let near = 0;
  for (const block of blocks.values()) {
    for (const [index, a] of block.entries()) {
      for (let j = index + 1; j < block.length; j++) {
        const b = block[j]!;
        if (b.day - a.day > 1) break;
        const left = a.ticket.id;
        const right = b.ticket.id;
        if (a.day === b.day && a.text && a.text === b.text) {
          exact++;
          if (pairs.length < MAX_EXAMPLES) pairs.push({ left, right, kind: 'exact', similarity: 1, shared: ['normalized text', 'same date'] });
          continue;
        }
        const ac = a.ticket.classification;
        const bc = b.ticket.classification;
        if (!ac.symptom || ac.symptom !== bc.symptom || !ac.details.some(key => bc.details.includes(key))) continue;
        const similarity = cosine(a.vector, b.vector);
        if (similarity < NEAR_THRESHOLD) continue;
        near++;
        if (pairs.length < MAX_EXAMPLES) {
          pairs.push({ left, right, kind: 'near', similarity, shared: [ac.symptom, ...ac.details.filter(key => bc.details.includes(key))] });
        }
      }
    }
  }
  return { pairs, exact, near, truncated: exact + near > pairs.length };
}
