import assert from 'node:assert/strict';
import type { Coverage } from '../src/domain/contracts.ts';
import { commitImport, previewImport } from '../src/ingest/import.ts';

export function row(id: string, day: string, text: string, extras: Record<string, string> = {}) {
  return { ticket_id: id, reported_on: day, district: 'Bhopal', text, ...extras };
}
export function datasetOf(rows: unknown[], coverage: Coverage | null = null) {
  const preview = previewImport(JSON.stringify(rows), 'json');
  assert.equal(preview.fatal, null);
  assert.deepEqual(preview.problems, []);
  return commitImport(preview, coverage);
}
export const oracleRows = [
  row('A', '2026-11-03', 'Low pressure at the tap.', { first_closed_on: '2026-11-04', first_reopened_on: '2026-11-05', status: 'reopened' }),
  row('B', '2026-11-08', 'सुबह नल में दबाव कम है।'),
  row('B', '2026-11-08', 'सुबह नल में दबाव कम है।'),
  row('C', '2026-11-10', 'The evening tap has weak pressure.', { status: 'closed', resolution_text: 'Resolved.' }),
  row('D', '2026-11-13', 'There is a thin trickle at the school tap.'),
  row('E', '2026-11-13', 'Dirty water in the tank.', { district: 'Indore' })
];
export const oracleCoverage = { from: '2026-11-01', through: '2026-11-14' };
