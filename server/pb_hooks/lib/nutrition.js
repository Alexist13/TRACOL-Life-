// Calculs de l'alimentation, méthode des portions à la main. Fonctions pures, sans PocketBase,
// testées par `npm test`. Le code calcule : aucun chiffre ne vient d'ailleurs.
//
//   protéines  = une paume            légumes = un poing
//   féculents  = une main en coupe    gras    = un pouce
//   plaisir    = une unité (dessert, viennoiserie, chips, soda…)

const TYPES = ["proteines", "legumes", "feculents", "gras", "plaisir"];

const LIBELLES = {
  proteines: "protéines",
  legumes: "légumes",
  feculents: "féculents",
  gras: "matières grasses",
  plaisir: "plaisir",
};

// Estimations moyennes par portion (réglables dans le profil).
const KCAL_DEFAUT = { proteines: 120, legumes: 25, feculents: 110, gras: 90, plaisir: 200 };
const KCAL_ALCOOL = 120; // un verre (vin 12 cl, bière 25 cl, alcool fort 3 cl)

// Cibles d'une journée pour une perte de poids douce (réglables).
const CIBLES_DEFAUT = { proteines: 5, legumes: 6, feculents: 4, gras: 4, plaisir: 1 };

// Au restaurant ou à la cantine, on sous-estime presque toujours le gras (cuisson, sauces).
const COEF_GRAS_EXTERIEUR = 1.25;

// Poids de chaque critère dans le score sur 100.
const POIDS = { legumes: 30, proteines: 25, feculents: 15, gras: 15, plaisir: 15 };
const MALUS_ALCOOL_PAR_VERRE = 5;
const MALUS_ALCOOL_MAX = 20;

/** Nombre positif ou nul (les champs vides valent 0). */
function n(v) {
  const x = Number(v);
  return Number.isFinite(x) && x > 0 ? x : 0;
}

/** Arrondi à une décimale, sans -0. */
function r1(x) {
  return Math.round(x * 10) / 10 || 0;
}

/**
 * Réglages effectifs : valeurs par défaut complétées par ce que l'utilisateur a modifié.
 * @param {any} perso  contenu du champ JSON `cibles_portions` du profil (peut être vide)
 */
function reglages(perso) {
  const p = perso && typeof perso === "object" ? perso : {};
  const cibles = { ...CIBLES_DEFAUT };
  const kcal = { ...KCAL_DEFAUT };
  for (const t of TYPES) {
    if (p.cibles && Number.isFinite(Number(p.cibles[t])) && Number(p.cibles[t]) >= 0) cibles[t] = Number(p.cibles[t]);
    if (p.kcal && Number.isFinite(Number(p.kcal[t])) && Number(p.kcal[t]) >= 0) kcal[t] = Number(p.kcal[t]);
  }
  const coef = Number(p.coefGrasExterieur);
  return { cibles, kcal, coefGrasExterieur: Number.isFinite(coef) && coef >= 1 ? coef : COEF_GRAS_EXTERIEUR };
}

/**
 * Portions effectives d'un repas : au restaurant ou à la cantine, le gras est majoré.
 * @param {{ lieu?: string } & Record<string, any>} repas
 */
function portionsRepas(repas, regl = reglages()) {
  const exterieur = repas.lieu === "restaurant" || repas.lieu === "cantine";
  const out = {};
  for (const t of TYPES) out[t] = n(repas[t]);
  if (exterieur) out.gras = r1(out.gras * regl.coefGrasExterieur);
  return out;
}

/**
 * Totaux d'une journée.
 * @param {Array<Record<string, any>>} repas
 * @param {Array<{ type: string, quantite: number }>} boissons
 */
