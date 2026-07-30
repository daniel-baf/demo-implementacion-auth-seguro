import { useState, useRef } from 'react';
import { Link as RouterLink, useNavigate, useSearchParams } from 'react-router-dom';
import { startAuthentication } from '@simplewebauthn/browser';
import * as faceapi from '@vladmandic/face-api';
import { Alert, Box, Button, Card, CardContent, Link, TextField, Typography } from '@mui/material';
import { apiFetch, saveTokens, fetchMe } from '../api.js';
import { pastel } from '../theme.js';

export default function Login() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [mfaTicket, setMfaTicket] = useState(null);
  const [mfaType, setMfaType] = useState(null);
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const videoRef = useRef(null);

  async function finishLogin(data) {
    saveTokens(data);
    await fetchMe();
    navigate('/notas');
  }

  async function handlePasswordLogin(e) {
    e.preventDefault();
    setError('');
    setBusy(true);
    const { status, data } = await apiFetch('/auth/login', {
      method: 'POST',
      body: { username, password },
      auth: false,
    });
    setBusy(false);

    if (status === 403 && data?.needsEnrollment) {
      navigate('/enrolar', { state: { enrollToken: data.enrollToken, username } });
      return;
    }
    if (status !== 200) {
      setError(data?.error || 'Credenciales inválidas');
      return;
    }
    setMfaTicket(data.mfaTicket);
    setMfaType(data.mfaType);

    if (data.mfaType === 'face') {
      setTimeout(() => {
        startFaceCamera();
      }, 100);
    }
  }

  async function startFaceCamera() {
    try {
      await faceapi.nets.tinyFaceDetector.loadFromUri('/models');
      await faceapi.nets.faceLandmark68Net.loadFromUri('/models');
      await faceapi.nets.faceRecognitionNet.loadFromUri('/models');

      const stream = await navigator.mediaDevices.getUserMedia({ video: true });
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }
    } catch {
      setError('Error al cargar la cámara o los modelos de IA');
    }
  }

  async function handleFaceLogin() {
    setError('');
    setBusy(true);
    try {
      if (!videoRef.current) throw new Error('La cámara no está lista');

      const detection = await faceapi.detectSingleFace(videoRef.current, new faceapi.TinyFaceDetectorOptions())
        .withFaceLandmarks()
        .withFaceDescriptor();

      if (!detection) {
        throw new Error('No se detectó ningún rostro. Asegúrate de estar bien iluminado y mirar a la cámara.');
      }

      const realDescriptor = Array.from(detection.descriptor);

      const { status, data } = await apiFetch('/auth/login/face-verify', {
        method: 'POST',
        body: { ticket: mfaTicket, descriptor: realDescriptor },
        auth: false,
      });

      if (status !== 200) throw new Error(data?.error || 'Rostro no reconocido');

      const stream = videoRef.current?.srcObject;
      if (stream) {
        stream.getTracks().forEach(track => track.stop());
      }
      finishLogin(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleTotpLogin(e) {
    e.preventDefault();
    setError('');
    setBusy(true);
    const { status, data } = await apiFetch('/auth/login/totp', {
      method: 'POST',
      body: { ticket: mfaTicket, code },
      auth: false,
    });
    setBusy(false);
    if (status !== 200) {
      setError(data?.error || 'Código inválido');
      return;
    }
    finishLogin(data);
  }

  async function handleWebAuthnLogin() {
    setError('');
    setBusy(true);
    try {
      const optRes = await apiFetch('/auth/login/webauthn-options', {
        method: 'POST',
        body: { ticket: mfaTicket },
        auth: false,
      });
      if (optRes.status !== 200) throw new Error(optRes.data?.error || 'No se pudo iniciar WebAuthn');

      const assertion = await startAuthentication({ optionsJSON: optRes.data });

      const verifyRes = await apiFetch('/auth/login/webauthn-verify', {
        method: 'POST',
        body: { ticket: mfaTicket, response: assertion },
        auth: false,
      });
      if (verifyRes.status !== 200) throw new Error(verifyRes.data?.error || 'Verificación fallida');
      finishLogin(verifyRes.data);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Box sx={{ minHeight: '100vh', display: 'grid', placeItems: 'center', p: 2 }}>
      <Card sx={{ maxWidth: 460, width: '100%', backgroundColor: pastel.peach }}>
        <CardContent sx={{ p: 4 }}>
          <Typography variant="h3" gutterBottom>
            Notas Seguras
          </Typography>
          <Typography variant="body1" sx={{ mb: 3, fontWeight: 500 }}>
            Algo que sabes · algo que tienes · algo que eres
          </Typography>

          {params.get('revoked') && (
            <Alert severity="error" sx={{ mb: 2 }}>
              Tu sesión fue revocada por un administrador. Vuelve a iniciar sesión.
            </Alert>
          )}
          {error && (
            <Alert severity="error" sx={{ mb: 2 }}>
              {error}
            </Alert>
          )}

          {!mfaTicket ? (
            <Box component="form" onSubmit={handlePasswordLogin} sx={{ display: 'grid', gap: 2 }}>
              <TextField
                label="Usuario"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                required
                autoFocus
              />
              <TextField
                label="Contraseña"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
              <Button type="submit" variant="contained" color="success" disabled={busy} size="large">
                Continuar
              </Button>
            </Box>
          ) : mfaType === 'totp' ? (
            <Box component="form" onSubmit={handleTotpLogin} sx={{ display: 'grid', gap: 2 }}>
              <Typography fontWeight={700}>
                Paso 2 — algo que TIENES: código de tu app autenticadora
              </Typography>
              <TextField
                label="Código de 6 dígitos"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                inputProps={{ maxLength: 6, inputMode: 'numeric' }}
                required
                autoFocus
              />
              <Button type="submit" variant="contained" color="success" disabled={busy} size="large">
                Entrar
              </Button>
            </Box>
          ) : mfaType === 'face' ? (
            <Box sx={{ display: 'grid', gap: 2, placeItems: 'center' }}>
              <Typography fontWeight={700}>
                Paso 2 — algo que ERES: verificación facial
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
                onClick={handleFaceLogin}
                fullWidth
              >
                {busy ? 'Validando...' : 'Autenticación por escáner'}
              </Button>
            </Box>
          ) : (
            <Box sx={{ display: 'grid', gap: 2 }}>
              <Typography fontWeight={700}>
                Paso 2 — algo que TIENES y algo que ERES: verifica tu identidad
              </Typography>
              <Button
                variant="contained"
                color="secondary"
                size="large"
                disabled={busy}
                onClick={handleWebAuthnLogin}
              >
                Usar biometría del dispositivo
              </Button>
            </Box>
          )}

          <Box sx={{ mt: 3, display: 'flex', justifyContent: 'space-between' }}>
            <Link component={RouterLink} to="/registro" fontWeight={700} color="inherit">
              Crear cuenta
            </Link>
            <Link component={RouterLink} to="/recuperar" fontWeight={700} color="inherit">
              Olvidé mi contraseña
            </Link>
          </Box>
        </CardContent>
      </Card>
    </Box>
  );
}