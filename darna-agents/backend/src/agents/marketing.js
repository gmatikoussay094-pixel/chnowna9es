// Propose des idées de campagne à partir d'un rapport réel. Sortie = texte de recommandation, jamais de publication.
export async function suggestStrategy({ llm, report }) {
  if (!report.metrics.length) return { text: null, reason: 'Aucune métrique disponible : connectez la Page Facebook et collectez des Insights d’abord.' };
  const text = await llm('marketing', [
    { role: 'system', content: 'Tu es un conseiller marketing pour une app de budget familial en Tunisie. Base-toi UNIQUEMENT sur les chiffres fournis, n’invente aucune statistique, propose 3 actions concrètes et mesurables.' },
    { role: 'user', content: JSON.stringify(report) },
  ]);
  return { text };
}
