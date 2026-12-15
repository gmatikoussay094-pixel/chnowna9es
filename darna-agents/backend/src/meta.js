// Client Meta Graph API minimal. La version vient de META_GRAPH_VERSION (obligatoire, pas de valeur inventée).
// Endpoints d'après la doc officielle : POST /{page-id}/feed ; GET /{object-id}/comments.
export function metaClient({ pageId, pageToken, version = process.env.META_GRAPH_VERSION, fetchImpl = fetch }) {
  if (!version) throw new Error('META_GRAPH_VERSION is required (e.g. the version shown in your Meta app dashboard)');
  const base = `https://graph.facebook.com/${version}`;
  async function call(path, { method = 'GET', body } = {}) {
    const res = await fetchImpl(`${base}/${path}`, {
      method,
      headers: { Authorization: `Bearer ${pageToken}`, 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) { const e = new Error(json?.error?.message || `Graph API ${res.status}`); e.status = res.status; e.code = json?.error?.code; throw e; }
    return json;
  }
  return {
    publishPost: message => call(`${pageId}/feed`, { method: 'POST', body: { message } }),
    getComments: objectId => call(`${objectId}/comments`),
    // Les noms de métriques ne sont PAS codés en dur : à choisir dans la doc Insights de votre version d'API.
    getInsights: (metrics, period) => call(`${pageId}/insights?metric=${encodeURIComponent(metrics.join(','))}&period=${encodeURIComponent(period)}`),
    replyToComment: (commentId, message) => call(`${commentId}/comments`, { method: 'POST', body: { message } }),
  };
}
