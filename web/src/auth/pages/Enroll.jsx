import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { startRegistration } from '@simplewebauthn/browser';
import { Alert, Box, Button, Card, CardContent, TextField, Typography } from '@mui/material';
import { pastel } from '../../shared/theme.js';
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
  const videoRef = useRef(null);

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

  function stopCamera() {
    const stream = videoRef.current?.srcObject;
    if (stream) stream.getTracks().forEach((track) => track.stop());
  }

  async function startFace() {
    setError('');
    setMode('face');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true });
      if (videoRef.current) videoRef.current.srcObject = stream;
    } catch {
      setError('No se pudo acceder a la camara');
    }
  }

  async function enrollFaceDescriptor() {
    setError('');
    setBusy(true);
    try {
      // TODO(review PR #1): placeholder. This must extract the real descriptor
      // with faceapi, the way Login.jsx already does, before this ships.
      const mockDescriptor = Array.from({ length: 128 }, () => Math.random() * 0.5);
      const { status, data } = await enrollFace(enrollToken, mockDescriptor);
      if (status !== 200) throw new Error(data?.error || 'No se pudo registrar el rostro');
      stopCamera();
      setMode('done');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  if (!enrollToken) return null;

  return (
    <Box sx={{ minHeight: '100vh', display: 'grid', placeItems: 'center', p: 2 }}>
      <Card sx={{ maxWidth: 520, width: '100%', backgroundColor: pastel.pink }}>
        <CardContent sx={{ p: 4 }}>
          <Typography variant="h3" gutterBottom>Activa tu MFA</Typography>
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
                  sx={{ width: 220, height: 220, justifySelf: 'center', border: '3px solid #0D0D0D', borderRadius: 2, backgroundColor: '#fff' }} />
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
              <video
                ref={videoRef}
                autoPlay
                muted
                playsInline
                style={{
                  width: 260,
                  height: 260,
                  objectFit: 'cover',
                  borderRadius: '50%',
                  border: '3px solid #0D0D0D',
                  backgroundColor: '#000',
                }}
              />
              <Button
                variant="contained"
                color="warning"
                size="large"
                disabled={busy}
                onClick={enrollFaceDescriptor}
                fullWidth
              >
                {busy ? 'Registrando...' : 'Escanear y guardar rostro'}
              </Button>
              <Button variant="text" onClick={() => { stopCamera(); setMode(null); }}>
                Volver
              </Button>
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
