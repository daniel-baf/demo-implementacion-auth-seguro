import { useState } from 'react';
import { Link as RouterLink, useNavigate } from 'react-router-dom';
import { Alert, Box, Button, Card, CardContent, Link, TextField, Typography } from '@mui/material';
import { apiFetch } from '../api.js';
import { pastel } from '../theme.js';

const POLICY = [
  { test: (p) => p.length >= 10, label: 'Mínimo 10 caracteres' },
  { test: (p) => /[A-Za-z]/.test(p), label: 'Al menos 1 letra' },
  { test: (p) => /[0-9]/.test(p), label: 'Al menos 1 número' },
  { test: (p) => /[^A-Za-z0-9]/.test(p), label: 'Al menos 1 carácter especial' },
];

// NOTE for the class: security questions are a documented anti-pattern
// (NIST SP 800-63B). This page exists to demonstrate WHY account recovery
// is the classic MFA-bypass attack vector.
export default function Recover() {
  const navigate = useNavigate();
  const [step, setStep] = useState(1);
  const [username, setUsername] = useState('');
  const [question, setQuestion] = useState('');
  const [answer, setAnswer] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const policyOk = POLICY.every((r) => r.test(newPassword));

  async function getQuestion(e) {
    e.preventDefault();
    setError('');
    setBusy(true);
    const { status, data } = await apiFetch('/auth/recover/question', {
      method: 'POST',
      body: { username },
      auth: false,
    });
    setBusy(false);
    if (status !== 200) {
      setError(data?.error || 'Usuario no encontrado');
      return;
    }
    setQuestion(data.question);
    setStep(2);
  }

  async function verifyAnswer(e) {
    e.preventDefault();
    setError('');
    setBusy(true);
    const { status, data } = await apiFetch('/auth/recover/verify', {
      method: 'POST',
      body: { username, answer },
      auth: false,
    });
    setBusy(false);
    if (status !== 200) {
      setError(data?.error || 'Respuesta incorrecta');
      return;
    }
    setResetToken(data.resetToken);
    setStep(3);
  }

  async function resetPassword(e) {
    e.preventDefault();
    setError('');
    setBusy(true);
    const { status, data } = await apiFetch('/auth/recover/reset', {
      method: 'POST',
      body: { resetToken, newPassword },
      auth: false,
    });
    setBusy(false);
    if (status !== 200) {
      setError(
        data?.policyErrors
          ? `Política de contraseña: ${data.policyErrors.join(', ')}`
          : data?.error || 'Error al restablecer'
      );
      return;
    }
    setStep(4);
  }

  return (
    <Box sx={{ minHeight: '100vh', display: 'grid', placeItems: 'center', p: 2 }}>
      <Card sx={{ maxWidth: 480, width: '100%', backgroundColor: pastel.blue }}>
        <CardContent sx={{ p: 4 }}>
          <Typography variant="h3" gutterBottom>
            Recuperar cuenta
          </Typography>

          {error && (
            <Alert severity="error" sx={{ mb: 2 }}>
              {error}
            </Alert>
          )}

          {step === 1 && (
            <Box component="form" onSubmit={getQuestion} sx={{ display: 'grid', gap: 2 }}>
              <Typography fontWeight={500}>Introduce tu usuario:</Typography>
              <TextField label="Usuario" value={username} onChange={(e) => setUsername(e.target.value)} required autoFocus />
              <Button type="submit" variant="contained" color="warning" size="large" disabled={busy}>
                Continuar
              </Button>
            </Box>
          )}

          {step === 2 && (
            <Box component="form" onSubmit={verifyAnswer} sx={{ display: 'grid', gap: 2 }}>
              <Alert severity="info">
                Pregunta de seguridad: <strong>{question}</strong>
              </Alert>
              <TextField label="Tu respuesta" value={answer} onChange={(e) => setAnswer(e.target.value)} required autoFocus />
              <Button type="submit" variant="contained" color="warning" size="large" disabled={busy}>
                Verificar
              </Button>
            </Box>
          )}

          {step === 3 && (
            <Box component="form" onSubmit={resetPassword} sx={{ display: 'grid', gap: 2 }}>
              <Typography fontWeight={500}>Elige una nueva contraseña:</Typography>
              <TextField
                label="Nueva contraseña"
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                required
                autoFocus
              />
              <Box sx={{ display: 'grid', gap: 0.5, pl: 1 }}>
                {POLICY.map((rule) => (
                  <Typography
                    key={rule.label}
                    variant="body2"
                    fontWeight={700}
                    sx={{ color: rule.test(newPassword) ? '#1B7A2D' : '#8A8A8A' }}
                  >
                    {rule.test(newPassword) ? '✔' : '✖'} {rule.label}
                  </Typography>
                ))}
              </Box>
              <Button type="submit" variant="contained" color="warning" size="large" disabled={busy || !policyOk}>
                Restablecer
              </Button>
            </Box>
          )}

          {step === 4 && (
            <Box sx={{ display: 'grid', gap: 2 }}>
              <Alert severity="success">
                Contraseña restablecida. Todas tus sesiones anteriores fueron revocadas por
                seguridad.
              </Alert>
              <Button variant="contained" color="success" size="large" onClick={() => navigate('/login')}>
                Ir a iniciar sesión
              </Button>
            </Box>
          )}

          <Box sx={{ mt: 3 }}>
            <Link component={RouterLink} to="/login" fontWeight={700} color="inherit">
              Volver al login
            </Link>
          </Box>
        </CardContent>
      </Card>
    </Box>
  );
}
