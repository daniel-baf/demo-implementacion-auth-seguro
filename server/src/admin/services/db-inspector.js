import { query } from '../../shared/db.js';

/**
 * Allow-list, not a filter: table names cannot be parameterised in SQL,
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

export async function listTables() {
  const results = await Promise.all(
    ALLOWED_TABLES.map(async (name) => {
      const { rows } = await query(`SELECT COUNT(*)::int as count FROM "${name}"`);
      return { name, rowCount: rows[0].count };
    })
  );
  return results;
}

export async function readTable(name) {
  const { rows: columnRows } = await query(
    `SELECT column_name AS name, data_type AS type
     FROM information_schema.columns
     WHERE table_schema = 'public' AND table_name = $1
     ORDER BY ordinal_position`,
    [name]
  );
  const columns = columnRows.map((c) => ({ name: c.name, type: c.type }));

  const { rows: rawRows } = await query(`SELECT * FROM "${name}"`);
  const rows = rawRows.map((row) => {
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
