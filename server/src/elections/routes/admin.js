import * as repo from '../services/elections-repo.js';
import { normalizeDepartment } from '../../auth/helpers/validation.js';

/** Mounted at /admin/elections — cross-department, admin only. */
export default async function electionsAdminRoutes(app) {
  app.addHook('preHandler', app.authenticate);
  app.addHook('preHandler', app.requireAdmin);

  app.get('/', async () => ({ elections: await repo.listAllForAdmin() }));

  app.post('/', async (request, reply) => {
    const { department, title, description } = request.body || {};
    if (!department?.trim() || !title?.trim()) {
      return reply.code(422).send({ error: 'department and title are required' });
    }

    const normalized = normalizeDepartment(department);
    if (await repo.hasActiveElection(normalized)) {
      return reply
        .code(409)
        .send({ error: 'there is already an active election in this department' });
    }

    const election = await repo.createElection({
      department: normalized,
      title: title.trim(),
      description: description?.trim() || null,
    });
    return reply.code(201).send({ election });
  });

  app.post('/:id/close', async (request, reply) => {
    if (!(await repo.closeElection(request.params.id))) {
      return reply.code(404).send({ error: 'election not found or already closed' });
    }
    return { closed: true };
  });
}
