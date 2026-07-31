import { generateSecret, generateURI, verify as verifyTotp } from 'otplib';
import QRCode from 'qrcode';
import { generateRegistrationOptions, verifyRegistrationResponse } from '@simplewebauthn/server';
import { db } from '../../shared/db.js';
import { config } from '../../shared/config.js';
import { enrollGuard } from '../helpers/enroll-guard.js';
import { saveChallenge, consumeChallenge } from '../services/challenges.js';
import { markEnrolled } from '../services/mfa.js';
import { isValidDescriptor, serializeDescriptor } from '../services/face.js';

/** Mounted at /auth/enroll — first MFA method, before any session exists. */
export default async function mfaEnrollRoutes(app) {
  app.post('/totp/start', async (request, reply) => {
    const user = enrollGuard(app, request, reply);
    if (!user) return;

    const secret = generateSecret();
    const otpauthUrl = generateURI({ secret, issuer: config.rpName, label: user.username });
    const qrDataUrl = await QRCode.toDataURL(otpauthUrl);
    return { secret, otpauthUrl, qrDataUrl };
  });

  app.post('/totp/verify', async (request, reply) => {
    const user = enrollGuard(app, request, reply);
    if (!user) return;

    const { code, secret, label } = request.body || {};
    const result = secret
      ? await verifyTotp({ secret, token: String(code || '') })
      : { valid: false };
    if (!result.valid) {
      return reply.code(401).send({ error: 'invalid TOTP code' });
    }

    db.prepare(`INSERT INTO totp_credentials (user_id, secret, label) VALUES (?, ?, ?)`).run(
      user.id,
      secret,
      label || 'Authenticator App'
    );
    markEnrolled(user.id);
    return { enrolled: true, mfaType: 'totp' };
  });

  app.post('/webauthn/options', async (request, reply) => {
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

  app.post('/webauthn/verify', async (request, reply) => {
    const user = enrollGuard(app, request, reply);
    if (!user) return;

    const { response, label } = request.body || {};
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
      `INSERT INTO webauthn_credentials (user_id, credential_id, public_key, counter, transports, label)
       VALUES (?, ?, ?, ?, ?, ?)`
    ).run(
      user.id,
      credential.id,
      Buffer.from(credential.publicKey),
      credential.counter,
      JSON.stringify(response.response?.transports || []),
      label || 'Passkey'
    );
    markEnrolled(user.id);

    return { enrolled: true, mfaType: 'webauthn' };
  });

  app.post('/face', async (request, reply) => {
    const user = enrollGuard(app, request, reply);
    if (!user) return;

    const { descriptor, label } = request.body || {};
    if (!isValidDescriptor(descriptor)) {
      return reply
        .code(400)
        .send({ error: 'Vector facial invalido. Asegurate de escanear correctamente.' });
    }

    db.prepare(`INSERT INTO face_credentials (user_id, descriptor, label) VALUES (?, ?, ?)`).run(
      user.id,
      serializeDescriptor(descriptor),
      label || 'Rostro'
    );
    markEnrolled(user.id);

    return { enrolled: true, mfaType: 'face' };
  });
}
