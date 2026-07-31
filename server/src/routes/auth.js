import { generateSecret, generateURI, verify as verifyTotp } from 'otplib';
import QRCode from 'qrcode';
import {
  generateRegistrationOptions,
  verifyRegistrationResponse,
  generateAuthenticationOptions,
  verifyAuthenticationResponse,
} from '@simplewebauthn/server';
import { db } from '../db.js';
import { config } from '../config.js';
import {
  hashSecret,
  verifySecret,
  checkPasswordPolicy,
  normalizeSecurityAnswer,
} from '../services/passwords.js';
import {
  createSession,
  rotateSession,
  revokeSessionByRefresh,
  revokeAllUserSessions,
  saveChallenge,
  consumeChallenge,
} from '../services/tokens.js';
import {
  isValidDescriptor,
  parseStoredDescriptor,
  euclideanDistance,
  isFaceMatch,
} from '../services/face.js';

const USERNAME_RE = /^[a-zA-Z0-9_.-]{3,32}$/;

function issueTokens(app, user, userAgent) {
  const { sid, refreshToken } = createSession(user.id, userAgent);
  const accessToken = app.jwt.sign(
    { sub: user.id, username: user.username, role: user.role, department: user.department, sid },
    { expiresIn: config.accessTokenTtl }
  );
  return { accessToken, refreshToken };
}

function verifyPurposeToken(app, token, purpose) {
  try {
    const payload = app.jwt.verify(token);
    return payload.purpose === purpose ? payload : null;
  } catch {
    return null;
  }
}

