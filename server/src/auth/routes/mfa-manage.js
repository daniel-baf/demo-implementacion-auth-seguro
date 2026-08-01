import { generateSecret, generateURI, verify as verifyTotp } from 'otplib';
import QRCode from 'qrcode';
import { generateRegistrationOptions, verifyRegistrationResponse } from '@simplewebauthn/server';
import { query } from '../../shared/db.js';
import { config } from '../../shared/config.js';
import { saveChallenge, consumeChallenge } from '../services/challenges.js';
import { getAvailableMfa, countMfaMethods } from '../services/mfa.js';
import { isValidDescriptor, serializeDescriptor } from '../services/face.js';

/** Mounted at /auth/mfa — managing methods of an already logged-in user. */
export default async function mfaManageRoutes(app) {
  app.addHook('preHandler', app.authenticate);

  app.get('/', async (request) => ({ methods: await getAvailableMfa(request.user.sub) }));

  app.post('/totp/start', async (request) => {
    const { rows } = await query(`SELECT username FROM users WHERE id = $1`, [request.user.sub]);
    const user = rows[0];
    const secret = generateSecret();
    const otpauthUrl = generateURI({ secret, issuer: config.rpName, label: user.username });
    const qrDataUrl = await QRCode.toDataURL(otpauthUrl);
    return { secret, otpauthUrl, qrDataUrl };
  });

  app.post('/totp/verify', async (request, reply) => {
    const { code, secret, label } = request.body || {};
    if (!secret || !code) {
      return reply.code(422).send({ error: 'secret and code are required' });
    }
    const result = await verifyTotp({ secret, token: String(code) });
    if (!result.valid) {
      return reply.code(401).send({ error: 'invalid TOTP code' });
    }
    const { rows } = await query(
      `INSERT INTO totp_credentials (user_id, secret, label) VALUES ($1, $2, $3) RETURNING id`,
      [request.user.sub, secret, label || 'Authenticator App']
    );
    return { ok: true, id: rows[0].id };
  });

  app.delete('/totp/:id', async (request, reply) => {
    if ((await countMfaMethods(request.user.sub)) <= 1) {
      return reply.code(409).send({ error: 'cannot remove the last MFA method' });
    }
    const result = await query(`DELETE FROM totp_credentials WHERE id = $1 AND user_id = $2`, [
      Number(request.params.id),
      request.user.sub,
    ]);
    if (result.rowCount === 0) {
      return reply.code(404).send({ error: 'method not found' });
    }
    return { deleted: true };
  });

  app.post('/webauthn/options', async (request) => {
    const { rows } = await query(`SELECT username FROM users WHERE id = $1`, [request.user.sub]);
    const user = rows[0];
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
    await saveChallenge(`manage:${request.user.sub}`, options.challenge, 600);
    return options;
  });

  app.post('/webauthn/verify', async (request, reply) => {
    const { response, label } = request.body || {};
    const expectedChallenge = await consumeChallenge(`manage:${request.user.sub}`);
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
    const { rows } = await query(
      `INSERT INTO webauthn_credentials (user_id, credential_id, public_key, counter, transports, label)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
      [
        request.user.sub,
        credential.id,
        Buffer.from(credential.publicKey),
        credential.counter,
        JSON.stringify(response.response?.transports || []),
        label || 'Passkey',
      ]
    );

    return { ok: true, id: rows[0].id };
  });

  app.delete('/webauthn/:id', async (request, reply) => {
    if ((await countMfaMethods(request.user.sub)) <= 1) {
      return reply.code(409).send({ error: 'cannot remove the last MFA method' });
    }
    const result = await query(`DELETE FROM webauthn_credentials WHERE id = $1 AND user_id = $2`, [
      Number(request.params.id),
      request.user.sub,
    ]);
    if (result.rowCount === 0) {
      return reply.code(404).send({ error: 'method not found' });
    }
    return { deleted: true };
  });

  /**
   * The counterpart to DELETE /face/:id, which existed on its own: an account
   * created before the face factor could delete a face but never add one, and
   * /auth/enroll/face is unreachable once mfa_enrolled_at is set. This is the
   * only way an existing user gets face login.
   */
  app.post('/face', async (request, reply) => {
    const { descriptor, label } = request.body || {};
    if (!isValidDescriptor(descriptor)) {
      return reply
        .code(400)
        .send({ error: 'Vector facial invalido. Asegurate de escanear correctamente.' });
    }

    const { rows } = await query(
      `INSERT INTO face_credentials (user_id, descriptor, label) VALUES ($1, $2, $3) RETURNING id`,
      [request.user.sub, serializeDescriptor(descriptor), label || 'Rostro']
    );

    return { ok: true, id: rows[0].id };
  });

  app.delete('/face/:id', async (request, reply) => {
    if ((await countMfaMethods(request.user.sub)) <= 1) {
      return reply.code(409).send({ error: 'cannot remove the last MFA method' });
    }
    const result = await query(`DELETE FROM face_credentials WHERE id = $1 AND user_id = $2`, [
      Number(request.params.id),
      request.user.sub,
    ]);
    if (result.rowCount === 0) {
      return reply.code(404).send({ error: 'method not found' });
    }
    return { deleted: true };
  });
}
