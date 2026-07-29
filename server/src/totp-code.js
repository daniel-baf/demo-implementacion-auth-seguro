import { generate } from 'otplib';
import fs from 'node:fs';

// Generates the CURRENT TOTP code for a demo user — login without a phone.
//
//   npm run code -- alice
//   docker compose exec server node src/totp-code.js alice

const username = process.argv[2];
const outPath = new URL('../data/.seed-output.json', import.meta.url).pathname;

if (!fs.existsSync(outPath)) {
  console.error('No seed output found — seed the database first.');
  process.exit(1);
}

const creds = JSON.parse(fs.readFileSync(outPath, 'utf8'));

if (!username || !creds[username]) {
  console.error(`Usage: node src/totp-code.js <${Object.keys(creds).join('|')}>`);
  process.exit(1);
}

const code = await generate({ secret: creds[username].totpSecret });
const secondsLeft = 30 - (Math.floor(Date.now() / 1000) % 30);

console.log(`${username} -> ${code}  (valid for ~${secondsLeft}s)`);
