// Connexion de la Page Facebook (Facebook Login). Le secret de l'app et les tokens ne quittent jamais le serveur.
// Flux : URL de connexion -> code -> token utilisateur -> token longue durée -> /me/accounts -> token de la Page choisie (META_PAGE_ID).
export const DEFAULT_SCOPES = ['pages_show_list', 'pages_manage_posts', 'pages_manage_engagement', 'pages_read_engagement'];
export function fbConfigured(c) { return !!(c && c.appId && c.appSecret && c.redirectUri && c.version && c.pageId && c.encKey); }
export function buildLoginUrl(c, state) {
  const u = new URL(`https://www.facebook.com/${c.version}/dialog/oauth`);
  u.search = new URLSearchParams({ client_id: c.appId, redirect_uri: c.redirectUri, state, response_type: 'code', scope: (c.scopes || DEFAULT_SCOPES).join(',') });
  return u.toString();
}
export async function completeLogin(c, code, fetchImpl = fetch) {
  const g = async (path, params) => {
    const r = await fetchImpl(`https://graph.facebook.com/${c.version}/${path}?${new URLSearchParams(params)}`);
    const j = await r.json().catch(() => ({}));
    if (!r.ok || j.error) throw new Error(j?.error?.message || `Graph ${r.status}`);
    return j;
  };
  const short = await g('oauth/access_token', { client_id: c.appId, redirect_uri: c.redirectUri, client_secret: c.appSecret, code });
  const long = await g('oauth/access_token', { grant_type: 'fb_exchange_token', client_id: c.appId, client_secret: c.appSecret, fb_exchange_token: short.access_token });
  const pages = await g('me/accounts', { access_token: long.access_token });
  const page = (pages.data || []).find(p => String(p.id) === String(c.pageId));
  if (!page) throw new Error('configured Page not found among the pages this user can manage');
  return { pageId: page.id, pageName: page.name, pageToken: page.access_token, scopes: c.scopes || DEFAULT_SCOPES };
}
