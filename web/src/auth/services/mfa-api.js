import { apiFetch, purposeTokenFetch } from '../../shared/api/client.js';

/**
 * Two MFA surfaces, mirroring the backend:
 *   enroll* -> /auth/enroll/*, carries the enroll token (no session yet)
 *   manage* -> /auth/mfa/*,    carries the access token
 */

export const enrollTotpStart = (enrollToken) =>
  purposeTokenFetch('/auth/enroll/totp/start', enrollToken);

export const enrollTotpVerify = (enrollToken, { code, secret }) =>
  purposeTokenFetch('/auth/enroll/totp/verify', enrollToken, { code, secret });

export const enrollWebAuthnOptions = (enrollToken) =>
  purposeTokenFetch('/auth/enroll/webauthn/options', enrollToken);

export const enrollWebAuthnVerify = (enrollToken, response) =>
  purposeTokenFetch('/auth/enroll/webauthn/verify', enrollToken, { response });

export const enrollFace = (enrollToken, descriptor) =>
  purposeTokenFetch('/auth/enroll/face', enrollToken, { descriptor });

export const listMethods = () => apiFetch('/auth/mfa');

export const manageTotpStart = () => apiFetch('/auth/mfa/totp/start', { method: 'POST' });

export const manageTotpVerify = ({ code, secret, label }) =>
  apiFetch('/auth/mfa/totp/verify', { method: 'POST', body: { code, secret, label } });

export const manageWebAuthnOptions = () =>
  apiFetch('/auth/mfa/webauthn/options', { method: 'POST' });

export const manageWebAuthnVerify = (response, label) =>
  apiFetch('/auth/mfa/webauthn/verify', { method: 'POST', body: { response, label } });

export const manageFace = (descriptor, label) =>
  apiFetch('/auth/mfa/face', { method: 'POST', body: { descriptor, label } });

export const deleteMethod = (type, id) => apiFetch(`/auth/mfa/${type}/${id}`, { method: 'DELETE' });
