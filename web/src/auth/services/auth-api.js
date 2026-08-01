import { apiFetch } from '../../shared/api/client.js';
import { saveUser } from '../../shared/api/session.js';

export const register = (form) =>
  apiFetch('/auth/register', { method: 'POST', body: form, auth: false });

export const login = (username, password) =>
  apiFetch('/auth/login', { method: 'POST', body: { username, password }, auth: false });

export const loginWithTotp = (ticket, code) =>
  apiFetch('/auth/login/totp', { method: 'POST', body: { ticket, code }, auth: false });

export const loginWebAuthnOptions = (ticket) =>
  apiFetch('/auth/login/webauthn-options', { method: 'POST', body: { ticket }, auth: false });

export const loginWebAuthnVerify = (ticket, response) =>
  apiFetch('/auth/login/webauthn-verify', { method: 'POST', body: { ticket, response }, auth: false });

export const loginFaceOptions = (ticket) =>
  apiFetch('/auth/login/face-options', { method: 'POST', body: { ticket }, auth: false });

export const loginFaceVerify = (ticket, descriptor, challenge) =>
  apiFetch('/auth/login/face-verify', {
    method: 'POST',
    body: { ticket, descriptor, challenge },
    auth: false,
  });

export const recoverQuestion = (username) =>
  apiFetch('/auth/recover/question', { method: 'POST', body: { username }, auth: false });

export const recoverVerify = (username, answer) =>
  apiFetch('/auth/recover/verify', { method: 'POST', body: { username, answer }, auth: false });

export const recoverReset = (resetToken, newPassword) =>
  apiFetch('/auth/recover/reset', { method: 'POST', body: { resetToken, newPassword }, auth: false });

export async function fetchMe() {
  const { status, data } = await apiFetch('/auth/me');
  if (status !== 200) return null;
  saveUser(data.user);
  return data.user;
}
