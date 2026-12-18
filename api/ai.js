// مساعد القفة: لا تُرسل مفاتيح المزود إلى المتصفح.
const APPWRITE = 'https://fra.cloud.appwrite.io/v1';
const PROJECT = '6b2013690036c5b60e87';
const MODEL = 'google/gemini-3.1-flash-lite';
const CATEGORIES = ['مواد غذائية', 'خضرة وغلة', 'لحوم وأجبان', 'منظفات', 'أخرى'];
const WINDOW_SECONDS = 3600;
const MAX_REQUEST_BYTES = 16 * 1024;
const MAX_MESSAGE_LENGTH = 500;
const MAX_ITEMS = 80;
const localHits = new Map(); // Fallback only; configure Upstash for distributed limits.

const str = (v, max) => (typeof v === 'string' ? v.slice(0, max) : '');
const num = v => {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? Math.min(n, 100000) : 0;
};

async function rateLimit(userId) {
  const redisUrl = process.env.UPSTASH_REDIS_REST_URL;
  const redisToken = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (redisUrl && redisToken) {
    const endpoint = redisUrl.replace(/\/+$/, '') + '/pipeline';
    const key = 'chnia-na9es:ai:' + encodeURIComponent(userId);
    const script = "local n=redis.call('INCR',KEYS[1]); if n==1 then redis.call('EXPIRE',KEYS[1],ARGV[1]); end; return n";
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + redisToken, 'Content-Type': 'application/json' },
      body: JSON.stringify([['EVAL', script, 1, key, WINDOW_SECONDS]]),
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) throw new Error('rate-limit-store-unavailable');
    const result = await response.json();
    const count = Number(result?.[0]?.result);
    if (!Number.isFinite(count)) throw new Error('rate-limit-store-invalid-response');
    return count <= 15;
  }

  // Best-effort fallback until shared Redis credentials are configured.
  const now = Date.now();
  for (const [id, timestamps] of localHits) {
    const fresh = timestamps.filter(t => now - t < WINDOW_SECONDS * 1000);
    if (fresh.length) localHits.set(id, fresh);
    else localHits.delete(id);
  }
  if (!localHits.has(userId) && localHits.size >= 5000) {
    const oldest = localHits.keys().next().value;
    if (oldest) localHits.delete(oldest);
  }
  const recent = (localHits.get(userId) || []).filter(t => now - t < WINDOW_SECONDS * 1000);
  if (recent.length >= 15) return false;
  localHits.set(userId, [...recent, now]);
  return true;
}

function parseModelJson(raw) {
  const value = String(raw || '').trim().replace(/^\`\`\`(?:json)?\s*/i, '').replace(/\s*\`\`\`$/, '');
  const start = value.indexOf('{');
  const end = value.lastIndexOf('}');
  if (start < 0 || end <= start) throw new Error('invalid-model-json');
  return JSON.parse(value.slice(start, end + 1));
}

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  const fail = (code, error) => res.status(code).json({ error });

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return fail(405, 'method');
  }
  const contentType = str(req.headers['content-type'], 100).toLowerCase();
  if (!contentType.includes('application/json')) return fail(415, 'content-type');

  let body = req.body;
  if (typeof body === 'string') {
    if (Buffer.byteLength(body, 'utf8') > MAX_REQUEST_BYTES) return fail(413, 'too-large');
    try { body = JSON.parse(body); } catch (_) { return fail(400, 'json'); }
  } else if (body && Buffer.byteLength(JSON.stringify(body), 'utf8') > MAX_REQUEST_BYTES) {
    return fail(413, 'too-large');
  }
  if (!body || typeof body !== 'object' || Array.isArray(body)) return fail(400, 'body');

  const jwt = str(req.headers['x-appwrite-jwt'], 4096);
  if (!jwt) return fail(401, 'auth');

  try {
    const me = await fetch(APPWRITE + '/account', {
      headers: { 'X-Appwrite-Project': PROJECT, 'X-Appwrite-JWT': jwt },
      signal: AbortSignal.timeout(8000),
    });
    if (!me.ok) return fail(401, 'auth');
    const account = await me.json();
    const userId = str(account?.$id, 128);
    if (!userId) return fail(401, 'auth');

    let allowed;
    try { allowed = await rateLimit(userId); }
    catch (error) {
      console.error('rate-limit-store', error?.message);
      return fail(503, 'rate-limit-unavailable');
    }
    if (!allowed) return fail(429, 'limit');

    const message = str(body.message, MAX_MESSAGE_LENGTH).trim();
    if (!message) return fail(400, 'empty');
    if (body.items !== undefined && !Array.isArray(body.items)) return fail(400, 'items');
    const list = (Array.isArray(body.items) ? body.items : []).slice(0, MAX_ITEMS).map(item => ({
      name: str(item?.name, 60).trim(),
      price: num(item?.price),
    })).filter(item => item.name);

    const key = process.env.GEMINI_API_KEY;
    const gatewayKey = process.env.AI_GATEWAY_API_KEY;
    const token = key || gatewayKey; // Only server-side environment secrets may authorize provider requests.
    const url = key
      ? 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions'
      : 'https://ai-gateway.vercel.sh/v1/chat/completions';
    if (!token) return fail(503, 'unavailable');

    const ai = await fetch(url, {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(20000),
      body: JSON.stringify({
        model: key ? 'gemini-3.5-flash-lite' : MODEL,
        max_tokens: 2000,
        reasoning_effort: 'low',
        messages: [
          { role: 'system', content: `أنت مساعد تسوق لعائلة تونسية. جاوب بلغة المستخدم (الأصل: الدارجة التونسية) وباختصار. الأسوام تقديرية بالدينار التونسي. ما تجاوبش خارج الأكل والتسوق والميزانية. رجّع JSON فقط: {"reply":"...","items":[{"name":"...","price":0,"category":"واحد من ${CATEGORIES.join('، ')}","priority":"essential أو optional"}]}` },
          { role: 'user', content: JSON.stringify({ message, budget: num(body.budget), list }) },
        ],
      }),
    });
    if (!ai.ok) {
      console.error('ai-provider', ai.status);
      return fail(503, 'unavailable');
    }

    const providerData = await ai.json();
    const out = parseModelJson(providerData?.choices?.[0]?.message?.content);
    const items = (Array.isArray(out.items) ? out.items : []).slice(0, 20).map(item => ({
      name: str(item?.name, 80).trim(),
      price: num(item?.price),
      category: CATEGORIES.includes(item?.category) ? item.category : 'أخرى',
      priority: item?.priority === 'essential' ? 'essential' : 'optional',
    })).filter(item => item.name);

    return res.status(200).json({ reply: str(out.reply, 1500), items });
  } catch (error) {
    console.error('ai', error?.message);
    return fail(502, 'error');
  }
};
