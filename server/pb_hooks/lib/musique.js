// Musique (batterie) : bilan des séances de travail. Fonctions pures, testées par `npm test`.
// Une séance = { jour: "AAAA-MM-JJ", morceau: id | "", duree: secondes, vitesse_max: % }.

function numJour(jour) {
  const [a, m, j] = jour.split("-").map(Number);
  return Math.round(Date.UTC(a, m - 1, j) / 86400000);
}

/** Lundi de la semaine du jour donné (numéro de jour). */
function lundi(n) {
  const js = new Date(n * 86400000).getUTCDay(); // 0 = dimanche
  return n - ((js + 6) % 7);
}

/**
 * Série : nombre de jours consécutifs avec au moins une séance, en finissant aujourd'hui ou hier
 * (une série n'est pas cassée tant que la journée n'est pas finie).
 */
function serie(jours, aujourdhui) {
  const set = new Set(jours.map(numJour));
  let n = numJour(aujourdhui);
  if (!set.has(n)) n -= 1;
  let k = 0;
  while (set.has(n)) {
    k++;
    n--;
  }
  return k;
}

/**
 * Bilan global et par morceau.
 * @param {{ jour: string, morceau?: string, duree?: number, vitesse_max?: number }[]} seances
 * @param {string} aujourdhui  jour local de l'appareil
 */
function bilan(seances, aujourdhui) {
  const auj = numJour(aujourdhui);
  const lun = lundi(auj);
  const valides = seances.filter((s) => s && /^\d{4}-\d{2}-\d{2}$/.test(s.jour) && numJour(s.jour) <= auj);
  const duree = (s) => Math.max(0, Number(s.duree) || 0);

  const semaine = valides.filter((s) => numJour(s.jour) >= lun);
  const semainePrec = valides.filter((s) => numJour(s.jour) >= lun - 7 && numJour(s.jour) < lun);

  // Minutes par jour sur les 7 derniers jours (du plus ancien à aujourd'hui).
  const septJours = [];
  for (let i = 6; i >= 0; i--) {
    const n = auj - i;
    const total = valides.filter((s) => numJour(s.jour) === n).reduce((t, s) => t + duree(s), 0);
    septJours.push({ jour: new Date(n * 86400000).toISOString().slice(0, 10), minutes: Math.round(total / 60) });
  }

  /** @type {Record<string, { duree: number, seances: number, dernier: string, vitesse_max: number, vitesses: { jour: string, vitesse: number }[] }>} */
  const parMorceau = {};
  for (const s of [...valides].sort((a, b) => a.jour.localeCompare(b.jour))) {
    if (!s.morceau) continue;
    const m = (parMorceau[s.morceau] ||= { duree: 0, seances: 0, dernier: "", vitesse_max: 0, vitesses: [] });
    m.duree += duree(s);
    m.seances += 1;
    m.dernier = s.jour;
    const v = Number(s.vitesse_max) || 0;
    if (v > 0) {
      m.vitesse_max = Math.max(m.vitesse_max, v);
      const dernier = m.vitesses[m.vitesses.length - 1];
      if (dernier && dernier.jour === s.jour) dernier.vitesse = Math.max(dernier.vitesse, v);
      else m.vitesses.push({ jour: s.jour, vitesse: v });
    }
  }

  return {
    total_minutes: Math.round(valides.reduce((t, s) => t + duree(s), 0) / 60),
    semaine_minutes: Math.round(semaine.reduce((t, s) => t + duree(s), 0) / 60),
    semaine_prec_minutes: Math.round(semainePrec.reduce((t, s) => t + duree(s), 0) / 60),
    jours_semaine: new Set(semaine.map((s) => s.jour)).size,
    serie: serie(valides.map((s) => s.jour), aujourdhui),
    sept_jours: septJours,
    morceaux: parMorceau,
  };
}

module.exports = { bilan, serie, numJour, lundi };
