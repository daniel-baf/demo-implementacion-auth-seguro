import fs from 'node:fs';
import path from 'node:path';
import { query } from '../shared/db.js';
import { hashSecret, normalizeSecurityAnswer } from '../shared/services/passwords.js';
import { encryptField } from '../shared/services/encryption.js';
import { generateBlindSalt } from '../elections/services/voting.js';

const USERS = [
  {
    username: 'admin',
    password: 'Admin#Segura2026!',
    role: 'admin',
    department: 'it',
    securityQuestion: 'Nombre de tu primera mascota',
    securityAnswer: 'odin',
    phone: '502-5555-0001',
    email: 'admin@votoseguro.gt',
    dpi: '1234567890101',
    isCandidate: false,
    totpSecret: 'FBTJFQXXSQQKN3TLSDXRUUW47ONRLX2T',
  },
  {
    username: 'alice',
    password: 'Alice#Ventas2026!',
    role: 'user',
    department: 'ventas',
    securityQuestion: 'Ciudad donde naciste',
    securityAnswer: 'bogota',
    phone: '502-5555-0002',
    email: 'alice@votoseguro.gt',
    dpi: '2345678901202',
    isCandidate: true,
    totpSecret: 'QSNBWH4OND6JWJQ6WGXIECO7VPZKH6LX',
  },
  {
    username: 'bob',
    password: 'Bob#Ventas2026!',
    role: 'user',
    department: 'ventas',
    securityQuestion: 'Comida favorita',
    securityAnswer: 'ramen',
    phone: '502-5555-0003',
    email: 'bob@votoseguro.gt',
    dpi: '3456789012303',
    isCandidate: true,
    totpSecret: 'FHTBFCL4GHITSPICDS7DAM6UZTLO5RTI',
  },
  {
    username: 'carol',
    password: 'Carol#Ingenieria2026!',
    role: 'user',
    department: 'ingenieria',
    securityQuestion: 'Nombre de tu abuela',
    securityAnswer: 'rosa',
    phone: '502-5555-0004',
    email: 'carol@votoseguro.gt',
    dpi: '4567890123404',
    isCandidate: true,
    totpSecret: 'AVUL7A5ASSLE23X3S3SDMNVWDNKMYKPK',
  },
];

const ELECTIONS = [
  { department: 'ventas', title: 'Representante de Ventas 2026', description: 'Elige al representante del departamento para el consejo.' },
  { department: 'ingenieria', title: 'Lider Tecnico 2026', description: 'Votacion para lider tecnico del equipo.' },
];

export async function seed() {
  console.log('Seeding demo data (wiping existing rows)...');

  // TRUNCATE ... RESTART IDENTITY resets the SERIAL sequences in one step —
  // the Postgres equivalent of the old DELETE FROM sqlite_sequence cleanup.
  // CASCADE also clears face_credentials, which references users but was
  // never listed in the original DELETE (it relied on ON DELETE CASCADE).
  await query(`
    TRUNCATE TABLE challenges, votes, election_blind_salts, elections, sessions,
      totp_credentials, webauthn_credentials, face_credentials, users
      RESTART IDENTITY CASCADE;
  `);

  const seedOutput = {};

  for (const u of USERS) {
    const { rows } = await query(
      `INSERT INTO users (username, password_hash, role, department,
                          security_question, security_answer_hash,
                          phone_encrypted, email_encrypted, dpi_encrypted,
                          is_candidate, mfa_enrolled_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, EXTRACT(EPOCH FROM now())::int)
       RETURNING id`,
      [
        u.username,
        hashSecret(u.password),
        u.role,
        u.department,
        u.securityQuestion,
        hashSecret(normalizeSecurityAnswer(u.securityAnswer)),
        encryptField(u.phone),
        encryptField(u.email),
        encryptField(u.dpi),
        u.isCandidate ? 1 : 0,
      ]
    );
    const userId = rows[0].id;

    await query(`INSERT INTO totp_credentials (user_id, secret, label) VALUES ($1, $2, $3)`, [
      userId,
      u.totpSecret,
      'Authenticator App',
    ]);

    seedOutput[u.username] = {
      password: u.password,
      department: u.department,
      role: u.role,
      isCandidate: u.isCandidate,
      totpSecret: u.totpSecret,
      securityQuestion: u.securityQuestion,
      securityAnswer: u.securityAnswer,
    };
  }

  for (const e of ELECTIONS) {
    const salt = generateBlindSalt();
    const { rows } = await query(
      `INSERT INTO elections (department, title, description) VALUES ($1, $2, $3) RETURNING id`,
      [e.department, e.title, e.description]
    );
    await query(`INSERT INTO election_blind_salts (election_id, salt) VALUES ($1, $2)`, [
      rows[0].id,
      salt,
    ]);
  }

  const outPath = new URL('../../data/.seed-output.json', import.meta.url).pathname;
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, JSON.stringify(seedOutput, null, 2));
  console.log(`Seed complete. Credentials written to ${outPath}`);
}

// Run directly via `npm run seed`
if (process.argv[1] && process.argv[1].endsWith('seed.js')) {
  seed().catch((err) => { console.error(err); process.exit(1); });
}
