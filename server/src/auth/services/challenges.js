import { query } from '../../shared/db.js';

const nowSec = () => Math.floor(Date.now() / 1000);

export async function saveChallenge(key, challenge, ttlSec) {
  await query(
    `INSERT INTO challenges (key, challenge, expires_at) VALUES ($1, $2, $3)
     ON CONFLICT(key) DO UPDATE SET challenge = excluded.challenge, expires_at = excluded.expires_at`,
    [key, challenge, nowSec() + ttlSec]
  );
}

export async function consumeChallenge(key) {
  const { rows } = await query(`SELECT * FROM challenges WHERE key = $1`, [key]);
  const row = rows[0];
  await query(`DELETE FROM challenges WHERE key = $1`, [key]);
  if (!row || row.expires_at < nowSec()) return null;
  return row.challenge;
}
