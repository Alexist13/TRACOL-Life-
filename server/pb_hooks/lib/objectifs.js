// Objectifs court / moyen / long terme : avancement et prochaine action. Fonctions pures, testées par `npm test`.
// Le code calcule l'avancement ; l'utilisateur fixe les objectifs et coche les étapes.

const fr = (x) => String(Math.round(x * 10) / 10).replace(".", ",");
const HORIZONS = { court: "Court terme", moyen: "Moyen terme", long: "Long terme" };

/**
 * Avancement d'un objectif.
 * @param {{ type: string, depart?: number, cible?: number, actuel?: number|null, unite?: string, etat?: string }} g
 * @param {{ titre: string, etat: string, echeance?: string, priorite?: string }[]} taches  tâches liées
 * @param {any} poids  progression de lib/objectif.js (type « poids »)
 * @returns {{ pct: number|null, texte: string, prochaine: string|null }}
 */
function avancement(g, taches = [], poids = null) {
  const ouvertes = taches.filter((t) => t.etat !== "fait");
  const prochaine = ouvertes.length ? prochaineAction(ouvertes).titre : null;
  if (g.etat === "atteint") return { pct: 100, texte: "Atteint 🎉", prochaine: null };
  if (g.type === "poids") {
    if (!poids) return { pct: null, texte: "Fixe ton objectif de poids pour suivre l'avancement.", prochaine };
    if (poids.statut === "sans_mesure") return { pct: null, texte: "Note ton poids pour suivre l'avancement.", prochaine };
    if (poids.statut === "atteint") return { pct: 100, texte: `${fr(poids.cible)} kg atteint 🎉`, prochaine };
    return { pct: poids.pct, texte: `${poids.perdu >= 0 ? `${fr(poids.perdu)} kg perdus` : `${fr(-poids.perdu)} kg pris`} sur ${fr(poids.total)}, reste ${fr(poids.reste)} kg.`, prochaine };
  }
  if (g.type === "chiffre") {
    const u = g.unite ? ` ${g.unite}` : "";
    const d = Number(g.depart), c = Number(g.cible);
    if (!isFinite(d) || !isFinite(c) || d === c) return { pct: null, texte: "Indique un départ et une cible différents.", prochaine };
    if (g.actuel == null || !isFinite(Number(g.actuel))) return { pct: 0, texte: `Départ ${fr(d)}${u}, cible ${fr(c)}${u}.`, prochaine };
    const a = Number(g.actuel);
    const pct = Math.max(0, Math.min(100, Math.round(((a - d) / (c - d)) * 100)));
    return { pct, texte: `${fr(a)}${u} sur ${fr(c)}${u} (départ ${fr(d)}${u}).`, prochaine };
  }
  // étapes
  if (!taches.length) return { pct: null, texte: "Ajoute des étapes (tâches liées).", prochaine };
  const faites = taches.length - ouvertes.length;
  return { pct: Math.round((faites / taches.length) * 100), texte: `${faites} étape${faites > 1 ? "s" : ""} sur ${taches.length}.`, prochaine };
}

/** Prochaine action : la plus tôt datée (sans date en dernier), puis la plus prioritaire. */
function prochaineAction(ouvertes) {
  const rang = { haute: 0, normale: 1, basse: 2 };
  return [...ouvertes].sort((x, y) => {
    const ex = x.echeance || "9999", ey = y.echeance || "9999";
    if (ex !== ey) return ex < ey ? -1 : 1;
    return (rang[x.priorite] ?? 1) - (rang[y.priorite] ?? 1);
  })[0];
}

/** Arbre : objectifs racines (sans parent ou parent absent) avec leurs `enfants`, triés long → court. */
function arbre(goals) {
  const ordre = { long: 0, moyen: 1, court: 2 };
  const parId = new Map(goals.map((g) => [g.id, { ...g, enfants: [] }]));
  const racines = [];
  for (const g of parId.values()) {
    const p = g.parent && parId.get(g.parent);
    (p ? p.enfants : racines).push(g);
  }
  const trier = (l) => l.sort((a, b) => ordre[a.horizon] - ordre[b.horizon] || String(a.echeance || "9999").localeCompare(String(b.echeance || "9999"))).forEach((g) => trier(g.enfants));
  trier(racines);
  return racines;
}

/** Lignes du bilan du matin : un objectif en cours par ligne, court terme d'abord. */
function lignesBilan(liste) {
  const ordre = { court: 0, moyen: 1, long: 2 };
  return liste
    .filter((g) => g.etat === "en_cours")
    .sort((a, b) => ordre[a.horizon] - ordre[b.horizon])
    .map((g) => `${g.titre}${g.pct != null ? ` (${g.pct} %)` : ""}${g.prochaine ? ` → ${g.prochaine}` : ""}`);
}

module.exports = { avancement, prochaineAction, arbre, lignesBilan, HORIZONS };
