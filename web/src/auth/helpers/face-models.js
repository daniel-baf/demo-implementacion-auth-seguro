const MODEL_URI = 'https://cdn.jsdelivr.net/npm/@vladmandic/face-api/model';

// Vertical gap between the lip landmarks (in px on the analyzed frame) that
// counts as "mouth open" for the liveness check.
const MOUTH_OPEN_THRESHOLD_PX = 10;

let faceapiPromise = null;
let pending = null;

/**
 * face-api ships TensorFlow.js inside it (~1.3 MB minified). A static import
 * here dragged all of it into the entry chunk, so every visitor downloaded and
 * parsed tfjs just to reach the login form — and the installed PWA precached
 * it on top. Importing it on demand keeps it in its own chunk, paid for only
 * by the users who actually reach the face factor.
 *
 * This module is the only place that touches face-api; a static import
 * anywhere else would silently undo the split.
 */
function getFaceApi() {
  if (!faceapiPromise) {
    faceapiPromise = import('@vladmandic/face-api').catch((err) => {
      // Same reasoning as the model cache below: a flaky network must not
      // leave a rejected promise memoized for the life of the tab.
      faceapiPromise = null;
      throw err;
    });
  }
  return faceapiPromise;
}

/**
 * Loads the three nets face recognition needs, in parallel and only once per
 * page load. Loading them sequentially used to leave the user staring at a
 * black <video> for several seconds on a slow connection.
 */
export function loadFaceModels() {
  if (!pending) {
    pending = getFaceApi()
      .then((faceapi) =>
        Promise.all([
          faceapi.nets.tinyFaceDetector.loadFromUri(MODEL_URI),
          faceapi.nets.faceLandmark68Net.loadFromUri(MODEL_URI),
          faceapi.nets.faceRecognitionNet.loadFromUri(MODEL_URI),
        ])
      )
      .catch((err) => {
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
  // Resolves instantly in practice: nothing calls this before loadFaceModels()
  // has settled, so the module is already in memory.
  const faceapi = await getFaceApi();
  const detection = await faceapi
    .detectSingleFace(video, new faceapi.TinyFaceDetectorOptions())
    .withFaceLandmarks()
    .withFaceDescriptor();

  return detection ? Array.from(detection.descriptor) : null;
}

/**
 * Anti-spoofing signal for the login flow: asks the user to open their mouth
 * so a static photo of a face cannot pass as a live one. Returns 'no-face'
 * while nothing is in frame, 'waiting' once a face is detected but the mouth
 * is still closed, and 'passed' once the gap clears the threshold.
 */
export async function checkLiveness(video) {
  const faceapi = await getFaceApi();
  const detection = await faceapi
    .detectSingleFace(video, new faceapi.TinyFaceDetectorOptions())
    .withFaceLandmarks();

  if (!detection) return 'no-face';

  const mouth = detection.landmarks.getMouth();
  const gap = Math.abs(mouth[14].y - mouth[18].y);
  return gap > MOUTH_OPEN_THRESHOLD_PX ? 'passed' : 'waiting';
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
