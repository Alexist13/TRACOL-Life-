// Musique : récupérer l'audio d'une vidéo YouTube avec yt-dlp (installé dans l'image Docker,
// mis à jour chaque nuit dans pb_data). Ici, les fonctions pures (testées par `npm test`) :
// contrôle de l'adresse, arguments de yt-dlp, lecture de ses réponses.

const HOTES = ["youtube.com", "www.youtube.com", "m.youtube.com", "music.youtube.com", "youtu.be"];

/**
 * Découpe une adresse http(s) (le moteur JavaScript de PocketBase n'a pas `URL`).
 * @returns {{ protocole: string, hote: string, chemin: string, params: Record<string, string> } | null}
 */
function decouper(adresse) {
  const m = String(adresse || "").trim().match(/^(https?):\/\/([^/?#:@]+)(?::\d+)?([^?#]*)(?:\?([^#]*))?(?:#.*)?$/i);
  if (!m) return null;
  const params = {};
  for (const p of (m[4] || "").split("&")) {
    if (!p) continue;
    const i = p.indexOf("=");
    const k = i < 0 ? p : p.slice(0, i);
    if (!(k in params)) params[k] = i < 0 ? "" : p.slice(i + 1);
  }
  return { protocole: m[1].toLowerCase(), hote: m[2].toLowerCase(), chemin: m[3] || "/", params };
}

/** Identifiant de vidéo YouTube (11 caractères) d'une adresse, ou null. */
function idVideo(adresse) {
  const u = decouper(adresse);
  if (!u || !HOTES.includes(u.hote)) return null;
  let id = "";
  if (u.hote === "youtu.be") id = u.chemin.slice(1).split("/")[0];
  else if (u.chemin === "/watch") id = u.params.v || "";
  else {
    const m = u.chemin.match(/^\/(shorts|live|embed)\/([^/]+)/);
    if (m) id = m[2];
  }
  return /^[A-Za-z0-9_-]{11}$/.test(id) ? id : null;
}

/**
 * Arguments pour télécharger l'audio seul (M4A de préférence : lu partout, iPhone compris ;
 * pas de conversion, donc pas besoin de ffmpeg).
 */
function argsTelechargement(id, dossier) {
  return [
    "--no-playlist",
    "--no-progress",
    "--no-warnings",
    "-f", "bestaudio[ext=m4a]/bestaudio[acodec^=mp4a]/bestaudio",
    "--max-filesize", "60M",
    "--js-runtimes", "node",
    "-o", `${dossier}/audio.%(ext)s`,
    "--no-simulate",
    "-j", // infos de la vidéo (JSON) sur la sortie, le fichier est quand même téléchargé
    "--",
    `https://www.youtube.com/watch?v=${id}`,
  ];
}

/** Arguments pour chercher des vidéos (sans rien télécharger). */
function argsRecherche(texte, n) {
  const q = String(texte || "").replace(/\s+/g, " ").trim().slice(0, 120);
  return ["--flat-playlist", "--no-warnings", "-J", "--js-runtimes", "node", "--", `ytsearch${n || 8}:${q}`];
}

/** Titre et artiste du morceau d'après les infos de la vidéo. */
function titreArtiste(info) {
  const i = info || {};
  if (i.track && (i.artist || i.creator)) return { titre: String(i.track), artiste: String(i.artist || i.creator).split(",")[0].trim() };
  let t = String(i.title || "").trim();
  // Retire ce qui ne fait pas partie du titre : (Official Video), [HD], | Lyrics…
  t = t
    .replace(/\s*[([][^)\]]*(official|officiel|video|vidéo|clip|audio|lyrics?|paroles|hd|4k|remaster(ed)?|live)[^)\]]*[)\]]/gi, "")
    .replace(/\s*\|.*$/, "")
    .trim();
  const m = t.match(/^(.+?)\s+[-–—]\s+(.+)$/);
  if (m) return { titre: m[2].trim(), artiste: m[1].trim() };
  const chaine = String(i.uploader || i.channel || "").replace(/\s*-\s*Topic$/i, "").replace(/VEVO$/i, "").trim();
  return { titre: t || "Morceau YouTube", artiste: chaine };
}

/** Résultats de recherche lisibles. */
function resultats(json) {
  const entrees = (json && Array.isArray(json.entries) ? json.entries : []).filter((e) => e && /^[A-Za-z0-9_-]{11}$/.test(e.id || ""));
  return entrees.map((e) => ({
    id: e.id,
    titre: String(e.title || ""),
    chaine: String(e.channel || e.uploader || ""),
    duree: Number(e.duration) || 0,
    miniature: `https://i.ytimg.com/vi/${e.id}/mqdefault.jpg`,
  }));
}

/** Message d'erreur compréhensible à partir de la sortie de yt-dlp. */
function erreurLisible(sortie) {
  const s = String(sortie || "");
  if (/File is larger than max-filesize/i.test(s)) return "Vidéo trop longue (fichier audio de plus de 60 Mo).";
  if (/Sign in to confirm|confirm you.?re not a bot/i.test(s)) return "YouTube demande une vérification (anti-robot) pour le NAS : réessaie plus tard.";
  if (/Video unavailable|Private video|members-only/i.test(s)) return "Vidéo indisponible (privée, supprimée ou réservée).";
  if (/age/i.test(s) && /restrict|confirm your age/i.test(s)) return "Vidéo soumise à une limite d'âge : impossible sans compte.";
  if (/Unable to download|HTTP Error|timed out|Temporary failure|resolve/i.test(s)) return "YouTube injoignable depuis le NAS pour l'instant.";
  const ligne = s.split("\n").reverse().find((l) => /ERROR/.test(l));
  return ligne ? ligne.replace(/^.*ERROR:\s*/, "").slice(0, 200) : "Échec du téléchargement.";
}

module.exports = { decouper, idVideo, argsTelechargement, argsRecherche, titreArtiste, resultats, erreurLisible };
