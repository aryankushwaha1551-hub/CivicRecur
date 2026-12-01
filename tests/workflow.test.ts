import test from 'node:test';
import assert from 'node:assert/strict';
import { analyzeDataset } from '../src/analysis/analyze.ts';
import { loadDemo } from '../src/data/demo.ts';
import { advanceIntervention, compareAfterIntervention, newWorkflow, planIntervention, recordFeedback, validWorkflow, workflowMetrics } from '../src/domain/interventions.ts';
import { clearWorkflow, loadWorkflow, saveWorkflow } from '../src/data/workflowStorage.ts';
import { datasetOf, oracleCoverage, oracleRows, row } from './helpers.ts';

const demo = loadDemo();
const analysis = analyzeDataset(demo);
const id = analysis.alerts[0]!.id;
const empty = newWorkflow(demo.version);
function memoryStorage() {
  const entries = new Map<string, string>();
  return { getItem: (k: string) => entries.get(k) ?? null, setItem: (k: string, v: string) => { entries.set(k, v); }, removeItem: (k: string) => { entries.delete(k); } };
}
test('latest local feedback replaces the previous decision and cannot attach to a different dataset or singleton', () => {
  const feedback = { clusterId: id, decision: 'accept', reason: 'consistent-evidence', on: '2026-11-30' } as const;
  const a = recordFeedback(empty, analysis, feedback);
  const b = recordFeedback(a, analysis, { ...feedback, decision: 'dispute', reason: 'separate-incidents' });
  assert.equal(b.feedback.length, 1);
  assert.equal(workflowMetrics(a).acceptanceRate.value, 1);
  assert.equal(workflowMetrics(b).acceptanceRate.value, 0);
  assert.throws(() => recordFeedback(newWorkflow('other'), analysis, feedback));
  assert.throws(() => recordFeedback(empty, analysis, { ...feedback, clusterId: 'unknown' }));
  assert.equal(workflowMetrics(empty).acceptanceRate.value, null);
});
test('actions require ordered transitions and structured verification, and repeated saves are idempotent', () => {
  const create = () => planIntervention(empty, analysis, id, '2026-11-30', '2026-12-02');
  const planned = create();
  assert.equal(planIntervention(planned, analysis, id, '2026-11-30', '2026-12-02'), planned);
  const changed = planIntervention(planned, analysis, id, '2026-11-30', '2026-12-05');
  assert.equal(changed.actions.length, 1);
  assert.equal(changed.actions[0]?.dueOn, '2026-12-05');
  assert.throws(() => advanceIntervention(planned, id, 'completed', '2026-12-02', 'issue-persists'));
  const started = advanceIntervention(changed, id, 'in-progress', '2026-12-01');
  assert.throws(() => advanceIntervention(started, id, 'completed', '2026-12-02'));
  assert.throws(() => advanceIntervention(started, id, 'completed', '2026-11-30', 'issue-persists'));
  const completed = advanceIntervention(started, id, 'completed', '2026-12-02', 'issue-persists');
  assert.equal(advanceIntervention(completed, id, 'completed', '2026-12-02', 'issue-persists'), completed);
  assert.deepEqual(workflowMetrics(completed).closureRate, { numerator: 1, denominator: 1, value: 1 });
  assert.ok(validWorkflow(completed, demo.version));
  assert.throws(() => planIntervention(empty, analysis, id, '2026-11-30', '2026-11-29'));
  assert.throws(() => advanceIntervention(completed, id, 'in-progress', '2026-12-03'));
});
test('demo storage survives refresh, detects stale updates and supports clear without retaining import data', () => {
  const storage = memoryStorage();
  const next = planIntervention(empty, analysis, id, '2026-11-30', '2026-12-02');
  assert.equal(saveWorkflow(demo, empty, next, storage), 'saved');
  assert.deepEqual(loadWorkflow(demo, storage).state, next);
  assert.equal(saveWorkflow(demo, empty, next, storage), 'saved');
  assert.equal(saveWorkflow(demo, empty, empty, storage), 'conflict');
  const local = datasetOf(oracleRows, oracleCoverage);
  const privateState = newWorkflow(local.version);
  const denied = { getItem() { throw Error(); }, setItem() { throw Error(); }, removeItem() { throw Error(); } };
  assert.equal(saveWorkflow(local, privateState, privateState, denied), 'memory');
  assert.equal(loadWorkflow(local, denied).persistence, 'memory');
  assert.equal(saveWorkflow(demo, empty, next, denied), 'unavailable');
  assert.equal(loadWorkflow(demo, denied).persistence, 'unavailable');
  assert.ok(clearWorkflow(demo, storage));
  assert.deepEqual(loadWorkflow(demo, storage).state, empty);
  assert.equal(validWorkflow({ ...next, rawImportText: 'private' }, demo.version), false);
  assert.equal(validWorkflow({ ...next, actions: [{ ...next.actions[0], task: 'arbitrary free text' }] }, demo.version), false);
});
test('before/after comparison uses matched covered weeks and separates verified action closure from service change', () => {
  const ds = datasetOf(['01','02','06','09','13'].map(d => row(d, '2026-11-' + d, 'School tap has low pressure.')), { from: '2026-11-01', through: '2026-11-30' });
  const a = analyzeDataset(ds, '2026-11-06');
  const cluster = a.clusters[0]!.id;
  const planned = planIntervention(newWorkflow(ds.version), a, cluster, '2026-11-06', '2026-11-08');
  const underway = advanceIntervention(planned, cluster, 'in-progress', '2026-11-07');
  const done = advanceIntervention(underway, cluster, 'completed', '2026-11-08', 'check-completed');
  assert.equal(compareAfterIntervention(ds, done, cluster, '2026-11-14'), null);
  assert.equal(compareAfterIntervention({ ...ds, coverage: null }, done, cluster, '2026-11-15'), null);
  const observed = compareAfterIntervention(ds, done, cluster, '2026-11-15')!;
  assert.equal(observed.before.tickets, 3);
  assert.equal(observed.after.tickets, 2);
  assert.equal(observed.after.through, '2026-11-15');
});
