import pg from 'pg';
import { config } from './config.js';

const { Pool } = pg;

/**
 * Postgres connection pool. All timestamp columns are plain `INTEGER` (not
 * `BIGINT`): node-postgres returns `integer` (OID 23) as a native JS number
 * but returns `bigint`/`numeric` as a string to avoid silent precision loss.
 * Every timestamp here is a unix-seconds value, which fits comfortably in a
 * 32-bit integer until 2038 — same practical range better-sqlite3 gave us —
 * so staying on `integer` keeps every existing `> / < / ===` comparison in
 * the JS call sites working unchanged, with no pg-types configuration needed.
 * `COUNT(*)` is the other place Postgres defaults to a string result (it
 * returns `bigint`); every call site below casts it explicitly with `::int`.
 */
export const pool = new Pool({ connectionString: config.databaseUrl });

/** Thin query helper — kept so call sites read like `db.prepare(...).get()` did. */
export async function query(text, params) {
  return pool.query(text, params);
}

/**
 * Runs `fn` with a dedicated client inside BEGIN/COMMIT, rolling back and
 * releasing the client on any error. Replacement for better-sqlite3's
 * synchronous `db.transaction(fn)`.
 */
export async function withTransaction(fn) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

// Fixed, arbitrary key for the advisory lock below — any 64-bit int works,
// it just has to be the same constant every time this module runs.
const SCHEMA_LOCK_KEY = 727246;

async function createSchema() {
  // `node --test` runs test files concurrently, each in its own process,
  // each importing this module and racing to run `CREATE TABLE IF NOT
  // EXISTS` against the same test database. IF NOT EXISTS does not make
  // concurrent creates safe — two sessions can both see "missing" and both
  // attempt to create it, and one loses with a duplicate-key error on system
  // catalogs. An advisory lock serializes schema creation across processes
  // without requiring any coordination beyond "connect to the same DB".
  const client = await pool.connect();
  try {
    await client.query('SELECT pg_advisory_lock($1)', [SCHEMA_LOCK_KEY]);
    await client.query(`
CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  username TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('admin','user')),
  department TEXT NOT NULL DEFAULT 'general',
  security_question TEXT NOT NULL,
  security_answer_hash TEXT NOT NULL,
  phone_encrypted TEXT,
  email_encrypted TEXT,
  dpi_encrypted TEXT,
  is_candidate INTEGER NOT NULL DEFAULT 0,
  mfa_enrolled_at INTEGER,
  created_at INTEGER NOT NULL DEFAULT (EXTRACT(EPOCH FROM now())::int)
);

CREATE TABLE IF NOT EXISTS totp_credentials (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  secret TEXT NOT NULL,
  label TEXT NOT NULL DEFAULT 'Authenticator App',
  created_at INTEGER NOT NULL DEFAULT (EXTRACT(EPOCH FROM now())::int)
);

CREATE TABLE IF NOT EXISTS webauthn_credentials (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  credential_id TEXT UNIQUE NOT NULL,
  public_key BYTEA NOT NULL,
  counter INTEGER NOT NULL DEFAULT 0,
  transports TEXT,
  label TEXT NOT NULL DEFAULT 'Passkey',
  created_at INTEGER NOT NULL DEFAULT (EXTRACT(EPOCH FROM now())::int)
);

-- The 128-float descriptor face-api.js extracts from a face, stored as JSON
-- encrypted at rest (see auth/services/face.js). Unlike a passkey this is not
-- a keypair: it is the biometric template itself, and a leaked face cannot be
-- rotated. Never widen a SELECT on this table to a star select.
CREATE TABLE IF NOT EXISTS face_credentials (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  descriptor TEXT NOT NULL,
  label TEXT NOT NULL DEFAULT 'Rostro',
  created_at INTEGER NOT NULL DEFAULT (EXTRACT(EPOCH FROM now())::int)
);

CREATE TABLE IF NOT EXISTS elections (
  id SERIAL PRIMARY KEY,
  department TEXT NOT NULL,
  title TEXT NOT NULL,
  description TEXT,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','closed')),
  created_at INTEGER NOT NULL DEFAULT (EXTRACT(EPOCH FROM now())::int)
);

CREATE TABLE IF NOT EXISTS election_blind_salts (
  election_id INTEGER PRIMARY KEY REFERENCES elections(id) ON DELETE CASCADE,
  salt TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS votes (
  id SERIAL PRIMARY KEY,
  election_id INTEGER NOT NULL REFERENCES elections(id) ON DELETE CASCADE,
  voter_proof TEXT UNIQUE NOT NULL,
  blind_voter_id TEXT NOT NULL,
  candidate_id INTEGER NOT NULL REFERENCES users(id),
  created_at INTEGER NOT NULL DEFAULT (EXTRACT(EPOCH FROM now())::int)
);

CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  refresh_token_hash TEXT NOT NULL,
  user_agent TEXT,
  created_at INTEGER NOT NULL DEFAULT (EXTRACT(EPOCH FROM now())::int),
  last_used_at INTEGER,
  revoked_at INTEGER,
  expires_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS challenges (
  key TEXT PRIMARY KEY,
  challenge TEXT NOT NULL,
  expires_at INTEGER NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_elections_dept_active
  ON elections(department) WHERE status = 'active';
CREATE INDEX IF NOT EXISTS idx_votes_election ON votes(election_id);
CREATE INDEX IF NOT EXISTS idx_totp_user ON totp_credentials(user_id);
CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_sessions_refresh ON sessions(refresh_token_hash);
`);
  } finally {
    await client.query('SELECT pg_advisory_unlock($1)', [SCHEMA_LOCK_KEY]);
    client.release();
  }
}

// Runs once, awaited before anything importing `db.js` can issue a query —
// the async equivalent of the old synchronous `db.exec(...)` at import time.
await createSchema();
