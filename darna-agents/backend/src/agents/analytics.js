// Rapports à partir des métriques déjà stockées (aucune valeur inventée). Jours au format YYYY-MM-DD.
const sum = a => a.reduce((x, y) => x + y, 0);
export function buildReport(metrics, endDay, days) {
  const end = new Date(endDay + 'T00:00:00Z'), startOf = n => new Date(end - n * 864e5).toISOString().slice(0, 10);
  const cur = metrics.filter(m => m.day > startOf(days) && m.day <= endDay);
  const prev = metrics.filter(m => m.day > startOf(2 * days) && m.day <= startOf(days));
  const names = [...new Set(metrics.map(m => m.metric))].sort();
  return { endDay, days, metrics: names.map(name => {
    const c = sum(cur.filter(m => m.metric === name).map(m => Number(m.value)));
    const p = sum(prev.filter(m => m.metric === name).map(m => Number(m.value)));
    return { name, total: c, previous: p, change_pct: p === 0 ? null : Math.round(((c - p) / p) * 1000) / 10 };
  }) };
}
export const dailyReport = (m, day) => buildReport(m, day, 1);
export const weeklyReport = (m, day) => buildReport(m, day, 7);
