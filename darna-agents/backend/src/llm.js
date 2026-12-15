// Adaptateur OpenAI (Chat Completions). Modèle et clé viennent de l'environnement : rien d'inventé ni de codé en dur.
// Les prix ne sont jamais supposés : fournis via OPENAI_PRICE_IN_PER_M / OPENAI_PRICE_OUT_PER_M (USD / million de tokens).
export function makeLLM({ apiKey = process.env.OPENAI_API_KEY, model = process.env.OPENAI_MODEL, fetchImpl = fetch, onUsage = () => {} } = {}) {
  if (!apiKey) throw new Error('OPENAI_API_KEY is required (server-side env only)');
  if (!model) throw new Error('OPENAI_MODEL is required');
  const pin = Number(process.env.OPENAI_PRICE_IN_PER_M), pout = Number(process.env.OPENAI_PRICE_OUT_PER_M);
  return async function chat(agent, messages) {
    const res = await fetchImpl('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ model, messages }),
    });
    const j = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(j?.error?.message || `OpenAI ${res.status}`);
    const u = j.usage || {};
    const cost = pin >= 0 && pout >= 0 && !Number.isNaN(pin + pout) ? (u.prompt_tokens * pin + u.completion_tokens * pout) / 1e6 : null;
    onUsage({ agent, model, input_tokens: u.prompt_tokens || 0, output_tokens: u.completion_tokens || 0, cost_usd: cost });
    return j.choices?.[0]?.message?.content?.trim() ?? '';
  };
}