function enrollGuard(app, request, reply) {
  const token = (request.headers.authorization || '').replace(/^Bearer\s+/i, '');
  const payload = verifyPurposeToken(app, token, 'enroll');
  if (!payload) {
    reply.code(401).send({ error: 'valid enrollment token required' });
    return null;
  }
  const user = db.prepare(`SELECT * FROM users WHERE id = ?`).get(payload.sub);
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

export default async function authRoutes(app) {
  // ---------- Registration ----------

  app.post('/register', async (request, reply) => {
    const { username, password, department, securityQuestion, securityAnswer } = request.body || {};

    if (!USERNAME_RE.test(username || '')) {
      return reply.code(422).send({ error: 'username must be 3-32 chars [a-zA-Z0-9_.-]' });
    }
    const policyErrors = checkPasswordPolicy(password);
    if (policyErrors.length > 0) {
      return reply.code(422).send({ error: 'password does not meet the policy', policyErrors });
    }
    if (!securityQuestion?.trim() || !securityAnswer?.trim()) {
      return reply.code(422).send({ error: 'security question and answer are required' });
    }

    let user;
    try {
      const result = db
        .prepare(
          `INSERT INTO users (username, password_hash, department, security_question, security_answer_hash)
           VALUES (?, ?, ?, ?, ?)`
        )
        .run(
          username,
          hashSecret(password),
          String(department || 'general').trim().toLowerCase(),
          securityQuestion.trim(),
          hashSecret(normalizeSecurityAnswer(securityAnswer))
        );
      user = db.prepare(`SELECT * FROM users WHERE id = ?`).get(result.lastInsertRowid);
    } catch (err) {
      if (String(err.code).startsWith('SQLITE_CONSTRAINT')) {
        return reply.code(409).send({ error: 'username already taken' });
      }
      throw err;
    }

    const enrollToken = app.jwt.sign(
      { sub: user.id, purpose: 'enroll' },
      { expiresIn: config.enrollTokenTtl }
    );
    return reply.code(201).send({ enrollToken, username: user.username });
  });

  // ---------- MFA enrollment: TOTP ----------

  app.post('/mfa/totp/enroll', async (request, reply) => {
    const user = enrollGuard(app, request, reply);
    if (!user) return;

    const secret = generateSecret();
    db.prepare(`UPDATE users SET totp_secret = ? WHERE id = ?`).run(secret, user.id);

    const otpauthUrl = generateURI({ secret, issuer: config.rpName, label: user.username });
    const qrDataUrl = await QRCode.toDataURL(otpauthUrl);
    return { secret, otpauthUrl, qrDataUrl };
  });

  app.post('/mfa/totp/verify', async (request, reply) => {
    const user = enrollGuard(app, request, reply);
    if (!user) return;

    const { code } = request.body || {};
    const fresh = db.prepare(`SELECT * FROM users WHERE id = ?`).get(user.id);
    const result = fresh.totp_secret
      ? await verifyTotp({ secret: fresh.totp_secret, token: String(code || '') })
      : { valid: false };
    if (!result.valid) {
      return reply.code(401).send({ error: 'invalid TOTP code' });
    }
    db.prepare(
      `UPDATE users SET mfa_type = 'totp', mfa_enrolled_at = unixepoch() WHERE id = ?`
    ).run(user.id);
    return { enrolled: true, mfaType: 'totp' };
  });

  // ---------- MFA enrollment: WebAuthn (platform biometrics) ----------

  app.post('/webauthn/register-options', async (request, reply) => {
    const user = enrollGuard(app, request, reply);
    if (!user) return;

    const options = await generateRegistrationOptions({
      rpName: config.rpName,
      rpID: config.rpID,
      userName: user.username,
      userDisplayName: user.username,
      attestationType: 'none',
      authenticatorSelection: {
        authenticatorAttachment: 'platform',
        residentKey: 'preferred',
        userVerification: 'required',
      },
    });
    saveChallenge(`enroll:${user.id}`, options.challenge, 600);
    return options;
  });

  app.post('/webauthn/register-verify', async (request, reply) => {
    const user = enrollGuard(app, request, reply);
    if (!user) return;

    const { response } = request.body || {};
    const expectedChallenge = consumeChallenge(`enroll:${user.id}`);
    if (!expectedChallenge) {
      return reply.code(400).send({ error: 'no pending challenge, request options first' });
    }

    let verification;
    try {
      verification = await verifyRegistrationResponse({
        response,
        expectedChallenge,
        expectedOrigin: config.origin,
        expectedRPID: config.rpID,
      });
    } catch (err) {
      return reply.code(400).send({ error: `verification failed: ${err.message}` });
    }

    if (!verification.verified) {
      return reply.code(400).send({ error: 'verification failed' });
    }

    const { credential } = verification.registrationInfo;
    db.prepare(
      `INSERT INTO webauthn_credentials (user_id, credential_id, public_key, counter, transports)
       VALUES (?, ?, ?, ?, ?)`
    ).run(
      user.id,
      credential.id,
      Buffer.from(credential.publicKey),
      credential.counter,
      JSON.stringify(response.response?.transports || [])
    );
    db.prepare(
      `UPDATE users SET mfa_type = 'webauthn', mfa_enrolled_at = unixepoch() WHERE id = ?`
    ).run(user.id);

    return { enrolled: true, mfaType: 'webauthn' };
  });

  // ---------- MFA enrollment: Reconocimiento Facial ----------

  app.post('/mfa/face/enroll', async (request, reply) => {
    const user = enrollGuard(app, request, reply);
    if (!user) return;

    const { descriptor, confirmReplace } = request.body || {};
    if (!isValidDescriptor(descriptor)) {
      return reply.code(400).send({ error: 'Vector facial inválido. Asegúrate de escanear correctamente.' });
    }
    if (user.mfa_type && user.mfa_type !== 'face' && !confirmReplace) {
      return reply.code(409).send({ error: `Ya tienes ${user.mfa_type} configurado.` });
    }

    try {
      db.prepare(
        `UPDATE users SET face_descriptor = ?, mfa_type = 'face', mfa_enrolled_at = unixepoch() WHERE id = ?`
      ).run(JSON.stringify(descriptor), user.id);
    } catch (err) {
      if (String(err.code).startsWith('SQLITE_CONSTRAINT')) {
        return reply.code(409).send({ error: 'Base desactualizada: resetea server/data y vuelve a intentar.' });
      }
      throw err;
    }

    return { enrolled: true, mfaType: 'face' };
  });

  // ---------- Login (step 1: password) ----------

  app.post('/login', async (request, reply) => {
    const { username, password } = request.body || {};
    const user = db.prepare(`SELECT * FROM users WHERE username = ?`).get(username || '');

    if (!user || !verifySecret(String(password || ''), user.password_hash)) {
      return reply.code(401).send({ error: 'invalid credentials' });
    }

    // Registered but never finished MFA enrollment: let them resume it.
    if (!user.mfa_enrolled_at) {
      const enrollToken = app.jwt.sign(
        { sub: user.id, purpose: 'enroll' },
        { expiresIn: config.enrollTokenTtl }
      );
      return reply.code(403).send({ error: 'MFA enrollment required', needsEnrollment: true, enrollToken });
    }

    const mfaTicket = app.jwt.sign(
      { sub: user.id, purpose: 'mfa' },
      { expiresIn: config.mfaTicketTtl }
    );
    return { mfaTicket, mfaType: user.mfa_type };
  });

  // ---------- Login (step 2: MFA) ----------

  app.post('/login/totp', async (request, reply) => {
    const { ticket, code } = request.body || {};
    const payload = verifyPurposeToken(app, ticket, 'mfa');
    if (!payload) return reply.code(401).send({ error: 'invalid or expired MFA ticket' });

    const user = db.prepare(`SELECT * FROM users WHERE id = ?`).get(payload.sub);
    const result = user?.totp_secret
      ? await verifyTotp({ secret: user.totp_secret, token: String(code || '') })
      : { valid: false };
    if (!result.valid) {
      return reply.code(401).send({ error: 'invalid TOTP code' });
    }
    return issueTokens(app, user, request.headers['user-agent']);
  });

  app.post('/login/webauthn-options', async (request, reply) => {
    const { ticket } = request.body || {};
    const payload = verifyPurposeToken(app, ticket, 'mfa');
    if (!payload) return reply.code(401).send({ error: 'invalid or expired MFA ticket' });

    const credentials = db
      .prepare(`SELECT credential_id, transports FROM webauthn_credentials WHERE user_id = ?`)
      .all(payload.sub);

    const options = await generateAuthenticationOptions({
      rpID: config.rpID,
      userVerification: 'required',
      allowCredentials: credentials.map((c) => ({
        id: c.credential_id,
        transports: JSON.parse(c.transports || '[]'),
      })),
    });
    saveChallenge(`mfa:${payload.sub}`, options.challenge, 120);
    return options;
  });

  app.post('/login/webauthn-verify', async (request, reply) => {
    const { ticket, response } = request.body || {};
    const payload = verifyPurposeToken(app, ticket, 'mfa');
    if (!payload) return reply.code(401).send({ error: 'invalid or expired MFA ticket' });

    const expectedChallenge = consumeChallenge(`mfa:${payload.sub}`);
    if (!expectedChallenge) {
      return reply.code(400).send({ error: 'no pending challenge, request options first' });
    }

    const stored = db
      .prepare(`SELECT * FROM webauthn_credentials WHERE credential_id = ? AND user_id = ?`)
      .get(response?.id, payload.sub);
    if (!stored) return reply.code(400).send({ error: 'unknown credential' });

    let verification;
    try {
      verification = await verifyAuthenticationResponse({
        response,
        expectedChallenge,
        expectedOrigin: config.origin,
        expectedRPID: config.rpID,
        credential: {
          id: stored.credential_id,
          publicKey: new Uint8Array(stored.public_key),
          counter: stored.counter,
          transports: JSON.parse(stored.transports || '[]'),
        },
      });
    } catch (err) {
      return reply.code(401).send({ error: `verification failed: ${err.message}` });
    }

    if (!verification.verified) {
      return reply.code(401).send({ error: 'verification failed' });
    }

    db.prepare(`UPDATE webauthn_credentials SET counter = ? WHERE id = ?`).run(
      verification.authenticationInfo.newCounter,
      stored.id
    );

    const user = db.prepare(`SELECT * FROM users WHERE id = ?`).get(payload.sub);
    return issueTokens(app, user, request.headers['user-agent']);
  });

  // ---------- Login (step 2: Reconocimiento Facial) ----------

  app.post('/login/face-verify', async (request, reply) => {
    const { ticket, descriptor } = request.body || {};

    const payload = verifyPurposeToken(app, ticket, 'mfa');
    if (!payload) return reply.code(401).send({ error: 'invalid or expired MFA ticket' });

    const user = db.prepare(`SELECT * FROM users WHERE id = ?`).get(payload.sub);
    if (!user || !user.face_descriptor) {
      return reply.code(401).send({ error: 'El usuario no tiene un rostro registrado' });
    }

    if (!isValidDescriptor(descriptor)) {
      return reply.code(400).send({ error: 'El rostro enviado no es válido' });
    }

    const savedDescriptor = parseStoredDescriptor(user.face_descriptor);
    if (!savedDescriptor) {
      return reply.code(401).send({ error: 'Rostro no reconocido' });
    }

    const distance = euclideanDistance(savedDescriptor, descriptor);
    const threshold = config.faceMatchThreshold;
    if (!isFaceMatch(distance, threshold)) {
      return reply.code(401).send({ error: 'Rostro no reconocido' });
    }

    return issueTokens(app, user, request.headers['user-agent']);
  });

  // ---------- Token lifecycle ----------

  app.post('/refresh', async (request, reply) => {
    const { refreshToken } = request.body || {};
    const rotated = rotateSession(String(refreshToken || ''));
    if (!rotated) {
      return reply.code(401).send({ error: 'refresh token invalid, revoked or expired' });
    }
    const user = db.prepare(`SELECT * FROM users WHERE id = ?`).get(rotated.userId);
    const accessToken = app.jwt.sign(
      { sub: user.id, username: user.username, role: user.role, department: user.department, sid: rotated.sid },
      { expiresIn: config.accessTokenTtl }
    );
    return { accessToken, refreshToken: rotated.refreshToken };
  });

  app.post('/logout', async (request) => {
    const { refreshToken } = request.body || {};
    if (refreshToken) revokeSessionByRefresh(String(refreshToken));
    return { ok: true };
  });

  app.get('/me', { preHandler: [app.authenticate] }, async (request) => {
    const user = db
      .prepare(`SELECT id, username, role, department, mfa_type FROM users WHERE id = ?`)
      .get(request.user.sub);
    return { user };
  });

  // ---------- Recovery (security question — documented anti-pattern) ----------

  app.post('/recover/question', async (request, reply) => {
    const { username } = request.body || {};
    const user = db.prepare(`SELECT security_question FROM users WHERE username = ?`).get(username || '');
    if (!user) return reply.code(404).send({ error: 'user not found' });
    return { question: user.security_question };
  });

  app.post('/recover/verify', async (request, reply) => {
    const { username, answer } = request.body || {};
    const user = db.prepare(`SELECT * FROM users WHERE username = ?`).get(username || '');
    if (!user || !verifySecret(normalizeSecurityAnswer(answer), user.security_answer_hash)) {
      return reply.code(401).send({ error: 'wrong answer' });
    }
    const resetToken = app.jwt.sign(
      { sub: user.id, purpose: 'reset' },
      { expiresIn: config.resetTokenTtl }
    );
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
    // Revoke every active session: after a password reset nobody stays logged in.
    const revoked = revokeAllUserSessions(payload.sub);
    return { ok: true, sessionsRevoked: revoked };
  });
}