import { describe, test } from 'node:test';
import assert from 'node:assert/strict';

process.env.DB_PATH = ':memory:';

const { saveChallenge, consumeChallenge } = await import('../../src/auth/services/challenges.js');

describe('challenges (WebAuthn/TOTP pending state)', () => {
  test('save + consume returns the challenge', () => {
    saveChallenge('k1', 'challenge-abc', 60);
    assert.equal(consumeChallenge('k1'), 'challenge-abc');
  });

  test('challenges are single-use', () => {
    saveChallenge('k2', 'challenge-xyz', 60);
    consumeChallenge('k2');
    assert.equal(consumeChallenge('k2'), null);
  });

  test('expired challenges are rejected', () => {
    saveChallenge('k3', 'old', -1); // already expired
    assert.equal(consumeChallenge('k3'), null);
  });
});
