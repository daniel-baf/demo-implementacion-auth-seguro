import { query } from '../../shared/db.js';
import { toAdminUser } from '../models/user-row.js';

export async function listUsers() {
  const { rows } = await query(
    `SELECT u.id, u.username, u.role, u.department, u.is_candidate, u.mfa_enrolled_at, u.created_at,
            (SELECT COUNT(*) FROM totp_credentials t WHERE t.user_id = u.id) +
            (SELECT COUNT(*) FROM webauthn_credentials w WHERE w.user_id = u.id)
            AS mfa_methods,
            (SELECT COUNT(*)::int FROM sessions s
              WHERE s.user_id = u.id AND s.revoked_at IS NULL AND s.expires_at >= EXTRACT(EPOCH FROM now())::int
            ) AS active_sessions
     FROM users u ORDER BY u.created_at`
  );
  return rows.map((row) => toAdminUser({ ...row, mfa_methods: Number(row.mfa_methods) }));
}

export async function findUser(id) {
  const { rows } = await query(`SELECT id, is_candidate FROM users WHERE id = $1`, [Number(id)]);
  return rows[0];
}

export async function setCandidate(userId, isCandidate) {
  await query(`UPDATE users SET is_candidate = $1 WHERE id = $2`, [
    isCandidate ? 1 : 0,
    userId,
  ]);
}
