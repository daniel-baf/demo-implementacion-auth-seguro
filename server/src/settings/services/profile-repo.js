import { query } from '../../shared/db.js';
import { encryptField } from '../../shared/services/encryption.js';

export async function findProfile(userId) {
  const { rows } = await query(
    `SELECT username, department, role, is_candidate, phone_encrypted, email_encrypted, dpi_encrypted
     FROM users WHERE id = $1`,
    [userId]
  );
  return rows[0];
}

/** Partial update: an omitted field keeps its current ciphertext. */
export async function updateContactInfo(userId, { phone, email, dpi }) {
  const { rows } = await query(
    `SELECT phone_encrypted, email_encrypted, dpi_encrypted FROM users WHERE id = $1`,
    [userId]
  );
  const current = rows[0];

  await query(
    `UPDATE users SET phone_encrypted = $1, email_encrypted = $2, dpi_encrypted = $3 WHERE id = $4`,
    [
      phone?.trim() ? encryptField(phone.trim()) : current.phone_encrypted,
      email?.trim() ? encryptField(email.trim().toLowerCase()) : current.email_encrypted,
      dpi?.trim() ? encryptField(dpi.trim()) : current.dpi_encrypted,
      userId,
    ]
  );
}
