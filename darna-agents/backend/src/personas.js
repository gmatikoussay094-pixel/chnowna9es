// Personas de simulation : profil généré de façon déterministe à partir d'une graine (aucun appel IA).
// Le modèle IA n'est appelé que lorsqu'un persona agit. Rien ici ne touche Facebook.
const INTERESTS = ['budget familial','courses au marché','épargne','promotions','cuisine économique','transport','factures','éducation des enfants','mode seconde main','énergie'];
const STYLES = ['bref et direct','chaleureux','sceptique','humoristique','détaillé','prudent'];
const GOALS = ['réduire les dépenses mensuelles','épargner pour un projet','mieux planifier les courses','comparer les prix','éviter les achats impulsifs'];
function rng(seed) { let s = BigInt(seed) & 0xffffffffn || 1n; return () => { s = (s * 1664525n + 1013904223n) & 0xffffffffn; return Number(s) / 2 ** 32; }; }
export function makePersona(seed) {
  const r = rng(seed), pick = a => a[Math.floor(r() * a.length)];
  const interests = [...new Set([pick(INTERESTS), pick(INTERESTS), pick(INTERESTS)])];
  return { seed: Number(seed), simulated: true, label: `SIM-${seed}`, interests, style: pick(STYLES), goal: pick(GOALS), budgetTND: Math.round(300 + r() * 2200) };
}
