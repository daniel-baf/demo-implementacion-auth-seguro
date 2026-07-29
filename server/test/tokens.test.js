import { describe, test, before } from 'node:test';
import assert from 'node:assert/strict';

// In-memory database for these tests — must be set BEFORE importing db.js
process.env.DB_PATH = ':memory:';

const { db } = await import('../src/db.js');
const {
  createSession,
  isSessionActive,
  rotateSession,
  revokeSessionByRefresh,
  revokeAllUserSessions,
  saveChallenge,
  consumeChallenge,
} = await import('../src/services/tokens.js');
const { hashSecret } = await import('../src/services/passwords.js');

function makeUser(username) {
  const result = db
    .prepare(
      `INSERT INTO users (username, password_hash, security_question, security_answer_hash)
       VALUES (?, ?, 'q', 'a')`
    )
    .run(username, hashSecret('T3st#Passw0rd!'));
  return result.lastInsertRowid;
}

describe('sessions: creation and revocation anchor', () => {
  let userId;

  before(() => {
    userId = makeUser('testuser');
  });

  test('a fresh session is active', () => {
    const { sid } = createSession(userId, 'test-agent');
    assert.ok(isSessionActive(sid));
  });

  test('unknown sid is not active', () => {
    assert.equal(isSessionActive('no-such-session'), false);
  });

  test('refresh rotation issues a new token and kills the old one', () => {
    const { refreshToken } = createSession(userId, 'agent');
    const rotated = rotateSession(refreshToken);
    assert.ok(rotated, 'first rotation succeeds');
    assert.notEqual(rotated.refreshToken, refreshToken);

    // Replay of the old refresh token must fail (rotation = single use)
    assert.equal(rotateSession(refreshToken), null);
  });

  test('rotating an unknown refresh token returns null', () => {
    assert.equal(rotateSession('garbage-token'), null);
  });

  test('revoked session is immediately inactive and cannot rotate', () => {
    const { sid, refreshToken } = createSession(userId, 'agent');
    revokeSessionByRefresh(refreshToken);
    assert.equal(isSessionActive(sid), false);
    assert.equal(rotateSession(refreshToken), null);
  });

  test('revokeAllUserSessions kills every active session of that user', () => {
    const a = createSession(userId, 'agent-1');
    const b = createSession(userId, 'agent-2');
    const revoked = revokeAllUserSessions(userId);
    assert.ok(revoked >= 2);
    assert.equal(isSessionActive(a.sid), false);
    assert.equal(isSessionActive(b.sid), false);
  });
});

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
