export function toAdminUser(row) {
  return {
    id: row.id,
    username: row.username,
    role: row.role,
    department: row.department,
    is_candidate: row.is_candidate,
    mfa_enrolled_at: row.mfa_enrolled_at,
    created_at: row.created_at,
    mfa_methods: row.mfa_methods,
    active_sessions: row.active_sessions,
  };
}
