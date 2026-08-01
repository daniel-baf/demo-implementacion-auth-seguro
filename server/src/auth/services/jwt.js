import { config } from '../../shared/config.js';
import { toAccessTokenClaims } from '../models/user.js';
import { createSession } from './sessions.js';

/** Opens a session and returns the access/refresh pair for it. */
export async function issueTokens(app, user, userAgent) {
  const { sid, refreshToken } = await createSession(user.id, userAgent);
  const accessToken = app.jwt.sign(toAccessTokenClaims(user, sid), {
    expiresIn: config.accessTokenTtl,
  });
  return { accessToken, refreshToken };
}

/**
 * Short-lived single-purpose tokens (mfa ticket, enroll, reset).
 * Returns null unless the token is valid AND carries the expected purpose,
 * so an enroll token can never be replayed as a reset token.
 */
export function verifyPurposeToken(app, token, purpose) {
  try {
    const payload = app.jwt.verify(token);
    return payload.purpose === purpose ? payload : null;
  } catch {
    return null;
  }
}

export function signPurposeToken(app, userId, purpose, expiresIn) {
  return app.jwt.sign({ sub: userId, purpose }, { expiresIn });
}
