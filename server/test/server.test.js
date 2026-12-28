import assert from 'node:assert/strict';
import { afterEach, beforeEach, test } from 'node:test';
import { createApp } from '../src/app.js';
import { NO_REPORT, Store } from '../src/store.js';

const PASSWORD = 'correct horse battery';
const TO = '+9647701234567';
let store, server, base, clock, cookie;

beforeEach(async () => {
  clock = Date.now();
  store = new Store(':memory:', { now: () => clock });
  await store.setPassword(PASSWORD);
  server = createApp({ store });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${server.address().port}`;
  cookie = null;
});
afterEach(async () => {
  server.closeAllConnections();
  await new Promise((resolve) => server.close(resolve));
  store.close();
});

async function call(method, path, { body, token, headers = {}, signal } = {}) {
  const res = await fetch(base + path, {
    method,
    signal,
    headers: {
      ...(method === 'POST' && { 'content-type': 'application/json' }),
      ...(token && { authorization: `Bearer ${token}` }),
      ...(cookie && { cookie }),
      ...headers,
    },
    body: method === 'POST' ? JSON.stringify(body ?? {}) : undefined,
  });
  const text = await res.text();
  return { status: res.status, headers: res.headers, body: text ? JSON.parse(text) : null };
}
const post = (path, body, token) => call('POST', path, { body, token });
const next = (token, wait = 0) => call('GET', `/device/next?wait=${wait}`, { token });

async function login() {
  const res = await post('/dash/login', { password: PASSWORD });
  cookie = res.headers.get('set-cookie').split(';')[0];
}
async function pair() {
  const { code } = store.createPairCode();
  return (await post('/device/pair', { code, name: 'Test phone' })).body.token;
}
async function sendOne(phone) {
  const { body } = await next(phone);
  await post('/device/claim', { id: body.id }, phone);
  await post('/device/report', { id: body.id, status: 'sent' }, phone);
  return body.id;
}

test('a message goes from the API to the phone and its status comes back', async () => {
  const api = store.createApiToken();
  const phone = await pair();
  const sent = await post('/api/send', { to: '+964 770 123 4567', text: 'عيد ميلاد سعيد' }, api);
  assert.equal(sent.status, 202);
  assert.equal(sent.body.status, 'queued');

  const message = (await next(phone)).body;
  assert.deepEqual(message, { id: sent.body.id, to: TO, text: 'عيد ميلاد سعيد' });
  assert.deepEqual((await post('/device/claim', { id: message.id }, phone)).body, { send: true });
  assert.equal(store.message(message.id).status, 'sending');
  await post('/device/report', { id: message.id, status: 'sent' }, phone);
  await post('/device/report', { id: message.id, status: 'delivered' }, phone);
  assert.equal(store.message(message.id).status, 'delivered');
});

test('the send endpoint refuses bad tokens and bad input', async () => {
  const api = store.createApiToken();
  assert.equal((await post('/api/send', { to: TO, text: 'x' })).status, 401);
  assert.equal((await post('/api/send', { to: TO, text: 'x' }, 'sr_wrong')).status, 401);
  assert.equal((await post('/api/send', { to: '911', text: 'x' }, api)).status, 400);
  assert.equal((await post('/api/send', { to: TO, text: '  ' }, api)).status, 400);
  assert.equal((await post('/api/send', { to: TO, text: 'x'.repeat(2000) }, api)).status, 400);
  assert.equal((await post('/api/send', [], api)).status, 400);
  const form = await call('POST', '/api/send', { token: api, headers: { 'content-type': 'text/plain' }, body: {} });
  assert.equal(form.status, 415);
  assert.equal(store.countQueued(), 0);
});

test('a new API token replaces the old one', async () => {
  await login();
  const old = (await post('/dash/token')).body.token;
  const fresh = (await post('/dash/token')).body.token;
  assert.equal((await post('/api/send', { to: TO, text: 'x' }, old)).status, 401);
  for (let i = 0; i < 15; i++) await post('/api/send', { to: TO, text: 'x' }, old);
  assert.equal((await post('/api/send', { to: TO, text: 'x' }, fresh)).status, 202, 'old tokens do not block the new one');
});

test('a message the phone never claimed is offered again, a claimed one is not', async () => {
  const phone = await pair();
  const id = store.enqueue(TO, 'one');
  assert.equal((await next(phone)).body.id, id);
  assert.equal((await next(phone)).body.id, id);
  await post('/device/claim', { id }, phone);
  assert.equal((await next(phone)).status, 204);
  assert.deepEqual((await post('/device/claim', { id }, phone)).body, { send: true }, 'claiming can be retried');
});

test('a cancelled message cannot be claimed', async () => {
  const phone = await pair();
  const id = store.enqueue(TO, 'one');
  await next(phone);
  await login();
  assert.deepEqual((await post('/dash/cancel-waiting')).body, { cancelled: 1 });
  assert.deepEqual((await post('/device/claim', { id }, phone)).body, { send: false });
});

test('a send without a report times out, and a late report corrects it', async () => {
  const phone = await pair();
  const id = store.enqueue(TO, 'one');
  await post('/device/claim', { id }, phone);
  clock += 6 * 60_000;
  store.tidy();
  assert.equal(store.message(id).status, 'failed');
  assert.equal(store.message(id).error, NO_REPORT);
  await post('/device/report', { id, status: 'sent' }, phone);
  assert.equal(store.message(id).status, 'sent');
  assert.equal(store.message(id).error, null);
});

test('the per-minute and per-day limits hold messages back until there is room', async () => {
  const phone = await pair();
  store.setLimits({ perMinute: 2, perDay: 3 });
  for (let i = 0; i < 5; i++) store.enqueue(TO, `message ${i}`);
  await sendOne(phone);
  await sendOne(phone);
  assert.equal((await next(phone)).status, 204);
  assert.equal(store.blockedBy(1), 'minute');
  clock += 61_000;
  await sendOne(phone);
  assert.equal((await next(phone)).status, 204);
  assert.equal(store.blockedBy(1), 'day');
  clock += 24 * 60 * 60_000;
  await sendOne(phone);
});

test('long messages count as several, and one over the limit still goes out alone', async () => {
  const phone = await pair();
  store.setLimits({ perMinute: 2, perDay: 100 });
  store.enqueue(TO, 'a'.repeat(400));
  store.enqueue(TO, 'short');
  await sendOne(phone);
  assert.equal(store.usage().minute, 3);
  assert.equal((await next(phone)).status, 204);
});

test('a waiting phone gets a new message at once', async () => {
  const phone = await pair();
  const started = Date.now();
  const waiting = next(phone, 10);
  setTimeout(() => store.enqueue(TO, 'now'), 100);
  assert.equal((await waiting).body.text, 'now');
  assert.ok(Date.now() - started < 900);
});

test('pairing codes work once, expire, and replace the previous phone', async () => {
  const { code } = store.createPairCode();
  const first = (await post('/device/pair', { code: `${code.slice(0, 4)}-${code.slice(4).toLowerCase()}` })).body.token;
  assert.ok(first);
  assert.equal((await post('/device/pair', { code })).status, 401);

  const expired = store.createPairCode().code;
  clock += 11 * 60_000;
  assert.equal((await post('/device/pair', { code: expired })).status, 401);

  const waiting = next(first, 10);
  const second = await pair();
  assert.equal((await waiting).status, 401, 'the old phone is dropped while it waits');
  assert.equal((await next(second)).status, 204);
});

test('a paired phone counts as online only once it asks for messages', async () => {
  await login();
  const phone = await pair();
  const seen = async () => (await call('GET', '/dash/state')).body.phone;
  assert.equal((await seen()).online, false);
  assert.equal((await seen()).seenAt, null);
  await next(phone);
  assert.equal((await seen()).online, true);
  clock += 61_000;
  assert.equal((await seen()).online, false);
  await post('/device/leave', {}, phone);
  assert.equal(await seen(), null);
});

test('the dashboard needs a session, and repeated wrong passwords are blocked', async () => {
  for (const path of ['/dash/token', '/dash/pair', '/dash/limits', '/dash/send', '/dash/password', '/dash/forget-phone']) {
    assert.equal((await post(path)).status, 401, path);
  }
  assert.equal((await call('GET', '/dash/state')).status, 401);
  for (let i = 0; i < 10; i++) assert.equal((await post('/dash/login', { password: 'no' })).status, 401);
  assert.equal((await post('/dash/login', { password: PASSWORD })).status, 429);
  clock += 16 * 60_000;
  await login();
  assert.equal((await call('GET', '/dash/state')).status, 200);
});

test('changing the password signs other sessions out', async () => {
  await login();
  const other = cookie;
  await login();
  assert.equal((await post('/dash/password', { current: 'no', next: 'a new long password' })).status, 401);
  assert.equal((await post('/dash/password', { current: PASSWORD, next: 'short' })).status, 400);
  assert.equal((await post('/dash/password', { current: PASSWORD, next: 'a new long password' })).status, 200);
  cookie = other;
  assert.equal((await call('GET', '/dash/state')).status, 401);
});

test('the default password only lets you in to choose your own', async () => {
  await store.setPassword('simrelay', { temporary: true });
  cookie = (await post('/dash/login', { password: 'simrelay' })).headers.get('set-cookie').split(';')[0];
  const other = (await post('/dash/login', { password: 'simrelay' })).headers.get('set-cookie').split(';')[0];
  for (const path of ['/dash/token', '/dash/pair', '/dash/limits', '/dash/send', '/dash/forget-phone', '/dash/cancel-waiting']) {
    const refused = await post(path, { origin: base, to: TO, text: 'x' });
    assert.equal(refused.status, 403, path);
    assert.equal(refused.body.choosePassword, true, path);
  }
  assert.equal((await call('GET', '/dash/state')).status, 403);
  assert.equal(store.get('api_token'), null);
  assert.equal(store.get('pair_code'), null);
  assert.deepEqual((await call('GET', '/dash/first-time')).body, { firstTime: true });

  assert.equal((await post('/dash/password', { next: 'short' })).status, 400);
  assert.equal((await post('/dash/password', { next: 'my very own password' })).status, 200);
  cookie = other;
  assert.equal((await call('GET', '/dash/state')).status, 401, 'anyone else using the default password is signed out');
  cookie = null;
  assert.equal((await post('/dash/login', { password: 'simrelay' })).status, 401);
  assert.equal((await post('/dash/login', { password: 'my very own password' })).status, 200);
  assert.deepEqual((await call('GET', '/dash/first-time')).body, { firstTime: false });
});

test('choosing a password needs a session, and must change the temporary one', async () => {
  await store.setPassword('temporary-reset-password', { temporary: true });
  assert.equal((await post('/dash/password', { next: 'my very own password' })).status, 401);
  cookie = (await post('/dash/login', { password: 'temporary-reset-password' })).headers.get('set-cookie').split(';')[0];
  assert.equal((await post('/dash/password', { next: 'temporary-reset-password' })).status, 400);
  assert.equal((await post('/dash/password', { next: 'my very own password' })).status, 200);
  assert.equal((await post('/dash/password', { next: 'yet another password' })).status, 401, 'later changes need the current one');
});

test('limits outside the allowed range are refused', async () => {
  await login();
  assert.equal((await post('/dash/limits', { perMinute: 31, perDay: 100 })).status, 400);
  assert.equal((await post('/dash/limits', { perMinute: 0, perDay: 100 })).status, 400);
  assert.equal((await post('/dash/limits', { perMinute: 5, perDay: 1.5 })).status, 400);
  assert.equal((await post('/dash/limits', { perMinute: 5, perDay: 50 })).status, 200);
  assert.deepEqual(store.limits(), { perMinute: 5, perDay: 50 });
});

test('the pairing link carries the code after the #, so it never reaches server logs', async () => {
  await login();
  const { body } = await post('/dash/pair', { origin: 'https://sms.example.com/anything' });
  assert.equal(body.link, `https://sms.example.com/pair#${body.code}`);
  assert.ok(body.qr.size > 20 && body.qr.path.startsWith('M'));
});

