import PocketBase from "pocketbase";

// Même origine que la page : en production PocketBase sert l'interface, en développement Vite
// renvoie /api vers PocketBase.
export const pb = new PocketBase(typeof window === "undefined" ? "http://127.0.0.1:8090" : window.location.origin);
pb.autoCancellation(false);

export const api = {
  version: () => pb.send("/api/tracol/version", { method: "GET" }),
};

/** Message d'erreur lisible en français. */
export function errMsg(e) {
  if (e?.status === 0) return "Serveur injoignable : es-tu sur le Wi-Fi de la maison ou connecté à Tailscale ?";
  if (e?.status === 400 && e?.url?.includes("auth-with-password")) return "E-mail ou mot de passe incorrect.";
  return e?.response?.message || e?.message || "Erreur inconnue";
}
