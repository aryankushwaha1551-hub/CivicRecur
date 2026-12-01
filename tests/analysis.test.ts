import test from 'node:test';
import assert from 'node:assert/strict';
import { classify, semanticSimilarity } from '../src/analysis/classification.ts';
import { analyzeDataset } from '../src/analysis/analyze.ts';
import { loadDemo } from '../src/data/demo.ts';
import { datasetOf, oracleCoverage, oracleRows, row } from './helpers.ts';

test('shared bilingual symptom concepts classify all four departments and mixed-script complaints', () => {
  for (const [text, expected, symptom] of [
    ['नल में दबाव कम है।', 'water', 'low-pressure'], ['morning power cut', 'electricity', 'power-outage'],
    ['सड़क के गड्ढे', 'roads', 'potholes'], ['market में नाली जाम', 'sanitation', 'blocked-drain']
  ]) {
    const result = classify(text!);
    assert.equal(result.department, expected);
    assert.equal(result.symptom, symptom);
    assert.ok(result.matched.length);
  }
});
test('ambiguity, a conflicting service hint and an explicitly negated symptom abstain', () => {
  assert.equal(classify('No low pressure at the tap.').symptom, null);
  assert.equal(classify('नल में दबाव कम नहीं है।').symptom, null);
  assert.equal(classify('No power outage but a blocked drain at the market.').symptom, 'blocked-drain');
  assert.equal(classify('Power cut and potholes.').reason, 'ambiguous');
  assert.equal(classify('Power cut', 'water').reason, 'hint-conflict');
  assert.equal(classify('पेंशन का भुगतान लंबित है।').department, 'unknown');
  assert.equal(classify('No water at the tap.').symptom, 'supply-interruption');
});
test('cross-language similarity uses shared concepts and details and gives empty vectors zero', () => {
  const a = 'The morning market tap has low pressure.';
  const b = 'सुबह बाजार के नल में दबाव कम है।';
  assert.ok(semanticSimilarity(a, b) > .99);
  assert.ok(semanticSimilarity(a, 'A pothole on the road.') < .2);
  assert.equal(semanticSimilarity('unclassified', 'unclassified'), 0);
});
test('hand-counted oracle reconciles volumes, repeat denominator, trend days and reopenings', () => {
  const result = analyzeDataset(datasetOf(oracleRows, oracleCoverage));
  const issue = result.clusters.find(c => c.recurring)!;
  assert.equal(result.complaints.length, 5);
  assert.equal(issue.memberIds.length, 4);
  assert.deepEqual([issue.trend.recentDays, issue.trend.previousDays, issue.trend.emerging], [3, 1, true]);
  assert.deepEqual(result.metrics.repeatRate, { numerator: 3, denominator: 5, value: .6 });
  assert.equal(result.metrics.repeatLookbackComplete, false);
  assert.equal(result.metrics.reopenedTickets, 1);
  assert.deepEqual(result.metrics.weakClosureRate, { numerator: 2, denominator: 2, value: 1 });
  assert.equal(result.metrics.meanDaysToFirstClosure, 1);
  assert.equal(result.hotspots[0]?.recurringTickets, 4);
  assert.equal(issue.urgency.level, 'priority');
  for (const e of issue.finding!.evidence) {
    assert.ok(issue.memberIds.includes(e.complaintId));
    assert.ok(result.complaints.find(t => t.id === e.complaintId)?.text.includes(e.excerpt));
  }
  assert.equal(result.clusters.find(c => !c.recurring)?.finding, null);
});

test('date boundaries, unknown coverage and missing status never manufacture history', () => {
  const ds = datasetOf(oracleRows);
  assert.equal(analyzeDataset(ds, '2026-11-14').alerts.length, 0);
  const dayFour = analyzeDataset(ds, '2026-11-04');
  assert.equal(dayFour.metrics.reopenedTickets, 0);
  assert.equal(dayFour.metrics.datedClosures, 1);
  assert.equal(dayFour.metrics.weakClosureRate.value, null);
  assert.equal(analyzeDataset(ds, '2026-11-05').metrics.reopenedTickets, 1);
  const earlier = analyzeDataset(ds, '2026-11-01');
  assert.equal(earlier.metrics.repeatRate.value, null);
  assert.equal(earlier.metrics.meanDaysToFirstClosure, null);
  assert.throws(() => analyzeDataset(ds, '2026-02-30'));
});

test('alerts compare distinct days with calendar coverage, including a covered zero baseline', () => {
  const series = (days: string[]) => datasetOf(days.map((d, i) => row(String(i), '2026-11-' + d, 'A power cut in the market.')), oracleCoverage);
  for (const [days, expected] of [
    [['08','09','14'], true], [['08','08','14'], false], [['01','07','08','09','14'], false],
    [['07','08','09','14'], true]
  ] as const) {
    const r = analyzeDataset(series([...days]));
    assert.equal(r.alerts.length > 0, expected);
  }
});

test('exact and bilingual near-copy candidates retain independent IDs and respect district, polarity, time and context', () => {
  const ds = datasetOf([
    row('a','2026-11-10','Morning market tap has low pressure.'),
    row('b','2026-11-10','Morning market tap has low pressure!'),
    row('c','2026-11-11','सुबह बाजार के नल में दबाव कम है।'),
    row('d','2026-11-11','सुबह बाजार के नल में दबाव कम है।', { district: 'Sehore' }),
    row('e','2026-11-11','Tap has low pressure.'),
    row('f','2026-11-11','No low pressure at the morning market tap.'),
    row('g','2026-11-20','Morning market tap has low pressure.')
  ]);
  const r = analyzeDataset(ds);
  assert.equal(r.duplicates.exact, 1);
  assert.equal(r.duplicates.near, 2);
  assert.equal(r.complaints.length, 7);
  assert.equal(r.clusters.find(c => c.district === 'Bhopal')?.reportingDays, 3);
});

test('repeat lookup includes prior-window reports exactly 28 days back and excludes older history', () => {
  const list = (prior: string) => datasetOf([row('a', prior, 'A power cut.'), row('b','2026-11-14','Power cuts again.')]);
  assert.equal(analyzeDataset(list('2026-10-17')).metrics.repeatRate.numerator, 1);
  assert.equal(analyzeDataset(list('2026-10-16')).metrics.repeatRate.numerator, 0);
});

test('demo findings reproduce across file order and contain two to six distinct dated source records', () => {
  const demo = loadDemo();
  const a = analyzeDataset(demo);
  assert.deepEqual(analyzeDataset({ ...demo, complaints: [...demo.complaints].reverse() }), a);
  assert.ok(a.alerts.length > 0);
  for (const c of a.clusters.filter(c => c.recurring)) {
    const evidence = c.finding!.evidence;
    assert.equal(new Set(evidence.map(e => e.reportedOn)).size, evidence.length);
    assert.ok(evidence.length >= 2 && evidence.length <= 6);
    assert.ok(c.finding?.alternative && c.finding.uncertainty && c.finding.intervention.measure);
  }
});

test('500 same-day copies have bounded examples, exact totals and no recurrence or alert', () => {
  const ds = datasetOf(Array.from({ length: 500 }, (_, i) => row(String(i), '2026-11-10', 'School tap has low pressure.')));
  const a = analyzeDataset(ds);
  assert.equal(a.duplicates.exact, 124750);
  assert.equal(a.duplicates.pairs.length, 200);
  assert.equal(a.duplicates.truncated, true);
  assert.equal(a.clusters[0]?.recurring, false);
  assert.equal(a.metrics.repeatRate.numerator, 0);
});
