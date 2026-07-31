import { db } from '../../shared/db.js';
import { encryptField } from '../../shared/services/encryption.js';

export function findProfile(userId) {
  return db
    .prepare(
      `SELECT username, department, role, is_candidate, phone_encrypted, email_encrypted, dpi_encrypted
       FROM users WHERE id = ?`
    )
    .get(userId);
}

/** Partial update: an omitted field keeps its current ciphertext. */
export function updateContactInfo(userId, { phone, email, dpi }) {
  const current = db
    .prepare(`SELECT phone_encrypted, email_encrypted, dpi_encrypted FROM users WHERE id = ?`)
    .get(userId);

  db.prepare(
    `UPDATE users SET phone_encrypted = ?, email_encrypted = ?, dpi_encrypted = ? WHERE id = ?`
  ).run(
    phone?.trim() ? encryptField(phone.trim()) : current.phone_encrypted,
    email?.trim() ? encryptField(email.trim().toLowerCase()) : current.email_encrypted,
    dpi?.trim() ? encryptField(dpi.trim()) : current.dpi_encrypted,
    userId
  );
}
