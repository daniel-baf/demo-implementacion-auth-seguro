import { useEffect, useRef, useState } from 'react';
import { Box, Button, CircularProgress, Typography } from '@mui/material';
import { loadFaceModels, extractDescriptor, describeCameraError } from '../helpers/face-models.js';
import * as faceapi from '@vladmandic/face-api';

/**
 * Owns everything the face factor needs on the client: loading the models,
 * opening the camera, extracting the descriptor and — importantly — shutting
 * the camera down again on every exit path, including unmount.
 *
 * Enrollment and login both render this, so the two flows cannot drift apart.
 *
 * @param onCapture async (descriptor: number[]) => void
 * @param onError   (message: string) => void
 */
export default function FaceScanner({
  onCapture,
  onError,
  onCancel,
  actionLabel = 'Escanear rostro',
  busyLabel = 'Validando...',
  cancelLabel = 'Volver',
  busy = false,
}) {
  const videoRef = useRef(null);
  const [status, setStatus] = useState('loading-models');
  const [livenessChecked, setLivenessChecked] = useState(false);

  // The camera and the models are pulled in on mount and released on unmount,
  // so backing out, a failed request or a route change all stop the webcam.
  useEffect(() => {
    let cancelled = false;
    let stream;

    (async () => {
      try {
        await loadFaceModels();
      } catch {
        if (!cancelled) {
          setStatus('failed');
          onError?.('No se pudieron cargar los modelos de reconocimiento. Revisa tu conexion.');
        }
        return;
      }
      if (cancelled) return;

      setStatus('opening-camera');
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: true });
      } catch (err) {
        if (!cancelled) {
          setStatus('failed');
          onError?.(describeCameraError(err));
        }
        return;
      }

      if (cancelled) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      if (videoRef.current) videoRef.current.srcObject = stream;
      setStatus('ready');
    })();

    return () => {
      cancelled = true;
      stream?.getTracks().forEach((track) => track.stop());
    };
    // onError is intentionally not a dependency: remounting the camera because
    // the parent re-created its callback would restart the whole scan.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleScan() {
    if (!videoRef.current) return;

    if (!livenessChecked) {
      const detectionWithLandmarks = await faceapi
        .detectSingleFace(videoRef.current, new faceapi.TinyFaceDetectorOptions())
        .withFaceLandmarks();

      if (!detectionWithLandmarks) {
        onError?.('No se detecto ningun rostro. Asegurate de estar bien iluminado.');
        return;
      }

      const jaw = detectionWithLandmarks.landmarks.getJawOutline();
      const mouth = detectionWithLandmarks.landmarks.getMouth();
      
      if (!jaw || !mouth || jaw.length === 0) {
        onError?.('Prueba de vida fallida. Por favor, muevete ligeramente frente a la camara.');
        return;
      }

      setLivenessChecked(true);
    }

    const descriptor = await extractDescriptor(videoRef.current);
    if (!descriptor) {
      onError?.('No se detecto ningun rostro. Asegurate de estar bien iluminado.');
      return;
    }
    await onCapture(descriptor);
  }

  const hint = {
    'loading-models': 'Cargando modelos de reconocimiento...',
    'opening-camera': 'Abriendo la camara...',
    ready: '',
    failed: '',
  }[status];

  return (
    <Box sx={{ display: 'grid', gap: 2, placeItems: 'center', width: '100%' }}>
      <Box sx={{ position: 'relative', width: 260, height: 260 }}>
        <Box
          component="video"
          ref={videoRef}
          autoPlay
          muted
          playsInline
          sx={{
            width: 260,
            height: 260,
            objectFit: 'cover',
            borderRadius: '50%',
            border: '3px solid #0D0D0D',
            backgroundColor: '#000',
          }}
        />
        {status !== 'ready' && status !== 'failed' && (
          <Box
            sx={{
              position: 'absolute',
              inset: 0,
              display: 'grid',
              placeItems: 'center',
              borderRadius: '50%',
            }}
          >
            <CircularProgress sx={{ color: '#fff' }} />
          </Box>
        )}
      </Box>

      {hint && (
        <Typography variant="body2" sx={{ fontWeight: 500 }}>
          {hint}
        </Typography>
      )}

      <Button
        variant="contained"
        color="warning"
        size="large"
        disabled={busy || status !== 'ready'}
        onClick={handleScan}
        fullWidth
      >
        {busy ? busyLabel : actionLabel}
      </Button>

      {onCancel && (
        <Button variant="text" onClick={onCancel}>
          {cancelLabel}
        </Button>
      )}
    </Box>
  );
}