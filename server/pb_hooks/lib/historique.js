// Historique de l'alimentation sur une semaine ou un mois : moyennes, régularité, écarts récurrents.
// Fonctions pures, testées par `npm test`. Les chiffres viennent des bilans calculés par lib/nutrition.js.

const LIBELLES = { proteines: "protéines", legumes: "légumes", feculents: "féculents", gras: "matières grasses", plaisir: "plaisir" };
const MANQUE = ["legumes", "proteines"]; // on cherche à les atteindre
const EXCES = ["feculents", "gras", "plaisir"]; // on cherche à ne pas les dépasser
const r1 = (x) => Math.round(x * 10) / 10 || 0;
const fr = (x) => String(r1(x)).replace(".", ",");

/**
 * Résumé d'une période.
 * @param {{ jour: string, nbRepas: number, score: number|null, kcal: number, alcool: number,
 *   portions: Record<string, number>, cibles: Record<string, number>, exterieur?: number }[]} jours
 *   un bilan par jour de la période (jours sans repas compris)
 */
function resumePeriode(jours) {
  const saisis = jours.filter((j) => j.nbRepas > 0);
  const n = saisis.length;
  const moyenne = (f) => (n ? r1(saisis.reduce((s, j) => s + f(j), 0) / n) : null);
  const scores = saisis.map((j) => j.score).filter((s) => s != null);
  const portions = {};
  for (const t of Object.keys(LIBELLES)) portions[t] = moyenne((j) => j.portions[t] || 0);
  const ecarts = [];
  if (n >= 3) {
    for (const t of MANQUE) {
      const k = saisis.filter((j) => (j.portions[t] || 0) < j.cibles[t]).length;
      if (k * 2 >= n) ecarts.push({ type: t, jours: k, texte: `${cap(LIBELLES[t])} sous la cible ${k} jour${k > 1 ? "s" : ""} sur ${n}.` });
    }
    for (const t of EXCES) {
      const k = saisis.filter((j) => (j.portions[t] || 0) > j.cibles[t]).length;
      if (k * 2 >= n) ecarts.push({ type: t, jours: k, texte: `${cap(LIBELLES[t])} au-dessus de la cible ${k} jour${k > 1 ? "s" : ""} sur ${n}.` });
    }
    const alcoolJours = saisis.filter((j) => j.alcool > 0).length;
    if (alcoolJours * 2 >= n) ecarts.push({ type: "alcool", jours: alcoolJours, texte: `Alcool ${alcoolJours} jour${alcoolJours > 1 ? "s" : ""} sur ${n}.` });
    ecarts.sort((a, b) => b.jours - a.jours);
  }
  // Cibles respectées : score ≥ 70 au moins 5 jours sur 7 (sert à la suggestion d'ajustement).
  const bons = scores.filter((s) => s >= 70).length;
  return {
    nbJours: jours.length,
    joursSaisis: n,
    scoreMoyen: scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : null,
    kcalMoyen: n ? Math.round(saisis.reduce((s, j) => s + j.kcal, 0) / n) : null,
    portions,
    repasExterieur: jours.reduce((s, j) => s + (j.exterieur || 0), 0),
    alcool: r1(jours.reduce((s, j) => s + (j.alcool || 0), 0)),
    ecarts,
    ciblesRespectees: n >= 5 && bons / n >= 5 / 7,
  };
}

const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

/** Phrase de synthèse : « 6 jours notés sur 7, score moyen 74/100, 2 repas dehors, 3 verres. » */
function phrase(r) {
  if (!r.joursSaisis) return "Aucun repas noté sur cette période.";
  const morceaux = [`${r.joursSaisis} jour${r.joursSaisis > 1 ? "s" : ""} noté${r.joursSaisis > 1 ? "s" : ""} sur ${r.nbJours}`];
  if (r.scoreMoyen != null) morceaux.push(`score moyen ${r.scoreMoyen}/100`);
  if (r.repasExterieur) morceaux.push(`${r.repasExterieur} repas dehors`);
  morceaux.push(r.alcool ? `${fr(r.alcool)} verre${r.alcool > 1 ? "s" : ""} d'alcool` : "pas d'alcool");
  return morceaux.join(", ") + ".";
}

/** Cibles et kcal par portion saisies dans les réglages : valeurs validées ou erreur (texte). */
function validerReglages(b) {
  const out = { cibles: {}, kcal: {} };
  for (const t of Object.keys(LIBELLES)) {
    const c = Number(b && b.cibles ? b.cibles[t] : NaN);
    const k = Number(b && b.kcal ? b.kcal[t] : NaN);
    if (!(c >= 0 && c <= 20) || Math.round(c * 2) !== c * 2) return { erreur: `Cible ${LIBELLES[t]} : entre 0 et 20, par demi-portion.` };
    if (!(k >= 0 && k <= 1000)) return { erreur: `Kcal par portion de ${LIBELLES[t]} : entre 0 et 1000.` };
    out.cibles[t] = c;
    out.kcal[t] = Math.round(k);
  }
  return out;
}

/**
 * Suggestion d'ajustement (jamais appliquée seule : l'utilisateur valide).
 * Priorité à l'ajustement de l'objectif de poids s'il y en a un ; sinon, si la tendance n'a pas baissé
 * en 14 jours alors que les cibles sont respectées, proposer 1 portion de féculents (ou de gras) en moins.
 * @param {{ ciblesRespectees: boolean, variation14: number|null, cibles: Record<string, number>, ajustementObjectif?: any }} d
 */
function suggestion(d) {
  if (d.ajustementObjectif) return { cibles: d.ajustementObjectif.cibles, texte: d.ajustementObjectif.texte };
  if (!d.ciblesRespectees || d.variation14 == null || d.variation14 < 0) return null;
  const type = d.cibles.feculents - 1 >= 2 ? "feculents" : d.cibles.gras - 1 >= 2 ? "gras" : null;
  if (!type) return null;
  const quoi = type === "feculents" ? "1 main de féculents par jour" : "1 pouce de matières grasses par jour";
  const evol = d.variation14 > 0 ? `a pris ${fr(d.variation14)} kg` : "n'a pas bougé";
  return {
    cibles: { ...d.cibles, [type]: d.cibles[type] - 1 },
    texte: `Ta tendance ${evol} en 14 jours alors que tu respectes tes cibles : essaie ${quoi} en moins.`,
  };
}

module.exports = { resumePeriode, phrase, validerReglages, suggestion };
