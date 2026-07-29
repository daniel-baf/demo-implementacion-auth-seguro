import fp from 'fastify-plugin';
import { isSessionActive } from '../services/tokens.js';

// Auth decorators.
// - authenticate: valid JWT signature + not expired + it is an ACCESS token
//   (purpose-scoped tickets are rejected) + its session is NOT revoked.
//   The session check is one indexed SQLite read per request — the price of
//   making a stateless JWT revocable in real time.
// - requireAdmin: RBAC gate, run after authenticate.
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
    if (!isSessionActive(request.user.sid)) {
      return reply.code(401).send({ error: 'session revoked or expired' });
    }
  });

  app.decorate('requireAdmin', async (request, reply) => {
    if (request.user.role !== 'admin') {
      return reply.code(403).send({ error: 'admin role required', policy: 'RBAC: role != admin' });
    }
  });
});
