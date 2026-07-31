export const config = {
  port: Number(process.env.PORT || 3000),
  host: process.env.HOST || '0.0.0.0',
  jwtSecret: process.env.JWT_SECRET || 'dev-only-secret-change-me-in-prod',
  accessTokenTtl: process.env.ACCESS_TOKEN_TTL || '5m',
  refreshTokenTtlSec: Number(process.env.REFRESH_TOKEN_TTL_SEC || 7 * 24 * 3600),
  mfaTicketTtl: '2m',
  enrollTokenTtl: '10m',
  resetTokenTtl: '5m',
  rpName: process.env.RP_NAME || 'Voto Seguro Demo',
  rpID: process.env.RP_ID || 'localhost',
  origin: (process.env.ORIGIN || 'http://localhost:5173').split(',').map((o) => o.trim()),
  // Relative to this file: server/src/shared/ -> server/data/app.db
  dbPath: process.env.DB_PATH || new URL('../../data/app.db', import.meta.url).pathname,
  encryptionKey: process.env.ENCRYPTION_KEY || 'dev-only-32-byte-key-change!!',
  voteSecret: process.env.VOTE_SECRET || 'dev-only-vote-hmac-secret',
};
