const FACE_DESCRIPTOR_LENGTH = 128;

export function isValidDescriptor(descriptor) {
  return Array.isArray(descriptor)
    && descriptor.length === FACE_DESCRIPTOR_LENGTH
    && descriptor.every((value) => Number.isFinite(value));
}

export function parseStoredDescriptor(rawDescriptor) {
  if (typeof rawDescriptor !== 'string' || rawDescriptor.trim() === '') return null;
  try {
    const parsed = JSON.parse(rawDescriptor);
    return isValidDescriptor(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export function euclideanDistance(a, b) {
  if (!isValidDescriptor(a) || !isValidDescriptor(b)) return Number.POSITIVE_INFINITY;

  let sum = 0;
  for (let i = 0; i < FACE_DESCRIPTOR_LENGTH; i++) {
    const d = a[i] - b[i];
    sum += d * d;
  }
  return Math.sqrt(sum);
}

export function isFaceMatch(distance, threshold) {
  return Number.isFinite(distance) && Number.isFinite(threshold) && distance <= threshold;
}
