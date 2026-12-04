// Sommeil et activité (venus de Withings, donc aussi d'Apple Santé via l'appli Withings).
// Fonctions pures, testées par `npm test`.

const CLES = ["sommeil_duree", "sommeil_profond", "sommeil_paradoxal", "sommeil_reveils", "sommeil_score", "pas"];

function versJour(n) {
  return new Date(n * 86400000).toISOString().slice(0, 10);
}
function numJour(j) {
  const [a, m, d] = j.split("-").map(Number);
  return Math.round(Date.UTC(a, m - 1, d) / 86400000);
}

/** « 6 h 40 » à partir de secondes. */
function duree(sec) {
  const min = Math.round(sec / 60);
  const h = Math.floor(min / 60);
  const m = min % 60;
  return h ? `${h} h${m ? " " + String(m).padStart(2, "0") : ""}` : `${m} min`;
}

/** « 8 200 » */
function milliers(n) {
  return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, " ");
}

/**
 * @param {{ jour: string, cle: string, valeur: number }[]} lignes  mesures des 8 derniers jours
 * @param {string} auj
 * @returns {{ nuit: object|null, pasHier: number|null, pasMoy7: number|null }}
 */
function resume(lignes, auj) {
  const parJour = {};
  for (const l of lignes || []) {
    if (!CLES.includes(l.cle) || !Number.isFinite(l.valeur)) continue;
    (parJour[l.jour] = parJour[l.jour] || {})[l.cle] = l.valeur;
  }
  const n = numJour(auj);
  // Nuit : celle qui s'est terminée ce matin, sinon celle d'hier (synchro pas encore passée).
  let nuit = null;
  for (const j of [versJour(n), versJour(n - 1)]) {
    const d = parJour[j];
    if (d && d.sommeil_duree > 0) {
      nuit = { jour: j, cetteNuit: j === auj, duree: d.sommeil_duree, profond: d.sommeil_profond ?? null, paradoxal: d.sommeil_paradoxal ?? null, reveils: d.sommeil_reveils ?? null, score: d.sommeil_score ?? null };
      break;
    }
  }
  const hier = parJour[versJour(n - 1)];
  const pasHier = hier && hier.pas > 0 ? hier.pas : null;
  const semaine = [];
  for (let i = 1; i <= 7; i++) {
    const d = parJour[versJour(n - i)];
    if (d && d.pas > 0) semaine.push(d.pas);
  }
  const pasMoy7 = semaine.length >= 3 ? Math.round(semaine.reduce((a, b) => a + b, 0) / semaine.length) : null;
  return { nuit, pasHier, pasMoy7 };
}

/** Lignes du bilan du matin et phrase courte de la notification. */
function lignesBilan(r) {
  const lignes = [];
  const court = [];
  if (r.nuit) {
    const details = [
      r.nuit.profond != null && `profond ${duree(r.nuit.profond)}`,
      r.nuit.paradoxal != null && `paradoxal ${duree(r.nuit.paradoxal)}`,
      r.nuit.reveils != null && `${r.nuit.reveils} réveil${r.nuit.reveils > 1 ? "s" : ""}`,
    ].filter(Boolean);
    const quand = r.nuit.cetteNuit ? "Cette nuit" : "Nuit précédente";
    lignes.push(`${quand} : ${duree(r.nuit.duree)} de sommeil${details.length ? ` (${details.join(", ")})` : ""}${r.nuit.score != null ? ` · score ${r.nuit.score}/100` : ""}.`);
    court.push(`Nuit : ${duree(r.nuit.duree)}`);
  }
  if (r.pasHier != null) {
    lignes.push(`Hier : ${milliers(r.pasHier)} pas${r.pasMoy7 != null ? ` (moyenne sur 7 jours : ${milliers(r.pasMoy7)})` : ""}.`);
    court.push(`${milliers(r.pasHier)} pas hier`);
  }
  return { lignes, court: court.length ? `😴 ${court.join(" · ")}.` : "" };
}

module.exports = { CLES, resume, lignesBilan, duree, milliers };
