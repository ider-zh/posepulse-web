import { readFile, mkdir, writeFile, rename } from "node:fs/promises";
import { createHash } from "node:crypto";
const asset = JSON.parse(
  await readFile(new URL("../assets/face-model.json", import.meta.url), "utf8"),
);
const target = new URL(`../public/${asset.path}`, import.meta.url);
const valid = (data) =>
  data.length === asset.bytes &&
  createHash("sha256").update(data).digest("hex") === asset.sha256;
let exists;
try {
  exists = await readFile(target);
} catch {}
if (!exists || !valid(exists)) {
  const response = await fetch(asset.url);
  if (!response.ok) throw Error(`Face asset HTTP ${response.status}`);
  const bytes = Buffer.from(await response.arrayBuffer());
  if (!valid(bytes)) throw Error("Face asset checksum mismatch");
  await mkdir(new URL("../public/models/", import.meta.url), {
    recursive: true,
  });
  const temporary = new URL(`${target.href}.tmp`);
  await writeFile(temporary, bytes);
  await rename(temporary, target);
}
console.log(
  `Pinned local face task ready: ${asset.bytes} bytes / ${asset.sha256}`,
);
