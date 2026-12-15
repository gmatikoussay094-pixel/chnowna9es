// Crée des brouillons de posts. Rien n'est publié : statut pending_approval, validation humaine requise.
export const TOPICS = ['budget familial', 'dépenses du foyer', 'économiser de l’argent', 'courses intelligentes'];
export async function draftPost({ llm, store, topic }) {
  if (!TOPICS.includes(topic)) throw new Error('unknown topic');
  const body = await llm('content', [
    { role: 'system', content: 'Tu rédiges un post Facebook court, utile, en arabe tunisien simple, sans promesse chiffrée mensongère ni faux témoignage. Pas de hashtags en excès.' },
    { role: 'user', content: `Sujet : ${topic}` },
  ]);
  const item = await store.addContent({ body, topic, status: 'pending_approval', ai_generated: true, approved_by: null });
  await store.audit('content.drafted', { id: item.id, topic });
  return item;
}
