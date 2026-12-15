import test from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { encrypt, decrypt } from '../src/crypto.js';
import { can, requirePerm } from '../src/rbac.js';
import { transition } from '../src/approval.js';
import { makePersona } from '../src/personas.js';
import { metaClient } from '../src/meta.js';

const K = randomBytes(32).toString('base64');
test('crypto roundtrip + tamper detection', () => {
  const c = encrypt('EAAB-token', K);
  assert.equal(decrypt(c, K), 'EAAB-token');
  c[c.length - 1] ^= 1;
  assert.throws(() => decrypt(c, K));
  assert.throws(() => encrypt('x', 'short'));
});
test('rbac', () => {
  assert.ok(can('admin', 'content:approve'));
  assert.ok(!can('editor', 'content:approve'));
  assert.ok(!can('viewer', 'content:write'));
  assert.ok(!can('nobody', 'read'));
  assert.throws(() => requirePerm('viewer', 'fb:connect'), /forbidden/);
});
test('approval gate', () => {
  const item = { status: 'pending_approval' };
  assert.throws(() => transition(item, 'approved', { type: 'agent' }), /human admin/);
  assert.throws(() => transition(item, 'approved', { type: 'human', role: 'editor', id: 'u' }), /human admin/);
  const ok = transition(item, 'approved', { type: 'human', role: 'admin', id: 'u1' });
  assert.equal(ok.approved_by, 'u1');
  assert.equal(transition(ok, 'scheduled').status, 'scheduled');
  assert.throws(() => transition({ status: 'approved' }, 'published'), /without approval/);
  assert.throws(() => transition({ status: 'draft' }, 'published'), /invalid transition/);
});
test('personas deterministic and labelled as simulation', () => {
  assert.deepEqual(makePersona(42), makePersona(42));
  assert.notDeepEqual(makePersona(42), makePersona(43));
  const ps = Array.from({ length: 5000 }, (_, i) => makePersona(i + 1));
  assert.ok(ps.every(p => p.simulated && p.label.startsWith('SIM-')));
  assert.ok(new Set(ps.map(p => JSON.stringify(p))).size > 4000);
});
test('meta client builds correct requests (mocked, NOT a live test)', async () => {
  const calls = [];
  const fetchImpl = async (url, opt) => { calls.push({ url, opt }); return { ok: true, json: async () => ({ id: '1_2' }) }; };
  const m = metaClient({ pageId: 'P', pageToken: 'T', version: 'vX', fetchImpl });
  await m.publishPost('salut');
  assert.equal(calls[0].url, 'https://graph.facebook.com/vX/P/feed');
  assert.equal(calls[0].opt.method, 'POST');
  assert.equal(JSON.parse(calls[0].opt.body).message, 'salut');
  assert.equal(calls[0].opt.headers.Authorization, 'Bearer T');
  assert.throws(() => metaClient({ pageId: 'P', pageToken: 'T', version: '' }), /META_GRAPH_VERSION/);
  const bad = metaClient({ pageId: 'P', pageToken: 'T', version: 'vX', fetchImpl: async () => ({ ok: false, status: 400, json: async () => ({ error: { message: 'nope', code: 190 } }) }) });
  await assert.rejects(bad.publishPost('x'), e => e.code === 190);
});
