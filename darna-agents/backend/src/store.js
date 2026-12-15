// Store en mémoire (tests et développement). L'implémentation Postgres suivra la même interface, selon 001_init.sql.
export function memoryStore() {
  const s = { content: [], inbox: [], usage: [], audit: [] };
  return {
    s,
    addContent: it => (s.content.push({ id: String(s.content.length + 1), ...it }), s.content.at(-1)),
    addInbox: it => (s.inbox.push({ id: String(s.inbox.length + 1), ...it }), s.inbox.at(-1)),
    addUsage: u => s.usage.push(u),
    audit: (action, details = {}) => s.audit.push({ action, details, at: new Date().toISOString() }),
  };
}
