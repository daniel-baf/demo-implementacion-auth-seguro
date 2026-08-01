import fp from 'fastify-plugin';
import { isSessionActive } from '../services/sessions.js';

/**
 * Decorators every module reuses as a preHandler:
 *   app.authenticate  -> valid access token + live session
 *   app.requireAdmin  -> RBAC check, must run after authenticate
 */
export default fp(async (app) => {
  app.decorate('authenticate', async (request, reply) => {
    try {
      await request.jwtVerify();
    } catch {
      return reply.code(401).send({ error: 'invalid or expired token' });
    }
    if (request.user.purpose) {
      return reply.code(401).send({ error: 'token is not an access token' });
    }
    if (!(await isSessionActive(request.user.sid))) {
      return reply.code(401).send({ error: 'session revoked or expired' });
    }
  });

  app.decorate('requireAdmin', async (request, reply) => {
    if (request.user.role !== 'admin') {
      return reply.code(403).send({ error: 'admin role required', policy: 'RBAC: role != admin' });
    }
  });
});
