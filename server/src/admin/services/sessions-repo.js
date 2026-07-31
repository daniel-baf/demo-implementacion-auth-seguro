import { db } from '../../shared/db.js';
import { toAdminSession } from '../models/session-row.js';

export function listSessions() {
  return db
    .prepare(
      `SELECT s.id, s.user_id, u.username, s.user_agent, s.created_at, s.last_used_at,
              s.revoked_at, s.expires_at,
              CASE WHEN s.revoked_at IS NULL AND s.expires_at >= unixepoch()
                   THEN 1 ELSE 0 END AS active
       FROM sessions s JOIN users u ON u.id = s.user_id
       ORDER BY active DESC, s.last_used_at DESC`
    )
    .all()
    .map(toAdminSession);
}

export function revokeSession(sessionId) {
  const result = db
    .prepare(`UPDATE sessions SET revoked_at = unixepoch() WHERE id = ? AND revoked_at IS NULL`)
    .run(sessionId);
  return result.changes > 0;
}
