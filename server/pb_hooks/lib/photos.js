// Choix du moteur d'analyse d'une photo de repas : le PC (Ollama, local) ou Claude (en ligne).
// Le PC n'est pas allumé en permanence : par défaut, s'il ne répond pas, on demande quoi faire
// (attendre le PC, ou Claude si une clé est enregistrée).
const O = require(`${__hooks}/lib/ollama.js`);
const C = require(`${__hooks}/lib/claude.js`);

const MSG_ATTENTE = "Le PC (Ollama) n'est pas allumé : la photo sera analysée dès qu'il répondra, et tu recevras une notification. En attendant, tu peux noter les portions toi-même.";

/** État des deux moteurs et préférence de l'utilisateur. */
function etat(user) {
  return { pc: { configure: O.configure(), disponible: O.disponible(), modele: O.modele() }, claude: { configure: C.configure(), modele: C.modele() }, preference: user.getString("analyse_photo") || "demander" };
}

/**
 * @param {any} user
 * @param {string} image  JPEG en base64
 * @param {"auto"|"pc"|"claude"} moteur
 * @returns {{ proposition?: any, attente?: boolean, choix?: boolean, message?: string }}
 */
function analyser(user, image, moteur) {
  const pref = user.getString("analyse_photo") || "demander";
  if (moteur === "claude" || (moteur === "auto" && pref === "claude" && C.configure())) {
    try {
      return { proposition: { ...C.analyser(image), moteur: "claude" } };
    } catch (err) {
      throw new BadRequestError("Analyse par Claude impossible : " + (err.message || err) + ".");
    }
  }
  if (O.disponible()) {
    try {
      return { proposition: { ...O.analyser(image), moteur: "pc" } };
    } catch (err) {
      return { attente: true, message: "Analyse par le PC impossible : " + (err.message || err) + ". On réessaiera plus tard." };
    }
  }
  // PC éteint : on propose Claude seulement si l'utilisateur veut qu'on lui demande et qu'une clé existe.
  if (moteur === "auto" && pref === "demander") return { attente: true, choix: C.configure(), message: MSG_ATTENTE };
  return { attente: true, message: MSG_ATTENTE };
}

const MSG_ATTENTE_TEXTE = "Le PC (Ollama) n'est pas allumé : la description sera estimée dès qu'il répondra (enregistre le repas), et tu recevras une notification. Tu peux aussi noter les portions toi-même.";

/**
 * Estimation des portions à partir de la description du repas (écrite ou corrigée par l'utilisateur).
 * Mêmes règles que la photo : le PC d'abord, Claude seulement si l'utilisateur le choisit.
 * @param {"auto"|"pc"|"claude"} moteur
 */
function estimer(user, description, moteur) {
  const pref = user.getString("analyse_photo") || "demander";
  if (moteur === "claude" || (moteur === "auto" && pref === "claude" && C.configure())) {
    try {
      return { proposition: { ...C.estimer(description), moteur: "claude", depuis: "description" } };
    } catch (err) {
      throw new BadRequestError("Estimation par Claude impossible : " + (err.message || err) + ".");
    }
  }
  if (O.disponible()) {
    try {
      return { proposition: { ...O.estimer(description), moteur: "pc", depuis: "description" } };
    } catch (err) {
      return { attente: true, message: "Estimation par le PC impossible : " + (err.message || err) + ". On réessaiera plus tard." };
    }
  }
  if (moteur === "auto" && pref === "demander") return { attente: true, choix: C.configure(), message: MSG_ATTENTE_TEXTE };
  return { attente: true, message: MSG_ATTENTE_TEXTE };
}

module.exports = { etat, analyser, estimer };
