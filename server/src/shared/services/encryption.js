import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { config } from '../config.js';

const ALGO = 'aes-256-gcm';
const IV_LEN = 12;
const TAG_LEN = 16;

function getKey() {
  const k = Buffer.from(config.encryptionKey, 'utf8');
  if (k.length < 32) {
    const padded = Buffer.alloc(32, 0);
    k.copy(padded);
    return padded;
  }
  return k.subarray(0, 32);
}

export function encryptField(plaintext) {
  if (!plaintext) return null;
  const iv = randomBytes(IV_LEN);
  const cipher = createCipheriv(ALGO, getKey(), iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `aes256gcm:${iv.toString('hex')}:${tag.toString('hex')}:${encrypted.toString('hex')}`;
}

export function decryptField(stored) {
  if (!stored) return null;
  const parts = String(stored).split(':');
  if (parts[0] !== 'aes256gcm' || parts.length !== 4) return stored;
  const iv = Buffer.from(parts[1], 'hex');
  const tag = Buffer.from(parts[2], 'hex');
  const ciphertext = Buffer.from(parts[3], 'hex');
  const decipher = createDecipheriv(ALGO, getKey(), iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString('utf8');
}

export function maskPhone(phone) {
  if (!phone) return '\u2014';
  const d = phone.replace(/\D/g, '');
  if (d.length < 4) return '***';
  return `***-***-${d.slice(-4)}`;
}

export function maskEmail(email) {
  if (!email) return '\u2014';
  const [local, domain] = email.split('@');
  if (!domain) return '***';
  const visible = local ? local[0] + '***' : '***';
  return `${visible}@${domain}`;
}

export function maskDpi(dpi) {
  if (!dpi) return '\u2014';
  const d = dpi.replace(/\D/g, '');
  if (d.length < 4) return '***';
  return `****-****-${d.slice(-4)}`;
}
