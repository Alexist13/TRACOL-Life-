// IA locale : Ollama sur le PC de la maison (utilise $http et $os : pas testé par npm test).
// Rien ne sort de la maison : la photo va du NAS au PC, la réponse revient au NAS.
const V = require(`${__hooks}/lib/vision.js`);

// PC de la maison par défaut ; réglable par OLLAMA_URL (fichier .env du NAS ; « aucun » = désactivé).
const url = () => {
  const u = String($os.getenv("OLLAMA_URL") || "http://192.168.1.62:11434").replace(/\/$/, "");
  return u === "aucun" ? "" : u;
};
const modele = () => $os.getenv("OLLAMA_MODELE_VISION") || "qwen2.5vl:7b";

function configure() {
  return !!url();
}

/** Le PC répond-il ? (3 secondes au plus : s'il est éteint, on n'attend pas) */
function disponible() {
  if (!configure()) return false;
  try {
    return $http.send({ url: url() + "/api/version", method: "GET", timeout: 3 }).statusCode === 200;
  } catch (_) {
    return false;
  }
}

// Lanceur installé sur le PC (deploy/pc/lanceur-ollama.ps1) : même machine qu'Ollama, port 11435.
// Réglable par LANCEUR_URL (« aucun » = désactivé).
const urlLanceur = () => {
  const v = $os.getenv("LANCEUR_URL");
  if (v) return v === "aucun" ? "" : v.replace(/\/$/, "");
  const m = /^(https?:\/\/[^/:]+)/.exec(url());
  return m ? m[1] + ":11435" : "";
};

/**
 * État de l'IA locale, pour l'indicateur :
 *  « pret » : Ollama répond ; « arrete » : le PC répond (lanceur) mais pas Ollama ;
 *  « injoignable » : PC éteint, en veille ou lanceur pas installé ; « desactive ».
 */
function etat() {
  if (!configure()) return { etat: "desactive", lanceur: false };
  if (disponible()) return { etat: "pret", lanceur: !!urlLanceur() };
  if (urlLanceur()) {
    try {
      if ($http.send({ url: urlLanceur() + "/etat", method: "GET", timeout: 3 }).statusCode === 200) return { etat: "arrete", lanceur: true };
    } catch (_) {}
  }
  return { etat: "injoignable", lanceur: !!urlLanceur() };
}

/** Demande au lanceur du PC de démarrer Ollama. @returns {{ ok: boolean, message: string }} */
function lancer() {
  if (!configure()) return { ok: false, message: "IA locale désactivée." };
  if (disponible()) return { ok: true, message: "Ollama tournait déjà." };
  if (!urlLanceur()) return { ok: false, message: "Lanceur désactivé." };
  let rep;
  try {
    rep = $http.send({ url: urlLanceur() + "/lancer", method: "POST", body: "", timeout: 75 });
  } catch (_) {
    return { ok: false, message: "Le PC ne répond pas : éteint, en veille, ou lanceur pas installé." };
  }
  if (rep.statusCode === 403) return { ok: false, message: "Le PC refuse la demande (adresse du NAS non autorisée)." };
  const r = rep.json || {};
  if (r.ok && disponible()) return { ok: true, message: "Ollama est lancé." };
  return { ok: false, message: r.message || "Ollama n'a pas démarré." };
}

/**
 * Analyse une photo (JPEG en base64). Lève une erreur lisible en cas d'échec.
 * @returns {{ plats: string, confiance: string, portions: Record<string, number>, modele: string }}
 */
function analyser(imageBase64) {
  let rep;
  try {
    // Jusqu'à 3 minutes : le premier appel charge le modèle dans la carte graphique.
    rep = $http.send({ url: url() + "/api/chat", method: "POST", body: JSON.stringify(V.requete(modele(), imageBase64)), headers: { "Content-Type": "application/json" }, timeout: 180 });
  } catch (err) {
    throw new Error("le PC ne répond pas (" + err + ")");
  }
  if (rep.statusCode === 404) throw new Error(`le modèle ${modele()} n'est pas installé sur le PC (ollama pull ${modele()})`);
  if (rep.statusCode !== 200) throw new Error("Ollama a répondu " + rep.statusCode + (rep.json && rep.json.error ? " : " + rep.json.error : ""));
  const contenu = rep.json && rep.json.message ? rep.json.message.content : "";
  return { ...V.lireReponse(contenu), modele: modele() };
}

/** Description d'un repas → portions (même modèle que la photo). */
function estimer(description) {
  let rep;
  try {
    rep = $http.send({ url: url() + "/api/chat", method: "POST", body: JSON.stringify(V.requeteTexte(modele(), description)), headers: { "Content-Type": "application/json" }, timeout: 180 });
  } catch (err) {
    throw new Error("le PC ne répond pas (" + err + ")");
  }
  if (rep.statusCode === 404) throw new Error(`le modèle ${modele()} n'est pas installé sur le PC (ollama pull ${modele()})`);
  if (rep.statusCode !== 200) throw new Error("Ollama a répondu " + rep.statusCode + (rep.json && rep.json.error ? " : " + rep.json.error : ""));
  const contenu = rep.json && rep.json.message ? rep.json.message.content : "";
  return { ...V.lireReponse(contenu), description, modele: modele() };
}

const modeleTexte = () => $os.getenv("OLLAMA_MODELE_TEXTE") || "gpt-oss:20b";

/** Conversation texte (avis nutrition) avec le modèle texte du PC. @returns {{ texte: string, modele: string }} */
function discuter(corps) {
  let rep;
  try {
    rep = $http.send({ url: url() + "/api/chat", method: "POST", body: JSON.stringify(corps), headers: { "Content-Type": "application/json" }, timeout: 240 });
  } catch (err) {
    throw new Error("le PC ne répond pas (" + err + ")");
  }
  if (rep.statusCode === 404) throw new Error(`le modèle ${corps.model} n'est pas installé sur le PC (ollama pull ${corps.model})`);
  if (rep.statusCode !== 200) throw new Error("Ollama a répondu " + rep.statusCode + (rep.json && rep.json.error ? " : " + rep.json.error : ""));
  const texte = rep.json && rep.json.message ? rep.json.message.content : "";
  if (!texte) throw new Error("réponse vide du PC");
  return { texte, modele: corps.model };
}

/** Photo d'un repas enregistré, en base64. */
function photoDuRepas(rec) {
  const nom = rec.getString("photo");
  if (!nom) throw new Error("pas de photo");
  const fs = $app.newFilesystem();
  try {
    const r = fs.getReader(rec.baseFilesPath() + "/" + nom);
    try {
      return V.base64(toBytes(r, 15 * 1024 * 1024));
    } finally {
      r.close();
    }
  } finally {
    fs.close();
  }
}

module.exports = { configure, disponible, etat, lancer, analyser, estimer, discuter, photoDuRepas, modele, modeleTexte };
