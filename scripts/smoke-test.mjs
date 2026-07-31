#!/usr/bin/env node
import { createHmac } from 'node:crypto';
import fs from 'node:fs';

const BASE = process.argv[2] || 'http://localhost:3000';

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
  if (step1.status !== 200)
    throw new Error(`login step1 failed for ${username}: ${JSON.stringify(step1.data)}`);
  const code = await freshTotp(totpSecret);
  const step2 = await api('POST', '/auth/login/totp', {
    body: { ticket: step1.data.mfaTicket, code },
  });
  if (step2.status !== 200)
    throw new Error(`login step2 failed for ${username}: ${JSON.stringify(step2.data)}`);
  return step2.data;
}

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
  body: {
    username: 'weakuser',
    password: 'short',
    department: 'ventas',
    securityQuestion: 'q',
    securityAnswer: 'a',
    phone: '502-5555-9999',
    email: 'weak@test.gt',
    dpi: '9999999999999',
  },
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
    phone: '502-5555-8888',
    email: 'demo@test.gt',
    dpi: '1111111111111',
  },
});
check('registration returns enrollToken', reg.status === 201 && Boolean(reg.data?.enrollToken));
const enrollToken = reg.data.enrollToken;

const enroll = await api('POST', '/auth/enroll/totp/start', { token: enrollToken });
check(
  'TOTP enroll returns secret + QR',
  enroll.status === 200 && Boolean(enroll.data?.secret) && Boolean(enroll.data?.qrDataUrl)
);

const wrongVerify = await api('POST', '/auth/enroll/totp/verify', {
  token: enrollToken,
  body: { code: '000000', secret: enroll.data.secret },
});
check('wrong TOTP code rejected at enrollment', wrongVerify.status === 401);

const okVerify = await api('POST', '/auth/enroll/totp/verify', {
  token: enrollToken,
  body: { code: await freshTotp(enroll.data.secret), secret: enroll.data.secret },
});
check('correct TOTP code completes enrollment', okVerify.status === 200);

console.log('3. Two-step login');
const step1 = await api('POST', '/auth/login', { body: { username, password: 'Sup3r#Secreta!' } });
check(
  'password alone returns mfaTicket (not access)',
  step1.status === 200 && Boolean(step1.data?.mfaTicket) && !step1.data?.accessToken
);
check(
  'login returns availableMethods',
  Array.isArray(step1.data?.availableMethods) && step1.data.availableMethods.length > 0
);

const ticketAsAccess = await api('GET', '/elections', { token: step1.data.mfaTicket });
check('mfaTicket cannot be used as access token', ticketAsAccess.status === 401);

const badCode = await api('POST', '/auth/login/totp', {
  body: { ticket: step1.data.mfaTicket, code: '000000' },
});
check('wrong TOTP code rejected at login', badCode.status === 401);

const tokens = await loginWithTotp(username, 'Sup3r#Secreta!', enroll.data.secret);
check(
  'full login returns access + refresh tokens',
  Boolean(tokens.accessToken) && Boolean(tokens.refreshToken)
);

const me = await api('GET', '/auth/me', { token: tokens.accessToken });
check(
  'access token works on protected route',
  me.status === 200 && me.data?.user?.username === username
);

console.log('4. Recovery via security question');
const q = await api('POST', '/auth/recover/question', { body: { username } });
check(
  'recover returns the security question',
  q.status === 200 && q.data?.question === 'Primera mascota'
);
const badAnswer = await api('POST', '/auth/recover/verify', {
  body: { username, answer: 'no idea' },
});
check('wrong security answer rejected', badAnswer.status === 401);
const goodAnswer = await api('POST', '/auth/recover/verify', {
  body: { username, answer: '  FIRULAIS ' },
});
check(
  'normalized security answer accepted',
  goodAnswer.status === 200 && Boolean(goodAnswer.data?.resetToken)
);
const reset = await api('POST', '/auth/recover/reset', {
  body: { resetToken: goodAnswer.data.resetToken, newPassword: 'Nuev4#Clave!Segura' },
});
check(
  'password reset works and revokes sessions',
  reset.status === 200 && reset.data?.sessionsRevoked >= 1
);
const oldTokenAfterReset = await api('GET', '/elections', { token: tokens.accessToken });
check('old access token dead after reset (sessions revoked)', oldTokenAfterReset.status === 401);

