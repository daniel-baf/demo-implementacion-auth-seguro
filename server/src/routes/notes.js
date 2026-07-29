import { db } from '../db.js';

// ABAC policy — access decisions based on ATTRIBUTES, not just role:
//   read:    owner (subject.id == resource.owner_id)
//            OR shared AND same department (subject.department == owner.department)
//            OR admin (RBAC override)
//   delete:  owner OR admin
function canRead(user, note) {
  if (user.role === 'admin') return true;
  if (note.owner_id === user.sub) return true;
  if (note.visibility === 'department' && note.owner_department === user.department) return true;
  return false;
}

const NOTE_SELECT = `
  SELECT n.id, n.title, n.content, n.visibility, n.created_at, n.owner_id,
         u.username AS owner_username, u.department AS owner_department
  FROM notes n JOIN users u ON u.id = n.owner_id
`;

export default async function notesRoutes(app) {
  app.addHook('preHandler', app.authenticate);

  app.get('/', async (request) => {
    const user = request.user;
    const notes =
      user.role === 'admin'
        ? db.prepare(`${NOTE_SELECT} ORDER BY n.created_at DESC`).all()
        : db
            .prepare(
              `${NOTE_SELECT}
               WHERE n.owner_id = ?
                  OR (n.visibility = 'department' AND u.department = ?)
               ORDER BY n.created_at DESC`
            )
            .all(user.sub, user.department);
    return { notes };
  });

  app.post('/', async (request, reply) => {
    const { title, content, visibility } = request.body || {};
    if (!title?.trim() || !content?.trim()) {
      return reply.code(422).send({ error: 'title and content are required' });
    }
    if (!['private', 'department'].includes(visibility)) {
      return reply.code(422).send({ error: "visibility must be 'private' or 'department'" });
    }
    const result = db
      .prepare(`INSERT INTO notes (owner_id, title, content, visibility) VALUES (?, ?, ?, ?)`)
      .run(request.user.sub, title.trim(), content.trim(), visibility);
    const note = db.prepare(`${NOTE_SELECT} WHERE n.id = ?`).get(result.lastInsertRowid);
    return reply.code(201).send({ note });
  });

  app.get('/:id', async (request, reply) => {
    const note = db.prepare(`${NOTE_SELECT} WHERE n.id = ?`).get(Number(request.params.id));
    if (!note) return reply.code(404).send({ error: 'note not found' });
    if (!canRead(request.user, note)) {
      return reply.code(403).send({
        error: 'forbidden',
        policy: 'ABAC: not owner, not same department (shared note), not admin',
      });
    }
    return { note };
  });

  app.delete('/:id', async (request, reply) => {
    const note = db.prepare(`${NOTE_SELECT} WHERE n.id = ?`).get(Number(request.params.id));
    if (!note) return reply.code(404).send({ error: 'note not found' });
    if (request.user.role !== 'admin' && note.owner_id !== request.user.sub) {
      return reply.code(403).send({
        error: 'forbidden',
        policy: 'ABAC: only the owner (or an admin) can delete a note',
      });
    }
    db.prepare(`DELETE FROM notes WHERE id = ?`).run(note.id);
    return { deleted: true };
  });
}
