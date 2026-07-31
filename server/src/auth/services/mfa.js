import { db } from '../../shared/db.js';
import { toMfaMethod } from '../models/user.js';

export function getAvailableMfa(userId) {
  const totps = db
    .prepare(`SELECT id, label, created_at FROM totp_credentials WHERE user_id = ?`)
    .all(userId)
    .map((row) => toMfaMethod(row, 'totp'));
  const passkeys = db
    .prepare(`SELECT id, label, created_at FROM webauthn_credentials WHERE user_id = ?`)
    .all(userId)
    .map((row) => toMfaMethod(row, 'webauthn'));
  const faces = db
    .prepare(`SELECT id, label, created_at FROM face_credentials WHERE user_id = ?`)
    .all(userId)
    .map((row) => toMfaMethod(row, 'face'));
  return [...totps, ...passkeys, ...faces];
}

/** Used to refuse deleting the last factor, which would lock the user out. */
export function countMfaMethods(userId) {
  const totp = db
    .prepare(`SELECT COUNT(*) as c FROM totp_credentials WHERE user_id = ?`)
    .get(userId).c;
  const webauthn = db
    .prepare(`SELECT COUNT(*) as c FROM webauthn_credentials WHERE user_id = ?`)
    .get(userId).c;
  const face = db
    .prepare(`SELECT COUNT(*) as c FROM face_credentials WHERE user_id = ?`)
    .get(userId).c;
  return totp + webauthn + face;
}

export function markEnrolled(userId) {
  db.prepare(`UPDATE users SET mfa_enrolled_at = unixepoch() WHERE id = ?`).run(userId);
}
