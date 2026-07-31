export function toAdminSession(row) {
  return {
    id: row.id,
    user_id: row.user_id,
    username: row.username,
    user_agent: row.user_agent,
    created_at: row.created_at,
    last_used_at: row.last_used_at,
    revoked_at: row.revoked_at,
    expires_at: row.expires_at,
    active: row.active,
  };
}
