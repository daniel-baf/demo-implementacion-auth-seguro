import { db } from '../db.js';
import { revokeAllUserSessions } from '../services/tokens.js';

// RBAC gate: every route here requires the admin role.
export default async function adminRoutes(app) {
  app.addHook('preHandler', app.authenticate);
  app.addHook('preHandler', app.requireAdmin);

  app.get('/users', async () => {
    const users = db
      .prepare(
        `SELECT u.id, u.username, u.role, u.department, u.mfa_type, u.mfa_enrolled_at, u.created_at,
                (SELECT COUNT(*) FROM sessions s
                  WHERE s.user_id = u.id AND s.revoked_at IS NULL AND s.expires_at >= unixepoch()
                ) AS active_sessions
         FROM users u ORDER BY u.created_at`
      )
      .all();
    return { users };
  });

  app.get('/sessions', async () => {
    const sessions = db
      .prepare(
        `SELECT s.id, s.user_id, u.username, s.user_agent, s.created_at, s.last_used_at,
                s.revoked_at, s.expires_at,
                CASE WHEN s.revoked_at IS NULL AND s.expires_at >= unixepoch()
                     THEN 1 ELSE 0 END AS active
         FROM sessions s JOIN users u ON u.id = s.user_id
         ORDER BY active DESC, s.last_used_at DESC`
      )
      .all();
    return { sessions };
  });

  // The star of the demo: revoking sets revoked_at, and since every request
  // checks the session by its sid claim, the user's NEXT request is a 401 —
  // even if their 5-minute JWT has not expired yet.
  app.post('/sessions/:id/revoke', async (request, reply) => {
    const result = db
      .prepare(`UPDATE sessions SET revoked_at = unixepoch() WHERE id = ? AND revoked_at IS NULL`)
      .run(request.params.id);
    if (result.changes === 0) {
      return reply.code(404).send({ error: 'session not found or already revoked' });
    }
    return { revoked: true, sessionId: request.params.id };
  });

  app.post('/users/:id/revoke-all', async (request, reply) => {
    const user = db.prepare(`SELECT id FROM users WHERE id = ?`).get(Number(request.params.id));
    if (!user) return reply.code(404).send({ error: 'user not found' });
    const revoked = revokeAllUserSessions(user.id);
    return { revoked };
  });
}
