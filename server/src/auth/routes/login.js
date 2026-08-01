import { verify as verifyTotp } from 'otplib';
import {
  generateAuthenticationOptions,
  verifyAuthenticationResponse,
} from '@simplewebauthn/server';
import { query } from '../../shared/db.js';
import { config } from '../../shared/config.js';
import { verifySecret } from '../../shared/services/passwords.js';
import { verifyPurposeToken, signPurposeToken, issueTokens } from '../services/jwt.js';
import { saveChallenge, consumeChallenge } from '../services/challenges.js';
import { getAvailableMfa } from '../services/mfa.js';
import { isValidDescriptor, bestDistance } from '../services/face.js';
import { rateLimit } from '../../shared/helpers/rate-limit.js';
import crypto from 'crypto';

// A face is a shared secret the user cannot rotate, so brute-forcing the
// descriptor space has to be expensive. Five tries a minute, per user.
const FACE_ATTEMPTS_PER_WINDOW = 5;
const FACE_WINDOW_MS = 60_000;

export default async function loginRoutes(app) {
  app.post('/login', async (request, reply) => {
    const { username, password } = request.body || {};
    const { rows } = await query(`SELECT * FROM users WHERE username = $1`, [username || '']);
    const user = rows[0];

    if (!user || !verifySecret(String(password || ''), user.password_hash)) {
      return reply.code(401).send({ error: 'invalid credentials' });
    }

    if (!user.mfa_enrolled_at) {
      const enrollToken = signPurposeToken(app, user.id, 'enroll', config.enrollTokenTtl);
      return reply
        .code(403)
        .send({ error: 'MFA enrollment required', needsEnrollment: true, enrollToken });
    }

    const availableMethods = await getAvailableMfa(user.id);
    const mfaTicket = signPurposeToken(app, user.id, 'mfa', config.mfaTicketTtl);
    return { mfaTicket, availableMethods };
  });

  app.post('/login/totp', async (request, reply) => {
    const { ticket, code } = request.body || {};
    const payload = verifyPurposeToken(app, ticket, 'mfa');
    if (!payload) return reply.code(401).send({ error: 'invalid or expired MFA ticket' });

    const { rows: credentials } = await query(
      `SELECT * FROM totp_credentials WHERE user_id = $1`,
      [payload.sub]
    );

    let valid = false;
    for (const cred of credentials) {
      const result = await verifyTotp({ secret: cred.secret, token: String(code || '') });
      if (result.valid) {
        valid = true;
        break;
      }
    }
    if (!valid) {
      return reply.code(401).send({ error: 'invalid TOTP code' });
    }

    const { rows: userRows } = await query(`SELECT * FROM users WHERE id = $1`, [payload.sub]);
    return issueTokens(app, userRows[0], request.headers['user-agent']);
  });

  app.post('/login/webauthn-options', async (request, reply) => {
    const { ticket } = request.body || {};
    const payload = verifyPurposeToken(app, ticket, 'mfa');
    if (!payload) return reply.code(401).send({ error: 'invalid or expired MFA ticket' });

    const { rows: credentials } = await query(
      `SELECT credential_id, transports FROM webauthn_credentials WHERE user_id = $1`,
      [payload.sub]
    );

    const options = await generateAuthenticationOptions({
      rpID: config.rpID,
      userVerification: 'required',
      allowCredentials: credentials.map((c) => ({
        id: c.credential_id,
        transports: JSON.parse(c.transports || '[]'),
      })),
    });
    await saveChallenge(`mfa:${payload.sub}`, options.challenge, 120);
    return options;
  });

  app.post('/login/webauthn-verify', async (request, reply) => {
    const { ticket, response } = request.body || {};
    const payload = verifyPurposeToken(app, ticket, 'mfa');
    if (!payload) return reply.code(401).send({ error: 'invalid or expired MFA ticket' });

    const expectedChallenge = await consumeChallenge(`mfa:${payload.sub}`);
    if (!expectedChallenge) {
      return reply.code(400).send({ error: 'no pending challenge, request options first' });
    }

    const { rows: storedRows } = await query(
      `SELECT * FROM webauthn_credentials WHERE credential_id = $1 AND user_id = $2`,
      [response?.id, payload.sub]
    );
    const stored = storedRows[0];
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

    await query(`UPDATE webauthn_credentials SET counter = $1 WHERE id = $2`, [
      verification.authenticationInfo.newCounter,
      stored.id,
    ]);

    const { rows: userRows } = await query(`SELECT * FROM users WHERE id = $1`, [payload.sub]);
    return issueTokens(app, userRows[0], request.headers['user-agent']);
  });

  app.post('/login/face-options', async (request, reply) => {
    const { ticket } = request.body || {};
    const payload = verifyPurposeToken(app, ticket, 'mfa');
    if (!payload) return reply.code(401).send({ error: 'invalid or expired MFA ticket' });

    const challenge = crypto.randomUUID();
    await saveChallenge(`face:${payload.sub}`, challenge, 120);
    return { challenge };
  });

  app.post('/login/face-verify', async (request, reply) => {
    const { ticket, descriptor, challenge } = request.body || {};
    const payload = verifyPurposeToken(app, ticket, 'mfa');
    if (!payload) return reply.code(401).send({ error: 'invalid or expired MFA ticket' });

    const expectedChallenge = await consumeChallenge(`face:${payload.sub}`);
    if (!expectedChallenge || expectedChallenge !== challenge) {
      return reply.code(400).send({ error: 'Reto invalido o expirado. Vuelve a escanear tu rostro.' });
    }

    const limit = rateLimit({
      key: `face-verify:${payload.sub}`,
      max: FACE_ATTEMPTS_PER_WINDOW,
      windowMs: FACE_WINDOW_MS,
    });
    if (!limit.allowed) {
      return reply
        .code(429)
        .header('retry-after', String(limit.retryAfterSec))
        .send({ error: 'Demasiados intentos. Espera un momento y vuelve a probar.' });
    }

    if (!isValidDescriptor(descriptor)) {
      return reply.code(400).send({ error: 'El rostro enviado no es valido' });
    }

    const { rows: credentials } = await query(
      `SELECT descriptor FROM face_credentials WHERE user_id = $1`,
      [payload.sub]
    );
    if (credentials.length === 0) {
      return reply.code(401).send({ error: 'El usuario no tiene un rostro registrado' });
    }

    const best = bestDistance(
      descriptor,
      credentials.map((cred) => cred.descriptor)
    );

    // Negated on purpose: `best > threshold` lets Infinity/NaN through, this
    // form denies anything that is not provably close enough. The distance
    // itself is never returned — it is an oracle for refining an attack.
    if (!(best <= config.faceMatchThreshold)) {
      return reply.code(401).send({ error: 'Rostro no reconocido' });
    }

    const { rows: userRows } = await query(`SELECT * FROM users WHERE id = $1`, [payload.sub]);
    return issueTokens(app, userRows[0], request.headers['user-agent']);
  });
}
