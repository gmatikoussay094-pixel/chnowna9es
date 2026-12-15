// Machine d'états des contenus : aucune publication sans approbation humaine.
const NEXT = {
  draft: ['pending_approval'],
  pending_approval: ['approved', 'rejected'],
  approved: ['scheduled', 'published', 'rejected'],
  scheduled: ['published', 'failed', 'rejected'],
  published: [], rejected: ['draft'], failed: ['scheduled'],
};
export function transition(item, to, actor) {
  if (!(NEXT[item.status] || []).includes(to)) throw new Error(`invalid transition ${item.status} -> ${to}`);
  if (to === 'approved') {
    if (!actor || actor.type !== 'human' || actor.role !== 'admin')
      throw new Error('approval requires a human admin');
    return { ...item, status: to, approved_by: actor.id, approved_at: new Date().toISOString() };
  }
  if ((to === 'scheduled' || to === 'published') && !item.approved_by)
    throw new Error('cannot schedule/publish without approval');
  return { ...item, status: to };
}
