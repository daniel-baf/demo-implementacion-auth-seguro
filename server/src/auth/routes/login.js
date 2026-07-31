import { verify as verifyTotp } from 'otplib';
import {
  generateAuthenticationOptions,
  verifyAuthenticationResponse,
} from '@simplewebauthn/server';
import { db } from '../../shared/db.js';
import { config } from '../../shared/config.js';
import { verifySecret } from '../../shared/services/passwords.js';
import { verifyPurposeToken, signPurposeToken, issueTokens } from '../services/jwt.js';
import { saveChallenge, consumeChallenge } from '../services/challenges.js';
import { getAvailableMfa } from '../services/mfa.js';
import { isValidDescriptor, euclideanDistance, FACE_MATCH_THRESHOLD } from '../services/face.js';

export default async function loginRoutes(app) {
  app.post('/login', async (request, reply) => {
    const { username, password } = request.body || {};
    const user = db.prepare(`SELECT * FROM users WHERE username = ?`).get(username || '');

    if (!user || !verifySecret(String(password || ''), user.password_hash)) {
      return reply.code(401).send({ error: 'invalid credentials' });
    }

    if (!user.mfa_enrolled_at) {
      const enrollToken = signPurposeToken(app, user.id, 'enroll', config.enrollTokenTtl);
      return reply
        .code(403)
        .send({ error: 'MFA enrollment required', needsEnrollment: true, enrollToken });
    }

    const availableMethods = getAvailableMfa(user.id);
    const mfaTicket = signPurposeToken(app, user.id, 'mfa', config.mfaTicketTtl);
    return { mfaTicket, availableMethods };
  });

  app.post('/login/totp', async (request, reply) => {
    const { ticket, code } = request.body || {};
    const payload = verifyPurposeToken(app, ticket, 'mfa');
    if (!payload) return reply.code(401).send({ error: 'invalid or expired MFA ticket' });

    const credentials = db
      .prepare(`SELECT * FROM totp_credentials WHERE user_id = ?`)
      .all(payload.sub);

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

    const user = db.prepare(`SELECT * FROM users WHERE id = ?`).get(payload.sub);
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

  app.post('/login/face-verify', async (request, reply) => {
    const { ticket, descriptor } = request.body || {};
    const payload = verifyPurposeToken(app, ticket, 'mfa');
    if (!payload) return reply.code(401).send({ error: 'invalid or expired MFA ticket' });

    if (!isValidDescriptor(descriptor)) {
      return reply.code(400).send({ error: 'El rostro enviado no es valido' });
    }

    const credentials = db
      .prepare(`SELECT descriptor FROM face_credentials WHERE user_id = ?`)
      .all(payload.sub);
    if (credentials.length === 0) {
      return reply.code(401).send({ error: 'El usuario no tiene un rostro registrado' });
    }

    let best = Infinity;
    for (const cred of credentials) {
      const distance = euclideanDistance(JSON.parse(cred.descriptor), descriptor);
      if (distance < best) best = distance;
    }

    if (best > FACE_MATCH_THRESHOLD) {
      return reply.code(401).send({ error: `Rostro no reconocido (Diferencia: ${best.toFixed(2)})` });
    }

    const user = db.prepare(`SELECT * FROM users WHERE id = ?`).get(payload.sub);
    return issueTokens(app, user, request.headers['user-agent']);
  });
}
