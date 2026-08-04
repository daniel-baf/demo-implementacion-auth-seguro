import { useState } from 'react';
import { Link as RouterLink, useNavigate } from 'react-router-dom';
import { Alert, Box, Button, Card, CardContent, Link, MenuItem, TextField, Typography } from '@mui/material';
import { register } from '../services/auth-api.js';
import { pastel } from '../../shared/theme.js';
import { isPolicyValid } from '../../shared/helpers/password-policy.js';
import PasswordPolicy from '../components/PasswordPolicy.jsx';

export default function Register() {
  const navigate = useNavigate();
  const [form, setForm] = useState({
    username: '', password: '', department: 'ventas',
    securityQuestion: '', securityAnswer: '', phone: '', email: '', dpi: '',
  });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value });
  const policyOk = isPolicyValid(form.password);

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setBusy(true);
    const { status, data } = await register(form);
    setBusy(false);
    if (status !== 201) {
      setError(data?.policyErrors ? `Politica de contrasena: ${data.policyErrors.join(', ')}` : data?.error || 'Error al registrar');
      return;
    }
    navigate('/enrolar', { state: { enrollToken: data.enrollToken, username: data.username } });
  }

  return (
    <Box sx={{ minHeight: '100vh', display: 'grid', placeItems: 'center', p: { xs: 1.5, sm: 2 } }}>
      <Card sx={{ maxWidth: 560, width: '100%', backgroundColor: pastel.lime }}>
        <CardContent sx={{ p: { xs: 2.5, sm: 4 } }}>
          <Typography variant="h3" sx={{ fontSize: { xs: '1.8rem', sm: '2.2rem' } }} gutterBottom>Crear cuenta</Typography>
          <Typography variant="body1" sx={{ mb: 3, fontWeight: 500 }}>
            Tu identidad sera encriptada y nunca sera vinculada a tu voto.
          </Typography>
          {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
          <Box component="form" onSubmit={handleSubmit} sx={{ display: 'grid', gap: 2 }}>
            <TextField label="Usuario" value={form.username} onChange={set('username')} required autoFocus />
            <TextField label="Contrasena" type="password" value={form.password} onChange={set('password')} required />
            <PasswordPolicy password={form.password} />
            <TextField select label="Departamento" value={form.department} onChange={set('department')}>
              <MenuItem value="ventas">ventas</MenuItem>
              <MenuItem value="ingenieria">ingenieria</MenuItem>
              <MenuItem value="marketing">marketing</MenuItem>
            </TextField>
            <Typography variant="h6" sx={{ mt: 1 }}>Datos personales (encriptados)</Typography>
            <TextField label="Telefono" value={form.phone} onChange={set('phone')} placeholder="502-5555-1234" required />
            <TextField label="Correo electronico" type="email" value={form.email} onChange={set('email')} placeholder="tu@correo.gt" required />
            <TextField label="DPI" value={form.dpi} onChange={set('dpi')} placeholder="1234567890101" inputProps={{ maxLength: 13 }} required />
            <TextField label="Pregunta de seguridad" placeholder="Ej: nombre de tu primera mascota" value={form.securityQuestion} onChange={set('securityQuestion')} required />
            <TextField label="Respuesta de seguridad" value={form.securityAnswer} onChange={set('securityAnswer')} required />
            <Button type="submit" variant="contained" color="secondary" size="large" disabled={busy || !policyOk}>
              Registrarme
            </Button>
          </Box>
          <Box sx={{ mt: 3 }}>
            <Link component={RouterLink} to="/login" fontWeight={700} color="inherit">Ya tengo cuenta</Link>
          </Box>
        </CardContent>
      </Card>
    </Box>
  );
}
