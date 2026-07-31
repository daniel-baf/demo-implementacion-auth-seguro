export const PASSWORD_POLICY = [
  { test: (p) => p.length >= 10, label: 'Minimo 10 caracteres' },
  { test: (p) => /[A-Za-z]/.test(p), label: 'Al menos 1 letra' },
  { test: (p) => /[0-9]/.test(p), label: 'Al menos 1 numero' },
  { test: (p) => /[^A-Za-z0-9]/.test(p), label: 'Al menos 1 caracter especial' },
];

export function isPolicyValid(password) {
  return PASSWORD_POLICY.every((r) => r.test(password));
}
