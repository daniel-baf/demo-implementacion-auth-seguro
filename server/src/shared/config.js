// Face descriptors from face-api have norm ~1, and two different people rarely
// land further apart than ~1.2 — so anything above that accepts every face.
// 0.6 is face-api's own FaceMatcher default, inherited from dlib's ResNet
// (99.38% on LFW), which makes it the one value here backed by a measurement.
export const FACE_THRESHOLD_DEFAULT = 0.6;
export const FACE_THRESHOLD_MIN = 0.2;
export const FACE_THRESHOLD_MAX = 1.2;

/**
 * Reads FACE_MATCH_THRESHOLD, refusing to boot on a value that would break
 * authentication. A typo of 4.0 once shipped and made the deny check
 * unreachable; the fix is not a better number, it is making the bad number
 * impossible to start with.
 */
export function parseFaceThreshold(raw) {
  if (raw === undefined || raw === null || raw === '') return FACE_THRESHOLD_DEFAULT;

  const value = Number(raw);
  if (!Number.isFinite(value) || value < FACE_THRESHOLD_MIN || value > FACE_THRESHOLD_MAX) {
    throw new Error(
      `FACE_MATCH_THRESHOLD must be a number between ${FACE_THRESHOLD_MIN} and ` +
        `${FACE_THRESHOLD_MAX}, got "${raw}". Above ${FACE_THRESHOLD_MAX} every face matches; ` +
        `below ${FACE_THRESHOLD_MIN} nobody can log in.`
    );
  }
  return value;
}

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
  faceMatchThreshold: parseFaceThreshold(process.env.FACE_MATCH_THRESHOLD),
};
