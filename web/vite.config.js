import { defineConfig } from "vite";
import { svelte } from "@sveltejs/vite-plugin-svelte";
import { readFileSync } from "node:fs";

// Identifiant de version : change à chaque build → le service worker se met à jour
// et la PWA installée récupère la nouvelle version à la prochaine ouverture.
const BUILD_ID = process.env.BUILD_ID || new Date().toISOString().slice(0, 16).replace(/[-:T]/g, "");

function serviceWorker() {
  return {
    name: "tracol-service-worker",
    apply: "build",
    generateBundle() {
      const source = readFileSync(new URL("./src/sw.js", import.meta.url), "utf8").replaceAll("__BUILD_ID__", BUILD_ID);
      this.emitFile({ type: "asset", fileName: "sw.js", source });
    },
  };
}

export default defineConfig({
  plugins: [svelte(), serviceWorker()],
  define: { __BUILD_ID__: JSON.stringify(BUILD_ID) },
  server: {
    proxy: {
      "/api": "http://127.0.0.1:8090",
      "/_": "http://127.0.0.1:8090",
    },
  },
});
