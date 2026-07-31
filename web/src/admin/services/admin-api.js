import { apiFetch } from '../../shared/api/client.js';

export const listUsers = () => apiFetch('/admin/users');
export const revokeAllUserSessions = (userId) =>
  apiFetch(`/admin/users/${userId}/revoke-all`, { method: 'POST' });
export const toggleCandidate = (userId) =>
  apiFetch(`/admin/users/${userId}/toggle-candidate`, { method: 'POST' });

export const listSessions = () => apiFetch('/admin/sessions');
export const revokeSession = (sessionId) =>
  apiFetch(`/admin/sessions/${sessionId}/revoke`, { method: 'POST' });

export const listElections = () => apiFetch('/admin/elections');
export const createElection = (form) =>
  apiFetch('/admin/elections', { method: 'POST', body: form });
export const closeElection = (id) =>
  apiFetch(`/admin/elections/${id}/close`, { method: 'POST' });

export const listTables = () => apiFetch('/admin/db/tables');
export const readTable = (name) => apiFetch(`/admin/db/tables/${name}`);
