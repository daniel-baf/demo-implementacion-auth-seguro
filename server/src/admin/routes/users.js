import { revokeAllUserSessions } from '../../auth/services/sessions.js';
import { listUsers, findUser, setCandidate } from '../services/users-repo.js';

/** Mounted at /admin/users — guards come from the module entry point. */
export default async function adminUsersRoutes(app) {
  app.get('/', async () => ({ users: await listUsers() }));

  app.post('/:id/revoke-all', async (request, reply) => {
    const user = await findUser(request.params.id);
    if (!user) return reply.code(404).send({ error: 'user not found' });
    return { revoked: await revokeAllUserSessions(user.id) };
  });

  app.post('/:id/toggle-candidate', async (request, reply) => {
    const user = await findUser(request.params.id);
    if (!user) return reply.code(404).send({ error: 'user not found' });
    const isCandidate = !user.is_candidate;
    await setCandidate(user.id, isCandidate);
    return { isCandidate };
  });
}
