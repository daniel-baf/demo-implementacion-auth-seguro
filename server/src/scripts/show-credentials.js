import fs from 'node:fs';

const outPath = new URL('../../data/.seed-output.json', import.meta.url).pathname;

if (!fs.existsSync(outPath)) {
  console.error('No seed output found — the database has not been seeded yet.');
  console.error('Start the stack with `docker compose up` (it seeds automatically on first boot).');
  process.exit(1);
}

const creds = JSON.parse(fs.readFileSync(outPath, 'utf8'));

console.log('\n=== DEMO CREDENTIALS (fictional, single-day demo — nothing real here) ===\n');

for (const [username, c] of Object.entries(creds)) {
  console.log(`  ${username} (${c.role} · ${c.department})`);
  console.log(`    password:         ${c.password}`);
  console.log(`    TOTP secret:      ${c.totpSecret}`);
  console.log(`    security answer:  ${c.securityAnswer}   ("${c.securityQuestion}")`);
  console.log('');
}

console.log('Add the TOTP secret to your authenticator app (manual key entry),');
console.log('or generate a code from the shell:');
console.log('  npm run code -- <username>   (inside server/)\n');
