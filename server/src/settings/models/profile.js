import { decryptField, maskPhone, maskEmail, maskDpi } from '../../shared/services/encryption.js';

/**
 * PII is stored encrypted and never leaves the server in the clear: the
 * profile the user sees is decrypted and then masked.
 */
export function toProfile(row) {
  return {
    username: row.username,
    department: row.department,
    role: row.role,
    isCandidate: Boolean(row.is_candidate),
    phone: maskPhone(decryptField(row.phone_encrypted)),
    email: maskEmail(decryptField(row.email_encrypted)),
    dpi: maskDpi(decryptField(row.dpi_encrypted)),
  };
}
