import { readFile, mkdir, writeFile, rename } from "node:fs/promises";
import { createHash } from "node:crypto";
import "./prepare-face.mjs";
const hand = JSON.parse(
  await readFile(new URL("../assets/hand-model.json", import.meta.url), "utf8"),
);
const optional = JSON.parse(
  await readFile(
    new URL("../assets/optional-models.json", import.meta.url),
    "utf8",
  ),
);
for (const asset of [hand, ...optional]) {
  const target = new URL(`../public/${asset.path}`, import.meta.url);
  const valid = (b) =>
    b.length === asset.bytes &&
    createHash("sha256").update(b).digest("hex") === asset.sha256;
  let bytes;
  try {
    bytes = await readFile(target);
  } catch {}
  if (!bytes || !valid(bytes)) {
    const r = await fetch(asset.url);
    if (!r.ok) throw Error(`Model HTTP ${r.status} ${asset.path}`);
    bytes = Buffer.from(await r.arrayBuffer());
    if (!valid(bytes)) throw Error(`Model checksum mismatch ${asset.path}`);
    await mkdir(new URL("../public/models/", import.meta.url), {
      recursive: true,
    });
    const tmp = new URL(`${target.href}.tmp`);
    await writeFile(tmp, bytes);
    await rename(tmp, target);
  }
  console.log(
    `Pinned local model ready: ${asset.path} / ${asset.bytes} bytes / ${asset.sha256}`,
  );
}
