// Store en mémoire (tests/dev). store.pg.js expose la MÊME interface asynchrone pour PostgreSQL.
export const KINDS = ['content', 'community', 'marketing', 'support', 'qa', 'analytics'];
export function memoryStore() {
  const s = { users: [], agents: KINDS.map(kind => ({ kind, status: 'stopped' })), content: [], inbox: [], usage: [], audit: [], qa: [], metrics: [], fb: null, seq: 0 };
  const id = () => String(++s.seq), now = () => new Date().toISOString();
  return {
    s,
    async createUser(u) { const r = { id: id(), ...u }; s.users.push(r); return r; },
    async findUser(email) { return s.users.find(u => u.email === email) || null; },
    async listAgents() { return s.agents.map(a => ({ ...a })); },
    async setAgentStatus(kind, status) { const a = s.agents.find(x => x.kind === kind); if (!a) throw new Error('unknown agent'); a.status = status; return { ...a }; },
    async addContent(it) { const r = { id: id(), created_at: now(), ...it }; s.content.push(r); return r; },
    async getContent(i) { return s.content.find(c => c.id === i) || null; },
    async updateContent(i, patch) { const c = s.content.find(x => x.id === i); Object.assign(c, patch); return { ...c }; },
    async listContent() { return s.content.map(c => ({ ...c })).reverse(); },
    async addInbox(it) { const r = { id: id(), created_at: now(), ...it }; s.inbox.push(r); return r; },
    async listInbox() { return s.inbox.map(c => ({ ...c })).reverse(); },
    async addUsage(u) { s.usage.push({ created_at: now(), ...u }); },
    async listUsage() { return s.usage.map(u => ({ ...u })); },
    async audit(action, details = {}) { s.audit.push({ action, details, created_at: now() }); },
    async listAudit() { return s.audit.map(a => ({ ...a })).reverse().slice(0, 200); },
    async addQa(r) { const x = { id: id(), created_at: now(), ...r }; s.qa.push(x); return x; },
    async listQa() { return s.qa.map(q => ({ ...q })).reverse(); },
    async upsertMetric(day, metric, value) { const m = s.metrics.find(x => x.day === day && x.metric === metric); m ? (m.value = value) : s.metrics.push({ day, metric, value }); },
    async getFbConnection() { return s.fb; },
    async saveFbConnection(c) { s.fb = { ...c }; },
    async deleteFbConnection() { s.fb = null; },
    async listMetrics(sinceDay) { return s.metrics.filter(m => m.day >= sinceDay).map(m => ({ ...m })); },
  };
}
