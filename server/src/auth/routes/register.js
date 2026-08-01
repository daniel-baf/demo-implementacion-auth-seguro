import { query } from '../../shared/db.js';
import {
  hashSecret,
  checkPasswordPolicy,
  normalizeSecurityAnswer,
} from '../../shared/services/passwords.js';
import { encryptField } from '../../shared/services/encryption.js';
import { config } from '../../shared/config.js';
import { isValidUsername, normalizeDepartment } from '../helpers/validation.js';
import { signPurposeToken } from '../services/jwt.js';

export default async function registerRoutes(app) {
  app.post('/register', async (request, reply) => {
    const { username, password, department, securityQuestion, securityAnswer, phone, email, dpi } =
      request.body || {};

    if (!isValidUsername(username)) {
      return reply.code(422).send({ error: 'username must be 3-32 chars [a-zA-Z0-9_.-]' });
    }
    const policyErrors = checkPasswordPolicy(password);
    if (policyErrors.length > 0) {
      return reply.code(422).send({ error: 'password does not meet the policy', policyErrors });
    }
    if (!securityQuestion?.trim() || !securityAnswer?.trim()) {
      return reply.code(422).send({ error: 'security question and answer are required' });
    }
    if (!phone?.trim() || !email?.trim() || !dpi?.trim()) {
      return reply.code(422).send({ error: 'phone, email and DPI are required' });
    }

    let user;
    try {
      const { rows } = await query(
        `INSERT INTO users (username, password_hash, department, security_question, security_answer_hash,
                            phone_encrypted, email_encrypted, dpi_encrypted)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING id`,
        [
          username,
          hashSecret(password),
          normalizeDepartment(department),
          securityQuestion.trim(),
          hashSecret(normalizeSecurityAnswer(securityAnswer)),
          encryptField(phone.trim()),
          encryptField(email.trim().toLowerCase()),
          encryptField(dpi.trim()),
        ]
      );
      const result = await query(`SELECT * FROM users WHERE id = $1`, [rows[0].id]);
      user = result.rows[0];
    } catch (err) {
      if (err.code === '23505') {
        return reply.code(409).send({ error: 'username already taken' });
      }
      throw err;
    }

    const enrollToken = signPurposeToken(app, user.id, 'enroll', config.enrollTokenTtl);
    return reply.code(201).send({ enrollToken, username: user.username });
  });
}
