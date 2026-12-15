import test from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { memoryStore } from '../src/store.js';
import { createApp } from '../src/server.js';
import { hashPassword } from '../src/auth.js';
import { decrypt } from '../src/crypto.js';
import { buildLoginUrl, completeLogin } from '../src/fbauth.js';

const KEY = randomBytes(32).toString('base64');
const cfg = { appId: 'APP1', appSecret: 'SECRET_XYZ', redirectUri: 'https://x.test/api/fb/callback', version: 'vTEST', pageId: '777', encKey: KEY };
const graphMock = (pages = [{ id: '777', name: 'DARNA', access_token: 'PAGE_TOKEN' }]) => { const log = [];
  return { log, fetchImpl: async url => { log.push(url); const u = new URL(url);
    if (u.pathname.endsWith('/me/accounts')) return { ok: true, json: async () => ({ data: pages }) };
    if (u.searchParams.get('grant_type') === 'fb_exchange_token') return { ok: true, json: async () => ({ access_token: 'LONG_USER' }) };
    return { ok: true, json: async () => ({ access_token: 'SHORT_USER' }) }; } }; };

test('login URL has documented params and never contains the app secret', () => {
  const u = new URL(buildLoginUrl(cfg, 'STATE'));
  assert.equal(u.origin + u.pathname, 'https://www.facebook.com/vTEST/dialog/oauth');
  assert.equal(u.searchParams.get('client_id'), 'APP1'); assert.equal(u.searchParams.get('state'), 'STATE');
  assert.match(u.searchParams.get('scope'), /pages_manage_posts/); assert.ok(!u.toString().includes('SECRET_XYZ'));
});
test('completeLogin: exchanges code -> long-lived -> page token; wrong Page rejected (mocked Graph)', async () => {
  const g = graphMock(); const r = await completeLogin(cfg, 'CODE', g.fetchImpl);
  assert.deepEqual([r.pageId, r.pageName, r.pageToken], ['777', 'DARNA', 'PAGE_TOKEN']);
  assert.equal(g.log.length, 3); assert.ok(g.log[1].includes('fb_exchange_token') && g.log[2].includes('LONG_USER'));
  await assert.rejects(completeLogin(cfg, 'C', graphMock([{ id: '1', name: 'other', access_token: 't' }]).fetchImpl), /not found/);
  await assert.rejects(completeLogin(cfg, 'C', async () => ({ ok: false, status: 400, json: async () => ({ error: { message: 'bad code' } }) })), /bad code/);
});
async function boot(fbCfg = { ...cfg }) {
  const store = memoryStore(); await store.createUser({ email: 'a@t.io', role: 'admin', password_hash: hashPassword('pass-1234') }); await store.createUser({ email: 'e@t.io', role: 'editor', password_hash: hashPassword('pass-1234') });
  const g = graphMock(); const srv = createApp({ store, secret: 's'.repeat(40), fb: fbCfg && { ...fbCfg, fetchImpl: g.fetchImpl } });
  await new Promise(r => srv.listen(0, r)); const base = `http://127.0.0.1:${srv.address().port}`;
  const login = async email => (await fetch(base + '/api/login', { method: 'POST', headers: { 'X-Requested-With': 'darna', 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password: 'pass-1234' }) })).headers.get('set-cookie').split(';')[0];
  return { store, srv, base, login, g };
}
test('full connect flow over HTTP: token stored ENCRYPTED, never returned to the browser', async () => {
  const { store, srv, base, login } = await boot(); const cookie = await login('a@t.io');
  const { url } = await (await fetch(base + '/api/fb/login-url', { headers: { Cookie: cookie } })).json();
  const state = new URL(url).searchParams.get('state');
  const cb = await fetch(`${base}/api/fb/callback?code=CODE&state=${encodeURIComponent(state)}`, { redirect: 'manual' }); // sans cookie, comme depuis facebook.com
  assert.equal(cb.status, 302); assert.equal(cb.headers.get('location'), '/?fb=ok');
  const saved = await store.getFbConnection();
  assert.equal(saved.page_id, '777'); assert.ok(Buffer.isBuffer(saved.token_ciphertext)); assert.ok(!saved.token_ciphertext.includes('PAGE_TOKEN')); assert.equal(decrypt(saved.token_ciphertext, KEY), 'PAGE_TOKEN');
  const st = await (await fetch(base + '/api/fb/status', { headers: { Cookie: cookie } })).json();
  assert.deepEqual([st.connected, st.page_name], [true, 'DARNA']); assert.ok(!JSON.stringify(st).includes('PAGE_TOKEN'));
  assert.ok(store.s.audit.some(a => a.action === 'fb.connected'));
  assert.equal((await fetch(base + '/api/fb/disconnect', { method: 'POST', headers: { Cookie: cookie, 'X-Requested-With': 'darna' } })).status, 200);
  assert.equal(await store.getFbConnection(), null); srv.close();
});
test('connect flow security: forged/expired/non-admin state, editor, unconfigured server', async () => {
  const { store, srv, base, login } = await boot(); const ed = await login('e@t.io');
  assert.equal((await fetch(base + '/api/fb/login-url', { headers: { Cookie: ed } })).status, 403);
  let r = await fetch(`${base}/api/fb/callback?code=C&state=forged.sig`, { redirect: 'manual' }); assert.equal(r.headers.get('location'), '/?fb=error');
  r = await fetch(`${base}/api/fb/callback?code=C`, { redirect: 'manual' }); assert.equal(r.headers.get('location'), '/?fb=error');
  assert.equal(await store.getFbConnection(), null); srv.close();
  const u = await boot({ appId: 'x' }); const a = await u.login('a@t.io');
  assert.equal((await fetch(u.base + '/api/fb/login-url', { headers: { Cookie: a } })).status, 501); u.srv.close();
});
