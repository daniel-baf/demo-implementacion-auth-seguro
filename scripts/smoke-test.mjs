#!/usr/bin/env node
/**
 * Smoke test — executes the full classroom narrative against the API:
 *   1. Weak password is rejected (422)
 *   2. Register + TOTP enrollment
 *   3. Login is two-step: password alone grants NOTHING (mfaTicket != access)
 *   4. Wrong TOTP code rejected, correct code grants tokens
 *   5. ABAC: private note hidden from other user (403)
 *   6. ABAC: department note visible to same department, hidden from others
 *   7. RBAC: admin sees everything, /admin/* forbidden for regular users
 *   8. REVOCATION: admin revokes a session => user's next request is 401,
 *      even with a still-valid JWT; refresh token dies too
 *   9. Refresh rotation: replaying an old refresh token fails
 *
 * WebAuthn flows are NOT covered here (they need a real authenticator) —
 * verify those in the browser.
 *
 * Usage: node scripts/smoke-test.mjs [baseUrl]
 * Requires: server running + `npm run seed` executed in server/
 */
import { createHmac } from 'node:crypto';
import fs from 'node:fs';

const BASE = process.argv[2] || 'http://localhost:3000';

// --- minimal TOTP (RFC 6238) so the test has zero dependencies ---
function base32Decode(input) {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  const clean = input.replace(/=+$/, '').toUpperCase();
  let bits = 0;
  let value = 0;
  const bytes = [];
  for (const char of clean) {
    value = (value << 5) | alphabet.indexOf(char);
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return Buffer.from(bytes);
}

async function freshTotp(secret) {
  // Avoid generating a code in the last seconds of a window (flaky tests)
  const remaining = 30 - (Math.floor(Date.now() / 1000) % 30);
  if (remaining < 5) {
    await new Promise((r) => setTimeout(r, (remaining + 1) * 1000));
  }
  const key = base32Decode(secret);
  const counter = Math.floor(Date.now() / 1000 / 30);
  const buf = Buffer.alloc(8);
  buf.writeBigUInt64BE(BigInt(counter));
  const hmac = createHmac('sha1', key).update(buf).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const binary =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);
  return String(binary % 1_000_000).padStart(6, '0');
}

// --- test helpers ---
let passed = 0;
let failed = 0;

function check(name, condition, detail = '') {
  if (condition) {
    passed += 1;
    console.log(`  PASS  ${name}`);
  } else {
    failed += 1;
    console.log(`  FAIL  ${name} ${detail}`);
  }
}

