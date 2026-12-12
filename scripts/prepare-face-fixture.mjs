import { readFile, writeFile, mkdir } from "node:fs/promises";
import { createHash } from "node:crypto";
const target = new URL("../public/fixtures/portrait.jpg", import.meta.url);
const valid = (data) =>
  data.length === 176561 &&
  createHash("sha256").update(data).digest("hex") ===
    "a6f11efaa834706db23f275b6115058fa87fc7f14362681e6abe14e82749de3e";
let bytes;
try {
  bytes = await readFile(target);
} catch {}
if (!bytes || !valid(bytes)) {
  const response = await fetch(
    "https://storage.googleapis.com/mediapipe-assets/portrait.jpg",
  );
  if (!response.ok) throw Error(`Fixture HTTP ${response.status}`);
  bytes = Buffer.from(await response.arrayBuffer());
  if (!valid(bytes)) throw Error("Official portrait fixture checksum mismatch");
  await mkdir(new URL("../public/fixtures/", import.meta.url), {
    recursive: true,
  });
  await writeFile(target, bytes);
}
