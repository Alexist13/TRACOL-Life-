// Service worker : met l'interface en cache pour un démarrage instantané depuis l'écran d'accueil.
// Les appels /api ne sont jamais mis en cache (données toujours fraîches).
import { immutable, assets } from "$app/manifest";
import { version } from "$app/environment";

const CACHE = `tracol-${version}`;
const FICHIERS = [...immutable, ...assets].map((f) => f.path);

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(FICHIERS)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((cles) => Promise.all(cles.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin || url.pathname.startsWith("/api") || url.pathname.startsWith("/_")) return;

  // Fichiers de l'interface : depuis le cache.
  if (FICHIERS.includes(url.pathname)) {
    event.respondWith(caches.match(url.pathname).then((r) => r || fetch(req)));
    return;
  }

  // Pages (navigation) : réseau d'abord pour avoir la dernière version, cache si hors ligne.
  if (req.mode === "navigate") {
    event.respondWith(
      fetch(req)
        .then((res) => {
          const copie = res.clone();
          caches.open(CACHE).then((c) => c.put("/index.html", copie));
          return res;
        })
        .catch(() => caches.match("/index.html").then((r) => r || Response.error())),
    );
  }
});
