import { useEffect, useState, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { startRegistration } from '@simplewebauthn/browser';
import { Alert, Box, Button, Card, CardContent, TextField, Typography } from '@mui/material';
import { pastel } from '../theme.js';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3000';

// Enrollment endpoints are protected by the short-lived enrollToken,
// not by a regular access token — hence this tiny dedicated helper.
async function enrollFetch(path, enrollToken, body) {
  const res = await fetch(`${API_URL}${path}`, {
    method: 'POST',
    headers: {
      ...(body ? { 'content-type': 'application/json' } : {}),
      authorization: `Bearer ${enrollToken}`,
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, data: await res.json().catch(() => null) };
}

export default function Enroll() {
  const { state } = useLocation();
  const navigate = useNavigate();
  const enrollToken = state?.enrollToken;
  const username = state?.username;

  const [bioAvailable, setBioAvailable] = useState(null);
  const [mode, setMode] = useState(null); // 'totp' | 'webauthn' | 'face' | 'done'
  const [totp, setTotp] = useState(null);
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const videoRef = useRef(null);

  useEffect(() => {
    if (!enrollToken) {
      navigate('/registro', { replace: true });
      return;
    }
    if (window.PublicKeyCredential?.isUserVerifyingPlatformAuthenticatorAvailable) {
      window.PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable()
        .then(setBioAvailable)
        .catch(() => setBioAvailable(false));
    } else {
      setBioAvailable(false);
    }
  }, [enrollToken, navigate]);

  async function startTotp() {
    setError('');
    const { status, data } = await enrollFetch('/auth/mfa/totp/enroll', enrollToken);
    if (status !== 200) {
      setError(data?.error || 'No se pudo generar el secreto TOTP');
      return;
    }
    setTotp(data);
    setMode('totp');
  }

  async function verifyTotp(e) {
    e.preventDefault();
    setError('');
    setBusy(true);
    const { status, data } = await enrollFetch('/auth/mfa/totp/verify', enrollToken, { code });
    setBusy(false);
    if (status !== 200) {
      setError(data?.error || 'Código inválido');
      return;
    }
    setMode('done');
  }

  async function startWebAuthn() {
    setError('');
    setBusy(true);
    try {
      const optRes = await enrollFetch('/auth/webauthn/register-options', enrollToken);
      if (optRes.status !== 200) throw new Error(optRes.data?.error || 'No se pudo iniciar el registro');

      const attestation = await startRegistration({ optionsJSON: optRes.data });

      const verifyRes = await enrollFetch('/auth/webauthn/register-verify', enrollToken, {
        response: attestation,
      });
      if (verifyRes.status !== 200) throw new Error(verifyRes.data?.error || 'Verificación fallida');
      setMode('done');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function startFace() {
    setError('');
    setMode('face');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true });
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }
    } catch (err) {
      setError('No se pudo acceder a la cámara');
    }
  }

  async function enrollFace() {
    setError('');
    setBusy(true);
    try {
      const mockDescriptor = Array.from({ length: 128 }, () => Math.random() * 0.5);
      const { status, data } = await enrollFetch('/auth/mfa/face/enroll', enrollToken, {
        descriptor: mockDescriptor,
      });

      if (status !== 200) throw new Error(data?.error || 'No se pudo registrar el rostro');

      const stream = videoRef.current?.srcObject;
      if (stream) {
        stream.getTracks().forEach(track => track.stop());
      }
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
          <Typography variant="h3" gutterBottom>
            Activa tu MFA
          </Typography>

          {error && (
            <Alert severity="error" sx={{ mb: 2 }}>
              {error}
            </Alert>
          )}

          {mode === 'done' ? (
            <Box sx={{ display: 'grid', gap: 2 }}>
              <Alert severity="success">
                MFA activado para <strong>{username}</strong>. Tu cuenta ya está protegida con dos
                factores.
              </Alert>
              <Button variant="contained" color="success" size="large" onClick={() => navigate('/login')}>
                Ir a iniciar sesión
              </Button>
            </Box>
          ) : mode === 'totp' ? (
            <Box component="form" onSubmit={verifyTotp} sx={{ display: 'grid', gap: 2 }}>
              <Typography fontWeight={700}>
                Algo que TIENES: escanea este QR con Google Authenticator, Authy o similar
              </Typography>
              {totp?.qrDataUrl && (
                <Box
                  component="img"
                  src={totp.qrDataUrl}
                  alt="QR TOTP"
                  sx={{
                    width: 220,
                    height: 220,
                    justifySelf: 'center',
                    border: '3px solid #0D0D0D',
                    borderRadius: 2,
                    backgroundColor: '#fff',
                  }}
                />
              )}
              <Typography variant="body2" sx={{ wordBreak: 'break-all', textAlign: 'center' }}>
                Secreto manual: <strong>{totp?.secret}</strong>
              </Typography>
              <TextField
                label="Código de 6 dígitos"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                inputProps={{ maxLength: 6, inputMode: 'numeric' }}
                required
                autoFocus
              />
              <Button type="submit" variant="contained" color="success" size="large" disabled={busy}>
                Verificar y activar
              </Button>
              <Button variant="text" onClick={() => setMode(null)}>
                ← Volver
              </Button>
            </Box>
          ) : mode === 'face' ? (
            <Box sx={{ display: 'grid', gap: 2, placeItems: 'center' }}>
              <Typography fontWeight={700}>
                Algo que ERES: Escanea tu rostro para registrarlo
              </Typography>
              <video 
                ref={videoRef} 
                autoPlay 
                muted 
                style={{ 
                  width: 260, 
                  height: 260, 
                  objectFit: 'cover', 
                  borderRadius: '50%', 
                  border: '3px solid #0D0D0D',
                  backgroundColor: '#000'
                }} 
              />
              <Button
                variant="contained"
                color="warning"
                size="large"
                disabled={busy}
                onClick={enrollFace}
                fullWidth
              >
                {busy ? 'Registrando...' : 'Escanear y guardar rostro'}
              </Button>
              <Button variant="text" onClick={() => {
                const stream = videoRef.current?.srcObject;
                if (stream) stream.getTracks().forEach(track => track.stop());
                setMode(null);
              }}>
                ← Volver
              </Button>
            </Box>
          ) : (
            <Box sx={{ display: 'grid', gap: 2 }}>
              <Typography variant="body1" sx={{ fontWeight: 500 }}>
                Elige tu segundo factor, <strong>{username}</strong>:
              </Typography>
              <Button variant="contained" color="info" size="large" onClick={startTotp}>
                App autenticadora (TOTP) — algo que TIENES
              </Button>
              <Button
                variant="contained"
                color="secondary"
                size="large"
                disabled={busy || bioAvailable === false}
                onClick={startWebAuthn}
              >
                Biometría del dispositivo — algo que TIENES + algo que ERES
              </Button>
              <Button variant="contained" color="warning" size="large" onClick={startFace}>
                Autenticación Biométrica Facial — algo que ERES
              </Button>
              {bioAvailable === false && (
                <Alert severity="warning">
                  Este dispositivo no tiene un autenticador biométrico compatible (Touch ID, Windows
                  Hello, huella...). Usa la app autenticadora en tu teléfono.
                </Alert>
              )}
            </Box>
          )}
        </CardContent>
      </Card>
    </Box>
  );
}