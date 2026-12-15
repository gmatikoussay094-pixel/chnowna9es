// Démarrage : SESSION_SECRET (>=32 car.) obligatoire. DATABASE_URL => Postgres, sinon mémoire (développement uniquement).
import { createApp } from './server.js';
import { memoryStore } from './store.js';
import { hashPassword } from './auth.js';
import { decrypt } from './crypto.js';
import { metaClient } from './meta.js';
import { makeLLM } from './llm.js';
const env = process.env;
if (!env.SESSION_SECRET || env.SESSION_SECRET.length < 32) throw new Error('SESSION_SECRET (>=32 chars) is required');
const store = env.DATABASE_URL ? await (await import('./store.pg.js')).pgStore(env.DATABASE_URL) : memoryStore();
if (!env.DATABASE_URL) console.warn('[dev] DATABASE_URL absent : stockage en mémoire, données perdues à l’arrêt');
if (env.ADMIN_EMAIL && env.ADMIN_PASSWORD && !(await store.findUser(env.ADMIN_EMAIL.toLowerCase())))
  await store.createUser({ email: env.ADMIN_EMAIL.toLowerCase(), role: 'admin', password_hash: hashPassword(env.ADMIN_PASSWORD) });
const metaFactory = async () => {
  const c = await store.getFbConnection();
  if (!c) throw Object.assign(new Error('Facebook not connected'), { status: 409 });
  return metaClient({ pageId: c.page_id, pageToken: decrypt(c.token_ciphertext), version: env.META_GRAPH_VERSION });
};
const llmFactory = async () => makeLLM({ onUsage: u => store.addUsage(u) });
const fb = { appId: env.META_APP_ID, appSecret: env.META_APP_SECRET, redirectUri: env.META_REDIRECT_URI, version: env.META_GRAPH_VERSION, pageId: env.META_PAGE_ID, encKey: env.TOKEN_ENC_KEY, scopes: env.META_SCOPES ? env.META_SCOPES.split(',') : undefined };
createApp({ store, fb, secret: env.SESSION_SECRET, metaFactory, llmFactory, cronSecret: env.CRON_SECRET || '', secureCookie: env.NODE_ENV === 'production' })
  .listen(env.PORT || 3000, () => console.log('DARNA agents listening on', env.PORT || 3000));
