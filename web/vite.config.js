import adapter from "@sveltejs/adapter-static";
import { sveltekit } from "@sveltejs/kit/vite";
import { defineConfig } from "vite";

// En développement, l'API PocketBase tourne à part (npm run dev:pb à la racine du dépôt).
const PB = "http://127.0.0.1:8090";

export default defineConfig({
  plugins: [
    sveltekit({
      compilerOptions: {
        runes: ({ filename }) => (filename.split(/[/\\]/).includes("node_modules") ? undefined : true),
      },
      // Appli d'une seule page servie par PocketBase (qui renvoie index.html pour les adresses inconnues).
      adapter: adapter({ fallback: "index.html" }),
      version: { name: process.env.BUILD_ID || "dev" },
    }),
  ],
  server: {
    proxy: { "/api": PB, "/_": PB },
  },
});
