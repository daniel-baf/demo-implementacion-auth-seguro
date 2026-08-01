import { buildApp } from './app.js';
import { config } from './shared/config.js';
import { query } from './shared/db.js';

const app = await buildApp();

// Auto-seed if the database is empty (e.g. after Render restarts with ephemeral disk)
const { rows } = await query('SELECT COUNT(*)::int AS n FROM users');
if (rows[0].n === 0) {
  app.log.info('Database empty — running seed...');
  const { seed } = await import('./scripts/seed.js');
  await seed();
}

try {
  await app.listen({ port: config.port, host: config.host });
} catch (err) {
  app.log.error(err);
  process.exit(1);
}
