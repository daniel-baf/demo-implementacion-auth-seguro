import usersRoutes from './routes/users.js';
import sessionsRoutes from './routes/sessions.js';
import dbInspectorRoutes from './routes/db-inspector.js';

/**
 * Cross-cutting back-office: user directory, live sessions and the DB viewer.
 * Election administration is NOT here — it belongs to the elections module,
 * which mounts it at /admin/elections.
 *
 * The two guards are declared once, for the whole module.
 */
export default async function adminModule(app) {
  app.addHook('preHandler', app.authenticate);
  app.addHook('preHandler', app.requireAdmin);

  await app.register(usersRoutes, { prefix: '/users' });
  await app.register(sessionsRoutes, { prefix: '/sessions' });
  await app.register(dbInspectorRoutes, { prefix: '/db' });
}
