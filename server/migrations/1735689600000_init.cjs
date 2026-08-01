/* eslint-disable camelcase */

exports.shorthands = undefined;

// Snapshot of the schema that used to be created by `CREATE TABLE IF NOT
// EXISTS` at app boot (see git history of src/shared/db.js). This migration
// exists only to give node-pg-migrate a starting point to track — the DDL
// itself is unchanged from that boot-time version.
exports.up = (pgm) => {
  pgm.sql(`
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
};

exports.down = (pgm) => {
  pgm.sql(`
DROP TABLE IF EXISTS challenges;
DROP TABLE IF EXISTS sessions;
DROP TABLE IF EXISTS votes;
DROP TABLE IF EXISTS election_blind_salts;
DROP TABLE IF EXISTS elections;
DROP TABLE IF EXISTS face_credentials;
DROP TABLE IF EXISTS webauthn_credentials;
DROP TABLE IF EXISTS totp_credentials;
DROP TABLE IF EXISTS users;
  `);
};
