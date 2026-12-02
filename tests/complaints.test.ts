import test from 'node:test';
import assert from 'node:assert/strict';
import { createComplaintsHandler } from '../server/complaints.ts';

const config = { url: 'https://test.invalid', key: 'publishable-test-key' };
const input = {district: 'Bhopal', category: 'water', area: 'Ward 5', description: 'पानी नहीं आ रहा है। โทร test@example.com'};
const reference = 'f49dab9f-af4e-4123-b62d-681aa156121a';
function request(method = 'GET', payload?: unknown, query = '', token = 'aaa.bbb.ccc') {
  return new Request('http://localhost/api/complaints' + query, {method,
    headers: {'authorization': 'Bearer ' + token, 'content-type': 'application/json'},
    body: payload === undefined ? undefined : JSON.stringify(payload)});
}

test('citizen submission sends sanitized bilingual input to storage and returns the stored reference', async () => {
  const handler = createComplaintsHandler(config, async (url, options) => {
    if (String(url).endsWith('/auth/v1/user')) return Response.json({id: 'citizen'});
    assert.equal(options?.method, 'POST');
    const payload = JSON.parse(String(options.body));
    assert.match(payload.description, /पानी/u);
    assert.ok(!payload.description.includes('test@example.com'));
    assert.ok(!('citizen_id' in payload));
    return Response.json([{reference, status: 'submitted'}]);
  });
  const response = await handler(request('POST', input));
  assert.equal(response.status, 201);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.equal((await response.json()).complaint.reference, reference);
});

test('invalid input and unauthorized accounts cannot submit or access officer actions', async () => {
  const handler = createComplaintsHandler(config, async url => {
    if (String(url).endsWith('/auth/v1/user')) return Response.json({id: 'citizen', email_confirmed_at: '2026-12-01', user_metadata: {role: 'officer'}});
    if (String(url).includes('/civic_officers')) return Response.json([]);
    assert.fail('Storage mutation must not run');
  });
  assert.equal((await handler(request('GET', undefined, '', 'broken'))).status, 401);
  assert.equal((await handler(request('POST', {...input, district: 'Other'}))).status, 400);
  assert.equal((await handler(request('POST', {...input, status: 'resolved'}))).status, 400);
  assert.equal((await handler(request('PATCH', {reference, status: 'under_review'}))).status, 403);
  assert.equal((await handler(request('GET', undefined, '?scope=officer'))).status, 403);
});

test('verified officer can update status while ordinary history is scoped to the signed-in owner', async () => {
  const handler = createComplaintsHandler(config, async (url, options) => {
    const path = new URL(String(url));
    if (path.pathname.endsWith('/user')) return Response.json({id: 'account', email_confirmed_at: '2026-12-01'});
    if (path.pathname.endsWith('/civic_officers')) return Response.json([{user_id: 'account'}]);
    if (options?.method === 'PATCH') {
      assert.equal(path.searchParams.get('reference'), 'eq.' + reference);
      assert.deepEqual(JSON.parse(String(options.body)), {status: 'under_review'});
    } else assert.equal(path.searchParams.get('citizen_id'), 'eq.account');
    return Response.json([{reference, status: 'under_review'}]);
  });
  for (const req of [request(), request('PATCH', {reference, status: 'under_review'})]) {
    const response = await handler(req);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('cache-control'), 'no-store');
  }
});

test('missing email confirmation and a mismatched membership both deny the officer queue', async () => {
  for (const email_confirmed_at of [null, '2026-12-01']) {
    const handler = createComplaintsHandler(config, async url => {
      if (String(url).endsWith('/user')) return Response.json({id: 'account', email_confirmed_at});
      if (String(url).includes('/civic_officers') && email_confirmed_at) return Response.json([{user_id: 'different-account'}]);
      assert.fail('Unauthorized requests must not reach complaint data');
    });
    assert.equal((await handler(request('GET', undefined, '?scope=officer'))).status, 403);
  }
});

test('an expired or invalid signed session stops before membership and complaint lookups', async () => {
  const calls: string[] = [];
  const handler = createComplaintsHandler(config, async url => {
    calls.push(new URL(String(url)).pathname);
    return new Response(null, { status: 401 });
  });
  for (const req of [request(), request('GET', undefined, '?scope=officer'),
    request('PATCH', { reference, status: 'under_review' })]) {
    assert.equal((await handler(req)).status, 401);
  }
  assert.deepEqual(calls, Array(3).fill('/auth/v1/user'));
});

test('each officer operation rechecks membership and citizen history follows the verified account', async () => {
  let membership = true;
  let complaintCalls = 0;
  const officerToken = 'officer.signed.token';
  const citizenToken = 'citizen.signed.token';
  const handler = createComplaintsHandler(config, async (url, options) => {
    const path = new URL(String(url));
    const token = new Headers(options?.headers).get('authorization');
    const id = token === 'Bearer ' + officerToken ? 'officer' : 'citizen';
    if (path.pathname.endsWith('/user')) return Response.json({ id, email_confirmed_at: '2026-12-01' });
    if (path.pathname.endsWith('/civic_officers')) return Response.json(id === 'officer' && membership ? [{ user_id: id }] : []);
    complaintCalls++;
    const owner = path.searchParams.get('citizen_id');
    if (owner) return Response.json([{ reference: owner }]);
    return Response.json([{ reference }]);
  });
  const queue = (token: string) => handler(request('GET', undefined, '?scope=officer', token));
  const patch = (token: string) => handler(request('PATCH', { reference, status: 'under_review' }, '', token));
  assert.equal((await queue(officerToken)).status, 200);
  assert.equal((await queue(citizenToken)).status, 403);
  assert.equal((await patch(citizenToken)).status, 403);
  membership = false;
  assert.equal((await queue(officerToken)).status, 403);
  assert.equal((await patch(officerToken)).status, 403);
  assert.equal(complaintCalls, 1);
  for (const [token, owner] of [[officerToken, 'officer'], [citizenToken, 'citizen']] as const) {
    const response = await handler(request('GET', undefined, '?citizen_id=eq.other-account', token));
    assert.deepEqual(await response.json(), { complaints: [{ reference: 'eq.' + owner }] });
  }
});

test('storage errors cannot produce a fake reference or success', async () => {
  assert.equal((await createComplaintsHandler({})(request('POST', input))).status, 503);
  const handler = createComplaintsHandler(config, async url =>
    String(url).endsWith('/user') ? Response.json({id: 'citizen'}) : new Response(null, {status: 429}));
  assert.equal((await handler(request('POST', input))).status, 429);
});

test('public sign-in configuration exposes only a Supabase publishable key', async () => {
  const req = () => new Request('https://app.invalid/api/complaints?scope=config');
  const publicKey = 'sb_publishable_test';
  assert.deepEqual(await (await createComplaintsHandler({...config, key: publicKey})(req())).json(),
    {url: config.url, publishableKey: publicKey});
  const rejected = await createComplaintsHandler({...config, key: 'sb_secret_example'})(req());
  assert.equal(rejected.status, 503);
  assert.deepEqual(await rejected.json(), {error: 'complaints_unavailable'});
});
