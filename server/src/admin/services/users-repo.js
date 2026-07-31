import { db } from '../../shared/db.js';
import { toAdminUser } from '../models/user-row.js';

export function listUsers() {
  return db
    .prepare(
      `SELECT u.id, u.username, u.role, u.department, u.is_candidate, u.mfa_enrolled_at, u.created_at,
              (SELECT COUNT(*) FROM totp_credentials t WHERE t.user_id = u.id) +
              (SELECT COUNT(*) FROM webauthn_credentials w WHERE w.user_id = u.id)
              AS mfa_methods,
              (SELECT COUNT(*) FROM sessions s
                WHERE s.user_id = u.id AND s.revoked_at IS NULL AND s.expires_at >= unixepoch()
              ) AS active_sessions
       FROM users u ORDER BY u.created_at`
    )
    .all()
    .map(toAdminUser);
}

export function findUser(id) {
  return db.prepare(`SELECT id, is_candidate FROM users WHERE id = ?`).get(Number(id));
}

export function setCandidate(userId, isCandidate) {
  db.prepare(`UPDATE users SET is_candidate = ? WHERE id = ?`).run(isCandidate ? 1 : 0, userId);
}
