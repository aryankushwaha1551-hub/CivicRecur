import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createAnalysisLimit } from '../server/analysis-limit.ts';
import { createHandler } from '../server/endpoint.ts';
import { confirmationRedirect, confirmationReturn } from '../src/ui/authRedirect.ts';

const supabase = 'https://example.supabase.co';
const token = 'sb_secret_fixture';
const config = { GEMINI_ENABLED: 'true', GEMINI_API_KEY: 'test-model-key' };
const input = { datasetVersion: 'synthetic-mp-2026-11-v1', clusterId: 'Bhopal/water/low-pressure' };
function request(ip = '192.0.2.1', payload: unknown = input) {
  return new Request('https://app.invalid/api/analysis', {
    method: 'POST', headers: { 'content-type': 'application/json', 'x-forwarded-for': ip },
    body: JSON.stringify(payload)
  });
}

test('fresh analysis handlers reserve a common budget for Gemini before making provider calls', async () => {
  const shared = new Map<string, number>();
  let minute = 0;
  let day = 0;
  const transport: typeof fetch = async (url, options) => {
    assert.equal(String(url), supabase + '/rest/v1/rpc/civic_reserve_generation');
    assert.equal(options?.redirect, 'error');
    assert.equal(new Headers(options?.headers).get('apikey'), token);
    const { client_digest: client } = JSON.parse(String(options?.body));
    assert.match(client, /^[a-f0-9]{64}$/u);
    if (minute >= 3 || day >= 20 || (shared.get(client) ?? 0) >= 2) return Response.json(false);
    minute++;
    day++;
    shared.set(client, (shared.get(client) ?? 0) + 1);
    return Response.json(true);
  };
  let modelCalls = 0;
  const model: typeof fetch = async () => { modelCalls++; return new Response(null, { status: 503 }); };
  const fresh = () => createHandler(config, model, true, createAnalysisLimit(supabase, token, 'vercel', transport));
  const responses = await Promise.all(['192.0.2.1', '192.0.2.1', '192.0.2.1', '192.0.2.2', '192.0.2.3']
    .map(ip => fresh()(request(ip))));
  assert.equal(modelCalls, 3);
  assert.equal(responses.filter(r => r.headers.get('cache-control') === 'no-store').length, 5);
  const bodies = await Promise.all(responses.map(r => r.json()));
  assert.equal(bodies.filter(b => b.mode === 'rule-based' && b.reason === 'rate-limited').length, 2);
  shared.clear();
  minute = 0;
  day = 20;
  assert.equal((await (await fresh()(request('192.0.2.4'))).json()).reason, 'rate-limited');
  assert.equal(modelCalls, 3);
});

test('Supabase errors and missing configuration preserve the rule-based fallback without spending model quota', async () => {
  let modelCalls = 0;
  const model: typeof fetch = async () => { modelCalls++; throw new Error('unexpected model call'); };
  let unexpectedFetches = 0;
  const shouldNotFetch: typeof fetch = async () => { unexpectedFetches++; return Response.json(true); };
  for (const [limit, req] of [
    [createAnalysisLimit(undefined, token, 'vercel', shouldNotFetch), request()],
    [createAnalysisLimit(supabase, token, 'vercel', shouldNotFetch), request('')],
    [createAnalysisLimit(supabase, 'sb_publishable_fixture', 'vercel', shouldNotFetch), request()],
    [createAnalysisLimit(supabase, token, 'vercel', async () => { throw new DOMException('timeout', 'TimeoutError'); }), request()],
    [createAnalysisLimit(supabase, token, 'vercel', async () => Response.json({ result: true })), request()],
    [undefined, request()]
  ] as const) {
    const response = await createHandler(config, model, true, limit)(req);
    const result = await response.json();
    assert.equal(result.mode, 'rule-based');
    assert.equal(result.reason, 'limiter-unavailable');
    assert.ok(result.finding.evidence.length >= 2);
  }
  assert.equal(modelCalls, 0);
  assert.equal(unexpectedFetches, 0);
});

test('public analysis rejects private datasets and extra evidence before reserving quota or contacting Gemini', async () => {
  let calls = 0;
  const handler = createHandler(config, async () => { calls++; throw new Error(); }, true,
    async () => { calls++; return 'allowed'; });
  assert.equal((await handler(request(undefined, { ...input, datasetVersion: 'citizen-submissions' }))).status, 404);
  assert.equal((await handler(request(undefined, { ...input, description: 'private grievance' }))).status, 400);
  assert.equal(calls, 0);
});

test('confirmation redirects use the canonical production origin outside loopback development', () => {
  assert.equal(confirmationRedirect('https://preview.vercel.app'), 'https://civicrecur.vercel.app/');
  assert.equal(confirmationRedirect('http://localhost:5173'), 'http://localhost:5173/');
  assert.equal(confirmationRedirect('https://localhost.evil.invalid'), 'https://civicrecur.vercel.app/');
  assert.equal(confirmationReturn(new URL('https://civicrecur.vercel.app/#error_code=otp_expired')), 'failed');
  assert.equal(confirmationReturn(new URL('https://civicrecur.vercel.app/#access_token=fixture&type=signup')), 'signup');
});

test('Vercel headers block inline scripts and framing while allowing the app worker and Supabase Auth', () => {
  const config = JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url), 'utf8'));
  const rules: { source: string; headers: { key: string; value: string }[] }[] = config.headers;
  const headers = new Map(rules.find(rule => rule.source === '/(.*)')?.headers.map(({key, value}) => [key, value]));
  const csp = new Map(headers.get('Content-Security-Policy')?.split('; ').map(directive => {
    const [name, ...values] = directive.split(' ');
    return [name, values.join(' ')];
  }));
  assert.equal(csp.get('default-src'), "'none'");
  assert.equal(csp.get('script-src'), "'self'");
  assert.equal(csp.get('frame-ancestors'), "'none'");
  assert.equal(csp.get('worker-src'), "'self'");
  assert.equal(csp.get('connect-src'), "'self' https://ejeqyaltaxzcsryitxts.supabase.co");
  assert.equal(headers.get('X-Content-Type-Options'), 'nosniff');
  assert.equal(headers.get('X-Frame-Options'), 'DENY');
  assert.equal(headers.get('Strict-Transport-Security'), 'max-age=31536000');
  assert.equal(headers.get('Referrer-Policy'), 'strict-origin-when-cross-origin');
  assert.equal(headers.get('Permissions-Policy'), 'camera=(), microphone=(), geolocation=()');
});

test('complaint views interpolate stored fields as React text', () => {
  for (const [file, expressions] of [
    ['CitizenView', ['c.description', 'activeTracked.description', 'activeTracked.locality', 'confirmed.locality']],
    ['OfficerQueue', ['row.description', 'row.area']]
  ] as const) {
    const source = readFileSync(new URL('../src/ui/views/' + file + '.tsx', import.meta.url), 'utf8');
    assert.doesNotMatch(source, /dangerouslySetInnerHTML|(?:outer|inner)HTML|insertAdjacentHTML/);
    for (const expression of expressions) assert.ok(source.includes('{' + expression + '}'));
  }
});
