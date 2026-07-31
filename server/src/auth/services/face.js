/**
 * Face descriptor comparison for the biometric MFA factor.
 *
 * A descriptor is the 128-float vector face-api.js extracts from a face.
 * Two captures of the same person land close together in that space; two
 * different people land far apart. "Close enough" is FACE_MATCH_THRESHOLD.
 */

export const DESCRIPTOR_LENGTH = 128;

// TODO(review PR #1): this value is under discussion. face-api's own
// recommendation is 0.6, and two different people rarely exceed 1.2, so 4.0
// currently accepts every face. See the review thread before shipping.
export const FACE_MATCH_THRESHOLD = 4.0;

/** Shape check for a descriptor arriving from the client. */
export function isValidDescriptor(value) {
  return Array.isArray(value) && value.length === DESCRIPTOR_LENGTH;
}

export function euclideanDistance(a, b) {
  let sum = 0;
  for (let i = 0; i < DESCRIPTOR_LENGTH; i++) {
    const delta = a[i] - b[i];
    sum += delta * delta;
  }
  return Math.sqrt(sum);
}
