// Tri des commentaires/messages. Les cas sensibles sont escaladés SANS appel IA et sans réponse automatique.
const SENSITIVE = [/شكوى|شكاية|نصب|احتيال|استرجاع|فلوسي|محامي|قضية|تهديد|بلاغ/i, /remboursement|arnaque|plainte|avocat|menace|police/i];
export function isSensitive(text) { return SENSITIVE.some(r => r.test(text)); }
export async function handleInbox({ llm, store, item }) {
  if (isSensitive(item.body)) {
    const row = await store.addInbox({ ...item, category: 'sensitive', status: 'escalated', draft_reply: null });
    await store.audit('inbox.escalated', { id: row.id, reason: 'sensitive_keyword' });
    return row;
  }
  const { answerSupport } = await import('./support.js');
  const r = await answerSupport(llm, item.body);
  const row = await store.addInbox({ ...item, category: r.answered ? 'faq' : 'request', status: r.answered ? 'new' : 'escalated', draft_reply: r.text });
  await store.audit(r.answered ? 'inbox.draft_created' : 'inbox.escalated', { id: row.id });
  return row; // la réponse reste un BROUILLON : l'envoi exige une action humaine (permission inbox:reply)
}
