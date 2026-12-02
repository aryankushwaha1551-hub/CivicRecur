import test from 'node:test';
import assert from 'node:assert/strict';
import { createHandler } from '../server/endpoint.ts';
import { generateHypothesis } from '../server/gemini.ts';
import { analyzeDataset } from '../src/analysis/analyze.ts';
import { loadDemo } from '../src/data/demo.ts';
import { selectReviewedFinding } from '../src/data/findings.ts';
import { MODEL_ID, evidencePacket, validateInterpretation } from '../src/domain/hypotheses.ts';
import type { Interpretation } from '../src/domain/hypotheses.ts';

const demo = loadDemo();
const analysis = analyzeDataset(demo);
const clusterId = analysis.alerts[0]!.id;
const packet = evidencePacket(analysis, clusterId)!;
const op = 'test-operator-credential-'.repeat(2);
const key = 'test-provider-canary';
const configured = { GEMINI_ENABLED: 'true', HYPOTHESIS_OPERATOR_TOKEN: op, GEMINI_API_KEY: key };
const input = { datasetVersion: demo.version, clusterId };
test('browser analysis validates evidence and handles unavailable credentials and provider failures', async () => {
  const browserRequest = () => request(input, { authorization: '', origin: 'http://localhost' });
  const run = async (secret: string, transport: typeof fetch) =>
    (await createHandler({ GEMINI_ENABLED: 'true', GEMINI_API_KEY: secret }, transport, true, async () => 'allowed')(browserRequest())).json();
  assert.equal((await run('', async () => { throw Error(); })).reason, 'missing-key');
  assert.equal((await run(key, async () => new Response(null, {status: 503}))).reason, 'provider-unavailable');
  assert.equal((await run(key, async () => providerResponse({...interpretation, complaintIds: ['fiction']}))).reason, 'invalid-response');
  assert.equal((await run(key, async () => providerResponse())).mode, 'pending-human');
});
const interpretation: Interpretation = {
  hypothesis: 'A supply scheduling issue could explain the repeated pattern.',
  alternative: 'Separate local restrictions could affect these outlets.',
  uncertainty: 'The reports do not establish the condition of the line.',
  verification: 'Compare the relevant roster with outlet readings.',
  complaintIds: packet.evidence.slice(0, 2).map(e => e.complaintId)
};
function request(body: unknown = input, headers: Record<string, string> = {}) {
  return new Request('http://localhost/api/hypothesis', {
    method: 'POST', headers: { authorization: 'Bearer ' + op, 'content-type': 'application/json', ...headers },
    body: typeof body === 'string' ? body : JSON.stringify(body)
  });
}
function providerResponse(content: unknown = interpretation, finishReason = 'STOP') {
  return Response.json({ candidates: [{ finishReason, content: { parts: [{ text: JSON.stringify(content) }] } }] });
}
test('operator boundary rejects invalid requests without contacting Gemini', async () => {
  let calls = 0;
  const transport: typeof fetch = async () => { calls++; return providerResponse(); };
  const fn = createHandler(configured, transport);
  const cases = [
    [new Request('http://localhost/api/hypothesis'), 405], [request(input, { authorization: '' }), 401],
    [request(input, { authorization: 'Bearer wrong' }), 401], [request(input, { origin: 'https://elsewhere.invalid' }), 403],
    [request(input, { 'content-type': 'text/plain' }), 415], [request('{"cut"'), 400],
    [request('x'.repeat(2049)), 413], [request(input, { 'content-length': '3000' }), 413],
    [request({ ...input, text: 'private imported text' }), 400], [request({ ...input, datasetVersion: 'local-other' }), 404],
    [request({ ...input, clusterId: 'Other/custom' }), 404]
  ] as const;
  for (const [req, expected] of cases) {
    const res = await fn(req);
    assert.equal(res.status, expected);
    assert.equal(res.headers.get('cache-control'), 'no-store');
    const body = await res.text();
    assert.ok(![key, op, 'private imported text', 'stack'].some(secret => body.includes(secret)));
  }
  for (const cfg of [{}, { ...configured, HYPOTHESIS_OPERATOR_TOKEN: 'short' }, { ...configured, GEMINI_ENABLED: 'false' }]) {
    assert.equal((await createHandler(cfg, transport)(request())).status, 503);
  }
  assert.equal(calls, 0);
});

