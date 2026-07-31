import { db } from '../../shared/db.js';
import { config } from '../../shared/config.js';
import { toSessionUser, toAccessTokenClaims } from '../models/user.js';
import { rotateSession, revokeSessionByRefresh } from '../services/sessions.js';

export default async function tokenRoutes(app) {
  app.post('/refresh', async (request, reply) => {
    const { refreshToken } = request.body || {};
    const rotated = rotateSession(String(refreshToken || ''));
    if (!rotated) {
      return reply.code(401).send({ error: 'refresh token invalid, revoked or expired' });
    }
    const user = db.prepare(`SELECT * FROM users WHERE id = ?`).get(rotated.userId);
    const accessToken = app.jwt.sign(toAccessTokenClaims(user, rotated.sid), {
      expiresIn: config.accessTokenTtl,
    });
    return { accessToken, refreshToken: rotated.refreshToken };
  });

  app.post('/logout', async (request) => {
    const { refreshToken } = request.body || {};
    if (refreshToken) revokeSessionByRefresh(String(refreshToken));
    return { ok: true };
  });

  app.get('/me', { preHandler: [app.authenticate] }, async (request) => {
    const row = db.prepare(`SELECT * FROM users WHERE id = ?`).get(request.user.sub);
    return { user: toSessionUser(row) };
  });
}
