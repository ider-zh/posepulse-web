import { readFile, writeFile, mkdir } from "node:fs/promises";
import { createHash } from "node:crypto";
const target = new URL("../public/fixtures/woman_hands.jpg", import.meta.url);
const valid = (b) =>
  b.length === 67719 &&
  createHash("sha256").update(b).digest("hex") ===
    "70cbeb38e198c9862202e0979c21a99b40ca980d3e7b250176c85b1636a40f12";
let bytes;
try {
  bytes = await readFile(target);
} catch {}
if (!bytes || !valid(bytes)) {
  const r = await fetch(
    "https://storage.googleapis.com/mediapipe-tasks/hand_landmarker/woman_hands.jpg",
  );
  if (!r.ok) throw Error(`Fixture HTTP ${r.status}`);
  bytes = Buffer.from(await r.arrayBuffer());
  if (!valid(bytes)) throw Error("Combined fixture checksum mismatch");
  await mkdir(new URL("../public/fixtures/", import.meta.url), {
    recursive: true,
  });
  await writeFile(target, bytes);
}
