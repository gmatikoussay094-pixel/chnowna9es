// مساعد القفة: المفتاح يبقى في السيرفر (رمز OIDC متاع Vercel)، وكان المستخدمين المسجلين يستعملوه
const APPWRITE = 'https://fra.cloud.appwrite.io/v1';
const PROJECT = '6b2013690036c5b60e87';
const MODEL = 'google/gemini-3.1-flash-lite';
const CATEGORIES = ['مواد غذائية', 'خضرة وغلة', 'لحوم وأجبان', 'منظفات', 'أخرى'];
const hits = new Map(); // حد تقريبي: يتصفر مع كل إعادة تشغيل للسيرفر

const str = (v, max) => (typeof v === 'string' ? v.slice(0, max) : '');
const num = v => { const n = Number(v); return Number.isFinite(n) && n > 0 ? Math.min(n, 100000) : 0; };

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const fail = (code, error) => res.status(code).json({ error });
  if (req.method !== 'POST') return fail(405, 'method');
  const jwt = str(req.headers['x-appwrite-jwt'], 4096);
  if (!jwt) return fail(401, 'auth');
  try {
    const me = await fetch(APPWRITE + '/account', { headers: { 'X-Appwrite-Project': PROJECT, 'X-Appwrite-JWT': jwt }, signal: AbortSignal.timeout(8000) });
    if (!me.ok) return fail(401, 'auth');
    const { $id } = await me.json();

    const now = Date.now();
    const recent = (hits.get($id) || []).filter(t => now - t < 3600000);
    if (recent.length >= 15) return fail(429, 'limit');
    hits.set($id, [...recent, now]);

    const body = req.body || {};
    const message = str(body.message, 500).trim();
    if (!message) return fail(400, 'empty');
    const list = (Array.isArray(body.items) ? body.items : []).slice(0, 80).map(i => ({ name: str(i?.name, 60), price: num(i?.price) }));
    // مفتاح Gemini المجاني إذا موجود، وإلا Vercel AI Gateway
    const key = process.env.GEMINI_API_KEY;
    const token = key || process.env.AI_GATEWAY_API_KEY || req.headers['x-vercel-oidc-token'];
    const url = key ? 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions' : 'https://ai-gateway.vercel.sh/v1/chat/completions';
    if (!token) return fail(503, 'unavailable');

    const ai = await fetch(url, {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(20000),
      body: JSON.stringify({
        model: key ? 'gemini-3.5-flash-lite' : MODEL, max_tokens: 2000, reasoning_effort: 'low',
        messages: [
          { role: 'system', content: `أنت مساعد تسوق لعائلة تونسية. جاوب بلغة المستخدم (الأصل: الدارجة التونسية) وباختصار. الأسوام تقديرية بالدينار التونسي. ما تجاوبش خارج الأكل والتسوق والميزانية. رجّع JSON فقط: {"reply":"...","items":[{"name":"...","price":0,"category":"واحد من ${CATEGORIES.join('، ')}","priority":"essential أو optional"}]}` },
          { role: 'user', content: JSON.stringify({ message, budget: num(body.budget), list }) },
        ],
      }),
    });
    if (!ai.ok) { console.error('ai-provider', ai.status); return fail(503, 'unavailable'); }
    const text = (await ai.json()).choices?.[0]?.message?.content || '';
    const out = JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1));
    const items = (Array.isArray(out.items) ? out.items : []).slice(0, 20).map(i => ({
      name: str(i?.name, 80).trim(), price: num(i?.price),
      category: CATEGORIES.includes(i?.category) ? i.category : 'أخرى',
      priority: i?.priority === 'essential' ? 'essential' : 'optional',
    })).filter(i => i.name);
    res.status(200).json({ reply: str(out.reply, 1500), items });
  } catch (e) {
    console.error('ai', e?.message);
    fail(502, 'error');
  }
};
