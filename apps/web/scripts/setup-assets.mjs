/**
 * Restores the large runtime assets that are deliberately kept out of git:
 * the MediaPipe WASM runtime (~34 MB, copied from node_modules) and the hand
 * landmarker model (~7 MB, downloaded once).
 */

import { cp, mkdir, stat, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const WASM_SRC = join(root, "node_modules", "@mediapipe", "tasks-vision", "wasm");
const WASM_DEST = join(root, "public", "wasm");
const MODEL_DEST = join(root, "public", "models", "hand_landmarker.task");
const MODEL_URL =
  "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task";

const exists = async (p) => !!(await stat(p).catch(() => null));

await mkdir(WASM_DEST, { recursive: true });
await cp(WASM_SRC, WASM_DEST, { recursive: true });
console.log(`Copied MediaPipe WASM runtime -> public/wasm`);

if (await exists(MODEL_DEST)) {
  console.log("hand_landmarker.task already present, skipping download");
} else {
  await mkdir(dirname(MODEL_DEST), { recursive: true });
  const response = await fetch(MODEL_URL);
  if (!response.ok) throw new Error(`Model download failed: ${response.status}`);
  await writeFile(MODEL_DEST, Buffer.from(await response.arrayBuffer()));
  console.log("Downloaded hand_landmarker.task -> public/models");
}
