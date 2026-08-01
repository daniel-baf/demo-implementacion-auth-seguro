import { describe, test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { query, resetDb, closeDb } from '../helpers/db.js';

const { buildApp } = await import('../../src/app.js');
const { createSession } = await import('../../src/auth/services/sessions.js');
const { hashSecret } = await import('../../src/shared/services/passwords.js');

/**
 * Regression guard for the module split: when the old monolithic route files
 * were broken up, /admin/* and /settings/* silently lost their preHandler and
 * became publicly reachable. These tests fail loudly if that happens again.
 */

const PROTECTED = [
  { method: 'GET', url: '/elections' },
  { method: 'GET', url: '/settings/profile' },
  { method: 'GET', url: '/auth/mfa' },
  { method: 'GET', url: '/admin/users' },
  { method: 'GET', url: '/admin/sessions' },
  { method: 'GET', url: '/admin/db/tables' },
  { method: 'GET', url: '/admin/elections' },
];

const ADMIN_ONLY = ['/admin/users', '/admin/sessions', '/admin/db/tables', '/admin/elections'];

let app;
let userToken;
let adminToken;

async function makeUser(username, role) {
  const { rows } = await query(
    `INSERT INTO users (username, password_hash, role, department, security_question, security_answer_hash)
     VALUES ($1, $2, $3, 'general', 'q', 'a') RETURNING id`,
    [username, hashSecret('T3st#Passw0rd!'), role]
  );
  const id = rows[0].id;
  const { sid } = await createSession(id, 'test-agent');
  return app.jwt.sign({ sub: id, username, role, department: 'general', sid });
}

before(async () => {
  await resetDb();
  app = await buildApp({ logger: false });
  await app.ready();
  userToken = await makeUser('guard-voter', 'user');
  adminToken = await makeUser('guard-admin', 'admin');
});

after(closeDb);

describe('every non-public route requires an access token', () => {
  for (const route of PROTECTED) {
    test(`${route.method} ${route.url} without a token -> 401`, async () => {
      const res = await app.inject(route);
      assert.equal(res.statusCode, 401, `${route.url} answered ${res.statusCode}`);
    });
  }

  test('/health stays public', async () => {
    const res = await app.inject({ method: 'GET', url: '/health' });
    assert.equal(res.statusCode, 200);
  });
});

describe('admin surface enforces RBAC', () => {
  for (const url of ADMIN_ONLY) {
    test(`GET ${url} with a non-admin token -> 403`, async () => {
      const res = await app.inject({
        method: 'GET',
        url,
        headers: { authorization: `Bearer ${userToken}` },
      });
      assert.equal(res.statusCode, 403, `${url} answered ${res.statusCode}`);
    });

    test(`GET ${url} with an admin token -> 200`, async () => {
      const res = await app.inject({
        method: 'GET',
        url,
        headers: { authorization: `Bearer ${adminToken}` },
      });
      assert.equal(res.statusCode, 200, `${url} answered ${res.statusCode}`);
    });
  }
});
