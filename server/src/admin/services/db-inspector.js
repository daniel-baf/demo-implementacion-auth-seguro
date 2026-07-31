import { db } from '../../shared/db.js';

/**
 * Allow-list, not a filter: table names cannot be parameterised in SQLite,
 * so any name reaching the query must come from this constant.
 */
export const ALLOWED_TABLES = [
  'users',
  'totp_credentials',
  'webauthn_credentials',
  'elections',
  'election_blind_salts',
  'votes',
  'sessions',
  'challenges',
];

export function isInspectable(name) {
  return ALLOWED_TABLES.includes(name);
}

export function listTables() {
  return ALLOWED_TABLES.map((name) => ({
    name,
    rowCount: db.prepare(`SELECT COUNT(*) as count FROM "${name}"`).get().count,
  }));
}

export function readTable(name) {
  const columns = db
    .prepare(`PRAGMA table_info("${name}")`)
    .all()
    .map((c) => ({ name: c.name, type: c.type }));

  const rows = db
    .prepare(`SELECT * FROM "${name}"`)
    .all()
    .map((row) => {
      const out = {};
      for (const [key, val] of Object.entries(row)) {
        out[key] = Buffer.isBuffer(val)
          ? val.toString('hex').slice(0, 64) + (val.length > 32 ? '...' : '')
          : val;
      }
      return out;
    });

  return { table: name, columns, rows };
}
