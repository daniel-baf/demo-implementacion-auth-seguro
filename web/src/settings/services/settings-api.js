import { apiFetch } from '../../shared/api/client.js';

export const getProfile = () => apiFetch('/settings/profile');

export const updateProfile = (form) => apiFetch('/settings/profile', { method: 'PUT', body: form });
