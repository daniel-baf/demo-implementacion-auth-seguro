import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';

// scrypt from node:crypto — NIST-approved KDF, zero native deps.
// (Production recommendation: argon2id. scrypt chosen here for deploy simplicity.)
const SCRYPT_N = 16384;
const KEY_LEN = 64;

export function hashSecret(value) {
  const salt = randomBytes(16);
  const hash = scryptSync(value, salt, KEY_LEN, { N: SCRYPT_N });
  return `scrypt:${salt.toString('hex')}:${hash.toString('hex')}`;
}

export function verifySecret(value, stored) {
  const [scheme, saltHex, hashHex] = String(stored).split(':');
  if (scheme !== 'scrypt' || !saltHex || !hashHex) return false;
  const expected = Buffer.from(hashHex, 'hex');
  const actual = scryptSync(value, Buffer.from(saltHex, 'hex'), expected.length, { N: SCRYPT_N });
  return timingSafeEqual(actual, expected);
}

// Password policy — enforced SERVER-SIDE only (client validation is just UX)
export function checkPasswordPolicy(password) {
  const errors = [];
  if (typeof password !== 'string' || password.length < 10) {
    errors.push('at least 10 characters');
  }
  if (!/[A-Za-z]/.test(password || '')) errors.push('at least 1 letter');
  if (!/[0-9]/.test(password || '')) errors.push('at least 1 number');
  if (!/[^A-Za-z0-9]/.test(password || '')) errors.push('at least 1 special character');
  return errors;
}

export function normalizeSecurityAnswer(answer) {
  return String(answer ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
}
