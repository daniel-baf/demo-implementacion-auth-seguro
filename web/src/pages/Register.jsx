import { useState } from 'react';
import { Link as RouterLink, useNavigate } from 'react-router-dom';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Link,
  MenuItem,
  TextField,
  Typography,
} from '@mui/material';
import { apiFetch } from '../api.js';
import { pastel } from '../theme.js';

const POLICY = [
  { test: (p) => p.length >= 10, label: 'Mínimo 10 caracteres' },
  { test: (p) => /[A-Za-z]/.test(p), label: 'Al menos 1 letra' },
  { test: (p) => /[0-9]/.test(p), label: 'Al menos 1 número' },
  { test: (p) => /[^A-Za-z0-9]/.test(p), label: 'Al menos 1 carácter especial' },
];

export default function Register() {
  const navigate = useNavigate();
  const [form, setForm] = useState({
    username: '',
    password: '',
    department: 'ventas',
    securityQuestion: '',
    securityAnswer: '',
  });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value });
  const policyOk = POLICY.every((r) => r.test(form.password));

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setBusy(true);
    const { status, data } = await apiFetch('/auth/register', {
      method: 'POST',
      body: form,
      auth: false,
    });
    setBusy(false);

    if (status !== 201) {
      setError(
        data?.policyErrors
          ? `Política de contraseña: ${data.policyErrors.join(', ')}`
          : data?.error || 'Error al registrar'
      );
      return;
    }
    navigate('/enrolar', { state: { enrollToken: data.enrollToken, username: data.username } });
  }

  return (
    <Box sx={{ minHeight: '100vh', display: 'grid', placeItems: 'center', p: 2 }}>
      <Card sx={{ maxWidth: 520, width: '100%', backgroundColor: pastel.lime }}>
        <CardContent sx={{ p: 4 }}>
          <Typography variant="h3" gutterBottom>
            Crear cuenta
          </Typography>
          <Typography variant="body1" sx={{ mb: 3, fontWeight: 500 }}>
            Paso 1 — algo que SABES: tu contraseña
          </Typography>

          {error && (
            <Alert severity="error" sx={{ mb: 2 }}>
              {error}
            </Alert>
          )}

          <Box component="form" onSubmit={handleSubmit} sx={{ display: 'grid', gap: 2 }}>
            <TextField label="Usuario" value={form.username} onChange={set('username')} required autoFocus />
            <TextField
              label="Contraseña"
              type="password"
              value={form.password}
              onChange={set('password')}
              required
            />
            <Box sx={{ display: 'grid', gap: 0.5, pl: 1 }}>
              {POLICY.map((rule) => (
                <Typography
                  key={rule.label}
                  variant="body2"
                  fontWeight={700}
                  sx={{ color: rule.test(form.password) ? '#1B7A2D' : '#8A8A8A' }}
                >
                  {rule.test(form.password) ? '✔' : '✖'} {rule.label}
                </Typography>
              ))}
            </Box>
            <TextField select label="Departamento" value={form.department} onChange={set('department')}>
              <MenuItem value="ventas">ventas</MenuItem>
              <MenuItem value="ingenieria">ingeniería</MenuItem>
              <MenuItem value="marketing">marketing</MenuItem>
            </TextField>
            <TextField
              label="Pregunta de seguridad"
              placeholder="Ej: nombre de tu primera mascota"
              value={form.securityQuestion}
              onChange={set('securityQuestion')}
              required
            />
            <TextField
              label="Respuesta de seguridad"
              value={form.securityAnswer}
              onChange={set('securityAnswer')}
              required
            />
            <Button
              type="submit"
              variant="contained"
              color="secondary"
              size="large"
              disabled={busy || !policyOk}
            >
              Registrarme
            </Button>
          </Box>

          <Box sx={{ mt: 3 }}>
            <Link component={RouterLink} to="/login" fontWeight={700} color="inherit">
              Ya tengo cuenta
            </Link>
          </Box>
        </CardContent>
      </Card>
    </Box>
  );
}
