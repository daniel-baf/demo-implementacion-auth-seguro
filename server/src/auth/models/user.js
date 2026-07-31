/**
 * Row -> DTO mappers for the `users` table.
 * Routes must never hand a raw SQLite row to the client: secrets
 * (password_hash, security_answer_hash, *_encrypted) live in those rows.
 */

export function toSessionUser(row) {
  return {
    id: row.id,
    username: row.username,
    role: row.role,
    department: row.department,
    is_candidate: row.is_candidate,
    mfa_enrolled_at: row.mfa_enrolled_at,
  };
}

export function toAccessTokenClaims(row, sid) {
  return {
    sub: row.id,
    username: row.username,
    role: row.role,
    department: row.department,
    sid,
  };
}

export function toMfaMethod(row, type) {
  return { id: row.id, label: row.label, created_at: row.created_at, type };
}
