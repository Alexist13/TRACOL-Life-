// Poids : tendance par moyenne mobile sur 7 jours. Un poids isolé ne veut rien dire (eau, sel,
// repas de la veille) : on suit la tendance. Fonctions pures, testées par `npm test`.

const FENETRE = 7;

/** "AAAA-MM-JJ" → nombre de jours depuis 1970 (sans fuseau). */
function numJour(jour) {
  const [a, m, j] = jour.split("-").map(Number);
  return Math.round(Date.UTC(a, m - 1, j) / 86400000);
}

function versJour(n) {
  return new Date(n * 86400000).toISOString().slice(0, 10);
}

const r2 = (x) => Math.round(x * 100) / 100 || 0;

/**
 * Série jour par jour avec la tendance.
 * @param {{ jour: string, poids: number }[]} mesures  dans n'importe quel ordre, plusieurs par jour possibles
 * @returns {{ jour: string, poids: number, tendance: number }[]}  un point par jour mesuré, trié
 */
function serie(mesures) {
  const parJour = new Map();
  for (const m of mesures || []) {
    const p = Number(m.poids);
    if (!m.jour || !(p > 0)) continue;
    const l = parJour.get(m.jour) || [];
    l.push(p);
    parJour.set(m.jour, l);
  }
  const jours = [...parJour.keys()].sort();
  const points = jours.map((jour) => {
    const l = parJour.get(jour);
    return { jour, n: numJour(jour), poids: r2(l.reduce((a, b) => a + b, 0) / l.length) };
  });
  // Tendance d'un jour = moyenne des mesures des 7 derniers jours (ce jour compris).
  return points.map((pt) => {
    const fen = points.filter((q) => q.n <= pt.n && q.n > pt.n - FENETRE);
    return { jour: pt.jour, poids: pt.poids, tendance: r2(fen.reduce((a, q) => a + q.poids, 0) / fen.length) };
  });
}

/** Tendance connue à une date : celle du dernier jour mesuré au plus tard ce jour-là (et pas plus de 7 jours avant). */
function tendanceAu(s, jour) {
  const n = numJour(jour);
  for (let i = s.length - 1; i >= 0; i--) {
    const d = numJour(s[i].jour);
    if (d <= n) return d > n - FENETRE ? s[i].tendance : null;
  }
  return null;
}

/**
 * Résumé : dernier poids, tendance actuelle, variations sur 7 et 30 jours, rythme en kg/semaine.
 * @param {{ jour: string, poids: number }[]} mesures
 * @param {string} aujourdhui  AAAA-MM-JJ
 */
function resume(mesures, aujourdhui) {
  const s = serie(mesures);
  if (!s.length) return { dernier: null, tendance: null, variation7: null, variation30: null, rythme: null, serie: [] };
  const dernier = s[s.length - 1];
  const tendance = tendanceAu(s, aujourdhui);
  const t7 = tendanceAu(s, versJour(numJour(aujourdhui) - 7));
  const t30 = tendanceAu(s, versJour(numJour(aujourdhui) - 30));
  const variation7 = tendance != null && t7 != null ? r2(tendance - t7) : null;
  const variation30 = tendance != null && t30 != null ? r2(tendance - t30) : null;
  const rythme = variation30 != null ? r2((variation30 / 30) * 7) : variation7;
  return { dernier, tendance, variation7, variation30, rythme, serie: s };
}

module.exports = { serie, resume, tendanceAu, numJour, versJour };