test('stored secrets are hashed', () => {
  const token = store.createApiToken();
  const { code } = store.createPairCode();
  const phone = store.pairPhone(code, 'x');
  const { secret } = store.createSession();
  const dump = JSON.stringify([
    store.db.prepare('SELECT * FROM settings').all(),
    store.db.prepare('SELECT * FROM sessions').all(),
  ]);
  for (const value of [token, code, phone, secret, PASSWORD]) assert.ok(!dump.includes(value));
});

test('every file a page asks for is served', async () => {
  const seen = new Set();
  const visit = async (path) => {
    if (seen.has(path)) return;
    seen.add(path);
    const res = await fetch(base + path);
    assert.equal(res.status, 200, path);
    if (!/html|javascript|css/.test(res.headers.get('content-type'))) return;
    for (const [, next] of (await res.text()).matchAll(/(?:src=|<link[^>]*href=|from |url\(|fetch\()["'](\/[^"']+)["']/g)) await visit(next);
  };
  await visit('/');
  await visit('/pair');
  assert.ok(seen.has('/language.js') && seen.has('/fonts/rubik-arabic.woff2') && seen.has('/phone-examples.json'), [...seen].join(' '));
});

test('a password never ends up in the address, even when the page’s script cannot run', async () => {
  const html = await (await fetch(`${base}/`)).text();
  const forms = html.match(/<form[\s\S]*?<\/form>/g).filter((form) => form.includes('type="password"'));
  assert.equal(forms.length, 3);
  for (const form of forms) assert.match(form, /^<form [^>]*method="post"/);
});

test('the dashboard gets the newest messages first, and older ones when it asks for more', async () => {
  await login();
  for (let i = 1; i <= 45; i++) await post('/dash/send', { to: TO, text: `Message ${i}` });
  const get = async (query = '') => (await call('GET', `/dash/state${query}`)).body;
  const first = await get();
  assert.deepEqual([first.messages.length, first.messages[0].text, first.more], [20, 'Message 45', true]);
  const all = await get('?show=60');
  assert.deepEqual([all.messages.length, all.messages.at(-1).text, all.more], [45, 'Message 1', false]);
  assert.equal((await get('?show=45')).more, false);
  for (const odd of ['0', '-5', 'x', '1e9']) assert.ok((await get(`?show=${odd}`)).messages.length >= 1);
});
