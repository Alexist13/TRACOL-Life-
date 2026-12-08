// Analyse de photo par Claude (API d'Anthropic, EN LIGNE) : seulement si l'utilisateur le choisit,
// et seulement si une clé est enregistrée dans le .env du NAS (ANTHROPIC_API_KEY, jamais dans Git).
// Appel HTTP direct : le moteur JS de PocketBase ne peut pas charger le SDK officiel.
const V = require(`${__hooks}/lib/vision.js`);

const modele = () => $os.getenv("CLAUDE_MODELE") || "claude-opus-5-5";

function configure() {
  return !!$os.getenv("ANTHROPIC_API_KEY");
}

/** Envoie une requête Messages API ; renvoie la réponse JSON ou lève une erreur lisible. */
function envoyer(corps) {
  if (!configure()) throw new Error("aucune clé Claude n'est enregistrée sur le NAS");
  let rep;
  try {
    rep = $http.send({
      url: "https://api.anthropic.com/v1/messages",
      method: "POST",
      body: JSON.stringify(corps),
      headers: {
        "content-type": "application/json",
        "x-api-key": $os.getenv("ANTHROPIC_API_KEY"),
        "anthropic-version": "2026-10-21",
        "anthropic-beta": "server-side-fallback-2026-07-01",
      },
      timeout: 120,
    });
  } catch (err) {
    throw new Error("Claude ne répond pas (" + err + ")");
  }
  if (rep.statusCode === 401) throw new Error("la clé Claude est refusée (à vérifier ou à remplacer)");
  if (rep.statusCode !== 200) {
    const msg = rep.json && rep.json.error ? rep.json.error.message : "";
    throw new Error("Claude a répondu " + rep.statusCode + (msg ? " : " + msg : ""));
  }
  return rep.json;
}

/** @returns {{ plats: string, confiance: string, portions: Record<string, number>, modele: string }} */
function analyser(imageBase64) {
  const json = envoyer(V.requeteClaude(modele(), imageBase64));
  return { ...V.lireReponse(V.texteClaude(json)), modele: (json && json.model) || modele() };
}

/** Description d'un repas → portions. */
function estimer(description) {
  const json = envoyer(V.requeteClaudeTexte(modele(), description));
  return { ...V.lireReponse(V.texteClaude(json)), description, modele: (json && json.model) || modele() };
}

/** Réponse texte (avis nutrition). @returns {{ texte: string, modele: string }} */
function discuter(corps) {
  const json = envoyer(corps);
  return { texte: V.texteClaude(json), modele: (json && json.model) || corps.model };
}

module.exports = { configure, analyser, estimer, discuter, modele };
