import profileRoutes from './routes/profile.js';

/**
 * Account settings. MFA management is NOT here — it is an auth concern and
 * lives in the auth module under /auth/mfa.
 */
export default async function settingsModule(app) {
  app.addHook('preHandler', app.authenticate);

  await app.register(profileRoutes);
}
