import registerRoutes from './routes/register.js';
import loginRoutes from './routes/login.js';
import tokenRoutes from './routes/tokens.js';
import recoveryRoutes from './routes/recovery.js';
import mfaEnrollRoutes from './routes/mfa-enroll.js';
import mfaManageRoutes from './routes/mfa-manage.js';

/**
 * The guards the whole app depends on are owned by auth but registered at the
 * root (see app.js) so every module inherits `authenticate` / `requireAdmin`.
 */
export { default as authGuards } from './plugins/guards.js';

/**
 * Public entry point of the auth module. Everything under /auth.
 *
 * Two MFA surfaces, deliberately split:
 *   /auth/enroll/*  first factor already proven, guarded by an enroll token
 *   /auth/mfa/*     managing methods of a logged-in user (access token)
 */
export default async function authModule(app) {
  await app.register(registerRoutes);
  await app.register(loginRoutes);
  await app.register(tokenRoutes);
  await app.register(recoveryRoutes);
  await app.register(mfaEnrollRoutes, { prefix: '/enroll' });
  await app.register(mfaManageRoutes, { prefix: '/mfa' });
}
