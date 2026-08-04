import { useEffect, useRef, useState } from 'react';
import { Box, Button, CircularProgress, Typography } from '@mui/material';
import { loadFaceModels, extractDescriptor, describeCameraError, checkLiveness } from '../helpers/face-models.js';

const LIVENESS_POLL_MS = 300;
const LIVENESS_TIMEOUT_MS = 5_000;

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
  busyLabel = 'Validando...',
  cancelLabel = 'Volver',
  busy = false,
}) {
  const videoRef = useRef(null);
  const frameSize = 'min(72vw, 260px)';
  const ringSize = 'min(76vw, 276px)';
  const [status, setStatus] = useState('loading-models');
  const [liveness, setLiveness] = useState('no-face');

  // The camera and the models are pulled in on mount and released on unmount,
  // so backing out, a failed request or a route change all stop the webcam.
  useEffect(() => {
    let cancelled = false;
    let stream;
    let pollTimeout;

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

        // A self-rescheduling timeout, not setInterval: detection can take
        // longer than the poll period, and setInterval would then stack
        // overlapping calls onto the same video frame.
        let livenessDeadline;
        async function pollLiveness() {
          if (!videoRef.current || cancelled) return;
          const result = await checkLiveness(videoRef.current);
          if (cancelled) return;
          setLiveness(result);

          if (result === 'passed') {
            const captured = await handleScan();
            // A face that vanished between the liveness check and the
            // descriptor extraction is not a failure worth kicking the user
            // out for — keep polling for another shot at it.
            if (!cancelled && !captured) {
              pollTimeout = setTimeout(pollLiveness, LIVENESS_POLL_MS);
            }
            return;
          }

          if (Date.now() >= livenessDeadline) {
            onError?.('No se pudo verificar la prueba de vida a tiempo. Intenta de nuevo.');
            onCancel?.();
            return;
          }
          pollTimeout = setTimeout(pollLiveness, LIVENESS_POLL_MS);
        }

        videoRef.current.onloadedmetadata = () => {
          setStatus('ready');
          livenessDeadline = Date.now() + LIVENESS_TIMEOUT_MS;
          pollLiveness();
        };
      }
    })();

    return () => {
      cancelled = true;
      clearTimeout(pollTimeout);
      stream?.getTracks().forEach((track) => track.stop());
    };
    // onError is intentionally not a dependency: remounting the camera because
    // the parent re-created its callback would restart the whole scan.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** Runs on liveness pass — no button, the scan is automatic. Returns whether a face was captured. */
  async function handleScan() {
    if (!videoRef.current) return false;
    const descriptor = await extractDescriptor(videoRef.current);
    if (!descriptor) {
      onError?.('No se detecto ningun rostro. Asegurate de estar bien iluminado.');
      return false;
    }
    await onCapture(descriptor);
    return true;
  }

  const READY_HINTS = {
    'no-face': 'Buscando rostro en el encuadre...',
    waiting: 'Señal de vida: Abre ligeramente la boca o sonríe.',
    passed: busyLabel,
  };

  const hint =
    status === 'ready'
      ? READY_HINTS[liveness]
      : {
          'loading-models': 'Cargando modelos de reconocimiento...',
          'opening-camera': 'Abriendo la camara...',
          ready: '',
          failed: '',
        }[status];

  // Ring spins while waiting on the liveness gesture, and again once it
  // passes while the descriptor capture + server round trip are in flight.
  const checkingLiveness = status === 'ready' && (liveness !== 'passed' || busy);

  return (
    <Box sx={{ display: 'grid', gap: 2, placeItems: 'center', width: '100%' }}>
      <Box sx={{ position: 'relative', width: ringSize, height: ringSize, display: 'grid', placeItems: 'center' }}>
        {checkingLiveness && (
          <CircularProgress
            size={ringSize}
            thickness={2}
            sx={{ position: 'absolute', color: 'warning.main' }}
          />
        )}
        <Box
          component="video"
          ref={videoRef}
          autoPlay
          muted
          playsInline
          sx={{
            width: frameSize,
            height: frameSize,
            objectFit: 'cover',
            borderRadius: '50%',
            // Palette tokens rather than literals: the old near-black ring was
            // invisible against the dark theme's surfaces.
            border: liveness === 'passed' ? '4px solid' : '3px solid',
            borderColor: liveness === 'passed' ? 'success.main' : 'divider',
            backgroundColor: '#000',
            transition: 'border-color 0.3s ease'
          }}
        />
        {status !== 'ready' && status !== 'failed' && (
          <Box
            sx={{
              position: 'absolute',
              width: frameSize,
              height: frameSize,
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
            textAlign: 'center',
          }}
        >
          {hint}
        </Typography>
      )}

      {onCancel && (
        <Button variant="text" onClick={onCancel}>
          {cancelLabel}
        </Button>
      )}
    </Box>
  );
}
