// Photo de l'assiette : l'IA locale (Ollama sur le PC) PROPOSE des portions, l'utilisateur valide,
// le code calcule (kcal, score). Fonctions pures, testées par `npm test`.

const TYPES = ["proteines", "legumes", "feculents", "gras", "plaisir"];

const CONSIGNE = `Tu es un assistant de nutrition. On te montre la photo d'un repas (souvent cuisine maison française ou vietnamienne).
Estime les portions avec la méthode de la main, pour UNE personne (l'assiette ou le bol au premier plan) :
- proteines : en paumes (1 paume = environ 100 g de viande, poisson, tofu, 2 œufs) ;
- legumes : en poings (1 poing = environ 80 g de légumes, crudités, herbes, soupe de légumes) ;
- feculents : en mains en coupe (1 main = un petit bol de riz, nouilles, pain, pommes de terre) ;
- gras : en pouces (1 pouce = une cuillère à soupe d'huile, beurre, sauce grasse ; une friture compte 1 à 2 pouces) ;
- plaisir : en unités (dessert, gâteau, bonbon, boisson sucrée ; 0 sinon).
Utilise des multiples de 0,5. Si tu ne vois pas un type d'aliment, mets 0.
Réponds uniquement en JSON avec : plats (courte description en français), proteines, legumes, feculents, gras, plaisir, confiance ("faible", "moyenne" ou "bonne").`;

/** Schéma de réponse imposé à Ollama (sorties structurées). */
const SCHEMA = {
  type: "object",
  properties: {
    plats: { type: "string" },
    proteines: { type: "number" },
    legumes: { type: "number" },
    feculents: { type: "number" },
    gras: { type: "number" },
    plaisir: { type: "number" },
    confiance: { type: "string", enum: ["faible", "moyenne", "bonne"] },
  },
  required: ["plats", "proteines", "legumes", "feculents", "gras", "plaisir", "confiance"],
};

/** Même schéma pour Claude (sorties structurées : additionalProperties obligatoire). */
const SCHEMA_CLAUDE = { ...SCHEMA, additionalProperties: false };

/**
 * Corps de la requête Messages API de Claude (en ligne : utilisé seulement si l'utilisateur le choisit).
 * Effort bas : tâche simple. Repli automatique sur un autre modèle si celui-ci refuse.
 */
function requeteClaude(modele, imageBase64) {
  return {
    model: modele,
    max_tokens: 2000,
    system: CONSIGNE,
    output_config: { effort: "low", format: { type: "json_schema", schema: SCHEMA_CLAUDE } },
    fallbacks: "default",
    messages: [
      {
        role: "user",
        content: [
          { type: "image", source: { type: "base64", media_type: "image/jpeg", data: imageBase64 } },
          { type: "text", text: "Estime les portions de ce repas." },
        ],
      },
    ],
  };
}

/** Texte JSON de la réponse de Claude ; erreur lisible si refus ou réponse coupée. */
function texteClaude(rep) {
  if (!rep || !Array.isArray(rep.content)) throw new Error("réponse de Claude illisible");
  if (rep.stop_reason === "refusal") throw new Error("Claude a refusé d'analyser cette photo");
  if (rep.stop_reason === "max_tokens") throw new Error("réponse de Claude incomplète");
  const bloc = rep.content.find((b) => b && b.type === "text");
  if (!bloc) throw new Error("réponse de Claude vide");
  return bloc.text;
}

/** Corps de la requête /api/chat d'Ollama. */
function requete(modele, imageBase64) {
  return {
    model: modele,
    stream: false,
    format: SCHEMA,
    keep_alive: "2m", // libère vite la mémoire graphique (gpt-oss:20b doit pouvoir revenir)
    options: { temperature: 0.1 },
    messages: [
      { role: "system", content: CONSIGNE },
      { role: "user", content: "Estime les portions de ce repas.", images: [imageBase64] },
    ],
  };
}

const demi = (x) => Math.round(x * 2) / 2;

/**
 * Lit et vérifie la réponse du modèle. Toute valeur douteuse est ramenée dans des bornes sûres
 * (0 à 8 par type, au demi près) : le modèle propose, il ne décide pas.
 * @returns {{ plats: string, confiance: string, portions: Record<string, number> }}
 */
function lireReponse(texte) {
  let o;
  try {
    o = typeof texte === "string" ? JSON.parse(texte.replace(/^[^{]*/, "").replace(/[^}]*$/, "")) : texte;
  } catch (_) {
    throw new Error("réponse de l'IA illisible");
  }
  if (!o || typeof o !== "object") throw new Error("réponse de l'IA illisible");
  const portions = {};
  for (const t of TYPES) {
    const v = Number(String(o[t] ?? 0).replace(",", "."));
    portions[t] = Number.isFinite(v) ? Math.max(0, Math.min(8, demi(v))) : 0;
  }
  if (TYPES.every((t) => portions[t] === 0)) throw new Error("l'IA n'a reconnu aucun aliment sur la photo");
  const confiance = ["faible", "moyenne", "bonne"].includes(o.confiance) ? o.confiance : "faible";
  return { plats: String(o.plats || "").trim().slice(0, 200), confiance, portions };
}

const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

/** Encodage base64 d'un tableau d'octets (le moteur JS de PocketBase n'a pas btoa). */
function base64(octets) {
  let s = "";
  const n = octets.length;
  for (let i = 0; i < n; i += 3) {
    const a = octets[i] & 255, b = i + 1 < n ? octets[i + 1] & 255 : 0, c = i + 2 < n ? octets[i + 2] & 255 : 0;
    const x = (a << 16) | (b << 8) | c;
    s += ALPHABET[(x >> 18) & 63] + ALPHABET[(x >> 12) & 63] + (i + 1 < n ? ALPHABET[(x >> 6) & 63] : "=") + (i + 2 < n ? ALPHABET[x & 63] : "=");
  }
  return s;
}

/** Texte de notification une fois la photo analysée. */
function texteProposition(p) {
  const U = { proteines: "paume", legumes: "poing", feculents: "main", gras: "pouce", plaisir: "plaisir" };
  const fr = (x) => String(x).replace(".", ",");
  const morceaux = TYPES.filter((t) => p.portions[t] > 0).map((t) => `${fr(p.portions[t])} ${U[t]}${p.portions[t] >= 2 && t !== "plaisir" ? "s" : ""}`);
  return `${p.plats ? p.plats + " : " : ""}${morceaux.join(", ")}. Touche pour vérifier et valider.`;
}

module.exports = { TYPES, CONSIGNE, SCHEMA, requete, requeteClaude, texteClaude, lireReponse, base64, texteProposition };
