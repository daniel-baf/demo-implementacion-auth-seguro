import Fastify from 'fastify';
import cors from '@fastify/cors';
import jwt from '@fastify/jwt';
import { config } from './config.js';
import authPlugin from './plugins/auth.js';
import authRoutes from './routes/auth.js';
import notesRoutes from './routes/notes.js';
import adminRoutes from './routes/admin.js';

export async function buildApp() {
  const app = Fastify({ logger: true });

  await app.register(cors, { origin: config.origin });
  await app.register(jwt, { secret: config.jwtSecret });
  await app.register(authPlugin);

  app.get('/health', async () => ({ ok: true, service: 'notas-seguras' }));

  await app.register(authRoutes, { prefix: '/auth' });
  await app.register(notesRoutes, { prefix: '/notes' });
  await app.register(adminRoutes, { prefix: '/admin' });

  return app;
}
