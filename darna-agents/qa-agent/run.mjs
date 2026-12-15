// QA Agent (Playwright) — tests guest-mode flows of the Chnia Na9os app.
// Usage: node run.mjs <baseUrl> <outDir>
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const base = process.argv[2] || 'http://localhost:8788';
const out = process.argv[3] || './reports';
mkdirSync(out, { recursive: true });

const results = [];
const consoleErrors = [];
async function step(name, fn) {
  const t = Date.now();
  try { await fn(); results.push({ name, status: 'PASS', ms: Date.now() - t }); }
  catch (e) { results.push({ name, status: 'FAIL', ms: Date.now() - t, error: String(e.message).split('\n')[0] }); }
}

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
const page = await ctx.newPage();
page.on('pageerror', e => consoleErrors.push('pageerror: ' + e.message));
page.on('console', m => { if (m.type() === 'error') consoleErrors.push('console: ' + m.text()); });

await step('Page loads and auth screen is visible', async () => {
  await page.goto(base, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('#auth-screen', { state: 'visible', timeout: 10000 });
});
await step('Signup rejects password shorter than 8 chars', async () => {
  await page.click('#tab-signup');
  await page.fill('#signup-name', 'QA Test');
  await page.fill('#signup-identifier', 'qa-test@example.invalid');
  await page.fill('#signup-password', '123');
  await page.click('#signup-form button[type=submit]');
  await page.waitForTimeout(800);
  if (await page.isVisible('#app-container')) throw new Error('App opened with a 3-char password');
});
await step('Guest login opens the app', async () => {
  await page.click('#tab-login').catch(() => {});
  await page.click('#guest-login-btn');
  await page.waitForSelector('#app-container', { state: 'visible', timeout: 8000 });
});
await step('Set budget to 100 and add an item at 12.500', async () => {
  await page.fill('#budget-input', '100');
  await page.dispatchEvent('#budget-input', 'change');
  await page.fill('#item-name', 'Lait QA');
  await page.fill('#item-price', '12.5');
  await page.click('#add-item-form button[type=submit]');
  await page.waitForSelector('#grocery-list-container >> text=Lait QA', { timeout: 5000 });
});
await step('Planned amount reflects the added item', async () => {
  const txt = await page.textContent('#planned-amount');
  if (!/12[.,]5/.test(txt || '')) throw new Error('planned-amount = ' + txt);
});
await step('Data persists after reload (IndexedDB)', async () => {
  await page.reload({ waitUntil: 'domcontentloaded' });
  // The app restores the guest session itself; wait for it instead of re-logging in.
  await page.waitForSelector('#app-container', { state: 'visible', timeout: 8000 });
  await page.waitForSelector('#grocery-list-container >> text=Lait QA', { timeout: 8000 });
});
await step('Templates modal opens', async () => {
  await page.click('#open-templates-btn');
  await page.waitForSelector('#templates-modal', { state: 'visible', timeout: 4000 });
});
await step('Backup export button exists', async () => {
  await page.keyboard.press('Escape');
  const n = await page.locator('#export-backup-btn').count();
  if (!n) throw new Error('export-backup-btn missing');
});

await page.screenshot({ path: `${out}/final.png`, fullPage: true });
await browser.close();

const failed = results.filter(r => r.status === 'FAIL');
const md = [
  `# QA Report — ${new Date().toISOString()}`, `Target: ${base}`, '',
  `**${results.length - failed.length}/${results.length} passed**`, '',
  '| Step | Status | ms | Error |', '|---|---|---|---|',
  ...results.map(r => `| ${r.name} | ${r.status} | ${r.ms} | ${r.error || ''} |`), '',
  `## Console errors (${consoleErrors.length})`, ...consoleErrors.slice(0, 20).map(e => `- ${e}`),
].join('\n');
writeFileSync(`${out}/report.md`, md);
writeFileSync(`${out}/report.json`, JSON.stringify({ base, results, consoleErrors }, null, 2));
console.log(md);
process.exit(failed.length ? 1 : 0);
