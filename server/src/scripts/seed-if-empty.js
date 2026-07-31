import { db } from '../shared/db.js';

const { c } = db.prepare('SELECT COUNT(*) AS c FROM users').get();

if (c > 0) {
  console.log(`Database already initialized (${c} users) — skipping seed`);
} else {
  console.log('Empty database — running initial demo seed...');
  await import('./seed.js');
}

console.log('Demo credentials: docker compose exec server node src/scripts/show-credentials.js');
