// E2E du tableau de bord avec Playwright. Lancer : NODE_PATH=<dossier node_modules playwright> node test/dashboard.e2e.mjs
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import { memoryStore } from '../src/store.js';
import { createApp } from '../src/server.js';
import { hashPassword } from '../src/auth.js';
const { chromium } = createRequire(import.meta.url)('playwright');
const store = memoryStore();
await store.createUser({ email: 'admin@t.io', role: 'admin', password_hash: hashPassword('pass-1234') });
await store.addContent({ body: '<img src=x onerror="window.__xss=1"> منشور تجريبي', status: 'pending_approval', ai_generated: true, approved_by: null });
const published = [];
const srv = createApp({ store, secret: 's'.repeat(40), metaFactory: async () => ({ publishPost: async m => (published.push(m), { id: 'MOCK_1' }) }) });
await new Promise(r => srv.listen(0, r));
const url = `http://127.0.0.1:${srv.address().port}`;
const b = await chromium.launch(); const p = await b.newPage();
const errs = []; p.on('pageerror', e => errs.push(e.message));
await p.goto(url);
await p.fill('#em', 'admin@t.io'); await p.fill('#pw', 'wrong'); await p.click('#go');
await p.waitForSelector('#err:not(:empty)');
await p.fill('#pw', 'pass-1234'); await p.click('#go');
await p.waitForSelector('[data-agent="content"]');
await p.click('[data-agent="content"] button:first-of-type'); // تشغيل
await p.waitForFunction(() => document.querySelector('[data-agent="content"] .tag').textContent === 'running');
await p.click('nav button:nth-child(3)'); await p.waitForSelector('[data-content]');
assert.equal(await p.evaluate(() => window.__xss), undefined, 'XSS executed from content body');
await p.click('[data-content] button:first-of-type'); // موافقة
await p.waitForSelector('[data-content] .tag:text("approved")');
await p.click('[data-content] button:first-of-type'); // نشر
await p.waitForSelector('[data-content] .tag:text("published")');
assert.equal(published.length, 1);
await p.click('nav button:nth-child(8)'); await p.waitForSelector('text=content.published');
await p.screenshot({ path: process.argv[2] || '/tmp/dashboard.png' });
await b.close(); srv.close();
assert.deepEqual(errs, []);
console.log('E2E OK: login, agent start, XSS-safe render, approve, publish (mock Meta), audit visible');
