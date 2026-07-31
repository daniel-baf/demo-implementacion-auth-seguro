import Fastify from 'fastify';
import cors from '@fastify/cors';
import jwt from '@fastify/jwt';
import { config } from './shared/config.js';
import authModule, { authGuards } from './auth/index.js';
import electionsModule from './elections/index.js';
import settingsModule from './settings/index.js';
import adminModule from './admin/index.js';

/**
 * One line per feature module. Each module owns its own routes, services,
 * models and guards; nothing here knows what is inside them.
 */
export async function buildApp({ logger = true } = {}) {
  const app = Fastify({ logger });

  await app.register(cors, { origin: config.origin });
  await app.register(jwt, { secret: config.jwtSecret });
  await app.register(authGuards);

  app.get('/health', async () => ({ ok: true, service: 'voto-seguro' }));

  await app.register(authModule, { prefix: '/auth' });
  await app.register(electionsModule);
  await app.register(settingsModule, { prefix: '/settings' });
  await app.register(adminModule, { prefix: '/admin' });

  return app;
}
