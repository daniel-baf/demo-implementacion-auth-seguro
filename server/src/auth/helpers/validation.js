export const USERNAME_RE = /^[a-zA-Z0-9_.-]{3,32}$/;

export function isValidUsername(username) {
  return USERNAME_RE.test(username || '');
}

export function normalizeDepartment(department) {
  return String(department || 'general').trim().toLowerCase();
}
