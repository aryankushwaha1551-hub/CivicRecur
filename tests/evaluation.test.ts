import test from 'node:test';
import assert from 'node:assert/strict';
import fixtures from '../eval/fixtures/classification.json' with { type: 'json' };
import saved from '../data/evaluation/classification.json' with { type: 'json' };
import { classificationMetrics } from '../eval/metrics.ts';
import { classify } from '../src/analysis/classification.ts';
import { ANALYSIS_VERSION, DEPARTMENTS } from '../src/domain/contracts.ts';
import type { Department } from '../src/domain/contracts.ts';
import { loadDemo } from '../src/data/demo.ts';

test('precision, recall and F1 use independently hand-counted multiclass errors and expose missing denominators', () => {
  const result = classificationMetrics([
    { id: 'x', language: 'hi', expected: 'water', predicted: 'water' },
    { id: 'y', language: 'en', expected: 'water', predicted: 'roads' },
    { id: 'z', language: 'en', expected: 'electricity', predicted: 'roads' }
  ]);
  const water = result.perClass.find(c => c.department === 'water')!;
  assert.deepEqual([water.tp, water.fp, water.fn, water.precision, water.recall, water.f1], [1, 0, 1, 1, .5, 2/3]);
  assert.equal(result.perClass.find(c => c.department === 'electricity')?.precision, null);
  assert.equal(result.macro.f1, 1/3);
  assert.equal(result.micro.precision, 1/3);
  assert.equal(classificationMetrics([]).macro.f1, null);
});
test('bundled evaluation is reproducible from separate labeled examples and matches the shipped analysis version', () => {
  const demoTexts = new Set(loadDemo().complaints.map(t => t.text));
  const rows = fixtures.map(([language, expected, text], index) => {
    assert.ok(text && !demoTexts.has(text));
    assert.ok(language && DEPARTMENTS.some(d => d === expected));
    return { id: String(index), language, expected: expected as Department, predicted: classify(text).department };
  });
  const observed = classificationMetrics(rows);
  assert.equal(saved.analysisVersion, ANALYSIS_VERSION);
  assert.equal(saved.samples, rows.length);
  assert.equal(saved.correct, observed.correct);
  assert.deepEqual(saved.perClass, observed.perClass);
  assert.deepEqual(saved.macro, observed.macro);
  assert.deepEqual(saved.micro, observed.micro);
  assert.equal(saved.errors.length, rows.filter(r => r.expected !== r.predicted).length);
});
