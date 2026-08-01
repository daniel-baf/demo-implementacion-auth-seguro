import { findProfile, updateContactInfo } from '../services/profile-repo.js';
import { toProfile } from '../models/profile.js';

/** Mounted at /settings — the guard comes from the module entry point. */
export default async function profileRoutes(app) {
  app.get('/profile', async (request) => ({
    profile: toProfile(await findProfile(request.user.sub)),
  }));

  app.put('/profile', async (request, reply) => {
    const { phone, email, dpi } = request.body || {};
    if (!phone?.trim() && !email?.trim() && !dpi?.trim()) {
      return reply.code(422).send({ error: 'at least one field is required' });
    }
    await updateContactInfo(request.user.sub, { phone, email, dpi });
    return { ok: true };
  });
}
