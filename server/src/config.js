export const config = {
  port: Number(process.env.PORT || 3000),
  host: process.env.HOST || '0.0.0.0',
  jwtSecret: process.env.JWT_SECRET || 'dev-only-secret-change-me-in-prod',
  accessTokenTtl: process.env.ACCESS_TOKEN_TTL || '5m',
  refreshTokenTtlSec: Number(process.env.REFRESH_TOKEN_TTL_SEC || 7 * 24 * 3600),
  mfaTicketTtl: '2m',
  enrollTokenTtl: '10m',
  resetTokenTtl: '5m',
  // WebAuthn — RP_ID must be the frontend domain in production
  rpName: process.env.RP_NAME || 'Notas Seguras Demo',
  rpID: process.env.RP_ID || 'localhost',
  origin: (process.env.ORIGIN || 'http://localhost:5173').split(',').map((o) => o.trim()),
  dbPath: process.env.DB_PATH || new URL('../data/app.db', import.meta.url).pathname,
};
