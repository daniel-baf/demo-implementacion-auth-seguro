import { query } from '../../shared/db.js';
import { toMfaMethod } from '../models/user.js';

export async function getAvailableMfa(userId) {
  const [totpsRes, passkeysRes, facesRes] = await Promise.all([
    query(`SELECT id, label, created_at FROM totp_credentials WHERE user_id = $1`, [userId]),
    query(`SELECT id, label, created_at FROM webauthn_credentials WHERE user_id = $1`, [userId]),
    query(`SELECT id, label, created_at FROM face_credentials WHERE user_id = $1`, [userId]),
  ]);
  const totps = totpsRes.rows.map((row) => toMfaMethod(row, 'totp'));
  const passkeys = passkeysRes.rows.map((row) => toMfaMethod(row, 'webauthn'));
  const faces = facesRes.rows.map((row) => toMfaMethod(row, 'face'));
  return [...totps, ...passkeys, ...faces];
}

/** Used to refuse deleting the last factor, which would lock the user out. */
export async function countMfaMethods(userId) {
  const [totpRes, webauthnRes, faceRes] = await Promise.all([
    query(`SELECT COUNT(*)::int as c FROM totp_credentials WHERE user_id = $1`, [userId]),
    query(`SELECT COUNT(*)::int as c FROM webauthn_credentials WHERE user_id = $1`, [userId]),
    query(`SELECT COUNT(*)::int as c FROM face_credentials WHERE user_id = $1`, [userId]),
  ]);
  return totpRes.rows[0].c + webauthnRes.rows[0].c + faceRes.rows[0].c;
}

export async function markEnrolled(userId) {
  await query(`UPDATE users SET mfa_enrolled_at = EXTRACT(EPOCH FROM now())::int WHERE id = $1`, [
    userId,
  ]);
}
