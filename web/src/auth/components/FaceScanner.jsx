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
  const [liveness, setLiveness] = useState('waiting');

  // The camera and the models are pulled in on mount and released on unmount,
  // so backing out, a failed request or a route change all stop the webcam.
  useEffect(() => {
    let cancelled = false;
    let stream;
    let interval;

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

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        
        videoRef.current.onloadedmetadata = () => {
          setStatus('ready');
          
          interval = setInterval(async () => {
            if (!videoRef.current || cancelled) return;
            
            const detection = await faceapi
              .detectSingleFace(videoRef.current, new faceapi.TinyFaceDetectorOptions())
              .withFaceLandmarks();
            
            if (!detection) {
              setLiveness('waiting');
              return;
            }
            
            const mouth = detection.landmarks.getMouth();
            const topLip = mouth[14];
            const bottomLip = mouth[18];
            const distance = Math.abs(topLip.y - bottomLip.y);
            
            if (distance > 10) {
              setLiveness('passed');
              clearInterval(interval);
            } else {
              setLiveness('detecting');
            }
          }, 300);
        };
      }
    })();

    return () => {
      cancelled = true;
      clearInterval(interval);
      stream?.getTracks().forEach((track) => track.stop());
    };
    // onError is intentionally not a dependency: remounting the camera because
    // the parent re-created its callback would restart the whole scan.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleScan() {
    if (!videoRef.current) return;
    const descriptor = await extractDescriptor(videoRef.current);
    if (!descriptor) {
      onError?.('No se detecto ningun rostro. Asegurate de estar bien iluminado.');
      return;
    }
    await onCapture(descriptor);
  }

  let hint = {
    'loading-models': 'Cargando modelos de reconocimiento...',
    'opening-camera': 'Abriendo la camara...',
    ready: '',
    failed: '',
  }[status];

  if (status === 'ready') {
    if (liveness === 'waiting') hint = 'Buscando rostro en el encuadre...';
    if (liveness === 'detecting') hint = 'Señal de vida: Abre ligeramente la boca o sonríe.';
    if (liveness === 'passed') hint = '¡Prueba de vida superada! Ya puedes escanear.';
  }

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
            border: liveness === 'passed' ? '4px solid #4caf50' : '3px solid #0D0D0D',
            backgroundColor: '#000',
            transition: 'border 0.3s ease'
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
        <Typography 
          variant="body2" 
          sx={{ 
            fontWeight: 700, 
            color: liveness === 'passed' ? 'success.main' : 'text.secondary',
            textAlign: 'center'
          }}
        >
          {hint}
        </Typography>
      )}

      <Button
        variant="contained"
        color="warning"
        size="large"
        disabled={busy || status !== 'ready' || liveness !== 'passed'}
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