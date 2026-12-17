import { readFileSync } from "node:fs";
import path from "node:path";
import { defineConfig, type Plugin } from "vitest/config";

const ORT_FILES = ["ort-wasm-simd-threaded.wasm", "ort-wasm-simd-threaded.mjs"];

function ortAssets(): Plugin {
  const srcDir = path.resolve("node_modules/onnxruntime-web/dist");
  return {
    name: "ort-assets",
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const url = req.url?.split("?")[0] ?? "";
        const name = url.startsWith("/ort/") ? url.slice("/ort/".length) : "";
        if (!ORT_FILES.includes(name)) {
          next();
          return;
        }
        res.setHeader("Content-Type", name.endsWith(".wasm") ? "application/wasm" : "text/javascript");
        res.end(readFileSync(path.join(srcDir, name)));
      });
    },
    generateBundle() {
      for (const name of ORT_FILES) {
        this.emitFile({
          type: "asset",
          fileName: `ort/${name}`,
          source: readFileSync(path.join(srcDir, name)),
        });
      }
    },
  };
}

export default defineConfig({
  base: "/",
  plugins: [ortAssets()],
  build: {
    target: "es2022",
    chunkSizeWarningLimit: 3000,
  },
  test: {
    environment: "node",
    include: ["test/**/*.test.ts"],
  },
});
