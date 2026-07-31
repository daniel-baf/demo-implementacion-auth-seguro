import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  DESCRIPTOR_LENGTH,
  isValidDescriptor,
  euclideanDistance,
  serializeDescriptor,
  parseDescriptor,
  bestDistance,
} from '../../src/auth/services/face.js';
import { config } from '../../src/shared/config.js';

/** A descriptor whose distance to `zeros` is exactly `distance`. */
function descriptorAtDistance(distance) {
  const d = new Array(DESCRIPTOR_LENGTH).fill(0);
  d[0] = distance;
  return d;
}

const zeros = new Array(DESCRIPTOR_LENGTH).fill(0);

describe('isValidDescriptor', () => {
  test('accepts a 128-float array', () => {
    assert.equal(isValidDescriptor(zeros), true);
  });

  test('rejects the wrong length', () => {
    assert.equal(isValidDescriptor(new Array(127).fill(0)), false);
    assert.equal(isValidDescriptor(new Array(129).fill(0)), false);
  });

  test('rejects non-arrays', () => {
    assert.equal(isValidDescriptor(null), false);
    assert.equal(isValidDescriptor(undefined), false);
    assert.equal(isValidDescriptor('a'.repeat(128)), false);
    assert.equal(isValidDescriptor({ length: 128 }), false);
  });

  test('rejects arrays holding non-finite numbers', () => {
    const withNaN = [...zeros];
    withNaN[3] = NaN;
    assert.equal(isValidDescriptor(withNaN), false);

    const withInfinity = [...zeros];
    withInfinity[3] = Infinity;
    assert.equal(isValidDescriptor(withInfinity), false);

    const withString = [...zeros];
    withString[3] = '0.5';
    assert.equal(isValidDescriptor(withString), false);
  });
});

describe('euclideanDistance', () => {
  test('is zero for the same descriptor', () => {
    assert.equal(euclideanDistance(zeros, zeros), 0);
  });

  test('measures the straight-line distance', () => {
    assert.ok(Math.abs(euclideanDistance(zeros, descriptorAtDistance(0.4)) - 0.4) < 1e-9);
  });

  // A short or corrupt stored descriptor used to produce NaN, and `NaN > threshold`
  // is false, so the login handler fell through and issued tokens.
  test('fails closed on a malformed stored descriptor', () => {
    assert.equal(euclideanDistance(new Array(64).fill(0), zeros), Infinity);
    assert.equal(euclideanDistance(zeros, new Array(64).fill(0)), Infinity);
    assert.equal(euclideanDistance(null, zeros), Infinity);
    assert.equal(euclideanDistance(zeros, undefined), Infinity);
  });

  test('never returns NaN, whatever the input', () => {
    const withNaN = [...zeros];
    withNaN[0] = NaN;
    assert.equal(Number.isNaN(euclideanDistance(withNaN, zeros)), false);
  });
});

describe('descriptor storage', () => {
  const descriptor = descriptorAtDistance(0.25);

  test('roundtrips through encryption', () => {
    const parsed = parseDescriptor(serializeDescriptor(descriptor));
    assert.deepEqual(parsed, descriptor);
  });

  test('the stored value does not leak the raw vector', () => {
    const stored = serializeDescriptor(descriptor);
    assert.ok(stored.startsWith('aes256gcm:'));
    assert.ok(!stored.includes('0.25'));
  });

  test('two writes of the same face produce different ciphertext', () => {
    assert.notEqual(serializeDescriptor(descriptor), serializeDescriptor(descriptor));
  });

  test('returns null instead of throwing on a corrupt row', () => {
    assert.equal(parseDescriptor('not-json'), null);
    assert.equal(parseDescriptor('aes256gcm:00:00:00'), null);
    assert.equal(parseDescriptor(null), null);
    assert.equal(parseDescriptor(''), null);
  });

  test('returns null when the row decrypts to the wrong shape', () => {
    assert.equal(parseDescriptor(serializeDescriptor([1, 2, 3])), null);
    assert.equal(parseDescriptor(serializeDescriptor({ nope: true })), null);
  });

  test('still reads legacy plaintext rows written before encryption', () => {
    assert.deepEqual(parseDescriptor(JSON.stringify(descriptor)), descriptor);
  });
});

describe('bestDistance', () => {
  test('picks the closest enrolled face', () => {
    const rows = [
      serializeDescriptor(descriptorAtDistance(0.9)),
      serializeDescriptor(descriptorAtDistance(0.3)),
      serializeDescriptor(descriptorAtDistance(0.7)),
    ];
    assert.ok(Math.abs(bestDistance(zeros, rows) - 0.3) < 1e-9);
  });

  test('skips corrupt rows instead of matching on them', () => {
    const rows = ['not-json', serializeDescriptor(descriptorAtDistance(0.5))];
    assert.ok(Math.abs(bestDistance(zeros, rows) - 0.5) < 1e-9);
  });

  test('is Infinity when every row is unusable', () => {
    assert.equal(bestDistance(zeros, ['not-json', null]), Infinity);
  });

  test('is Infinity with no enrolled faces', () => {
    assert.equal(bestDistance(zeros, []), Infinity);
  });
});

// The deny check the login handler uses, verbatim.
const denies = (distance, threshold = config.faceMatchThreshold) => !(distance <= threshold);

describe('deny check', () => {
  test('denies an unusable stored descriptor, whatever the threshold', () => {
    assert.equal(denies(bestDistance(zeros, ['not-json'])), true);
    assert.equal(denies(bestDistance(zeros, []), 1e9), true);
  });

  test('accepts an identical face', () => {
    assert.equal(denies(bestDistance(zeros, [serializeDescriptor(zeros)])), false);
  });
});

// The typo (4.0 instead of a sane value) shipped because nothing pinned the
// boundary. These are the assertions that would have caught it.
describe('threshold boundary at the configured 0.6', () => {
  const accepts = (d) => !denies(euclideanDistance(zeros, descriptorAtDistance(d)));

  test('the configured threshold is the face-api validated default', () => {
    assert.equal(config.faceMatchThreshold, 0.6);
  });

  test('accepts a second capture of the same face', () => {
    assert.equal(accepts(0.59), true);
  });

  test('rejects just past the threshold', () => {
    assert.equal(accepts(0.61), false);
  });

  test('rejects a different person (typical inter-person distance)', () => {
    assert.equal(accepts(1.1), false);
  });
});
