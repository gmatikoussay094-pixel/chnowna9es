import http from 'node:http';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { verifyPassword, signSession, verifySession } from './auth.js';
import { requirePerm } from './rbac.js';
import { transition } from './approval.js';
import { weeklyReport, dailyReport } from './agents/analytics.js';
import { KINDS } from './store.js';
import { tick } from './runner.js';
import { buildLoginUrl, completeLogin, fbConfigured } from './fbauth.js';
import { encrypt } from './crypto.js';
import { timingSafeEqual } from 'node:crypto';

const PAGE = readFileSync(fileURLToPath(new URL('../dashboard/index.html', import.meta.url)));
const HEADERS = { 'Content-Security-Policy': "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'", 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', 'Cache-Control': 'no-store' };

export function createApp({ store, secret, metaFactory = async () => { throw Object.assign(new Error('Facebook not connected'), { status: 409 }); }, secureCookie = false, cronSecret = '', fb = null, llmFactory = async () => { throw new Error('OpenAI not configured'); } }) {
  const attempts = new Map(); // limitation simple des essais de connexion par IP
  const send = (res, code, obj) => { res.writeHead(code, { ...HEADERS, 'Content-Type': 'application/json' }); res.end(JSON.stringify(obj)); };
  const body = req => new Promise((ok, ko) => { let d = ''; req.on('data', c => { d += c; if (d.length > 100_000) { ko(Object.assign(new Error('too large'), { status: 413 })); req.destroy(); } }); req.on('end', () => { try { ok(d ? JSON.parse(d) : {}); } catch { ko(Object.assign(new Error('bad json'), { status: 400 })); } }); });
  const sessionOf = req => { const m = /(?:^|;\s*)sid=([^;]+)/.exec(req.headers.cookie || ''); return m ? verifySession(m[1], secret) : null; };

  return http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url, 'http://x'), p = url.pathname, m = req.method;
      if (m === 'GET' && p === '/') { res.writeHead(200, { ...HEADERS, 'Content-Type': 'text/html; charset=utf-8' }); return res.end(PAGE); }
      if (!p.startsWith('/api/')) return send(res, 404, { error: 'not found' });
      if (m === 'POST' && p === '/api/cron/tick') { // appelé par un cron externe, authentifié par secret (pas de session)
        const got = Buffer.from(String(req.headers.authorization || '')), exp = Buffer.from(`Bearer ${cronSecret}`);
        if (cronSecret.length < 32 || got.length !== exp.length || !timingSafeEqual(got, exp)) return send(res, 401, { error: 'unauthorized' });
        return send(res, 200, await tick({ store, llmFactory }));
      }
      if (m === 'GET' && p === '/api/fb/callback') { // redirection venant de facebook.com : le cookie SameSite=Strict n'est pas envoyé, l'état signé authentifie
        const back = ok => { res.writeHead(302, { ...HEADERS, Location: `/?fb=${ok ? 'ok' : 'error'}` }); res.end(); };
        try {
          if (!fbConfigured(fb)) return back(false);
          const st = verifySession(url.searchParams.get('state'), secret);
          if (!st || st.purpose !== 'fb' || st.role !== 'admin' || !url.searchParams.get('code')) { await store.audit('fb.connect_rejected', { reason: 'bad_state_or_code' }); return back(false); }
          const r = await completeLogin(fb, url.searchParams.get('code'), fb.fetchImpl || fetch);
          await store.saveFbConnection({ page_id: r.pageId, page_name: r.pageName, token_ciphertext: encrypt(r.pageToken, fb.encKey), scopes: r.scopes, connected_by: st.uid });
          await store.audit('fb.connected', { page_id: r.pageId, by: st.uid }); return back(true);
        } catch (e) { await store.audit('fb.connect_failed', { error: e.message }); return back(false); }
      }
      if (m !== 'GET' && req.headers['x-requested-with'] !== 'darna') return send(res, 403, { error: 'missing CSRF header' });

      if (m === 'POST' && p === '/api/login') {
        const ip = req.socket.remoteAddress, a = attempts.get(ip) || { n: 0, t: Date.now() };
        if (Date.now() - a.t > 60_000) { a.n = 0; a.t = Date.now(); }
        if (a.n >= 5) return send(res, 429, { error: 'too many attempts' });
        const { email, password } = await body(req); const u = await store.findUser(String(email || '').toLowerCase());
        if (!u || !verifyPassword(String(password || ''), u.password_hash)) { a.n++; attempts.set(ip, a); await store.audit('login.failed', { email }); return send(res, 401, { error: 'invalid credentials' }); }
        await store.audit('login.ok', { user: u.id });
        res.setHeader('Set-Cookie', `sid=${signSession({ uid: u.id, role: u.role, email: u.email }, secret)}; HttpOnly; SameSite=Strict; Path=/; Max-Age=28800${secureCookie ? '; Secure' : ''}`);
        return send(res, 200, { email: u.email, role: u.role });
      }
      const sess = sessionOf(req); if (!sess) return send(res, 401, { error: 'unauthenticated' });
      const human = { type: 'human', id: sess.uid, role: sess.role };

      if (m === 'POST' && p === '/api/logout') { res.setHeader('Set-Cookie', 'sid=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0'); return send(res, 200, {}); }
      if (m === 'GET' && p === '/api/me') return send(res, 200, { email: sess.email, role: sess.role });
      if (m === 'GET') {
        requirePerm(sess.role, 'read');
        const day = new Date().toISOString().slice(0, 10), since = new Date(Date.now() - 14 * 864e5).toISOString().slice(0, 10);
        if (p === '/api/fb/status') { const c = await store.getFbConnection(); return send(res, 200, { configured: fbConfigured(fb), connected: !!c, page_id: c?.page_id ?? null, page_name: c?.page_name ?? null }); }
        if (p === '/api/fb/login-url') { requirePerm(sess.role, 'fb:connect'); if (!fbConfigured(fb)) return send(res, 501, { error: 'Facebook app not configured on the server' });
          return send(res, 200, { url: buildLoginUrl(fb, signSession({ uid: sess.uid, role: sess.role, purpose: 'fb' }, secret, 600)) }); }
        if (p === '/api/agents') return send(res, 200, await store.listAgents());
        if (p === '/api/content') return send(res, 200, await store.listContent());
        if (p === '/api/inbox') return send(res, 200, await store.listInbox());
        if (p === '/api/qa') return send(res, 200, await store.listQa());
        if (p === '/api/audit') return send(res, 200, await store.listAudit());
        if (p === '/api/usage') { const u = await store.listUsage(); return send(res, 200, { calls: u.length, input_tokens: u.reduce((a, x) => a + x.input_tokens, 0), output_tokens: u.reduce((a, x) => a + x.output_tokens, 0), cost_usd: u.some(x => x.cost_usd == null) ? null : u.reduce((a, x) => a + x.cost_usd, 0), rows: u.slice(-50) }); }
        if (p === '/api/analytics') { const mt = await store.listMetrics(since); return send(res, 200, { daily: dailyReport(mt, day), weekly: weeklyReport(mt, day) }); }
        return send(res, 404, { error: 'not found' });
      }
      if (m === 'POST' && p === '/api/fb/disconnect') { requirePerm(sess.role, 'fb:connect'); await store.deleteFbConnection(); await store.audit('fb.disconnected', { by: sess.uid }); return send(res, 200, {}); }
      let r;
      if (m === 'POST' && (r = /^\/api\/agents\/(\w+)\/(start|pause|stop)$/.exec(p))) {
        requirePerm(sess.role, 'agents:control'); if (!KINDS.includes(r[1])) return send(res, 404, { error: 'unknown agent' });
        const status = { start: 'running', pause: 'paused', stop: 'stopped' }[r[2]];
        const a = await store.setAgentStatus(r[1], status); await store.audit(`agent.${r[2]}`, { agent: r[1], by: sess.uid }); return send(res, 200, a);
      }
      if (m === 'POST' && (r = /^\/api\/content\/(\w+)\/(approve|reject|publish)$/.exec(p))) {
        const item = await store.getContent(r[1]); if (!item) return send(res, 404, { error: 'not found' });
        requirePerm(sess.role, 'content:approve');
        if (r[2] === 'publish') {
          const ready = transition(item, 'published', human); // refuse sans approbation
          let meta; try { meta = await metaFactory(); const out = await meta.publishPost(item.body); const u = await store.updateContent(item.id, { ...ready, fb_post_id: out.id });
            await store.audit('content.published', { id: item.id, fb_post_id: out.id, by: sess.uid }); return send(res, 200, u);
          } catch (e) { await store.audit('content.publish_failed', { id: item.id, error: e.message }); if (e.status === 409) return send(res, 409, { error: e.message }); await store.updateContent(item.id, { status: 'failed' }); return send(res, 502, { error: e.message }); }
        }
        const u = await store.updateContent(item.id, transition(item, r[2] === 'approve' ? 'approved' : 'rejected', human));
        await store.audit(`content.${r[2]}`, { id: item.id, by: sess.uid }); return send(res, 200, u);
      }
      return send(res, 404, { error: 'not found' });
    } catch (e) { return send(res, e.status || 400, { error: e.status ? e.message : 'bad request' }); }
  });
}
