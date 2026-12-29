// Copie le moteur MediaPipe servi par notre site : aucune image ni requête ne part chez un tiers.
import { copyFileSync } from "node:fs";

const from = new URL("../node_modules/@mediapipe/tasks-vision/", import.meta.url);
const to = new URL("../public/pose/v1/", import.meta.url);
for (const f of ["vision_bundle.mjs", "wasm/vision_wasm_module_internal.js", "wasm/vision_wasm_module_internal.wasm"])
  copyFileSync(new URL(f, from), new URL(f.split("/").pop(), to));
