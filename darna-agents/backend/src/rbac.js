// Permissions par rôle. Tout ce qui n'est pas listé est refusé.
const PERMS = {
  admin:  ['agents:control', 'content:write', 'content:approve', 'inbox:reply', 'fb:connect', 'users:manage', 'read'],
  editor: ['content:write', 'inbox:reply', 'read'],
  viewer: ['read'],
};
export const can = (role, perm) => (PERMS[role] || []).includes(perm);
export function requirePerm(role, perm) {
  if (!can(role, perm)) { const e = new Error('forbidden'); e.status = 403; throw e; }
}
