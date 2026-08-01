import { query } from '../../shared/db.js';
import { verifyPurposeToken } from '../services/jwt.js';

/**
 * Guard for the /auth/enroll/* surface: the caller proved the first factor
 * but has no session yet, so it carries an enroll token instead of an access
 * token. Replies and returns null when the caller is not eligible.
 */
export async function enrollGuard(app, request, reply) {
  const token = (request.headers.authorization || '').replace(/^Bearer\s+/i, '');
  const payload = verifyPurposeToken(app, token, 'enroll');
  if (!payload) {
    reply.code(401).send({ error: 'valid enrollment token required' });
    return null;
  }
  const { rows } = await query(`SELECT * FROM users WHERE id = $1`, [payload.sub]);
  const user = rows[0];
  if (!user) {
    reply.code(401).send({ error: 'unknown user' });
    return null;
  }
  if (user.mfa_enrolled_at) {
    reply.code(409).send({ error: 'MFA already enrolled' });
    return null;
  }
  return user;
}
