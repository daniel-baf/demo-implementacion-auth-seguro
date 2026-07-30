import { generateSecret, generateURI, verify as verifyTotp } from 'otplib';
import QRCode from 'qrcode';
import {
  generateRegistrationOptions,
  verifyRegistrationResponse,
} from '@simplewebauthn/server';
import { db } from '../db.js';
import { config } from '../config.js';
import { encryptField, decryptField, maskPhone, maskEmail, maskDpi } from '../services/encryption.js';
import { saveChallenge, consumeChallenge } from '../services/tokens.js';

export default async function settingsRoutes(app) {
  app.addHook('preHandler', app.authenticate);

  // ---------- Profile ----------

  app.get('/profile', async (request) => {
    const user = db
      .prepare(
        `SELECT username, department, role, is_candidate, phone_encrypted, email_encrypted, dpi_encrypted
         FROM users WHERE id = ?`
      )
      .get(request.user.sub);
    return {
      profile: {
        username: user.username,
        department: user.department,
        role: user.role,
        isCandidate: Boolean(user.is_candidate),
        phone: maskPhone(decryptField(user.phone_encrypted)),
        email: maskEmail(decryptField(user.email_encrypted)),
        dpi: maskDpi(decryptField(user.dpi_encrypted)),
      },
    };
  });

  app.put('/profile', async (request, reply) => {
    const { phone, email, dpi } = request.body || {};
    if (!phone?.trim() && !email?.trim() && !dpi?.trim()) {
      return reply.code(422).send({ error: 'at least one field is required' });
    }
    const current = db
      .prepare(`SELECT phone_encrypted, email_encrypted, dpi_encrypted FROM users WHERE id = ?`)
      .get(request.user.sub);
    db.prepare(
      `UPDATE users SET phone_encrypted = ?, email_encrypted = ?, dpi_encrypted = ? WHERE id = ?`
    ).run(
      phone?.trim() ? encryptField(phone.trim()) : current.phone_encrypted,
      email?.trim() ? encryptField(email.trim().toLowerCase()) : current.email_encrypted,
      dpi?.trim() ? encryptField(dpi.trim()) : current.dpi_encrypted,
      request.user.sub
    );
    return { ok: true };
  });

  // ---------- MFA methods ----------

  app.get('/mfa', async (request) => {
    const totps = db
      .prepare(`SELECT id, label, created_at FROM totp_credentials WHERE user_id = ?`)
      .all(request.user.sub)
      .map((t) => ({ ...t, type: 'totp' }));
    const passkeys = db
      .prepare(`SELECT id, label, created_at FROM webauthn_credentials WHERE user_id = ?`)
      .all(request.user.sub)
      .map((p) => ({ ...p, type: 'webauthn' }));
    return { methods: [...totps, ...passkeys] };
  });

  // ---------- TOTP management ----------

  app.post('/mfa/totp/enroll', async (request) => {
    const user = db
      .prepare(`SELECT username FROM users WHERE id = ?`)
      .get(request.user.sub);
    const secret = generateSecret();
    const otpauthUrl = generateURI({ secret, issuer: config.rpName, label: user.username });
    const qrDataUrl = await QRCode.toDataURL(otpauthUrl);
    return { secret, otpauthUrl, qrDataUrl };
  });

  app.post('/mfa/totp/verify', async (request, reply) => {
    const { code, secret, label } = request.body || {};
    if (!secret || !code) {
      return reply.code(422).send({ error: 'secret and code are required' });
    }
    const result = await verifyTotp({ secret, token: String(code || '') });
    if (!result.valid) {
      return reply.code(401).send({ error: 'invalid TOTP code' });
    }
    const info = db
      .prepare(`INSERT INTO totp_credentials (user_id, secret, label) VALUES (?, ?, ?)`)
      .run(request.user.sub, secret, label || 'Authenticator App');
    return { ok: true, id: info.lastInsertRowid };
  });

  app.delete('/mfa/totp/:id', async (request, reply) => {
    const totalMethods =
      db.prepare(`SELECT COUNT(*) as c FROM totp_credentials WHERE user_id = ?`).get(request.user.sub)
        .c +
      db.prepare(`SELECT COUNT(*) as c FROM webauthn_credentials WHERE user_id = ?`).get(request.user.sub)
        .c;
    if (totalMethods <= 1) {
      return reply.code(409).send({ error: 'cannot remove the last MFA method' });
    }
    const result = db
      .prepare(`DELETE FROM totp_credentials WHERE id = ? AND user_id = ?`)
      .run(Number(request.params.id), request.user.sub);
    if (result.changes === 0) {
      return reply.code(404).send({ error: 'method not found' });
    }
    return { deleted: true };
  });

  // ---------- WebAuthn management ----------

  app.post('/mfa/webauthn/register-options', async (request) => {
    const user = db
      .prepare(`SELECT username FROM users WHERE id = ?`)
      .get(request.user.sub);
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
    saveChallenge(`settings:${request.user.sub}`, options.challenge, 600);
    return options;
  });

  app.post('/mfa/webauthn/register-verify', async (request, reply) => {
    const { response, label } = request.body || {};
    const expectedChallenge = consumeChallenge(`settings:${request.user.sub}`);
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
    const info = db
      .prepare(
        `INSERT INTO webauthn_credentials (user_id, credential_id, public_key, counter, transports, label)
         VALUES (?, ?, ?, ?, ?, ?)`
      )
      .run(
        request.user.sub,
        credential.id,
        Buffer.from(credential.publicKey),
        credential.counter,
        JSON.stringify(response.response?.transports || []),
        label || 'Passkey'
      );

    return { ok: true, id: info.lastInsertRowid };
  });

  app.delete('/mfa/webauthn/:id', async (request, reply) => {
    const totalMethods =
      db.prepare(`SELECT COUNT(*) as c FROM totp_credentials WHERE user_id = ?`).get(request.user.sub)
        .c +
      db.prepare(`SELECT COUNT(*) as c FROM webauthn_credentials WHERE user_id = ?`).get(request.user.sub)
        .c;
    if (totalMethods <= 1) {
      return reply.code(409).send({ error: 'cannot remove the last MFA method' });
    }
    const result = db
      .prepare(`DELETE FROM webauthn_credentials WHERE id = ? AND user_id = ?`)
      .run(Number(request.params.id), request.user.sub);
    if (result.changes === 0) {
      return reply.code(404).send({ error: 'method not found' });
    }
    return { deleted: true };
  });
}
