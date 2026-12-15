import { scryptSync, randomBytes, timingSafeEqual, createHmac } from 'node:crypto';
export function hashPassword(pw) { const salt = randomBytes(16); return `scrypt$${salt.toString('hex')}$${scryptSync(pw, salt, 64).toString('hex')}`; }
export function verifyPassword(pw, stored) {
  const [alg, saltHex, hashHex] = String(stored).split('$'); if (alg !== 'scrypt') return false;
  const h = scryptSync(pw, Buffer.from(saltHex, 'hex'), 64), exp = Buffer.from(hashHex, 'hex');
  return h.length === exp.length && timingSafeEqual(h, exp);
}
const b64 = b => Buffer.from(b).toString('base64url');
export function signSession(payload, secret, ttlSec = 8 * 3600) {
  if (!secret || secret.length < 32) throw new Error('SESSION_SECRET must be at least 32 chars');
  const body = b64(JSON.stringify({ ...payload, exp: Math.floor(Date.now() / 1000) + ttlSec }));
  return `${body}.${createHmac('sha256', secret).update(body).digest('base64url')}`;
}
export function verifySession(tok, secret) {
  const [body, sig] = String(tok || '').split('.'); if (!body || !sig) return null;
  const exp = createHmac('sha256', secret).update(body).digest('base64url');
  if (sig.length !== exp.length || !timingSafeEqual(Buffer.from(sig), Buffer.from(exp))) return null;
  const p = JSON.parse(Buffer.from(body, 'base64url').toString());
  return p.exp > Math.floor(Date.now() / 1000) ? p : null;
}
