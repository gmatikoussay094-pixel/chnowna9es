// Exécution d'un « tick » : appelé par un cron externe (POST /api/cron/tick). Ne fait que ce que les agents « running » doivent faire.
// Actuellement : l'agent Contenu produit des brouillons (max 3 en attente). Community/Analytics attendent leurs sources Meta (webhooks/Insights).
import { draftPost, TOPICS } from './agents/content.js';
const MAX_PENDING = 3;
export async function tick({ store, llmFactory }) {
  const summary = { ran: [], skipped: [] };
  const agents = await store.listAgents();
  const running = new Set(agents.filter(a => a.status === 'running').map(a => a.kind));
  for (const k of ['community', 'marketing', 'support', 'qa', 'analytics']) if (running.has(k)) summary.skipped.push(`${k}: pas encore planifié`);
  if (running.has('content')) {
    const items = await store.listContent();
    if (items.filter(i => i.status === 'pending_approval').length >= MAX_PENDING) summary.skipped.push('content: déjà 3 brouillons en attente');
    else {
      try {
        const llm = await llmFactory();
        const item = await draftPost({ llm, store, topic: TOPICS[items.length % TOPICS.length] });
        summary.ran.push(`content: brouillon ${item.id}`);
      } catch (e) {
        await store.setAgentStatus('content', 'error'); await store.audit('agent.error', { agent: 'content', error: e.message });
        summary.skipped.push(`content: erreur (${e.message})`);
      }
    }
  }
  await store.audit('cron.tick', summary);
  return summary;
}
