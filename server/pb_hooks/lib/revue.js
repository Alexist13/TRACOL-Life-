// Revue de la semaine : choix de la semaine visée, priorités, rappel du dimanche.
// Fonctions pures, testées par `npm test`.

const numJour = (j) => {
  const [a, m, d] = j.split("-").map(Number);
  return Math.round(Date.UTC(a, m - 1, d) / 86400000);
};
const versJour = (n) => new Date(n * 86400000).toISOString().slice(0, 10);
const jourSemaine = (j) => new Date(numJour(j) * 86400000).getUTCDay(); // 0 = dimanche

/** Lundi de la semaine qui contient `jour`. */
function lundiDe(jour) {
  return versJour(numJour(jour) - ((jourSemaine(jour) + 6) % 7));
}

/**
 * Semaine que la revue prépare (son lundi) : du vendredi au dimanche, la semaine suivante ;
 * du lundi au jeudi, la semaine en cours (revue faite en retard).
 */
function semaineVisee(jour) {
  const js = jourSemaine(jour);
  const lundi = lundiDe(jour);
  return js === 0 || js >= 5 ? versJour(numJour(lundi) + 7) : lundi;
}

/** Semaine passée en revue : les 7 jours qui précèdent le lundi visé. */
function periodeRevue(lundi) {
  return { de: versJour(numJour(lundi) - 7), a: versJour(numJour(lundi) - 1) };
}

/** Priorités saisies : 1 à 3, titre non vide, liens facultatifs vers une tâche ou un objectif. */
function validerPriorites(liste) {
  if (!Array.isArray(liste)) return { erreur: "Priorités attendues sous forme de liste." };
  const ok = [];
  for (const p of liste) {
    const titre = String((p && p.titre) || "").trim().slice(0, 200);
    if (!titre) continue;
    const id = (x) => (/^[a-z0-9]{15}$/.test(String(x || "")) ? String(x) : "");
    ok.push({ titre, tache: id(p.tache), objectif: id(p.objectif) });
  }
  if (!ok.length) return { erreur: "Choisis au moins une priorité." };
  if (ok.length > 3) return { erreur: "Trois priorités au plus : c'est ce qui les rend utiles." };
  return { priorites: ok };
}

/** Lignes du bilan du matin : ✓ devant une priorité dont la tâche liée est faite. */
function lignesBilan(priorites, tachesFaites) {
  const faites = new Set(tachesFaites || []);
  return priorites.map((p) => (p.tache && faites.has(p.tache) ? `✓ ${p.titre}` : p.titre));
}

/** Rappel du dimanche : heure atteinte (« HH:MM », 18:00 par défaut), revue pas encore faite ni rappelée. */
function rappelDu(d) {
  if (d.desactive || jourSemaine(d.jour) !== 0 || d.revueFaite || d.dejaRappele === d.jour) return false;
  const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(String(d.reglage || ""));
  const [h, mi] = m ? [Number(m[1]), Number(m[2])] : [18, 0];
  return d.heure * 60 + d.minute >= h * 60 + mi;
}

module.exports = { lundiDe, semaineVisee, periodeRevue, validerPriorites, lignesBilan, rappelDu };
