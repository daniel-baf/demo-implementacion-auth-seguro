import { query } from '../../shared/db.js';
import { toAdminSession } from '../models/session-row.js';

export async function listSessions() {
  const { rows } = await query(
    `SELECT s.id, s.user_id, u.username, s.user_agent, s.created_at, s.last_used_at,
            s.revoked_at, s.expires_at,
            CASE WHEN s.revoked_at IS NULL AND s.expires_at >= EXTRACT(EPOCH FROM now())::int
                 THEN 1 ELSE 0 END AS active
     FROM sessions s JOIN users u ON u.id = s.user_id
     ORDER BY active DESC, s.last_used_at DESC`
  );
  return rows.map(toAdminSession);
}

export async function revokeSession(sessionId) {
  const result = await query(
    `UPDATE sessions SET revoked_at = EXTRACT(EPOCH FROM now())::int WHERE id = $1 AND revoked_at IS NULL`,
    [sessionId]
  );
  return result.rowCount > 0;
}
