import { build } from "esbuild";
await build({
  entryPoints: ["src/inference.worker.ts"],
  outfile: "public/inference.js",
  bundle: true,
  format: "iife",
  platform: "browser",
  target: ["es2022"],
  minify: true,
  legalComments: "eof",
});
