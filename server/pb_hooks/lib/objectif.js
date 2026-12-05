// Objectif de perte de poids : progression, date estimée et ajustement des portions selon le
// rythme réellement observé. Fonctions pures, testées par `npm test`.
//
// Les portions s'ajustent d'après ce que fait vraiment la balance. Le repère en calories (taille,
// âge, activité) est calculé à part, à titre indicatif, dans lib/energie.js.

const RYTHMES = { lent: 0.25, normal: 0.5, rapide: 0.75 }; // kg par semaine
const MINIMUM = { feculents: 2, gras: 2 }; // on ne descend jamais en dessous (par jour)

const r1 = (x) => Math.round(x * 10) / 10 || 0;
const fr = (x) => String(x).replace(".", ","); // pas de toLocaleString : non géré dans PocketBase
const numJour = (j) => {
  const [a, m, d] = j.split("-").map(Number);
  return Math.round(Date.UTC(a, m - 1, d) / 86400000);
};
const versJour = (n) => new Date(n * 86400000).toISOString().slice(0, 10);

/** Objectif valide ou null. `o` : contenu du champ JSON `objectif_poids` du profil. */
function normaliser(o) {
  if (!o || typeof o !== "object") return null;
  const cible = Number(o.cible), depart = Number(o.depart);
  const rythme = RYTHMES[o.rythme] ? o.rythme : "normal";
  if (!(cible >= 30 && cible <= 250) || !(depart >= 30 && depart <= 300)) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(o.debut || ""))) return null;
  const ajuste = /^\d{4}-\d{2}-\d{2}$/.test(String(o.ajuste || "")) ? o.ajuste : null;
  return { cible, depart, rythme, debut: o.debut, ajuste };
}

/**
 * Où en est l'objectif.
 * @param {any} objectif   normalisé
 * @param {{ tendance: number|null, dernier: any, rythme: number|null }} poids  résumé de lib/poids.js
 * @param {string} aujourdhui
 */
function progression(objectif, poids, aujourdhui) {
  const o = normaliser(objectif);
  if (!o) return null;
  const brut = poids?.tendance ?? poids?.dernier?.poids ?? null;
  const actuel = brut == null ? null : r1(brut);
  const vise = RYTHMES[o.rythme];
  const total = o.depart - o.cible;
  const base = { ...o, kgSemaine: vise, actuel, total: r1(total) };
  if (actuel == null) return { ...base, statut: "sans_mesure" };

  const perdu = r1(o.depart - actuel);
  const reste = r1(actuel - o.cible);
  const pct = total > 0 ? Math.max(0, Math.min(100, Math.round((perdu / total) * 100))) : 100;
  if (reste <= 0) return { ...base, perdu, reste: 0, pct: 100, statut: "atteint" };

  const semaines = Math.max(0, (numJour(aujourdhui) - numJour(o.debut)) / 7);
  const attendu = r1(Math.max(o.cible, o.depart - vise * semaines));
  const ecart = r1(actuel - attendu); // > 0 : plus lourd que prévu
  const dateEstimee = versJour(numJour(aujourdhui) + Math.ceil((reste / vise) * 7));
  // Vitesse réelle (kg perdus par semaine, sur 30 jours si possible) ; null si pas assez de recul.
  const vitesse = poids?.rythme != null ? r1(-poids.rythme) : null;

  let statut = "en_cours";
  if (semaines < 2) statut = "debut";
  else if (ecart > 0.7) statut = "retard";
  else if (ecart < -0.7) statut = "avance";

  // Jours depuis le dernier ajustement des portions (on laisse 2 semaines à la balance pour réagir).
  const depuisAjuste = o.ajuste ? numJour(aujourdhui) - numJour(o.ajuste) : null;
  return { ...base, perdu, reste, pct, semaines: r1(semaines), attendu, ecart, dateEstimee, vitesse, statut, depuisAjuste };
}

/**
 * Ajustement proposé des cibles de portions, d'après la vitesse réelle (après 2 semaines minimum).
 * @returns {{ sens: -1|1, type: string, cibles: Record<string, number>, texte: string } | null}
 */
function ajustement(prog, cibles) {
  if (!prog || prog.statut === "atteint" || prog.statut === "debut" || prog.vitesse == null) return null;
  if (prog.depuisAjuste != null && prog.depuisAjuste < 14) return null;
  const vise = prog.kgSemaine;
  const tropVite = Math.max(vise + 0.4, (prog.actuel || 0) * 0.01); // > 1 % du poids par semaine
  if (prog.vitesse < vise * 0.5) {
    const type = cibles.feculents - 1 >= MINIMUM.feculents ? "feculents" : cibles.gras - 1 >= MINIMUM.gras ? "gras" : null;
    if (!type) return null;
    const quoi = type === "feculents" ? "1 main de féculents par jour (un demi-bol de riz ou de nouilles en moins, le soir)" : "1 pouce de matières grasses par jour (huile de cuisson, sauce)";
    return {
      sens: -1, type, cibles: { ...cibles, [type]: cibles[type] - 1 },
      texte: `Tu perds ${prog.vitesse > 0 ? fr(prog.vitesse) + " kg par semaine" : "pas de poids"} pour ${fr(vise)} visé : retire ${quoi}.`,
    };
  }
  if (prog.vitesse > tropVite) {
    return {
      sens: 1, type: "feculents", cibles: { ...cibles, feculents: cibles.feculents + 1 },
      texte: `Tu perds ${fr(prog.vitesse)} kg par semaine : c'est trop rapide pour durer (fatigue, perte de muscle). Ajoute 1 main de féculents par jour.`,
    };
  }
  return null;
}

module.exports = { RYTHMES, normaliser, progression, ajustement };
