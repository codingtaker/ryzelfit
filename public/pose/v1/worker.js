// Repère les 33 points du corps sur une image, hors du fil principal pour ne pas ralentir la caméra.
// Ces fichiers sont gardés un an par le téléphone : tout changement ici demande un nouveau dossier (v2…).
import { PoseLandmarker } from "./vision_bundle.mjs";

const at = (f) => new URL(f, import.meta.url).href;
let pose, wrong = 0;

/** Épaules nettement sous les hanches : le modèle a accroché une mauvaise pose et la suivrait sans fin. */
function upsideDown(p, ratio) {
  const x = (p[11].x + p[12].x - p[23].x - p[24].x) * ratio, y = p[23].y + p[24].y - p[11].y - p[12].y;
  return Math.atan2(Math.abs(x), y) > 1.75;
}

self.onmessage = async ({ data }) => {
  try {
    if (!data.image) {
      pose = await PoseLandmarker.createFromOptions(
        { wasmLoaderPath: at("vision_wasm_module_internal.js"), wasmBinaryPath: at("vision_wasm_module_internal.wasm") },
        { baseOptions: { modelAssetPath: at("pose_landmarker_lite.task"), delegate: "CPU" }, runningMode: "VIDEO", numPoses: 1,
          minPosePresenceConfidence: 0.7, minTrackingConfidence: 0.7 });
      return self.postMessage({ ready: true });
    }
    const start = performance.now(), ratio = data.image.width / data.image.height;
    const { landmarks, worldLandmarks } = pose.detectForVideo(data.image, data.time);
    data.image.close();
    const bad = !!landmarks[0] && upsideDown(landmarks[0], ratio);
    wrong = bad ? wrong + 1 : 0;
    // Repart d'une détection neuve plutôt que de suivre l'erreur.
    if (wrong >= 4) { wrong = 0; await pose.setOptions({ runningMode: "IMAGE" }); await pose.setOptions({ runningMode: "VIDEO" }); }
    self.postMessage({ time: data.time, took: performance.now() - start, points: bad ? null : landmarks[0] ?? null, world: bad ? null : worldLandmarks[0] ?? null });
  } catch (e) {
    self.postMessage({ error: String(e?.message ?? e) });
  }
};
