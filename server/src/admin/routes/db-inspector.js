import { listTables, readTable, isInspectable } from '../services/db-inspector.js';

/** Mounted at /admin/db — guards come from the module entry point. */
export default async function dbInspectorRoutes(app) {
  app.get('/tables', async () => ({ tables: await listTables() }));

  app.get('/tables/:name', async (request, reply) => {
    if (!isInspectable(request.params.name)) {
      return reply.code(404).send({ error: 'table not found' });
    }
    return readTable(request.params.name);
  });
}
