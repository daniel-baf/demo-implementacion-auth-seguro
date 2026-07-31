import * as faceapi from '@vladmandic/face-api';

const MODEL_URI = 'https://cdn.jsdelivr.net/npm/@vladmandic/face-api/model';

let pending = null;

/**
 * Loads the three nets face recognition needs, in parallel and only once per
 * page load. Loading them sequentially used to leave the user staring at a
 * black <video> for several seconds on a slow connection.
 */
export function loadFaceModels() {
  if (!pending) {
    pending = Promise.all([
      faceapi.nets.tinyFaceDetector.loadFromUri(MODEL_URI),
      faceapi.nets.faceLandmark68Net.loadFromUri(MODEL_URI),
      faceapi.nets.faceRecognitionNet.loadFromUri(MODEL_URI),
    ]).catch((err) => {
      // Do not cache a failure: a flaky network should not poison the tab.
      pending = null;
      throw err;
    });
  }
  return pending;
}

/**
 * Extracts the 128-float descriptor from whatever the video is showing.
 * Returns null when no face is in frame — that is a normal outcome, not an error.
 */
export async function extractDescriptor(video) {
  const detection = await faceapi
    .detectSingleFace(video, new faceapi.TinyFaceDetectorOptions())
    .withFaceLandmarks()
    .withFaceDescriptor();

  return detection ? Array.from(detection.descriptor) : null;
}

/** Turns a getUserMedia rejection into something the user can act on. */
export function describeCameraError(err) {
  if (err?.name === 'NotAllowedError' || err?.name === 'SecurityError') {
    return 'Permiso de camara denegado. Habilitalo en tu navegador.';
  }
  if (err?.name === 'NotFoundError' || err?.name === 'OverconstrainedError') {
    return 'No se encontro ninguna camara conectada.';
  }
  if (err?.name === 'NotReadableError') {
    return 'La camara esta siendo usada por otra aplicacion.';
  }
  return 'No se pudo acceder a la camara.';
}