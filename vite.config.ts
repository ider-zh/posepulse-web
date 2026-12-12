import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { context } from "esbuild";
import { createReadStream, statSync } from "node:fs";
import { resolve } from "node:path";
export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    {
      name: "posepulse-worker-watch",
      async configureServer(server) {
        if (server.config.mode === "test") return;
        server.middlewares.use((request, response, next) => {
          const filename = request.url
            ?.split("?")[0]
            .match(
              /\/models\/(face_landmarker\.task|hand_landmarker\.task|pose_landmarker_lite\.task|efficientdet_lite0\.tflite)$/,
            )?.[1];
          if (!filename) return next();
          try {
            const path = resolve(
              server.config.root,
              `public/models/${filename}`,
            );
            const stat = statSync(path);
            response.setHeader("Content-Type", "application/octet-stream");
            response.setHeader("Content-Length", stat.size);
            response.setHeader("Cache-Control", "no-cache");
            if (request.method === "HEAD") response.end();
            else createReadStream(path).pipe(response);
          } catch {
            response.statusCode = 404;
            response.setHeader("Content-Type", "text/plain; charset=utf-8");
            response.end(
              "Model missing. Run npm run prepare:models on the host.",
            );
          }
        });
        const worker = await context({
          entryPoints: ["src/inference.worker.ts"],
          outfile: "public/inference.js",
          bundle: true,
          format: "iife",
          platform: "browser",
          target: ["es2022"],
          minify: true,
          plugins: [
            {
              name: "worker-refresh",
              setup(build) {
                build.onEnd((result) => {
                  if (!result.errors.length)
                    server.ws.send({ type: "full-reload" });
                });
              },
            },
          ],
        });
        await worker.watch();
        server.httpServer?.once("close", () => {
          void worker.dispose();
        });
      },
    },
  ],
  base: "./",
});
