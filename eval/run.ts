import { createHash } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import cases from './fixtures/classification.json' with { type: 'json' };
import { classify } from '../src/analysis/classification.ts';
import { ANALYSIS_VERSION, DEPARTMENTS } from '../src/domain/contracts.ts';
import type { Department } from '../src/domain/contracts.ts';
import { classificationMetrics } from './metrics.ts';

const predictions = cases.map(([language, label, text], index) => {
  if (!language || !DEPARTMENTS.some(dept => dept === label) || !text) throw new Error('Invalid evaluation case');
  return { id: 'E' + String(index + 1).padStart(2, '0'), language, expected: label as Department, predicted: classify(text).department };
});
const result = classificationMetrics(predictions);
const report = {
  source: 'Labeled synthetic evaluation', fixtureVersion: 'departments-v1', analysisVersion: ANALYSIS_VERSION,
  fixtureSha256: createHash('sha256').update(JSON.stringify(cases)).digest('hex'), ...result,
  languages: ['hi', 'en', 'mixed'].map(language => {
    const slice = classificationMetrics(predictions.filter(p => p.language === language));
    return { language, samples: slice.samples, correct: slice.correct, macro: slice.macro };
  }),
  errors: predictions.filter(r => r.expected !== r.predicted)
};
const folder = new URL('../data/evaluation/', import.meta.url);
await mkdir(folder, { recursive: true });
await writeFile(new URL('classification.json', folder), JSON.stringify(report, null, 2) + '\n');
console.log('Synthetic evaluation: %d/%d department labels matched.', result.correct, result.samples);
console.table(result.perClass);
console.log('Macro', result.macro, 'Micro', result.micro);
console.log('Misclassified fixture IDs:', report.errors.map(e => e.id).join(', ') || 'none');
