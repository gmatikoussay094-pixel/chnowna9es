import test from 'node:test';
import assert from 'node:assert/strict';
import { makeLLM } from '../src/llm.js';
import { memoryStore } from '../src/store.js';
import { answerSupport } from '../src/agents/support.js';
import { handleInbox, isSensitive } from '../src/agents/community.js';
import { draftPost } from '../src/agents/content.js';

const fakeLLM = reply => async () => reply;
test('support: unknown feature -> escalate, no invented answer', async () => {
  const r = await answerSupport(fakeLLM('[[INCONNU]]'), 'Est-ce qu’il y a un paiement en ligne ?');
  assert.deepEqual([r.answered, r.escalate, r.text], [false, true, null]);
});
test('support: system prompt carries only real features', async () => {
  let sys; await answerSupport(async (_a, m) => (sys = m[0].content, 'ok'), 'q');
  assert.match(sys, /dinar tunisien/); assert.match(sys, /\[\[INCONNU\]\]/);
});
test('community: sensitive comments escalate without calling the LLM', async () => {
  const store = memoryStore(); let called = false;
  const row = await handleInbox({ llm: async () => (called = true, 'x'), store, item: { kind: 'comment', fb_id: 'c1', body: 'هذا نصب، نحب نسترجع فلوسي' } });
  assert.equal(row.status, 'escalated'); assert.equal(called, false); assert.equal(row.draft_reply, null);
  assert.ok(isSensitive('je veux un remboursement'));
});
test('community: FAQ gets a draft only, never sent', async () => {
  const store = memoryStore();
  const row = await handleInbox({ llm: fakeLLM('نعم، فما وضع الزائر.'), store, item: { kind: 'message', fb_id: 'm1', body: 'كيفاش نستعمل التطبيق بدون حساب؟' } });
  assert.equal(row.status, 'new'); assert.ok(row.draft_reply); assert.equal(row.reply_sent_at, undefined);
});
test('content: drafts are pending approval and flagged AI', async () => {
  const store = memoryStore();
  const it = await draftPost({ llm: fakeLLM('منشور'), store, topic: 'budget familial' });
  assert.equal(it.status, 'pending_approval'); assert.equal(it.ai_generated, true); assert.equal(it.approved_by, null);
  await assert.rejects(draftPost({ llm: fakeLLM('x'), store, topic: 'politique' }), /unknown topic/);
});
test('llm adapter: sends key server-side, records usage, refuses missing env (mocked)', async () => {
  assert.throws(() => makeLLM({ apiKey: '', model: 'm' }), /OPENAI_API_KEY/);
  assert.throws(() => makeLLM({ apiKey: 'k', model: '' }), /OPENAI_MODEL/);
  const usage = []; let req;
  const llm = makeLLM({ apiKey: 'k', model: 'm', onUsage: u => usage.push(u),
    fetchImpl: async (url, o) => (req = { url, o }, { ok: true, json: async () => ({ choices: [{ message: { content: ' salut ' } }], usage: { prompt_tokens: 10, completion_tokens: 5 } }) }) });
  assert.equal(await llm('content', [{ role: 'user', content: 'a' }]), 'salut');
  assert.equal(req.url, 'https://api.openai.com/v1/chat/completions');
  assert.equal(req.o.headers.Authorization, 'Bearer k');
  assert.deepEqual([usage[0].input_tokens, usage[0].output_tokens, usage[0].cost_usd], [10, 5, null]);
});
