import { describe, test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { query, resetDb, closeDb } from '../helpers/db.js';

const {
  createSession,
  isSessionActive,
  rotateSession,
  revokeSessionByRefresh,
  revokeAllUserSessions,
} = await import('../../src/auth/services/sessions.js');
const { hashSecret } = await import('../../src/shared/services/passwords.js');

async function makeUser(username) {
  const { rows } = await query(
    `INSERT INTO users (username, password_hash, security_question, security_answer_hash)
     VALUES ($1, $2, 'q', 'a') RETURNING id`,
    [username, hashSecret('T3st#Passw0rd!')]
  );
  return rows[0].id;
}

describe('sessions: creation and revocation anchor', () => {
  let userId;

  before(async () => {
    await resetDb();
    userId = await makeUser('sessionuser');
  });

  after(closeDb);

  test('a fresh session is active', async () => {
    const { sid } = await createSession(userId, 'test-agent');
    assert.ok(await isSessionActive(sid));
  });

  test('unknown sid is not active', async () => {
    assert.equal(await isSessionActive('no-such-session'), false);
  });

  test('refresh rotation issues a new token and kills the old one', async () => {
    const { refreshToken } = await createSession(userId, 'agent');
    const rotated = await rotateSession(refreshToken);
    assert.ok(rotated, 'first rotation succeeds');
    assert.notEqual(rotated.refreshToken, refreshToken);

    // Replay of the old refresh token must fail (rotation = single use)
    assert.equal(await rotateSession(refreshToken), null);
  });

  test('rotating an unknown refresh token returns null', async () => {
    assert.equal(await rotateSession('garbage-token'), null);
  });

  test('revoked session is immediately inactive and cannot rotate', async () => {
    const { sid, refreshToken } = await createSession(userId, 'agent');
    await revokeSessionByRefresh(refreshToken);
    assert.equal(await isSessionActive(sid), false);
    assert.equal(await rotateSession(refreshToken), null);
  });

  test('revokeAllUserSessions kills every active session of that user', async () => {
    const a = await createSession(userId, 'agent-1');
    const b = await createSession(userId, 'agent-2');
    const revoked = await revokeAllUserSessions(userId);
    assert.ok(revoked >= 2);
    assert.equal(await isSessionActive(a.sid), false);
    assert.equal(await isSessionActive(b.sid), false);
  });
});
