// Store PostgreSQL (schéma db/001_init.sql). NON TESTÉ : aucun serveur Postgres disponible lors de l'écriture.
// Dépendance : `npm i pg`. Même interface asynchrone que memoryStore.
const CONTENT_FIELDS = ['status', 'approved_by', 'approved_at', 'fb_post_id', 'scheduled_for', 'body'];
export async function pgStore(connectionString) {
  const { default: pg } = await import('pg');
  const pool = new pg.Pool({ connectionString, ssl: process.env.PGSSL === 'disable' ? false : { rejectUnauthorized: true } });
  const q = async (sql, args = []) => (await pool.query(sql, args)).rows;
  const one = async (sql, args) => (await q(sql, args))[0] || null;
  return {
    pool,
    createUser: u => one('INSERT INTO admin_users(email,role,password_hash) VALUES($1,$2,$3) RETURNING *', [u.email, u.role, u.password_hash]),
    findUser: email => one('SELECT * FROM admin_users WHERE email=$1', [email]),
    listAgents: () => q('SELECT kind,status FROM agents ORDER BY kind'),
    setAgentStatus: (kind, status) => one('UPDATE agents SET status=$2, updated_at=now() WHERE kind=$1 RETURNING kind,status', [kind, status]),
    addContent: it => one('INSERT INTO content_items(body,topic,status,ai_generated,approved_by) VALUES($1,$2,$3,$4,$5) RETURNING *', [it.body, it.topic ?? null, it.status, it.ai_generated ?? true, it.approved_by ?? null]),
    getContent: id => one('SELECT * FROM content_items WHERE id=$1', [id]),
    async updateContent(id, patch) {
      const keys = CONTENT_FIELDS.filter(k => k in patch); if (!keys.length) return this.getContent(id);
      return one(`UPDATE content_items SET ${keys.map((k, i) => `${k}=$${i + 2}`).join(',')} WHERE id=$1 RETURNING *`, [id, ...keys.map(k => patch[k])]);
    },
    listContent: () => q('SELECT * FROM content_items ORDER BY created_at DESC LIMIT 200'),
    addInbox: it => one('INSERT INTO inbox_items(kind,fb_id,body,category,status,draft_reply) VALUES($1,$2,$3,$4,$5,$6) RETURNING *', [it.kind, it.fb_id, it.body, it.category ?? null, it.status ?? 'new', it.draft_reply ?? null]),
    listInbox: () => q('SELECT * FROM inbox_items ORDER BY created_at DESC LIMIT 200'),
    addUsage: u => q('INSERT INTO ai_usage(agent_kind,model,input_tokens,output_tokens,cost_usd) VALUES($1,$2,$3,$4,$5)', [u.agent, u.model, u.input_tokens, u.output_tokens, u.cost_usd]),
    listUsage: async () => (await q('SELECT agent_kind AS agent,model,input_tokens,output_tokens,cost_usd::float8 AS cost_usd,created_at FROM ai_usage ORDER BY created_at')),
    audit: (action, details = {}) => q('INSERT INTO audit_log(action,details) VALUES($1,$2)', [action, details]),
    listAudit: () => q('SELECT action,details,created_at FROM audit_log ORDER BY id DESC LIMIT 200'),
    addQa: r => one('INSERT INTO qa_runs(target_url,passed,total,report) VALUES($1,$2,$3,$4) RETURNING *', [r.target_url, r.passed, r.total, r.report]),
    listQa: () => q('SELECT * FROM qa_runs ORDER BY created_at DESC LIMIT 50'),
    upsertMetric: (day, metric, value) => q('INSERT INTO page_metrics(day,metric,value) VALUES($1,$2,$3) ON CONFLICT(day,metric) DO UPDATE SET value=EXCLUDED.value', [day, metric, value]),
    listMetrics: since => q("SELECT to_char(day,'YYYY-MM-DD') AS day,metric,value::float8 AS value FROM page_metrics WHERE day>=$1", [since]),
    getFbConnection: () => one('SELECT page_id,page_name,token_ciphertext FROM fb_connections ORDER BY created_at DESC LIMIT 1'),
    saveFbConnection: c => q('INSERT INTO fb_connections(page_id,page_name,token_ciphertext,scopes,connected_by) VALUES($1,$2,$3,$4,$5) ON CONFLICT(page_id) DO UPDATE SET page_name=EXCLUDED.page_name, token_ciphertext=EXCLUDED.token_ciphertext, scopes=EXCLUDED.scopes, connected_by=EXCLUDED.connected_by', [c.page_id, c.page_name, c.token_ciphertext, c.scopes, c.connected_by]),
    deleteFbConnection: () => q('DELETE FROM fb_connections'),
  };
}
