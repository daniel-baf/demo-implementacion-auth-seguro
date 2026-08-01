import { describe, test, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import { resetDb, closeDb } from '../helpers/db.js';

const { saveChallenge, consumeChallenge } = await import('../../src/auth/services/challenges.js');

describe('challenges (WebAuthn/TOTP pending state)', () => {
  beforeEach(resetDb);
  after(closeDb);

  test('save + consume returns the challenge', async () => {
    await saveChallenge('k1', 'challenge-abc', 60);
    assert.equal(await consumeChallenge('k1'), 'challenge-abc');
  });

  test('challenges are single-use', async () => {
    await saveChallenge('k2', 'challenge-xyz', 60);
    await consumeChallenge('k2');
    assert.equal(await consumeChallenge('k2'), null);
  });

  test('expired challenges are rejected', async () => {
    await saveChallenge('k3', 'old', -1); // already expired
    assert.equal(await consumeChallenge('k3'), null);
  });
});
