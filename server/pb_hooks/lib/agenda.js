// Agenda : lecture des flux ICS (Google Agenda, iCloud), événements récurrents compris.
// Fonctions pures, testées par `npm test`. Les heures sont rendues en heure locale du serveur
// (Europe/Paris), au format « AAAA-MM-JJTHH:MM » ; un événement sur la journée a « AAAA-MM-JJ ».

/** Lignes dépliées (RFC 5545 : une ligne qui commence par un espace continue la précédente). */
function lignes(ics) {
  return String(ics).replace(/\r\n/g, "\n").replace(/\n[ \t]/g, "").split("\n");
}

/** « DTSTART;TZID=Europe/Paris:20261204T103000 » → { nom, params, valeur } */
function propriete(ligne) {
  const i = ligne.indexOf(":");
  if (i < 0) return null;
  const [nom, ...ps] = ligne.slice(0, i).split(";");
  const params = {};
  for (const p of ps) {
    const [k, v] = p.split("=");
    params[k.toUpperCase()] = v;
  }
  return { nom: nom.toUpperCase(), params, valeur: ligne.slice(i + 1) };
}

const p2 = (x) => String(x).padStart(2, "0");

/** Date ICS → { local: "AAAA-MM-JJTHH:MM" | "AAAA-MM-JJ", journee } (UTC « Z » converti en heure locale). */
function dateIcs(valeur, params = {}) {
  const m = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?$/.exec(String(valeur).trim());
  if (!m) return null;
  const [, a, mo, j, h, mi, , z] = m;
  if (h === undefined || params.VALUE === "DATE") return { local: `${a}-${mo}-${j}`, journee: true };
  if (z) {
    const d = new Date(Date.UTC(+a, +mo - 1, +j, +h, +mi));
    return { local: `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}T${p2(d.getHours())}:${p2(d.getMinutes())}`, journee: false };
  }
  return { local: `${a}-${mo}-${j}T${h}:${mi}`, journee: false }; // heure « flottante » ou TZID : prise telle quelle
}

/** Décodage du texte ICS (\n, \, \; \\). */
const texte = (v) => String(v || "").replace(/\\n/gi, " ").replace(/\\([,;\\])/g, "$1").trim();

/** Événements bruts du flux. */
function evenements(ics) {
  const out = [];
  let ev = null;
  for (const l of lignes(ics)) {
    if (l === "BEGIN:VEVENT") ev = { exdates: [] };
    else if (l === "END:VEVENT") {
      if (ev && ev.debut) out.push(ev);
      ev = null;
    } else if (ev) {
      const p = propriete(l);
      if (!p) continue;
      if (p.nom === "SUMMARY") ev.titre = texte(p.valeur);
      else if (p.nom === "LOCATION") ev.lieu = texte(p.valeur);
      else if (p.nom === "UID") ev.uid = p.valeur;
      else if (p.nom === "STATUS") ev.statut = p.valeur.toUpperCase();
      else if (p.nom === "DTSTART") ev.debut = dateIcs(p.valeur, p.params);
      else if (p.nom === "DTEND") ev.fin = dateIcs(p.valeur, p.params);
      else if (p.nom === "RRULE") ev.rrule = Object.fromEntries(p.valeur.split(";").map((x) => x.split("=")));
      else if (p.nom === "EXDATE") for (const v of p.valeur.split(",")) { const d = dateIcs(v, p.params); if (d) ev.exdates.push(d.local); }
      else if (p.nom === "RECURRENCE-ID") ev.recurrence = dateIcs(p.valeur, p.params);
    }
  }
  return out;
}

// Calculs de dates sur l'heure « murale » (pas de décalage d'heure d'été).
const versNum = (local) => Date.UTC(+local.slice(0, 4), +local.slice(5, 7) - 1, +local.slice(8, 10)) / 86400000;
const versJour = (n) => new Date(n * 86400000).toISOString().slice(0, 10);
const JOURS = { SU: 0, MO: 1, TU: 2, WE: 3, TH: 4, FR: 5, SA: 6 };

