import { useState } from 'react';
import { Link as RouterLink, useNavigate } from 'react-router-dom';
import { Alert, Box, Button, Card, CardContent, Link, TextField, Typography } from '@mui/material';
import { recoverQuestion, recoverVerify, recoverReset } from '../services/auth-api.js';
import { pastel } from '../../shared/theme.js';
import { isPolicyValid } from '../../shared/helpers/password-policy.js';
import PasswordPolicy from '../components/PasswordPolicy.jsx';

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

  const policyOk = isPolicyValid(newPassword);

  async function getQuestion(e) {
    e.preventDefault();
    setError(''); setBusy(true);
    const { status, data } = await recoverQuestion(username);
    setBusy(false);
    if (status !== 200) { setError(data?.error || 'Usuario no encontrado'); return; }
    setQuestion(data.question); setStep(2);
  }

  async function verifyAnswer(e) {
    e.preventDefault();
    setError(''); setBusy(true);
    const { status, data } = await recoverVerify(username, answer);
    setBusy(false);
    if (status !== 200) { setError(data?.error || 'Respuesta incorrecta'); return; }
    setResetToken(data.resetToken); setStep(3);
  }

  async function resetPassword(e) {
    e.preventDefault();
    setError(''); setBusy(true);
    const { status, data } = await recoverReset(resetToken, newPassword);
    setBusy(false);
    if (status !== 200) {
      setError(data?.policyErrors ? `Politica: ${data.policyErrors.join(', ')}` : data?.error || 'Error');
      return;
    }
    setStep(4);
  }

  return (
    <Box sx={{ minHeight: '100vh', display: 'grid', placeItems: 'center', p: { xs: 1.5, sm: 2 } }}>
      <Card sx={{ maxWidth: 480, width: '100%', backgroundColor: pastel.blue }}>
        <CardContent sx={{ p: { xs: 2.5, sm: 4 } }}>
          <Typography variant="h3" sx={{ fontSize: { xs: '1.8rem', sm: '2.2rem' } }} gutterBottom>Recuperar cuenta</Typography>
          {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}

          {step === 1 && (
            <Box component="form" onSubmit={getQuestion} sx={{ display: 'grid', gap: 2 }}>
              <Typography fontWeight={500}>Introduce tu usuario:</Typography>
              <TextField label="Usuario" value={username} onChange={(e) => setUsername(e.target.value)} required autoFocus />
              <Button type="submit" variant="contained" color="warning" size="large" disabled={busy}>Continuar</Button>
            </Box>
          )}

          {step === 2 && (
            <Box component="form" onSubmit={verifyAnswer} sx={{ display: 'grid', gap: 2 }}>
              <Alert severity="info">Pregunta de seguridad: <strong>{question}</strong></Alert>
              <TextField label="Tu respuesta" value={answer} onChange={(e) => setAnswer(e.target.value)} required autoFocus />
              <Button type="submit" variant="contained" color="warning" size="large" disabled={busy}>Verificar</Button>
            </Box>
          )}

          {step === 3 && (
            <Box component="form" onSubmit={resetPassword} sx={{ display: 'grid', gap: 2 }}>
              <Typography fontWeight={500}>Elige una nueva contrasena:</Typography>
              <TextField label="Nueva contrasena" type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} required autoFocus />
              <PasswordPolicy password={newPassword} />
              <Button type="submit" variant="contained" color="warning" size="large" disabled={busy || !policyOk}>Restablecer</Button>
            </Box>
          )}

          {step === 4 && (
            <Box sx={{ display: 'grid', gap: 2 }}>
              <Alert severity="success">Contrasena restablecida. Sesiones revocadas.</Alert>
              <Button variant="contained" color="success" size="large" onClick={() => navigate('/login')}>Ir a iniciar sesion</Button>
            </Box>
          )}

          <Box sx={{ mt: 3 }}>
            <Link component={RouterLink} to="/login" fontWeight={700} color="inherit">Volver al login</Link>
          </Box>
        </CardContent>
      </Card>
    </Box>
  );
}
