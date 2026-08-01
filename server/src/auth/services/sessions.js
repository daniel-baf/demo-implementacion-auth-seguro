import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { query } from '../../shared/db.js';
import { config } from '../../shared/config.js';

const sha256 = (value) => createHash('sha256').update(value).digest('hex');
const nowSec = () => Math.floor(Date.now() / 1000);

export async function createSession(userId, userAgent) {
  const sid = randomUUID();
  const refreshToken = randomBytes(48).toString('base64url');
  await query(
    `INSERT INTO sessions (id, user_id, refresh_token_hash, user_agent, last_used_at, expires_at)
     VALUES ($1, $2, $3, $4, EXTRACT(EPOCH FROM now())::int, $5)`,
    [sid, userId, sha256(refreshToken), userAgent || null, nowSec() + config.refreshTokenTtlSec]
  );
  return { sid, refreshToken };
}

export async function rotateSession(refreshToken) {
  const { rows } = await query(`SELECT * FROM sessions WHERE refresh_token_hash = $1`, [
    sha256(refreshToken),
  ]);
  const session = rows[0];
  if (!session || session.revoked_at || session.expires_at < nowSec()) return null;

  const newRefreshToken = randomBytes(48).toString('base64url');
  await query(
    `UPDATE sessions SET refresh_token_hash = $1, last_used_at = EXTRACT(EPOCH FROM now())::int WHERE id = $2`,
    [sha256(newRefreshToken), session.id]
  );

  return { sid: session.id, userId: session.user_id, refreshToken: newRefreshToken };
}

export async function revokeSessionByRefresh(refreshToken) {
  await query(
    `UPDATE sessions SET revoked_at = EXTRACT(EPOCH FROM now())::int
     WHERE refresh_token_hash = $1 AND revoked_at IS NULL`,
    [sha256(refreshToken)]
  );
}

export async function isSessionActive(sid) {
  const { rows } = await query(`SELECT revoked_at, expires_at FROM sessions WHERE id = $1`, [sid]);
  const session = rows[0];
  return Boolean(session && !session.revoked_at && session.expires_at >= nowSec());
}

export async function revokeAllUserSessions(userId) {
  const result = await query(
    `UPDATE sessions SET revoked_at = EXTRACT(EPOCH FROM now())::int
     WHERE user_id = $1 AND revoked_at IS NULL`,
    [userId]
  );
  return result.rowCount;
}
