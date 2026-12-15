import test from 'node:test';
import assert from 'node:assert/strict';
import { memoryStore } from '../src/store.js';
import { createApp } from '../src/server.js';
import { tick } from '../src/runner.js';

test('tick: stopped agents do nothing; running content agent drafts up to 3 pending', async () => {
  const store = memoryStore(); let n = 0; const llmFactory = async () => async () => `post ${++n}`;
  assert.deepEqual((await tick({ store, llmFactory })).ran, []);
  await store.setAgentStatus('content', 'running');
  for (let i = 0; i < 5; i++) await tick({ store, llmFactory });
  const items = await store.listContent();
  assert.equal(items.length, 3); assert.ok(items.every(i => i.status === 'pending_approval' && i.approved_by === null));
  assert.equal(new Set(items.map(i => i.topic)).size, 3);
});
test('tick: LLM failure puts agent in error state and is audited', async () => {
  const store = memoryStore(); await store.setAgentStatus('content', 'running');
  const s = await tick({ store, llmFactory: async () => { throw new Error('OpenAI not configured'); } });
  assert.match(s.skipped[0], /erreur/);
  assert.equal((await store.listAgents()).find(a => a.kind === 'content').status, 'error');
  assert.ok(store.s.audit.some(a => a.action === 'agent.error'));
});
test('cron endpoint: needs strong secret, no session needed, wrong secret rejected', async () => {
  const store = memoryStore(); const secret = 'c'.repeat(40);
  const srv = createApp({ store, secret: 's'.repeat(40), cronSecret: secret, llmFactory: async () => async () => 'x' });
  await new Promise(r => srv.listen(0, r)); const u = `http://127.0.0.1:${srv.address().port}/api/cron/tick`;
  assert.equal((await fetch(u, { method: 'POST' })).status, 401);
  assert.equal((await fetch(u, { method: 'POST', headers: { Authorization: 'Bearer wrong' } })).status, 401);
  assert.equal((await fetch(u, { method: 'POST', headers: { Authorization: `Bearer ${secret}` } })).status, 200);
  srv.close();
  const weak = createApp({ store, secret: 's'.repeat(40), cronSecret: 'short' }); await new Promise(r => weak.listen(0, r));
  assert.equal((await fetch(`http://127.0.0.1:${weak.address().port}/api/cron/tick`, { method: 'POST', headers: { Authorization: 'Bearer short' } })).status, 401); weak.close();
});
