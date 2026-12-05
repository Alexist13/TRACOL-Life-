// Besoins en calories estimés d'après le profil (taille, âge, sexe, activité) et le poids.
// Formule de Mifflin-St Jeor : une estimation (±10 %), la balance reste le vrai juge.
// Fonctions pures, testées par `npm test`.

const ACTIVITES = {
  sedentaire: { facteur: 1.2, nom: "Sédentaire (bureau, peu de marche)" },
  leger: { facteur: 1.375, nom: "Un peu actif (marche, sport 1 à 3 fois par semaine)" },
  modere: { facteur: 1.55, nom: "Actif (sport 3 à 5 fois par semaine)" },
  actif: { facteur: 1.725, nom: "Très actif (sport quasi quotidien, métier physique)" },
};
const KCAL_PAR_KG = 7700;
const PLANCHER = { homme: 1500, femme: 1200 };

const arrondi50 = (x) => Math.round(x / 50) * 50;

/** Profil valide, ou la liste de ce qui manque. */
function profil(p, annee) {
  const taille = Number(p && p.taille), naissance = Number(p && p.annee_naissance);
  const sexe = p && (p.sexe === "homme" || p.sexe === "femme") ? p.sexe : null;
  const activite = p && ACTIVITES[p.activite] ? p.activite : null;
  const manque = [];
  if (!(taille >= 120 && taille <= 230)) manque.push("taille");
  if (!(naissance >= 1920 && naissance <= annee - 14)) manque.push("année de naissance");
  if (!sexe) manque.push("sexe");
  if (!activite) manque.push("activité");
  return manque.length ? { manque } : { taille, age: annee - naissance, sexe, activite };
}

/**
 * @param {any} p          profil (taille, annee_naissance, sexe, activite)
 * @param {number|null} poids   kg (tendance de préférence)
 * @param {number|null} kgSemaine  rythme de perte visé (null : pas d'objectif)
 * @param {string} auj     AAAA-MM-JJ
 */
function besoins(p, poids, kgSemaine, auj) {
  const pr = profil(p, Number(String(auj).slice(0, 4)));
  if (pr.manque) return { manque: pr.manque };
  if (!(poids >= 30 && poids <= 300)) return { manque: ["poids"] };
  const metabolisme = Math.round(10 * poids + 6.25 * pr.taille - 5 * pr.age + (pr.sexe === "homme" ? 5 : -161));
  const entretien = arrondi50(metabolisme * ACTIVITES[pr.activite].facteur);
  const out = { metabolisme: arrondi50(metabolisme), entretien, age: pr.age, activite: pr.activite };
  if (kgSemaine > 0) {
    const deficit = Math.round((kgSemaine * KCAL_PAR_KG) / 7);
    // Jamais en dessous d'un plancher, ni plus de 1000 kcal sous l'entretien.
    const plancher = Math.max(PLANCHER[pr.sexe], entretien - 1000);
    const cible = Math.max(plancher, arrondi50(entretien - deficit));
    out.cible = cible;
    out.deficit = entretien - cible;
    out.limite = cible > entretien - deficit; // le plancher a joué : la perte sera plus lente
  }
  return out;
}

/** Phrase courte : « environ 2 350 kcal par jour pour perdre 0,5 kg par semaine (entretien : 2 900) ». */
function phrase(b, kgSemaine) {
  if (!b || b.manque) return "";
  const n = (x) => String(x).replace(/\B(?=(\d{3})+(?!\d))/g, " ");
  if (b.cible == null) return `Environ ${n(b.entretien)} kcal par jour pour garder ton poids.`;
  return `Environ ${n(b.cible)} kcal par jour pour perdre ${String(kgSemaine).replace(".", ",")} kg par semaine (pour garder ton poids : ${n(b.entretien)}).`;
}

module.exports = { ACTIVITES, profil, besoins, phrase };
