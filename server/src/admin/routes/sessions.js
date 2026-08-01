import { listSessions, revokeSession } from '../services/sessions-repo.js';

/** Mounted at /admin/sessions — guards come from the module entry point. */
export default async function adminSessionsRoutes(app) {
  app.get('/', async () => ({ sessions: await listSessions() }));

  app.post('/:id/revoke', async (request, reply) => {
    if (!(await revokeSession(request.params.id))) {
      return reply.code(404).send({ error: 'session not found or already revoked' });
    }
    return { revoked: true, sessionId: request.params.id };
  });
}
