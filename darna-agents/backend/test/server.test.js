import test from 'node:test';
import assert from 'node:assert/strict';
import { memoryStore } from '../src/store.js';
import { createApp } from '../src/server.js';
import { hashPassword, signSession, verifySession } from '../src/auth.js';
import { weeklyReport } from '../src/agents/analytics.js';
import { suggestStrategy } from '../src/agents/marketing.js';

const SECRET = 'x'.repeat(40);
async function boot(metaImpl) {
  const store = memoryStore();
  for (const [email, role] of [['admin@t.io', 'admin'], ['ed@t.io', 'editor'], ['view@t.io', 'viewer']])
    await store.createUser({ email, role, password_hash: hashPassword('pass-1234') });
  const calls = [];
  const srv = createApp({ store, secret: SECRET, metaFactory: async () => metaImpl || { publishPost: async m => (calls.push(m), { id: 'PAGE_1' }) } });
  await new Promise(r => srv.listen(0, r));
  const base = `http://127.0.0.1:${srv.address().port}`;
  const call = async (path, { method = 'GET', body, cookie, csrf = true } = {}) => {
    const r = await fetch(base + path, { method, headers: { 'Content-Type': 'application/json', ...(csrf && method !== 'GET' ? { 'X-Requested-With': 'darna' } : {}), ...(cookie ? { Cookie: cookie } : {}) }, body: body && JSON.stringify(body) });
    return { status: r.status, json: await r.json().catch(() => null), cookie: (r.headers.get('set-cookie') || '').split(';')[0] };
  };
  const login = async email => (await call('/api/login', { method: 'POST', body: { email, password: 'pass-1234' } })).cookie;
  return { store, srv, call, login, calls, base };
}

test('auth: unauthenticated rejected, bad password rejected + audited, CSRF header required', async () => {
  const { srv, call, store } = await boot();
  assert.equal((await call('/api/agents')).status, 401);
  assert.equal((await call('/api/login', { method: 'POST', body: { email: 'admin@t.io', password: 'nope' } })).status, 401);
  assert.ok(store.s.audit.some(a => a.action === 'login.failed'));
  assert.equal((await call('/api/login', { method: 'POST', body: {}, csrf: false })).status, 403);
  srv.close();
});
test('rbac over HTTP: viewer cannot control agents, editor cannot approve, admin can', async () => {
  const { srv, call, login, store } = await boot();
  const [v, e, a] = [await login('view@t.io'), await login('ed@t.io'), await login('admin@t.io')];
  assert.equal((await call('/api/agents/content/start', { method: 'POST', cookie: v })).status, 403);
  const item = await store.addContent({ body: 'post', status: 'pending_approval', approved_by: null });
  assert.equal((await call(`/api/content/${item.id}/approve`, { method: 'POST', cookie: e })).status, 403);
  assert.equal((await call('/api/agents/content/start', { method: 'POST', cookie: a })).json.status, 'running');
  assert.equal((await call('/api/agents/hacker/start', { method: 'POST', cookie: a })).status, 404);
  srv.close();
});
test('publishing requires approval, then calls Meta once and records the post id (mocked Meta)', async () => {
  const { srv, call, login, store, calls } = await boot();
  const a = await login('admin@t.io');
  const item = await store.addContent({ body: 'مرحبا', status: 'pending_approval', approved_by: null });
  assert.notEqual((await call(`/api/content/${item.id}/publish`, { method: 'POST', cookie: a })).status, 200);
  assert.equal(calls.length, 0);
  assert.equal((await call(`/api/content/${item.id}/approve`, { method: 'POST', cookie: a })).json.status, 'approved');
  const pub = await call(`/api/content/${item.id}/publish`, { method: 'POST', cookie: a });
  assert.equal(pub.json.status, 'published'); assert.equal(pub.json.fb_post_id, 'PAGE_1'); assert.deepEqual(calls, ['مرحبا']);
  assert.ok(store.s.audit.some(x => x.action === 'content.published'));
  srv.close();
});
test('publish: Facebook not connected -> 409 and item stays approved; Meta error -> failed', async () => {
  let b = await boot(); b.srv.close();
  const store = memoryStore(); await store.createUser({ email: 'a@t.io', role: 'admin', password_hash: hashPassword('pass-1234') });
  const srv = createApp({ store, secret: SECRET }); await new Promise(r => srv.listen(0, r));
  const base = `http://127.0.0.1:${srv.address().port}`;
  const lg = await fetch(base + '/api/login', { method: 'POST', headers: { 'X-Requested-With': 'darna', 'Content-Type': 'application/json' }, body: JSON.stringify({ email: 'a@t.io', password: 'pass-1234' }) });
  const cookie = lg.headers.get('set-cookie').split(';')[0];
  const it = await store.addContent({ body: 'x', status: 'approved', approved_by: 'u' });
  const r = await fetch(`${base}/api/content/${it.id}/publish`, { method: 'POST', headers: { Cookie: cookie, 'X-Requested-With': 'darna' } });
  assert.equal(r.status, 409); assert.equal((await store.getContent(it.id)).status, 'approved'); srv.close();
  b = await boot({ publishPost: async () => { throw new Error('token expired'); } });
  const a = await b.login('admin@t.io'); const i2 = await b.store.addContent({ body: 'y', status: 'approved', approved_by: 'u' });
  assert.equal((await b.call(`/api/content/${i2.id}/publish`, { method: 'POST', cookie: a })).status, 502);
  assert.equal((await b.store.getContent(i2.id)).status, 'failed'); b.srv.close();
});
test('login rate limit and session tampering', async () => {
  const { srv, call } = await boot();
  let last; for (let i = 0; i < 7; i++) last = await call('/api/login', { method: 'POST', body: { email: 'admin@t.io', password: 'bad' } });
  assert.equal(last.status, 429);
  const t = signSession({ uid: '1', role: 'admin' }, SECRET); assert.ok(verifySession(t, SECRET));
  assert.equal(verifySession(t.slice(0, -2) + 'xx', SECRET), null); assert.equal(verifySession(t, 'y'.repeat(40)), null);
  assert.throws(() => signSession({}, 'short')); srv.close();
});
test('analytics weekly report and marketing refuse to invent data', async () => {
  const mt = []; for (let d = 1; d <= 14; d++) mt.push({ day: `2026-12-${String(d).padStart(2, '0')}`, metric: 'reach', value: d <= 7 ? 10 : 20 });
  const w = weeklyReport(mt, '2026-12-14'); assert.deepEqual([w.metrics[0].total, w.metrics[0].previous, w.metrics[0].change_pct], [140, 70, 100]);
  let called = false; const r = await suggestStrategy({ llm: async () => (called = true, 'x'), report: { metrics: [] } });
  assert.equal(r.text, null); assert.equal(called, false);
});