test('server sends only bounded synthetic evidence using the pinned model and returns a pending candidate', async () => {
  let calls = 0;
  const fn = createHandler(configured, async (url, init) => {
    calls++;
    assert.equal(String(url), 'https://generativelanguage.googleapis.com/v1beta/models/' + MODEL_ID + ':generateContent');
    assert.equal(new Headers(init?.headers).get('x-goog-api-key'), key);
    const body = JSON.parse(String(init?.body));
    assert.deepEqual(JSON.parse(body.contents[0].parts[0].text), packet);
    assert.ok(packet.evidence.every(e => [...e.excerpt].length <= 240));
    assert.ok(init?.signal instanceof AbortSignal);
    assert.equal(body.generationConfig.responseMimeType, 'application/json');
    return providerResponse();
  });
  const result = await (await fn(request())).json();
  assert.equal(result.mode, 'pending-human');
  assert.equal(result.candidate.reviewStatus, 'pending-human');
  assert.equal(result.candidate.evidenceDigest.length, 64);
  assert.ok(!JSON.stringify(result).includes(key));
  const second = await (await fn(request())).json();
  assert.equal(second.reason, 'busy');
  assert.equal(calls, 1);
});

test('missing key, provider failures, safety blocks, malformed and ungrounded responses use real local evidence', async () => {
  const cases: [typeof fetch, string][] = [
    [async () => new Response('private upstream diagnostic', { status: 429 }), 'quota'],
    [async () => new Response('private upstream diagnostic', { status: 500 }), 'provider-unavailable'],
    [async () => { throw new DOMException('private upstream diagnostic', 'TimeoutError'); }, 'timeout'],
    [async () => new Response('invalid'), 'invalid-response'],
    [async () => providerResponse(interpretation, 'MAX_TOKENS'), 'invalid-response'],
    [async () => Response.json({ promptFeedback: { blockReason: 'SAFETY' } }), 'invalid-response'],
    [async () => providerResponse({ ...interpretation, complaintIds: ['fiction', 'missing'] }), 'invalid-response'],
    [async () => new Response('x'.repeat(33000)), 'invalid-response']
  ];
  for (const [transport, reason] of cases) {
    const res = await (await createHandler(configured, transport)(request())).json();
    assert.equal(res.mode, 'rule-based');
    assert.equal(res.reason, reason);
    assert.deepEqual(res.finding.evidence, packet.evidence);
    assert.ok(!JSON.stringify(res).includes('private upstream diagnostic'));
  }
  const missing = await (await createHandler({ ...configured, GEMINI_API_KEY: '' })(request())).json();
  assert.equal(missing.reason, 'missing-key');
});

test('model can reference only distinct supplied tickets on separate dates and cannot supply quotes or fabricated totals', () => {
  const first = interpretation.complaintIds[0]!;
  for (const change of [
    { complaintIds: [first, first] }, { complaintIds: [first] }, { complaintIds: [first, 'G999'] },
    { excerpt: 'An invented quote.' }, { hypothesis: 'There are 24 unreported breaks here.' },
    { alternative: interpretation.hypothesis }, { uncertainty: '' }, { verification: 'Penalize the team immediately.' }
  ]) assert.equal(validateInterpretation({ ...interpretation, ...change }, packet), false);
  assert.equal(validateInterpretation(interpretation, { ...packet, evidence: packet.evidence.map(e => ({ ...e, reportedOn: '2026-11-01' })) }), false);
});

test('only a human-approved artifact with matching evidence and provenance can replace the fallback', async () => {
  const generated = await generateHypothesis(packet, key, async () => providerResponse());
  assert.ok('candidate' in generated);
  const { candidate } = generated;
  const entry = { candidate, reviewerType: 'human', decision: 'approved', reviewedAt: candidate.generatedAt };
  for (const invalid of [candidate, { ...entry, decision: 'pending' }, { ...entry, reviewerType: 'automated' },
    { ...entry, candidate: { ...candidate, evidenceDigest: 'stale' } }, { ...entry, reviewedAt: 'yesterday' }]) {
    assert.equal((await selectReviewedFinding(demo, analysis, clusterId, [invalid]))?.source, 'rule-based');
  }
  const reviewed = await selectReviewedFinding(demo, analysis, clusterId, [entry]);
  assert.equal(reviewed?.source, 'human-reviewed-gemini');
  assert.deepEqual(reviewed?.evidence, packet.evidence.slice(0, 2));
  assert.equal(reviewed?.provenance?.model, MODEL_ID);
  const changed = analyzeDataset({ ...demo, complaints: demo.complaints.map(t => ({ ...t, text: t.text + ' Additional context.' })) });
  assert.equal((await selectReviewedFinding(demo, changed, clusterId, [entry]))?.source, 'rule-based');
  assert.equal((await selectReviewedFinding({ ...demo, origin: 'local-import' }, analysis, clusterId, [entry]))?.source, 'rule-based');
});
