// Shared test bootstrap: points the app at a real Postgres instance instead
// of the old `:memory:` better-sqlite3 fallback. Must be imported before any
// module that imports `src/shared/db.js`, since the pool is created the
// first time that module is evaluated. Schema itself is applied separately
// by the `pretest` npm script (migrations), not by this module.
process.env.DATABASE_URL =
  process.env.TEST_DATABASE_URL ||
  process.env.DATABASE_URL ||
  'postgres://postgres:postgres@localhost:5432/voto_seguro_test';

export const { pool, query } = await import('../../src/shared/db.js');

/** Postgres equivalent of deleting the old sqlite file between test runs. */
export async function resetDb() {
  await query(`
    TRUNCATE TABLE challenges, votes, election_blind_salts, elections, sessions,
      totp_credentials, webauthn_credentials, face_credentials, users
      RESTART IDENTITY CASCADE;
  `);
}

/** Call from an `after()` hook so `node --test` doesn't hang on an open pool. */
export async function closeDb() {
  await pool.end();
}