async function api(method, path, { token, body } = {}) {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: {
      ...(body ? { 'content-type': 'application/json' } : {}),
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  let data = null;
  try {
    data = await res.json();
  } catch {
    /* empty body */
  }
  return { status: res.status, data };
}

async function loginWithTotp(username, password, totpSecret) {
  const step1 = await api('POST', '/auth/login', { body: { username, password } });
  if (step1.status !== 200) throw new Error(`login step1 failed for ${username}: ${JSON.stringify(step1.data)}`);
  const code = await freshTotp(totpSecret);
  const step2 = await api('POST', '/auth/login/totp', {
    body: { ticket: step1.data.mfaTicket, code },
  });
  if (step2.status !== 200) throw new Error(`login step2 failed for ${username}: ${JSON.stringify(step2.data)}`);
  return step2.data;
}

// --- narrative ---
console.log(`\nSmoke test against ${BASE}\n`);

const seedPaths = [
  new URL('../server/data/.seed-output.json', import.meta.url),
  new URL('../server/.seed-output.json', import.meta.url),
];
const seedPath = seedPaths.find((p) => fs.existsSync(p));
if (!seedPath) {
  console.error('No seed output found — run `npm run seed` in server/ first');
  process.exit(1);
}
const seed = JSON.parse(fs.readFileSync(seedPath, 'utf8'));

console.log('1. Password policy');
const weak = await api('POST', '/auth/register', {
  body: { username: 'weakuser', password: 'short', department: 'ventas', securityQuestion: 'q', securityAnswer: 'a' },
});
check('weak password rejected with 422', weak.status === 422, `got ${weak.status}`);

console.log('2. Registration + TOTP enrollment');
const username = `demo_${Date.now().toString(36)}`;
const reg = await api('POST', '/auth/register', {
  body: {
    username,
    password: 'Sup3r#Secreta!',
    department: 'ventas',
    securityQuestion: 'Primera mascota',
    securityAnswer: 'Firulais',
  },
});
check('registration returns enrollToken', reg.status === 201 && Boolean(reg.data?.enrollToken));
const enrollToken = reg.data.enrollToken;

const enroll = await api('POST', '/auth/mfa/totp/enroll', { token: enrollToken });
check('TOTP enroll returns secret + QR', enroll.status === 200 && Boolean(enroll.data?.secret) && Boolean(enroll.data?.qrDataUrl));

const wrongVerify = await api('POST', '/auth/mfa/totp/verify', { token: enrollToken, body: { code: '000000' } });
check('wrong TOTP code rejected at enrollment', wrongVerify.status === 401);

const okVerify = await api('POST', '/auth/mfa/totp/verify', {
  token: enrollToken,
  body: { code: await freshTotp(enroll.data.secret) },
});
check('correct TOTP code completes enrollment', okVerify.status === 200);

console.log('3. Two-step login');
const step1 = await api('POST', '/auth/login', { body: { username, password: 'Sup3r#Secreta!' } });
check('password alone returns mfaTicket (not access)', step1.status === 200 && Boolean(step1.data?.mfaTicket) && !step1.data?.accessToken);

const ticketAsAccess = await api('GET', '/notes', { token: step1.data.mfaTicket });
check('mfaTicket cannot be used as access token', ticketAsAccess.status === 401);

const badCode = await api('POST', '/auth/login/totp', { body: { ticket: step1.data.mfaTicket, code: '000000' } });
check('wrong TOTP code rejected at login', badCode.status === 401);

const tokens = await loginWithTotp(username, 'Sup3r#Secreta!', enroll.data.secret);
check('full login returns access + refresh tokens', Boolean(tokens.accessToken) && Boolean(tokens.refreshToken));

const me = await api('GET', '/auth/me', { token: tokens.accessToken });
check('access token works on protected route', me.status === 200 && me.data?.user?.username === username);

console.log('4. Recovery via security question');
const q = await api('POST', '/auth/recover/question', { body: { username } });
check('recover returns the security question', q.status === 200 && q.data?.question === 'Primera mascota');
const badAnswer = await api('POST', '/auth/recover/verify', { body: { username, answer: 'no idea' } });
check('wrong security answer rejected', badAnswer.status === 401);
const goodAnswer = await api('POST', '/auth/recover/verify', { body: { username, answer: '  FIRULAIS ' } });
check('normalized security answer accepted', goodAnswer.status === 200 && Boolean(goodAnswer.data?.resetToken));
const reset = await api('POST', '/auth/recover/reset', {
  body: { resetToken: goodAnswer.data.resetToken, newPassword: 'Nuev4#Clave!Segura' },
});
check('password reset works and revokes sessions', reset.status === 200 && reset.data?.sessionsRevoked >= 1);
const oldTokenAfterReset = await api('GET', '/notes', { token: tokens.accessToken });
check('old access token dead after reset (sessions revoked)', oldTokenAfterReset.status === 401);

console.log('5. ABAC — private notes');
const alice = await loginWithTotp('alice', seed.alice.password, seed.alice.totpSecret);
const bob = await loginWithTotp('bob', seed.bob.password, seed.bob.totpSecret);
const carol = await loginWithTotp('carol', seed.carol.password, seed.carol.totpSecret);
const admin = await loginWithTotp('admin', seed.admin.password, seed.admin.totpSecret);

const privateNote = await api('POST', '/notes', {
  token: alice.accessToken,
  body: { title: 'Secreto de Alice', content: 'nadie mas debe ver esto', visibility: 'private' },
});
check('alice creates private note', privateNote.status === 201);
const bobReadsPrivate = await api('GET', `/notes/${privateNote.data.note.id}`, { token: bob.accessToken });
check('bob (same dept) CANNOT read alice private note', bobReadsPrivate.status === 403);

console.log('6. ABAC — department notes');
const bobNotes = await api('GET', '/notes', { token: bob.accessToken });
const aliceDeptNote = bobNotes.data.notes.find((n) => n.title === 'Objetivos Q3 - Ventas');
check('bob sees alice department note in his list', Boolean(aliceDeptNote));
const carolNotes = await api('GET', '/notes', { token: carol.accessToken });
check('carol (ingenieria) does NOT see ventas notes', !carolNotes.data.notes.some((n) => n.owner_department === 'ventas'));
const carolReadsDept = await api('GET', `/notes/${aliceDeptNote.id}`, { token: carol.accessToken });
check('carol CANNOT read a ventas department note', carolReadsDept.status === 403);

console.log('7. RBAC — admin');
const adminNotes = await api('GET', '/notes', { token: admin.accessToken });
check('admin sees ALL notes (incl. private)', adminNotes.data.notes.length >= 6);
const bobHitsAdmin = await api('GET', '/admin/users', { token: bob.accessToken });
check('regular user forbidden from /admin/*', bobHitsAdmin.status === 403);

console.log('8. Revocation — the star of the demo');
const sessions = await api('GET', '/admin/sessions', { token: admin.accessToken });
const bobSession = sessions.data.sessions.find((s) => s.username === 'bob' && s.active === 1);
check('admin lists active sessions incl. bob', Boolean(bobSession));

const bobBefore = await api('GET', '/notes', { token: bob.accessToken });
check('bob has access BEFORE revocation', bobBefore.status === 200);

const revoke = await api('POST', `/admin/sessions/${bobSession.id}/revoke`, { token: admin.accessToken });
check('admin revokes bob session', revoke.status === 200);

const bobAfter = await api('GET', '/notes', { token: bob.accessToken });
check('bob loses access IMMEDIATELY (401) despite valid JWT', bobAfter.status === 401);

const bobRefresh = await api('POST', '/auth/refresh', { body: { refreshToken: bob.refreshToken } });
check('bob refresh token also dead', bobRefresh.status === 401);

console.log('9. Refresh token rotation');
const carolRefresh1 = carol.refreshToken;
const rotated = await api('POST', '/auth/refresh', { body: { refreshToken: carolRefresh1 } });
check('refresh rotates and returns new pair', rotated.status === 200 && Boolean(rotated.data?.refreshToken));
const replay = await api('POST', '/auth/refresh', { body: { refreshToken: carolRefresh1 } });
check('replaying old refresh token fails', replay.status === 401);

console.log(`\n${passed} passed, ${failed} failed\n`);
process.exit(failed > 0 ? 1 : 0);