function totauxDuJour(repas, boissons, regl = reglages()) {
  const portions = {};
  for (const t of TYPES) portions[t] = 0;
  for (const r of repas || []) {
    const p = portionsRepas(r, regl);
    for (const t of TYPES) portions[t] += p[t];
  }
  for (const t of TYPES) portions[t] = r1(portions[t]);

  let alcool = 0;
  let cafe = 0;
  for (const b of boissons || []) {
    if (b.type === "alcool") alcool += n(b.quantite);
    else if (b.type === "cafe") cafe += n(b.quantite);
  }

  let kcal = alcool * KCAL_ALCOOL;
  for (const t of TYPES) kcal += portions[t] * regl.kcal[t];

  return { portions, alcool, cafe, kcal: Math.round(kcal), nbRepas: (repas || []).length };
}

/**
 * Score d'équilibre sur 100 et écarts principaux.
 * Récompense les légumes et les protéines atteints, pénalise les excès de féculents, de gras,
 * de plaisir et l'alcool. Une journée sans repas n'a pas de score (null).
 */
function scoreEquilibre(totaux, cibles = CIBLES_DEFAUT) {
  if (!totaux || totaux.nbRepas === 0) {
    return { score: null, ecarts: [{ type: "vide", texte: "aucun repas saisi", gravite: 1 }] };
  }
  const p = totaux.portions;
  const ecarts = [];

  // Atteindre la cible : proportionnel, plafonné à 100 %.
  const atteinte = (t) => {
    const c = cibles[t];
    if (!(c > 0)) return 1;
    const part = Math.min(1, p[t] / c);
    if (part < 1) ecarts.push({ type: t, texte: `${LIBELLES[t]} : ${fmt(p[t])}/${fmt(c)}`, gravite: (1 - part) * POIDS[t] });
    return part;
  };
  // Ne pas dépasser la cible : pleine note jusqu'à la cible, puis baisse avec l'excès.
  const plafond = (t, pente) => {
    const c = cibles[t];
    const exces = p[t] - c;
    if (exces <= 0) return 1;
    const part = Math.max(0, 1 - (exces / Math.max(c, 1)) * pente);
    ecarts.push({ type: t, texte: `${LIBELLES[t]} : ${fmt(p[t])}/${fmt(c)} (+${fmt(r1(exces))})`, gravite: (1 - part) * POIDS[t] });
    return part;
  };

  let score =
    POIDS.legumes * atteinte("legumes") +
    POIDS.proteines * atteinte("proteines") +
    POIDS.feculents * plafond("feculents", 1) +
    POIDS.gras * plafond("gras", 1) +
    POIDS.plaisir * plafond("plaisir", 0.5);

  if (totaux.alcool > 0) {
    const malus = Math.min(MALUS_ALCOOL_MAX, totaux.alcool * MALUS_ALCOOL_PAR_VERRE);
    score -= malus;
    ecarts.push({ type: "alcool", texte: `alcool : ${fmt(totaux.alcool)} verre${totaux.alcool > 1 ? "s" : ""}`, gravite: malus });
  }

  ecarts.sort((a, b) => b.gravite - a.gravite);
  return {
    score: Math.max(0, Math.min(100, Math.round(score))),
    ecarts: ecarts.slice(0, 2).map((e) => ({ ...e, gravite: r1(e.gravite) })),
  };
}

/** Bilan complet d'une journée (utilisé par la route et, plus tard, par le bilan du matin). */
function bilanJour(repas, boissons, persoCibles) {
  const regl = reglages(persoCibles);
  const totaux = totauxDuJour(repas, boissons, regl);
  return { ...totaux, cibles: regl.cibles, ...scoreEquilibre(totaux, regl.cibles) };
}

/** 2.5 → "2,5" ; 3 → "3". */
function fmt(x) {
  return String(r1(x)).replace(".", ",");
}

module.exports = {
  TYPES,
  LIBELLES,
  KCAL_DEFAUT,
  KCAL_ALCOOL,
  CIBLES_DEFAUT,
  COEF_GRAS_EXTERIEUR,
  reglages,
  portionsRepas,
  totauxDuJour,
  scoreEquilibre,
  bilanJour,
};