console.log('5. Elections — voting');
const alice = await loginWithTotp('alice', seed.alice.password, seed.alice.totpSecret);
const bob = await loginWithTotp('bob', seed.bob.password, seed.bob.totpSecret);
const carol = await loginWithTotp('carol', seed.carol.password, seed.carol.totpSecret);
const admin = await loginWithTotp('admin', seed.admin.password, seed.admin.totpSecret);

const aliceElections = await api('GET', '/elections', { token: alice.accessToken });
check('alice sees elections in her department', aliceElections.status === 200);
const ventasElection = aliceElections.data.elections.find(
  (e) => e.department === 'ventas' && e.status === 'active'
);
check('ventas has an active election', Boolean(ventasElection));

const electionDetail = await api('GET', `/elections/${ventasElection.id}`, {
  token: alice.accessToken,
});
check(
  'election detail has candidates',
  electionDetail.status === 200 && electionDetail.data.candidates.length > 0
);

const aliceVote = await api('POST', `/elections/${ventasElection.id}/vote`, {
  token: alice.accessToken,
  body: { candidateId: electionDetail.data.candidates[0].id },
});
check('alice votes successfully', aliceVote.status === 200 && aliceVote.data.voted === true);

const aliceDoubleVote = await api('POST', `/elections/${ventasElection.id}/vote`, {
  token: alice.accessToken,
  body: { candidateId: electionDetail.data.candidates[0].id },
});
check('alice cannot vote twice (409)', aliceDoubleVote.status === 409);

const bobVote = await api('POST', `/elections/${ventasElection.id}/vote`, {
  token: bob.accessToken,
  body: { candidateId: electionDetail.data.candidates[0].id },
});
check('bob votes successfully', bobVote.status === 200);

const results = await api('GET', `/elections/${ventasElection.id}/results`, {
  token: alice.accessToken,
});
check(
  'results show aggregate tally',
  results.status === 200 &&
    results.data.totalVotes >= 2 &&
    Array.isArray(results.data.results)
);

console.log('6. Cross-department isolation');
const carolElections = await api('GET', '/elections', { token: carol.accessToken });
check(
  'carol (ingenieria) does NOT see ventas elections',
  !carolElections.data.elections.some((e) => e.department === 'ventas')
);

console.log('7. RBAC — admin');
const adminElections = await api('GET', '/admin/elections', { token: admin.accessToken });
check('admin sees all elections', adminElections.status === 200);
const bobHitsAdmin = await api('GET', '/admin/users', { token: bob.accessToken });
check('regular user forbidden from /admin/*', bobHitsAdmin.status === 403);

console.log('8. Candidate toggle');
const toggleResult = await api('POST', `/admin/users/${alice.accessToken ? 0 : 0}`, {
  token: admin.accessToken,
});
const adminUsers = await api('GET', '/admin/users', { token: admin.accessToken });
check('admin lists users with is_candidate field', adminUsers.status === 200);
const aliceUser = adminUsers.data.users.find((u) => u.username === 'alice');
check('alice has is_candidate field', typeof aliceUser?.is_candidate === 'number');

console.log('9. Revocation — the star of the demo');
const sessions = await api('GET', '/admin/sessions', { token: admin.accessToken });
const bobSession = sessions.data.sessions.find((s) => s.username === 'bob' && s.active === 1);
check('admin lists active sessions incl. bob', Boolean(bobSession));

const bobBefore = await api('GET', '/elections', { token: bob.accessToken });
check('bob has access BEFORE revocation', bobBefore.status === 200);

const revoke = await api('POST', `/admin/sessions/${bobSession.id}/revoke`, {
  token: admin.accessToken,
});
check('admin revokes bob session', revoke.status === 200);

const bobAfter = await api('GET', '/elections', { token: bob.accessToken });
check('bob loses access IMMEDIATELY (401) despite valid JWT', bobAfter.status === 401);

const bobRefresh = await api('POST', '/auth/refresh', {
  body: { refreshToken: bob.refreshToken },
});
check('bob refresh token also dead', bobRefresh.status === 401);

console.log('10. Refresh token rotation');
const carolRefresh1 = carol.refreshToken;
const rotated = await api('POST', '/auth/refresh', {
  body: { refreshToken: carolRefresh1 },
});
check(
  'refresh rotates and returns new pair',
  rotated.status === 200 && Boolean(rotated.data?.refreshToken)
);
const replay = await api('POST', '/auth/refresh', { body: { refreshToken: carolRefresh1 } });
check('replaying old refresh token fails', replay.status === 401);

console.log(`\n${passed} passed, ${failed} failed\n`);
process.exit(failed > 0 ? 1 : 0);
