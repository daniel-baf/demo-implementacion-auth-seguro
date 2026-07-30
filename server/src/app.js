import Fastify from 'fastify';
import cors from '@fastify/cors';
import jwt from '@fastify/jwt';
import { config } from './config.js';
import authPlugin from './plugins/auth.js';
import authRoutes from './routes/auth.js';
import electionsRoutes from './routes/elections.js';
import settingsRoutes from './routes/settings.js';
import adminRoutes from './routes/admin.js';

export async function buildApp() {
  const app = Fastify({ logger: true });

  await app.register(cors, { origin: config.origin });
  await app.register(jwt, { secret: config.jwtSecret });
  await app.register(authPlugin);

  app.get('/health', async () => ({ ok: true, service: 'voto-seguro' }));

  await app.register(authRoutes, { prefix: '/auth' });
  await app.register(electionsRoutes, { prefix: '/elections' });
  await app.register(settingsRoutes, { prefix: '/settings' });
  await app.register(adminRoutes, { prefix: '/admin' });

  return app;
}
