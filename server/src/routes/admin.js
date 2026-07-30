import { db } from '../db.js';
import { revokeAllUserSessions } from '../services/tokens.js';
import { generateBlindSalt } from '../services/voting.js';

export default async function adminRoutes(app) {
  app.addHook('preHandler', app.authenticate);
  app.addHook('preHandler', app.requireAdmin);

  app.get('/users', async () => {
    const users = db
      .prepare(
        `SELECT u.id, u.username, u.role, u.department, u.is_candidate, u.mfa_enrolled_at, u.created_at,
                (SELECT COUNT(*) FROM totp_credentials t WHERE t.user_id = u.id) +
                (SELECT COUNT(*) FROM webauthn_credentials w WHERE w.user_id = u.id)
                AS mfa_methods,
                (SELECT COUNT(*) FROM sessions s
                  WHERE s.user_id = u.id AND s.revoked_at IS NULL AND s.expires_at >= unixepoch()
                ) AS active_sessions
         FROM users u ORDER BY u.created_at`
      )
      .all();
    return { users };
  });

  app.get('/sessions', async () => {
    const sessions = db
      .prepare(
        `SELECT s.id, s.user_id, u.username, s.user_agent, s.created_at, s.last_used_at,
                s.revoked_at, s.expires_at,
                CASE WHEN s.revoked_at IS NULL AND s.expires_at >= unixepoch()
                     THEN 1 ELSE 0 END AS active
         FROM sessions s JOIN users u ON u.id = s.user_id
         ORDER BY active DESC, s.last_used_at DESC`
      )
      .all();
    return { sessions };
  });

  app.post('/sessions/:id/revoke', async (request, reply) => {
    const result = db
      .prepare(`UPDATE sessions SET revoked_at = unixepoch() WHERE id = ? AND revoked_at IS NULL`)
      .run(request.params.id);
    if (result.changes === 0) {
      return reply.code(404).send({ error: 'session not found or already revoked' });
    }
    return { revoked: true, sessionId: request.params.id };
  });

  app.post('/users/:id/revoke-all', async (request, reply) => {
    const user = db.prepare(`SELECT id FROM users WHERE id = ?`).get(Number(request.params.id));
    if (!user) return reply.code(404).send({ error: 'user not found' });
    const revoked = revokeAllUserSessions(user.id);
    return { revoked };
  });

  app.post('/users/:id/toggle-candidate', async (request, reply) => {
    const user = db
      .prepare(`SELECT id, is_candidate FROM users WHERE id = ?`)
      .get(Number(request.params.id));
    if (!user) return reply.code(404).send({ error: 'user not found' });
    const newValue = user.is_candidate ? 0 : 1;
    db.prepare(`UPDATE users SET is_candidate = ? WHERE id = ?`).run(newValue, user.id);
    return { isCandidate: Boolean(newValue) };
  });

  // ---------- Elections ----------

  app.get('/elections', async () => {
    const elections = db
      .prepare(
        `SELECT e.*,
                (SELECT COUNT(*) FROM votes v WHERE v.election_id = e.id) AS total_votes
         FROM elections e
         ORDER BY CASE e.status WHEN 'active' THEN 0 ELSE 1 END, e.created_at DESC`
      )
      .all();
    return { elections };
  });

  app.post('/elections', async (request, reply) => {
    const { department, title, description } = request.body || {};
    if (!department?.trim() || !title?.trim()) {
      return reply.code(422).send({ error: 'department and title are required' });
    }

    const existing = db
      .prepare(`SELECT id FROM elections WHERE department = ? AND status = 'active'`)
      .get(department.trim().toLowerCase());
    if (existing) {
      return reply.code(409).send({ error: 'there is already an active election in this department' });
    }

    const salt = generateBlindSalt();
    const info = db
      .prepare(
        `INSERT INTO elections (department, title, description) VALUES (?, ?, ?)`
      )
      .run(department.trim().toLowerCase(), title.trim(), description?.trim() || null);

    db.prepare(`INSERT INTO election_blind_salts (election_id, salt) VALUES (?, ?)`).run(
      info.lastInsertRowid,
      salt
    );

    const election = db
      .prepare(`SELECT * FROM elections WHERE id = ?`)
      .get(info.lastInsertRowid);
    return reply.code(201).send({ election });
  });

  app.post('/elections/:id/close', async (request, reply) => {
    const result = db
      .prepare(`UPDATE elections SET status = 'closed' WHERE id = ? AND status = 'active'`)
      .run(Number(request.params.id));
    if (result.changes === 0) {
      return reply.code(404).send({ error: 'election not found or already closed' });
    }
    return { closed: true };
  });

  // ---------- DB Inspector ----------

  const ALLOWED_TABLES = [
    'users',
    'totp_credentials',
    'webauthn_credentials',
    'elections',
    'election_blind_salts',
    'votes',
    'sessions',
    'challenges',
  ];

  app.get('/db/tables', async () => {
    const tables = ALLOWED_TABLES.map((name) => {
      const info = db.prepare(`SELECT COUNT(*) as count FROM "${name}"`).get();
      return { name, rowCount: info.count };
    });
    return { tables };
  });

  app.get('/db/tables/:name', async (request, reply) => {
    const name = request.params.name;
    if (!ALLOWED_TABLES.includes(name)) {
      return reply.code(404).send({ error: 'table not found' });
    }
    const columns = db
      .prepare(`PRAGMA table_info("${name}")`)
      .all()
      .map((c) => ({ name: c.name, type: c.type }));
    const rows = db.prepare(`SELECT * FROM "${name}"`).all().map((row) => {
      const out = {};
      for (const [key, val] of Object.entries(row)) {
        if (Buffer.isBuffer(val)) {
          out[key] = val.toString('hex').slice(0, 64) + (val.length > 32 ? '...' : '');
        } else {
          out[key] = val;
        }
      }
      return out;
    });
    return { table: name, columns, rows };
  });
}
