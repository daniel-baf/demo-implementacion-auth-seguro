import { db } from '../../shared/db.js';

const nowSec = () => Math.floor(Date.now() / 1000);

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
