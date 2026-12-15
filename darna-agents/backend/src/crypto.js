// AES-256-GCM pour chiffrer les tokens Facebook. Clé : TOKEN_ENC_KEY (32 octets en base64), jamais dans le code.
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
function key(k = process.env.TOKEN_ENC_KEY) {
  const b = Buffer.from(k || '', 'base64');
  if (b.length !== 32) throw new Error('TOKEN_ENC_KEY must be 32 bytes, base64-encoded');
  return b;
}
export function encrypt(plain, k) {
  const iv = randomBytes(12), c = createCipheriv('aes-256-gcm', key(k), iv);
  const ct = Buffer.concat([c.update(plain, 'utf8'), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), ct]); // iv(12) | tag(16) | ciphertext
}
export function decrypt(buf, k) {
  const d = createDecipheriv('aes-256-gcm', key(k), buf.subarray(0, 12));
  d.setAuthTag(buf.subarray(12, 28));
  return Buffer.concat([d.update(buf.subarray(28)), d.final()]).toString('utf8');
}
