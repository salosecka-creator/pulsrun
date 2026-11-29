// Kamera und Körpererkennung (MediaPipe Pose), gemeinsam für alle Spielmodi.
export const video = document.getElementById('video');
let landmarker = null, lastVT = -1, lastLm = null;

export async function initCam() {
  if (!window.isSecureContext) throw new Error('insecure');
  if (!video.srcObject) {
    const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } }, audio: false });
    video.srcObject = stream;
  }
  await video.play();
  if (landmarker) return;
  const { PoseLandmarker, FilesetResolver } = await import('../lib/vision_bundle.mjs');
  const fsr = await FilesetResolver.forVisionTasks(new URL('../lib/wasm', import.meta.url).href);
  const opts = d => ({ baseOptions: { modelAssetPath: new URL('../models/pose_landmarker_lite.task', import.meta.url).href, delegate: d },
    runningMode: 'VIDEO', numPoses: 1, minPoseDetectionConfidence: .5, minPosePresenceConfidence: .5, minTrackingConfidence: .5 });
  try { landmarker = await PoseLandmarker.createFromOptions(fsr, opts('GPU')); }
  catch (e) { landmarker = await PoseLandmarker.createFromOptions(fsr, opts('CPU')); }
}
export function camReady() { return !!landmarker; }

// Liefert { lm, fresh }: lm = Körperpunkte des letzten Kamerabilds (oder null), fresh = neues Bild seit dem letzten Aufruf.
export function detect(now) {
  if (!landmarker || video.readyState < 2) return { lm: null, fresh: false };
  if (video.currentTime === lastVT) return { lm: lastLm, fresh: false };
  lastVT = video.currentTime;
  try { const r = landmarker.detectForVideo(video, now); lastLm = (r.landmarks && r.landmarks[0]) || null; }
  catch (e) { return { lm: lastLm, fresh: false }; }
  return { lm: lastLm, fresh: true };
}
export const vis = (lm, i, t = .5) => !!(lm && lm[i] && (lm[i].visibility ?? 1) > t);
