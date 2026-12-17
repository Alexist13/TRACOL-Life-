// Musique : lancement de yt-dlp sur le NAS (partie non pure ; la logique est dans youtube.js).
const Y = require(`${__hooks}/lib/youtube.js`);

/** yt-dlp le plus récent : copie mise à jour chaque nuit dans pb_data, sinon celle de l'image. */
function ytdlp() {
  const maj = `${$app.dataDir()}/outils/yt-dlp`;
  try {
    $os.stat(maj);
    return maj;
  } catch (_) {}
  try {
    $os.stat("/usr/local/bin/yt-dlp");
    return "/usr/local/bin/yt-dlp";
  } catch (_) {}
  return "";
}

/**
 * Lance yt-dlp ; sorties dans des fichiers du dossier (le shell ne reçoit les arguments que
 * comme paramètres positionnels, jamais dans le texte de la commande).
 * @returns {{ ok: boolean, sortie: string, erreurs: string }}
 */
function lancer(dossier, args, secondes) {
  const exe = ytdlp();
  if (!exe) throw new BadRequestError("yt-dlp n'est pas installé sur ce serveur (il l'est dans l'image Docker du NAS).");
  const script = 'd="$1"; s="$2"; shift 2; timeout "$s" python3 "$@" >"$d/sortie.txt" 2>"$d/erreurs.txt"';
  let ok = true;
  try {
    $os.cmd("sh", "-c", script, "sh", dossier, String(secondes), exe, ...args).run();
  } catch (_) {
    ok = false;
  }
  const lire = (n) => {
    try {
      return toString($os.readFile(`${dossier}/${n}`));
    } catch (_) {
      return "";
    }
  };
  return { ok, sortie: lire("sortie.txt"), erreurs: lire("erreurs.txt") };
}

/** Dossier de travail temporaire. */
function dossierTemp() {
  const d = `${$os.tempDir()}/musique-${$security.randomString(12)}`;
  $os.mkdirAll(d, 0o700);
  return d;
}

function chercher(texte) {
  const dossier = dossierTemp();
  try {
    const r = lancer(dossier, Y.argsRecherche(texte, 8), 60);
    if (!r.ok) throw new BadRequestError(Y.erreurLisible(r.erreurs));
    return Y.resultats(JSON.parse(r.sortie));
  } finally {
    $os.removeAll(dossier);
  }
}

/** Télécharge l'audio et crée le morceau. */
function importer(owner, adresse) {
  const id = Y.idVideo(adresse);
  if (!id) throw new BadRequestError("Adresse YouTube non reconnue (youtube.com/watch?v=…, youtu.be/…).");
  const dossier = dossierTemp();
  try {
    const r = lancer(dossier, Y.argsTelechargement(id, dossier), 300);
    const fichier = $os.readDir(dossier).map((f) => f.name()).find((n) => /^audio\.[a-z0-9]+$/.test(n) && !/\.part$/.test(n));
    if (!r.ok || !fichier) throw new BadRequestError(Y.erreurLisible(r.erreurs));
    let info = {};
    try {
      info = JSON.parse(r.sortie.trim().split("\n").pop());
    } catch (_) {}
    const { titre, artiste } = Y.titreArtiste(info);
    const col = $app.findCollectionByNameOrId("mus_morceaux");
    const rec = new Record(col);
    rec.set("owner", owner);
    rec.set("titre", titre.slice(0, 120));
    rec.set("artiste", artiste.slice(0, 120));
    rec.set("sections", []);
    rec.set("synchro", []);
    rec.set("vitesse_cible", 100);
    rec.set("notes", `Source : https://youtu.be/${id}`);
    const f = $filesystem.fileFromPath(`${dossier}/${fichier}`);
    f.name = `${titre.replace(/[^\p{L}\p{N} _-]/gu, "").trim().slice(0, 60) || "audio"}.${fichier.split(".").pop()}`;
    rec.set("audio", f);
    $app.save(rec);
    return { id: rec.id, titre, artiste };
  } finally {
    $os.removeAll(dossier);
  }
}

/** Mise à jour de yt-dlp (YouTube change souvent) : copie dans pb_data puis -U. */
function mettreAJour() {
  const dossier = `${$app.dataDir()}/outils`;
  const cible = `${dossier}/yt-dlp`;
  try {
    $os.stat(cible);
  } catch (_) {
    try {
      $os.stat("/usr/local/bin/yt-dlp");
    } catch (_) {
      return; // pas installé (développement)
    }
    $os.mkdirAll(dossier, 0o755);
    $os.writeFile(cible, $os.readFile("/usr/local/bin/yt-dlp"), 0o755);
  }
  try {
    $os.cmd("timeout", "120", "python3", cible, "-U").run();
  } catch (e) {
    console.log("yt-dlp -U :", e);
  }
}

module.exports = { chercher, importer, mettreAJour };
