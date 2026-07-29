import { generateSecret } from 'otplib';
import fs from 'node:fs';
import { db } from './db.js';
import { hashSecret, normalizeSecurityAnswer } from './services/passwords.js';

// Demo personas for the classroom narrative:
//   admin             -> can see everything + manage sessions (RBAC)
//   alice / bob       -> both in "ventas" (department notes visible to each other)
//   carol             -> "ingenieria" (isolated from ventas notes)
const USERS = [
  {
    username: 'admin',
    password: 'Admin#Segura2026!',
    role: 'admin',
    department: 'it',
    securityQuestion: 'Nombre de tu primera mascota',
    securityAnswer: 'odin',
  },
  {
    username: 'alice',
    password: 'Alice#Ventas2026!',
    role: 'user',
    department: 'ventas',
    securityQuestion: 'Ciudad donde naciste',
    securityAnswer: 'bogota',
  },
  {
    username: 'bob',
    password: 'Bob#Ventas2026!',
    role: 'user',
    department: 'ventas',
    securityQuestion: 'Comida favorita',
    securityAnswer: 'ramen',
  },
  {
    username: 'carol',
    password: 'Carol#Ingenieria2026!',
    role: 'user',
    department: 'ingenieria',
    securityQuestion: 'Nombre de tu abuela',
    securityAnswer: 'rosa',
  },
];

const NOTES = [
  { owner: 'alice', title: 'Pendientes personales', content: 'Llamar al banco, renovar pasaporte.', visibility: 'private' },
  { owner: 'alice', title: 'Objetivos Q3 - Ventas', content: 'Cerrar 15 clientes enterprise antes de septiembre.', visibility: 'department' },
  { owner: 'bob', title: 'Pipeline clientes', content: 'Acme Corp en negociacion, Globex pidio demo.', visibility: 'department' },
  { owner: 'bob', title: 'Notas del gimnasio', content: 'Rutina nueva: lunes pecho, miercoles espalda.', visibility: 'private' },
  { owner: 'carol', title: 'Runbook despliegues', content: '1) tag release 2) migraciones 3) rolling restart.', visibility: 'department' },
  { owner: 'carol', title: 'Ideas refactor', content: 'Extraer el middleware de auth a un modulo aparte.', visibility: 'private' },
];

console.log('Seeding demo data (wiping existing rows)...');

db.exec(`
  DELETE FROM challenges;
  DELETE FROM sessions;
  DELETE FROM notes;
  DELETE FROM webauthn_credentials;
  DELETE FROM users;
  DELETE FROM sqlite_sequence WHERE name IN ('users','notes','webauthn_credentials');
`);

const seedOutput = {};
const insertUser = db.prepare(
  `INSERT INTO users (username, password_hash, role, department,
                      security_question, security_answer_hash,
                      mfa_type, totp_secret, mfa_enrolled_at)
   VALUES (?, ?, ?, ?, ?, ?, 'totp', ?, unixepoch())`
);

for (const u of USERS) {
  const totpSecret = generateSecret();
  insertUser.run(
    u.username,
    hashSecret(u.password),
    u.role,
    u.department,
    u.securityQuestion,
    hashSecret(normalizeSecurityAnswer(u.securityAnswer)),
    totpSecret
  );
  // NOTE: secrets are exported ONLY so the smoke test / demo can generate
  // TOTP codes without a physical phone. Never do this in production.
  seedOutput[u.username] = {
    password: u.password,
    department: u.department,
    role: u.role,
    totpSecret,
    securityQuestion: u.securityQuestion,
    securityAnswer: u.securityAnswer,
  };
}

const insertNote = db.prepare(
  `INSERT INTO notes (owner_id, title, content, visibility)
   SELECT id, ?, ?, ? FROM users WHERE username = ?`
);
for (const n of NOTES) {
  insertNote.run(n.title, n.content, n.visibility, n.owner);
}

const outPath = new URL('../data/.seed-output.json', import.meta.url).pathname;
fs.writeFileSync(outPath, JSON.stringify(seedOutput, null, 2));

console.log('Seeded users: admin (it), alice/bob (ventas), carol (ingenieria)');
console.log('Seeded notes:', NOTES.length);
console.log('Credentials + TOTP secrets written to server/data/.seed-output.json');
