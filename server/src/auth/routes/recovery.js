import { db } from '../../shared/db.js';
import { config } from '../../shared/config.js';
import {
  hashSecret,
  verifySecret,
  checkPasswordPolicy,
  normalizeSecurityAnswer,
} from '../../shared/services/passwords.js';
import { verifyPurposeToken, signPurposeToken } from '../services/jwt.js';
import { revokeAllUserSessions } from '../services/sessions.js';

export default async function recoveryRoutes(app) {
  app.post('/recover/question', async (request, reply) => {
    const { username } = request.body || {};
    const user = db
      .prepare(`SELECT security_question FROM users WHERE username = ?`)
      .get(username || '');
    if (!user) return reply.code(404).send({ error: 'user not found' });
    return { question: user.security_question };
  });

  app.post('/recover/verify', async (request, reply) => {
    const { username, answer } = request.body || {};
    const user = db.prepare(`SELECT * FROM users WHERE username = ?`).get(username || '');
    if (!user || !verifySecret(normalizeSecurityAnswer(answer), user.security_answer_hash)) {
      return reply.code(401).send({ error: 'wrong answer' });
    }
    const resetToken = signPurposeToken(app, user.id, 'reset', config.resetTokenTtl);
    return { resetToken };
  });

  app.post('/recover/reset', async (request, reply) => {
    const { resetToken, newPassword } = request.body || {};
    const payload = verifyPurposeToken(app, resetToken, 'reset');
    if (!payload) return reply.code(401).send({ error: 'invalid or expired reset token' });

    const policyErrors = checkPasswordPolicy(newPassword);
    if (policyErrors.length > 0) {
      return reply.code(422).send({ error: 'password does not meet the policy', policyErrors });
    }

    db.prepare(`UPDATE users SET password_hash = ? WHERE id = ?`).run(
      hashSecret(newPassword),
      payload.sub
    );
    const revoked = revokeAllUserSessions(payload.sub);
    return { ok: true, sessionsRevoked: revoked };
  });
}
