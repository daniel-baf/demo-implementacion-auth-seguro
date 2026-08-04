import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { startRegistration } from '@simplewebauthn/browser';
import { Alert, Box, Button, Card, CardContent, TextField, Typography } from '@mui/material';
import { pastel } from '../../shared/theme.js';
import FaceScanner from '../components/FaceScanner.jsx';
import {
  enrollTotpStart,
  enrollTotpVerify,
  enrollWebAuthnOptions,
  enrollWebAuthnVerify,
  enrollFace,
} from '../services/mfa-api.js';

export default function Enroll() {
  const { state } = useLocation();
  const navigate = useNavigate();
  const enrollToken = state?.enrollToken;
  const username = state?.username;

  const [bioAvailable, setBioAvailable] = useState(null);
  const [mode, setMode] = useState(null);
  const [totp, setTotp] = useState(null);
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!enrollToken) { navigate('/registro', { replace: true }); return; }
    if (window.PublicKeyCredential?.isUserVerifyingPlatformAuthenticatorAvailable) {
      window.PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable()
        .then(setBioAvailable).catch(() => setBioAvailable(false));
    } else { setBioAvailable(false); }
  }, [enrollToken, navigate]);

  async function startTotp() {
    setError('');
    const { status, data } = await enrollTotpStart(enrollToken);
    if (status !== 200) { setError(data?.error || 'No se pudo generar el secreto TOTP'); return; }
    setTotp(data); setMode('totp');
  }

  async function verifyTotp(e) {
    e.preventDefault();
    setError(''); setBusy(true);
    const { status, data } = await enrollTotpVerify(enrollToken, { code, secret: totp?.secret });
    setBusy(false);
    if (status !== 200) { setError(data?.error || 'Codigo invalido'); return; }
    setMode('done');
  }

  async function startWebAuthn() {
    setError(''); setBusy(true);
    try {
      const optRes = await enrollWebAuthnOptions(enrollToken);
      if (optRes.status !== 200) throw new Error(optRes.data?.error || 'Error');
      const attestation = await startRegistration({ optionsJSON: optRes.data });
      const verifyRes = await enrollWebAuthnVerify(enrollToken, attestation);
      if (verifyRes.status !== 200) throw new Error(verifyRes.data?.error || 'Error');
      setMode('done');
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }

  function startFace() {
    setError('');
    setMode('face');
  }

  /** Receives the real descriptor FaceScanner extracted from the camera. */
  async function enrollFaceDescriptor(descriptor) {
    setError('');
    setBusy(true);
    try {
      const { status, data } = await enrollFace(enrollToken, descriptor);
      if (status !== 200) throw new Error(data?.error || 'No se pudo registrar el rostro');
      setMode('done');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  if (!enrollToken) return null;

  return (
    <Box sx={{ minHeight: '100vh', display: 'grid', placeItems: 'center', p: { xs: 1.5, sm: 2 } }}>
      <Card sx={{ maxWidth: 520, width: '100%', backgroundColor: pastel.pink }}>
        <CardContent sx={{ p: { xs: 2.5, sm: 4 } }}>
          <Typography variant="h3" sx={{ fontSize: { xs: '1.8rem', sm: '2.2rem' } }} gutterBottom>Activa tu MFA</Typography>
          {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}

          {mode === 'done' ? (
            <Box sx={{ display: 'grid', gap: 2 }}>
              <Alert severity="success">MFA activado para <strong>{username}</strong>.</Alert>
              <Button variant="contained" color="success" size="large" onClick={() => navigate('/login')}>
                Ir a iniciar sesion
              </Button>
            </Box>
          ) : mode === 'totp' ? (
            <Box component="form" onSubmit={verifyTotp} sx={{ display: 'grid', gap: 2 }}>
              <Typography fontWeight={700}>Escanea este QR con tu app autenticadora</Typography>
              {totp?.qrDataUrl && (
                <Box component="img" src={totp.qrDataUrl} alt="QR TOTP"
                  sx={{ width: { xs: 180, sm: 220 }, height: { xs: 180, sm: 220 }, justifySelf: 'center', border: '1px solid #CBD5E1', borderRadius: 2, backgroundColor: '#fff' }} />
              )}
              <Typography variant="body2" sx={{ wordBreak: 'break-all', textAlign: 'center' }}>
                Secreto manual: <strong>{totp?.secret}</strong>
              </Typography>
              <TextField label="Codigo de 6 digitos" value={code} onChange={(e) => setCode(e.target.value)}
                inputProps={{ maxLength: 6, inputMode: 'numeric' }} required autoFocus />
              <Button type="submit" variant="contained" color="success" size="large" disabled={busy}>
                Verificar y activar
              </Button>
            </Box>
          ) : mode === 'face' ? (
            <Box sx={{ display: 'grid', gap: 2, placeItems: 'center' }}>
              <Typography fontWeight={700}>Algo que ERES: escanea tu rostro</Typography>
              <FaceScanner
                busy={busy}
                busyLabel="Registrando..."
                cancelLabel="Volver"
                onCapture={enrollFaceDescriptor}
                onError={setError}
                onCancel={() => setMode(null)}
              />
            </Box>
          ) : (
            <Box sx={{ display: 'grid', gap: 2 }}>
              <Typography variant="body1" sx={{ fontWeight: 500 }}>
                Elige tu segundo factor, <strong>{username}</strong>:
              </Typography>
              <Button variant="contained" color="info" size="large" onClick={startTotp}>
                App autenticadora (TOTP)
              </Button>
              <Button variant="contained" color="secondary" size="large" disabled={busy || bioAvailable === false} onClick={startWebAuthn}>
                Biometria del dispositivo
              </Button>
              <Button variant="contained" color="warning" size="large" onClick={startFace}>
                Reconocimiento facial
              </Button>
              {bioAvailable === false && (
                <Alert severity="warning">Este dispositivo no tiene autenticador biometrico.</Alert>
              )}
            </Box>
          )}
        </CardContent>
      </Card>
    </Box>
  );
}
