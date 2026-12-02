// Run after pnpm.cmd build with node tests/officer-browser-check.mjs on Windows with Edge.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { mkdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

let responseMode = 'denied';
let authorize;
let exchange;
let release;
const { headers: [headerRule], rewrites } = JSON.parse(readFileSync('vercel.json', 'utf8'));
let authConfigRequests = 0;
const server = createServer(async (req, res) => {
  for (const { key, value } of headerRule.headers) res.setHeader(key, value);
  const origin = 'http://127.0.0.1:' + server.address().port;
  if (req.url.startsWith('/auth/v1/authorize?')) {
    authorize = new URL(req.url, origin).searchParams;
    res.writeHead(302, { location: '/?code=fixture-code' });
    return res.end();
  }
  if (req.url.startsWith('/auth/v1/token?grant_type=pkce')) {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    exchange = JSON.parse(Buffer.concat(chunks).toString());
    res.setHeader('content-type', 'application/json');
    return res.end(JSON.stringify({ token_type: 'bearer', access_token: 'citizen.test.token', refresh_token: 'fixture',
      expires_in: 3600, user: { id: 'citizen', app_metadata: { provider: 'google' }, user_metadata: { role: 'officer' } } }));
  }
  if (req.url.startsWith('/api/complaints')) {
    const reply = (status, body) => { res.writeHead(status, {'content-type': 'application/json'}); res.end(JSON.stringify(body)); };
    if (req.url.endsWith('scope=config')) {
      authConfigRequests++;
      return reply(200, { url: origin, publishableKey: 'sb_publishable_fixture' });
    }
    if (responseMode === 'expired') return reply(401, { error: 'authentication_required' });
    if (responseMode === 'paused') await new Promise(resolve => { release = resolve; });
    if (responseMode === 'unavailable') return reply(503, { error: 'complaints_unavailable' });
    if (responseMode === 'write-denied' && req.method === 'PATCH') return reply(403, { error: 'officer_required' });
    if (responseMode === 'denied' || req.headers.authorization !== 'Bearer officer.test.token') return reply(403, { error: 'officer_required' });
    return reply(200, { complaints: [{ reference: 'private-reference', district: 'Bhopal', area: 'Ward', category: 'water', description: 'Private fixture description', status: 'submitted', created_at: '2026-12-01' }] });
  }
  try {
    const pathname = new URL(req.url, 'http://localhost').pathname;
    const file = pathname === '/' ? '/index.html' : rewrites.find(rule => rule.source === pathname)?.destination ?? pathname;
    assert.match(file, /^\/(?:index\.html|assets\/[\w.-]+)$/);
    res.setHeader('content-type', file.endsWith('.js') ? 'text/javascript' : file.endsWith('.css') ? 'text/css' : 'text/html');
    res.end(readFileSync('dist' + file));
  } catch { res.writeHead(404); res.end(); }
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const profile = resolve('.cache', 'officer-browser-' + process.pid);
mkdirSync(profile, {recursive: true});
const edge = spawn('C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', [
  '--headless=new', '--disable-gpu', '--disable-background-networking', '--no-first-run', '--remote-debugging-port=0',
  '--user-data-dir=' + profile, 'about:blank'
], { stdio: 'ignore', windowsHide: true });
const until = async (fn, label) => {
  for (let i = 0; i < 150; i++) {
    const result = await fn();
    if (result) return result;
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  throw new Error('Timed out: ' + label);
};
let socket;
try {
  const port = await until(() => {
    try { return readFileSync(resolve(profile, 'DevToolsActivePort'), 'utf8').split(/\r?\n/)[0]; } catch {}
  }, 'Edge debugger');
  const targets = await (await fetch('http://127.0.0.1:' + port + '/json/list')).json();
  socket = new WebSocket(targets.find(target => target.type === 'page').webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    socket.addEventListener('open', resolve, { once: true });
    socket.addEventListener('error', reject, { once: true });
  });
  let id = 0;
  const cdp = (method, params = {}) => new Promise((resolve, reject) => {
    const current = ++id;
    const receive = event => {
      const message = JSON.parse(event.data);
      if (message.id !== current) return;
      socket.removeEventListener('message', receive);
      if (message.error) reject(Error(message.error.message)); else resolve(message.result);
    };
    socket.addEventListener('message', receive);
    socket.send(JSON.stringify({id: current, method, params}));
  });
  const evaluate = async expression => {
    const response = await cdp('Runtime.evaluate', { expression, returnByValue: true });
    if (response.exceptionDetails) throw Error('Browser evaluation failed: ' + expression);
    return response.result.value;
  };
  const text = () => evaluate('document.body.innerText');
  const contains = value => until(async () => (await text()).includes(value), value);
  const click = value => evaluate(`[...document.querySelectorAll('button')].find(button => button.textContent.includes(${JSON.stringify(value)})).click()`);
  const session = (account) => ({
    access_token: account + '.test.token', refresh_token: account + '-refresh', expires_at: Math.floor(Date.now()/1000) + 3600,
    user: { id: account, user_metadata: { role: 'officer' } }
  });
  const key = 'sb-127-auth-token';
  const switchTo = account => evaluate(`(() => {
    const session = ${JSON.stringify(session(account))};
    localStorage.setItem('${key}', JSON.stringify(session));
    window.fixtureChannel ??= new BroadcastChannel('${key}');
    window.fixtureChannel.postMessage({ event: 'SIGNED_IN', session });
  })()`);
  const base = 'http://127.0.0.1:' + server.address().port;
  const checkPolicyLinks = async () => assert.equal(await evaluate(
    "Boolean(document.querySelector('nav[aria-label=Legal] a[href=\"/privacy\"]') && document.querySelector('nav[aria-label=Legal] a[href=\"/terms\"]'))"
  ), true);
  for (const [path, title] of [['/privacy', 'Privacy Policy'], ['/terms', 'Terms of Service']]) {
    await cdp('Page.navigate', {url: base + path});
    for (let load = 0; load < 2; load++) {
      await until(() => evaluate(`document.querySelector('h1')?.textContent === ${JSON.stringify(title)}`), title);
      assert.match(await text(), /independent prototype/);
      await checkPolicyLinks();
      if (path === '/privacy') {
        assert.equal(await evaluate("Boolean(document.querySelector('a[href$=\"CivicRecur/issues\"]'))"), false);
        if (process.env.VITE_SUPPORT_EMAIL) {
          assert.equal(await evaluate("document.querySelector('article a[href^=\"mailto:\"]')?.getAttribute('href')"),
            'mailto:' + process.env.VITE_SUPPORT_EMAIL);
        }
      }
      if (!load) await cdp('Page.reload');
    }
  }
  assert.equal(authConfigRequests, 0);
  await cdp('Page.navigate', {url: base});
  await contains('Open Officer Dashboard');
  await checkPolicyLinks();
  await switchTo('citizen');
  responseMode = 'paused';
  await click('Open Officer Dashboard');
  await contains('Checking officer access');
  assert.doesNotMatch(await text(), /Incoming citizen complaints|Private fixture/);
  await until(() => release, 'paused queue');
  responseMode = 'denied'; release();
  await contains('Access requires approval');
  assert.doesNotMatch(await text(), /Incoming citizen complaints|Private fixture/);
  responseMode = 'allowed';
  await switchTo('officer');
  await contains('Private fixture description');
  await switchTo('citizen');
  await contains('Access requires approval');
  assert.doesNotMatch(await text(), /Incoming citizen complaints|Private fixture/);
  await switchTo('officer');
  await contains('Private fixture description');
  responseMode = 'unavailable';
  await click('Refresh queue');
  await contains('Complaint service is unavailable');
  assert.doesNotMatch(await text(), /Incoming citizen complaints|Private fixture/);
  responseMode = 'allowed';
  await click('Check access again');
  await contains('Private fixture description');
  responseMode = 'write-denied';
  await click('Move to Under Review');
  await contains('Access requires approval');
  assert.doesNotMatch(await text(), /Incoming citizen complaints|Private fixture/);
  responseMode = 'allowed';
  await click('Check access again');
  await contains('Private fixture description');
  responseMode = 'denied';
  await evaluate('window.dispatchEvent(new Event("focus"))');
  await contains('Access requires approval');
  assert.doesNotMatch(await text(), /Incoming citizen complaints|Private fixture/);
  await click('Open public synthetic demo');
  await contains('Public analytics demo');
  assert.doesNotMatch(await text(), /Private fixture/);
  responseMode = 'allowed';
  await click('Switch Role');
  await click('Open Officer Dashboard');
  await contains('Private fixture description');
  await evaluate(`(() => {
    const fetch = window.fetch;
    window.fetch = (input, init) => String(input).includes('/auth/v1/logout')
      ? new Promise(resolve => { window.finishLogout = () => resolve(new Response(null, { status: 204 })); })
      : fetch(input, init);
  })()`);
  await click('Sign out');
  await contains('Signing out');
  assert.doesNotMatch(await text(), /Incoming citizen complaints|Private fixture/);
  await until(() => evaluate('typeof window.finishLogout === "function"'), 'pending logout');
  await evaluate('window.finishLogout()');
  await contains('Choose how you want to use the platform');
  responseMode = 'expired';
  await switchTo('citizen');
  await click('Continue as Citizen');
  await contains('Your session expired. Sign in again to access your complaints.');
  await evaluate(`localStorage.removeItem('${key}')`);
  await cdp('Page.navigate', {url: 'http://127.0.0.1:' + server.address().port + '/?error_code=otp_expired&fixture=1'});
  await contains('This confirmation link is invalid or expired.');
  await checkPolicyLinks();
  await evaluate(`(() => {
    const fetch = window.fetch;
    window.fetch = (input, init) => {
      if (!String(input).includes('/auth/v1/resend')) return fetch(input, init);
      window.resendRequest = { url: String(input), body: JSON.parse(init.body) };
      return Promise.resolve(Response.json({}));
    };
    document.querySelector('input[name=email]').value = 'fixture@example.invalid';
  })()`);
  await click('Resend confirmation email');
  await contains('check your inbox for a new link');
  const resent = await evaluate('window.resendRequest');
  assert.equal(resent.body.email, 'fixture@example.invalid');
  assert.equal(resent.body.type, 'signup');
  assert.equal(new URL(resent.url).searchParams.get('redirect_to'), 'http://127.0.0.1:' + server.address().port + '/');
  await click('Back');
  await click('Open Officer Dashboard');
  await contains('Officer sign in');
  await checkPolicyLinks();
  responseMode = 'denied';
  await until(() => evaluate("[...document.querySelectorAll('button')].some(b => b.textContent.includes('Continue with Google') && !b.disabled)"), 'Google ready');
  await click('Continue with Google');
  await contains('Access requires approval');
  assert.equal(authorize.get('provider'), 'google');
  assert.equal(authorize.get('scopes'), 'openid email profile');
  assert.equal(authorize.get('redirect_to'), 'http://127.0.0.1:' + server.address().port + '/');
  assert.ok(authorize.get('code_challenge'));
  assert.equal(exchange.auth_code, 'fixture-code');
  assert.ok(exchange.code_verifier);
  assert.doesNotMatch(await text(), /Incoming citizen complaints|Private fixture/);
  await cdp('Page.navigate', {url: 'http://127.0.0.1:' + server.address().port + '/?error=access_denied'});
  await contains('Sign-in was cancelled.');
  assert.doesNotMatch(await text(), /Incoming citizen complaints|Private fixture/);
  await cdp('Page.navigate', {url: 'http://127.0.0.1:' + server.address().port + '/?code=missing-verifier'});
  await contains('This sign-in link could not be verified.');
  assert.doesNotMatch(await text(), /Incoming citizen complaints|Private fixture/);
  console.log('Browser passed: public policy links, direct loads and refreshes, Google PKCE callback, citizen access denial, cancellation, invalid callback, session switching, revocation, logout and email resend.');
} finally {
  socket?.close();
  edge.kill();
  server.closeAllConnections();
  server.close();
}
