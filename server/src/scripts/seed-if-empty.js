import { query } from '../shared/db.js';

const { rows } = await query('SELECT COUNT(*)::int AS c FROM users');
const c = rows[0].c;

if (c > 0) {
  console.log(`Database already initialized (${c} users) — skipping seed`);
} else {
  console.log('Empty database — running initial demo seed...');
  await import('./seed.js');
}

console.log('Demo credentials: docker compose exec server node src/scripts/show-credentials.js');
