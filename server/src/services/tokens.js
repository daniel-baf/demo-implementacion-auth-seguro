import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { db } from '../db.js';
import { config } from '../config.js';

const sha256 = (value) => createHash('sha256').update(value).digest('hex');
const nowSec = () => Math.floor(Date.now() / 1000);

// Sessions are the revocation anchor: the access JWT carries the session id
// (sid claim) and every authenticated request checks the session is still
// active — this is what makes "revoke => immediate 401" possible with JWTs.
export function createSession(userId, userAgent) {
  const sid = randomUUID();
  const refreshToken = randomBytes(48).toString('base64url');
  db.prepare(
    `INSERT INTO sessions (id, user_id, refresh_token_hash, user_agent, last_used_at, expires_at)
     VALUES (?, ?, ?, ?, unixepoch(), ?)`
  ).run(sid, userId, sha256(refreshToken), userAgent || null, nowSec() + config.refreshTokenTtlSec);
  return { sid, refreshToken };
}

// Refresh token rotation: every use returns a NEW refresh token and the old
// one dies. If an old token is replayed, it simply won't match any session.
export function rotateSession(refreshToken) {
  const session = db
    .prepare(`SELECT * FROM sessions WHERE refresh_token_hash = ?`)
    .get(sha256(refreshToken));
  if (!session || session.revoked_at || session.expires_at < nowSec()) return null;

  const newRefreshToken = randomBytes(48).toString('base64url');
  db.prepare(
    `UPDATE sessions SET refresh_token_hash = ?, last_used_at = unixepoch() WHERE id = ?`
  ).run(sha256(newRefreshToken), session.id);

  return { sid: session.id, userId: session.user_id, refreshToken: newRefreshToken };
}

export function revokeSessionByRefresh(refreshToken) {
  db.prepare(
    `UPDATE sessions SET revoked_at = unixepoch()
     WHERE refresh_token_hash = ? AND revoked_at IS NULL`
  ).run(sha256(refreshToken));
}

export function isSessionActive(sid) {
  const session = db
    .prepare(`SELECT revoked_at, expires_at FROM sessions WHERE id = ?`)
    .get(sid);
  return Boolean(session && !session.revoked_at && session.expires_at >= nowSec());
}

export function revokeAllUserSessions(userId) {
  const result = db
    .prepare(
      `UPDATE sessions SET revoked_at = unixepoch()
       WHERE user_id = ? AND revoked_at IS NULL`
    )
    .run(userId);
  return result.changes;
}

export function saveChallenge(key, challenge, ttlSec) {
  db.prepare(
    `INSERT INTO challenges (key, challenge, expires_at) VALUES (?, ?, ?)
     ON CONFLICT(key) DO UPDATE SET challenge = excluded.challenge, expires_at = excluded.expires_at`
  ).run(key, challenge, nowSec() + ttlSec);
}

export function consumeChallenge(key) {
  const row = db.prepare(`SELECT * FROM challenges WHERE key = ?`).get(key);
  db.prepare(`DELETE FROM challenges WHERE key = ?`).run(key);
  if (!row || row.expires_at < nowSec()) return null;
  return row.challenge;
}
