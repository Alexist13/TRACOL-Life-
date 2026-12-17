import adapter from "@sveltejs/adapter-static";
import { sveltekit } from "@sveltejs/kit/vite";
import { alphaTab } from "@coderline/alphatab-vite";
import { defineConfig } from "vite";
import fs from "node:fs";

// Partitions (module Musique) : police musicale et banque de sons d'alphaTab, copiées dans
// static/alphatab (non suivi par Git) avant que SvelteKit ne liste les fichiers statiques ; le
// service worker les garde ainsi pour jouer hors ligne.
const AT = "node_modules/@coderline/alphatab/dist";
fs.mkdirSync("static/alphatab", { recursive: true });
for (const [src, dst] of [["font/Bravura.woff2", "Bravura.woff2"], ["font/Bravura.woff", "Bravura.woff"], ["font/Bravura-OFL.txt", "Bravura-OFL.txt"], ["soundfont/sonivox.sf2", "sonivox.sf2"], ["soundfont/LICENSE", "sonivox-LICENSE.txt"]]) {
  fs.copyFileSync(`${AT}/${src}`, `static/alphatab/${dst}`);
}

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
    // Partitions : travailleurs de rendu et de son d'alphaTab emballés (fichiers copiés ci-dessus).
    alphaTab({ assetOutputDir: false }),
  ],
  server: {
    proxy: { "/api": PB, "/_": PB },
  },
});
