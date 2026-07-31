import publicRoutes from './routes/public.js';
import adminRoutes from './routes/admin.js';

/**
 * Elections module. Voting and election administration are the same domain,
 * so both live here; only the guard differs, and each sub-plugin owns its own.
 */
export default async function electionsModule(app) {
  await app.register(publicRoutes, { prefix: '/elections' });
  await app.register(adminRoutes, { prefix: '/admin/elections' });
}
