// Tâches : récurrence et sélection pour le bilan. Fonctions pures, testées par `npm test`.

const num = (j) => Date.UTC(+j.slice(0, 4), +j.slice(5, 7) - 1, +j.slice(8, 10)) / 86400000;
const jour = (n) => new Date(n * 86400000).toISOString().slice(0, 10);

/** Ajoute des mois en restant sur un jour valide (31 janvier + 1 mois = 28 ou 29 février). */
function plusMois(j, n) {
  const a = +j.slice(0, 4), m = +j.slice(5, 7) - 1 + n, d = +j.slice(8, 10);
  const dernier = new Date(Date.UTC(a, m + 1, 0)).getUTCDate();
  return new Date(Date.UTC(a, m, Math.min(d, dernier))).toISOString().slice(0, 10);
}

/**
 * Prochaine échéance d'une tâche récurrente cochée : après l'ancienne échéance, et jamais dans le
 * passé (une tâche quotidienne oubliée 3 jours repart d'aujourd'hui, pas de rattrapage en série).
 */
function prochaineEcheance(recurrence, echeance, auj) {
  if (!recurrence) return null;
  let j = echeance || auj;
  const avancer = (x) =>
    recurrence === "quotidien" ? jour(num(x) + 1) : recurrence === "hebdo" ? jour(num(x) + 7) : recurrence === "mensuel" ? plusMois(x, 1) : recurrence === "annuel" ? plusMois(x, 12) : null;
  j = avancer(j);
  if (!j) return null;
  for (let i = 0; j <= auj && i < 1000; i++) j = avancer(j);
  return j;
}

/** Tâches du jour pour le bilan : en retard d'abord, puis priorité haute. */
function duJour(taches, auj) {
  const ordre = { haute: 0, normale: 1, "": 1, basse: 2 };
  return taches
    .filter((t) => t.etat !== "fait" && t.echeance && t.echeance <= auj)
    .map((t) => ({ titre: t.titre, retard: t.echeance < auj, priorite: t.priorite || "", echeance: t.echeance }))
    .sort((a, b) => (a.retard !== b.retard ? (a.retard ? -1 : 1) : ordre[a.priorite] - ordre[b.priorite] || a.echeance.localeCompare(b.echeance)));
}

module.exports = { prochaineEcheance, duJour, plusMois };
