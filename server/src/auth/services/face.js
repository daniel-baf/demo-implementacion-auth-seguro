/**
 * Face descriptor comparison for the biometric MFA factor.
 *
 * A descriptor is the 128-float vector face-api.js extracts from a face.
 * Two captures of the same person land close together in that space; two
 * different people land far apart. "Close enough" is FACE_MATCH_THRESHOLD.
 *
 * Two rules hold everywhere in this file:
 *  - Fail closed. Anything we cannot parse, decrypt or compare is treated as
 *    infinitely far away, never as a match.
 *  - Nothing throws. A single corrupt row must not turn a login into a 500.
 */

import { encryptField, decryptField } from '../../shared/services/encryption.js';

export const DESCRIPTOR_LENGTH = 128;

// TODO(review PR #1): this value is under discussion. face-api's own
// recommendation is 0.6, and two different people rarely exceed 1.2, so 4.0
// currently accepts every face. Calibrating it is its own follow-up PR.
export const FACE_MATCH_THRESHOLD = 4.0;

/** Shape check: 128 real numbers, nothing else. */
export function isValidDescriptor(value) {
  return (
    Array.isArray(value) &&
    value.length === DESCRIPTOR_LENGTH &&
    value.every((n) => typeof n === 'number' && Number.isFinite(n))
  );
}

/**
 * Straight-line distance between two descriptors, or Infinity when either side
 * is unusable. Returning Infinity rather than NaN matters: `NaN > threshold` is
 * false, so a NaN would have slipped past the deny check and issued tokens.
 */
export function euclideanDistance(a, b) {
  if (!isValidDescriptor(a) || !isValidDescriptor(b)) return Infinity;

  let sum = 0;
  for (let i = 0; i < DESCRIPTOR_LENGTH; i++) {
    const delta = a[i] - b[i];
    sum += delta * delta;
  }
  return Math.sqrt(sum);
}

/**
 * Encrypts a descriptor for storage. Unlike a passkey this is not a keypair,
 * it is the biometric template itself — a leaked face cannot be rotated, so it
 * does not sit in the database in the clear.
 */
export function serializeDescriptor(descriptor) {
  return encryptField(JSON.stringify(descriptor));
}

/** Reverses serializeDescriptor. Returns null for anything unusable. */
export function parseDescriptor(stored) {
  if (!stored) return null;
  try {
    // decryptField passes unprefixed values straight through, so rows written
    // before encryption still read back.
    const parsed = JSON.parse(decryptField(stored));
    return isValidDescriptor(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

/**
 * Distance from `candidate` to the closest of the user's enrolled faces.
 * Corrupt rows are skipped, not matched on. Infinity when nothing is comparable.
 */
export function bestDistance(candidate, storedDescriptors) {
  let best = Infinity;
  for (const stored of storedDescriptors) {
    const saved = parseDescriptor(stored);
    if (!saved) continue;
    const distance = euclideanDistance(saved, candidate);
    if (distance < best) best = distance;
  }
  return best;
}
