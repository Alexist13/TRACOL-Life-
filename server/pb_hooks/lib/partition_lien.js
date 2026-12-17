// Musique : contrôle d'un lien direct vers une partition. Fonction pure, testée par `npm test`.
// Chemin du module : celui de PocketBase sur le NAS, relatif dans les tests (Node).
const { decouper } = require(typeof __hooks !== "undefined" ? `${__hooks}/lib/youtube.js` : "./youtube.js");
const EXT = ["gp", "gp3", "gp4", "gp5", "gpx", "gp7", "gp8", "musicxml", "xml", "mxl", "cap"];

function lienPartition(adresse) {
  const u = decouper(adresse);
  if (!u) return { ok: false, erreur: "Adresse invalide." };
  if (u.protocole !== "https") return { ok: false, erreur: "Seuls les liens https sont acceptés." };
  const h = u.hote;
  // Pas de requête vers le réseau local depuis le NAS.
  if (h === "localhost" || h.endsWith(".local") || h.endsWith(".ts.net") || /^\d+\.\d+\.\d+\.\d+$/.test(h) || h.includes("[")) {
    return { ok: false, erreur: "Lien vers une adresse locale refusé." };
  }
  let base = u.chemin.split("/").pop() || "";
  try {
    base = decodeURIComponent(base);
  } catch (_) {}
  const ext = (base.match(/\.([a-z0-9]+)$/i) || [])[1];
  if (!ext || !EXT.includes(ext.toLowerCase())) {
    return { ok: false, erreur: "Ce lien ne mène pas à un fichier de partition (.gp, .gp5, .gpx, .musicxml…). Ouvre la page, télécharge le fichier puis choisis-le dans « Partition »." };
  }
  return { ok: true, url: String(adresse).trim(), nom: base.replace(/[^\p{L}\p{N}. _-]/gu, "").slice(-80) || `partition.${ext}` };
}

module.exports = { lienPartition, EXT };