/** Dates (AAAA-MM-JJ) des occurrences d'un événement entre deux jours inclus. */
function occurrences(ev, de, a) {
  const depart = versNum(ev.debut.local);
  const n1 = versNum(de), n2 = versNum(a);
  const r = ev.rrule;
  if (!r) return depart >= n1 && depart <= n2 ? [versJour(depart)] : [];
  const pas = Math.max(1, parseInt(r.INTERVAL || "1", 10));
  const fin = r.UNTIL ? versNum(dateIcs(r.UNTIL).local) : Infinity;
  const max = r.COUNT ? parseInt(r.COUNT, 10) : Infinity;
  const jourDep = new Date(depart * 86400000);
  const parJour = r.BYDAY ? r.BYDAY.split(",").map((x) => JOURS[x.slice(-2)]).filter((x) => x !== undefined) : null;
  const res = [];
  let compte = 0;
  // On parcourt jour par jour depuis le départ (au plus ~10 ans) : simple et sûr.
  for (let n = depart; n <= Math.min(n2, fin) && compte < max && n - depart < 3660; n++) {
    const d = new Date(n * 86400000);
    let ok = false;
    const ecart = n - depart;
    if (r.FREQ === "DAILY") ok = ecart % pas === 0;
    else if (r.FREQ === "WEEKLY") {
      const semaine = Math.floor((ecart + ((jourDep.getUTCDay() + 6) % 7)) / 7);
      ok = semaine % pas === 0 && (parJour ? parJour.includes(d.getUTCDay()) : d.getUTCDay() === jourDep.getUTCDay());
    } else if (r.FREQ === "MONTHLY") {
      const mois = (d.getUTCFullYear() - jourDep.getUTCFullYear()) * 12 + d.getUTCMonth() - jourDep.getUTCMonth();
      ok = mois % pas === 0 && d.getUTCDate() === jourDep.getUTCDate();
    } else if (r.FREQ === "YEARLY") {
      ok = (d.getUTCFullYear() - jourDep.getUTCFullYear()) % pas === 0 && d.getUTCMonth() === jourDep.getUTCMonth() && d.getUTCDate() === jourDep.getUTCDate();
    }
    if (!ok) continue;
    compte++;
    if (n >= n1) res.push(versJour(n));
  }
  return res;
}

/**
 * Événements entre deux jours inclus, triés, avec les exceptions et modifications d'occurrences.
 * @returns {{ titre: string, jour: string, debut: string, fin: string, journee: boolean, lieu: string }[]}
 */
function entre(ics, de, a) {
  const evs = evenements(ics);
  const modifies = new Set(evs.filter((e) => e.recurrence).map((e) => e.uid + "|" + e.recurrence.local.slice(0, 10)));
  const out = [];
  for (const ev of evs) {
    if (ev.statut === "CANCELLED" && !ev.recurrence) continue;
    const heure = ev.debut.journee ? "" : ev.debut.local.slice(10);
    const duree = ev.fin ? versNum(ev.fin.local) - versNum(ev.debut.local) : 0;
    const jours = ev.recurrence ? occurrences({ debut: ev.debut }, de, a) : occurrences(ev, de, a);
    for (const jour of jours) {
      if (!ev.recurrence && ev.rrule) {
        if (modifies.has(ev.uid + "|" + jour)) continue; // remplacée par sa version modifiée
        if (ev.exdates.some((x) => x.slice(0, 10) === jour)) continue;
      }
      if (ev.statut === "CANCELLED") continue;
      const finJour = versJour(versNum(jour) + duree);
      out.push({
        titre: ev.titre || "(sans titre)",
        jour,
        debut: jour + heure,
        fin: ev.fin ? finJour + (ev.fin.journee ? "" : ev.fin.local.slice(10)) : "",
        journee: ev.debut.journee,
        lieu: ev.lieu || "",
      });
    }
  }
  return out.sort((x, y) => (x.debut < y.debut ? -1 : x.debut > y.debut ? 1 : x.titre.localeCompare(y.titre)));
}

/** Adresse ICS acceptée : https (ou webcal, converti). */
function adresseValide(url) {
  const u = String(url || "").trim().replace(/^webcal:\/\//i, "https://");
  return /^https:\/\/[^\s/]+\/\S+$/.test(u) ? u : null;
}

/** Adresse masquée pour l'affichage (le reste est secret). */
function masquer(url) {
  const m = /^https:\/\/([^/]+)\//.exec(url || "");
  return m ? `https://${m[1]}/…` : "…";
}

module.exports = { evenements, occurrences, entre, dateIcs, adresseValide, masquer };
