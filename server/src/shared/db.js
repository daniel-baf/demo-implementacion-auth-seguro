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

// Schema is no longer created here — it is versioned in server/migrations/
// and applied by `npm run migrate` before the app boots (see Dockerfile and
// package.json's `pretest` script).
