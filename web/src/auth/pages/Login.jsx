import { useState } from 'react';
import { Link as RouterLink, useNavigate, useSearchParams } from 'react-router-dom';
import { startAuthentication } from '@simplewebauthn/browser';
import { Alert, Box, Button, Card, CardContent, Link, TextField, Typography, Chip } from '@mui/material';
import {
  login,
  loginWithTotp,
  loginWebAuthnOptions,
  loginWebAuthnVerify,
  loginFaceOptions,
  loginFaceVerify,
  fetchMe,
} from '../services/auth-api.js';
import { saveTokens } from '../../shared/api/session.js';
import { pastel } from '../../shared/theme.js';
import FaceScanner from '../components/FaceScanner.jsx';

export default function Login() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [mfaTicket, setMfaTicket] = useState(null);
  const [availableMethods, setAvailableMethods] = useState([]);
  const [selectedMethod, setSelectedMethod] = useState(null);
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function finishLogin(data) {
    saveTokens(data);
    await fetchMe();
    navigate('/elecciones');
  }

  /** Drops back to the username/password screen, e.g. on rate-limit or cancel. */
  function resetMfaState() {
    setMfaTicket(null);
    setAvailableMethods([]);
    setSelectedMethod(null);
    setPassword('');
  }

  async function handlePasswordLogin(e) {
    e.preventDefault();
    setError('');
    setBusy(true);
    const { status, data } = await login(username, password);
    setBusy(false);

    if (status === 403 && data?.needsEnrollment) {
      navigate('/enrolar', { state: { enrollToken: data.enrollToken, username } });
      return;
    }
    if (status !== 200) {
      setError(data?.error || 'Credenciales invalidas');
      return;
    }
    setMfaTicket(data.mfaTicket);
    setAvailableMethods(data.availableMethods || []);
  }

  async function handleTotpLogin(e) {
    e.preventDefault();
    setError('');
    setBusy(true);
    const { status, data } = await loginWithTotp(mfaTicket, code);
    setBusy(false);
    if (status !== 200) {
      setError(data?.error || 'Codigo invalido');
      return;
    }
    finishLogin(data);
  }

  async function handleWebAuthnLogin() {
    setError('');
    setBusy(true);
    try {
      const optRes = await loginWebAuthnOptions(mfaTicket);
      if (optRes.status !== 200) throw new Error(optRes.data?.error || 'No se pudo iniciar WebAuthn');

      const assertion = await startAuthentication({ optionsJSON: optRes.data });

      const verifyRes = await loginWebAuthnVerify(mfaTicket, assertion);
      if (verifyRes.status !== 200) throw new Error(verifyRes.data?.error || 'Verificacion fallida');
      finishLogin(verifyRes.data);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  /** Receives the real descriptor FaceScanner extracted from the camera. */
  async function handleFaceLogin(descriptor) {
    setError('');
    setBusy(true);
    try {
      const optRes = await loginFaceOptions(mfaTicket);
      if (optRes.status !== 200) throw new Error(optRes.data?.error || 'No se pudo iniciar verificacion facial');

      const { status, data } = await loginFaceVerify(mfaTicket, descriptor, optRes.data.challenge);

      if (status === 429) {
        resetMfaState();
        throw new Error(data?.error || 'Demasiados intentos. Por seguridad, vuelve a iniciar sesion.');
      }

      if (status !== 200) throw new Error(data?.error || 'Rostro no reconocido');
      finishLogin(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  const totpMethods = availableMethods.filter((m) => m.type === 'totp');
  const webauthnMethods = availableMethods.filter((m) => m.type === 'webauthn');
  const faceMethods = availableMethods.filter((m) => m.type === 'face');

  return (
    <Box sx={{ minHeight: '100vh', display: 'grid', placeItems: 'center', p: { xs: 1.5, sm: 2 } }}>
      <Card sx={{ maxWidth: 520, width: '100%', backgroundColor: pastel.peach }}>
        <CardContent sx={{ p: { xs: 2.5, sm: 4 } }}>
          <Typography variant="h3" sx={{ fontSize: { xs: '1.8rem', sm: '2.2rem' } }} gutterBottom>
            Voto Seguro
          </Typography>
          <Typography variant="body1" sx={{ mb: 3, fontWeight: 500 }}>
            Tu voto es secreto. Tu identidad esta protegida.
          </Typography>

          {params.get('revoked') && (
            <Alert severity="error" sx={{ mb: 2 }}>
              Tu sesion fue revocada por un administrador. Vuelve a iniciar sesion.
            </Alert>
          )}
          {error && (
            <Alert severity="error" sx={{ mb: 2 }}>
              {error}
            </Alert>
          )}

          {!mfaTicket ? (
            <Box component="form" onSubmit={handlePasswordLogin} sx={{ display: 'grid', gap: 2 }}>
              <TextField label="Usuario" value={username} onChange={(e) => setUsername(e.target.value)} required autoFocus />
              <TextField label="Contrasena" type="password" value={password} onChange={(e) => setPassword(e.target.value)} required />
              <Button type="submit" variant="contained" color="success" disabled={busy} size="large">
                Continuar
              </Button>
            </Box>
          ) : !selectedMethod ? (
            <Box sx={{ display: 'grid', gap: 2 }}>
              <Typography fontWeight={700}>
                Paso 2 — elige tu metodo de verificacion:
              </Typography>
              {totpMethods.map((m) => (
                <Button
                  key={`totp-${m.id}`}
                  variant="contained"
                  color="info"
                  size="large"
                  onClick={() => setSelectedMethod({ ...m, handler: 'totp' })}
                >
                  {m.label} (TOTP)
                </Button>
              ))}
              {webauthnMethods.map((m) => (
                <Button
                  key={`webauthn-${m.id}`}
                  variant="contained"
                  color="secondary"
                  size="large"
                  onClick={() => setSelectedMethod({ ...m, handler: 'webauthn' })}
                >
                  {m.label} (Biometria)
                </Button>
              ))}
              {faceMethods.map((m) => (
                <Button
                  key={`face-${m.id}`}
                  variant="contained"
                  color="warning"
                  size="large"
                  onClick={() => setSelectedMethod({ ...m, handler: 'face' })}
                >
                  {m.label} (Facial)
                </Button>
              ))}
              <Button variant="text" onClick={resetMfaState}>
                Volver
              </Button>
            </Box>
          ) : selectedMethod.handler === 'totp' ? (
            <Box component="form" onSubmit={handleTotpLogin} sx={{ display: 'grid', gap: 2 }}>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                <Chip label={selectedMethod.label} sx={{ backgroundColor: pastel.blue }} />
                <Typography fontWeight={700}>Codigo de tu app autenticadora</Typography>
              </Box>
              <TextField
                label="Codigo de 6 digitos"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                inputProps={{ maxLength: 6, inputMode: 'numeric' }}
                required
                autoFocus
              />
              <Button type="submit" variant="contained" color="success" disabled={busy} size="large">
                Entrar
              </Button>
              <Button variant="text" onClick={() => setSelectedMethod(null)}>
                Elegir otro metodo
              </Button>
            </Box>
          ) : selectedMethod.handler === 'face' ? (
            <Box sx={{ display: 'grid', gap: 2, placeItems: 'center' }}>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                <Chip label={selectedMethod.label} sx={{ backgroundColor: pastel.peach }} />
                <Typography fontWeight={700}>Verificacion facial</Typography>
              </Box>
              <FaceScanner
                busy={busy}
                busyLabel="Validando..."
                cancelLabel="Elegir otro metodo"
                onCapture={handleFaceLogin}
                onError={setError}
                onCancel={() => setSelectedMethod(null)}
              />
            </Box>
          ) : (
            <Box sx={{ display: 'grid', gap: 2 }}>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                <Chip label={selectedMethod.label} sx={{ backgroundColor: pastel.pink }} />
                <Typography fontWeight={700}>Verifica tu identidad</Typography>
              </Box>
              <Button variant="contained" color="secondary" size="large" disabled={busy} onClick={handleWebAuthnLogin}>
                Usar biometria del dispositivo
              </Button>
              <Button variant="text" onClick={() => setSelectedMethod(null)}>
                Elegir otro metodo
              </Button>
            </Box>
          )}

          <Box sx={{ mt: 3, display: 'flex', justifyContent: 'space-between', gap: 2, flexWrap: 'wrap' }}>
            <Link component={RouterLink} to="/registro" fontWeight={700} color="inherit">
              Crear cuenta
            </Link>
            <Link component={RouterLink} to="/recuperar" fontWeight={700} color="inherit">
              Olvide mi contrasena
            </Link>
          </Box>
        </CardContent>
      </Card>
    </Box>
  );
}
