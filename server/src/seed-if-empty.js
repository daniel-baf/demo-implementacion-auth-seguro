import { db } from './db.js';

// Docker entrypoint helper: seed demo data only on first boot of the volume.
// Re-seeding wipes rows, so an existing users table means "already initialized".
const { c } = db.prepare('SELECT COUNT(*) AS c FROM users').get();

if (c > 0) {
  console.log(`Database already initialized (${c} users) — skipping seed`);
} else {
  console.log('Empty database — running initial demo seed...');
  await import('./seed.js');
}

console.log('Demo credentials: docker compose exec server node src/show-credentials.js');
