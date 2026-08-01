import { query } from '../../shared/db.js';
import { config } from '../../shared/config.js';
import { toSessionUser, toAccessTokenClaims } from '../models/user.js';
import { rotateSession, revokeSessionByRefresh } from '../services/sessions.js';

export default async function tokenRoutes(app) {
  app.post('/refresh', async (request, reply) => {
    const { refreshToken } = request.body || {};
    const rotated = await rotateSession(String(refreshToken || ''));
    if (!rotated) {
      return reply.code(401).send({ error: 'refresh token invalid, revoked or expired' });
    }
    const { rows } = await query(`SELECT * FROM users WHERE id = $1`, [rotated.userId]);
    const user = rows[0];
    const accessToken = app.jwt.sign(toAccessTokenClaims(user, rotated.sid), {
      expiresIn: config.accessTokenTtl,
    });
    return { accessToken, refreshToken: rotated.refreshToken };
  });

  app.post('/logout', async (request) => {
    const { refreshToken } = request.body || {};
    if (refreshToken) await revokeSessionByRefresh(String(refreshToken));
    return { ok: true };
  });

  app.get('/me', { preHandler: [app.authenticate] }, async (request) => {
    const { rows } = await query(`SELECT * FROM users WHERE id = $1`, [request.user.sub]);
    return { user: toSessionUser(rows[0]) };
  });
}
