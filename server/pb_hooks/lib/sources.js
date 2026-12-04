// Sources extérieures du bilan (météo, agenda, maison). Utilise $http, $os et $app.store() (cache
// en mémoire) : pas testé par npm test ; les calculs sont dans meteo.js, agenda.js, maison.js.

/** Cache mémoire : garde une valeur `duree` secondes (et la dernière bonne valeur si la source tombe). */
function enCache(cle, duree, lire) {
  const s = $app.store();
  const c = s.get("cache:" + cle);
  if (c && Date.now() - c.quand < duree * 1000) return c.valeur;
  try {
    const valeur = lire();
    s.set("cache:" + cle, { quand: Date.now(), valeur });
    return valeur;
  } catch (err) {
    console.log(`source ${cle} : ${err.message || err}`);
    if (c && Date.now() - c.quand < 6 * 3600 * 1000) return c.valeur; // moins de 6 h : encore utile
    throw err;
  }
}

function ville() {
  const M = require(`${__hooks}/lib/meteo.js`);
  const lat = parseFloat($os.getenv("METEO_LAT"));
  const lon = parseFloat($os.getenv("METEO_LON"));
  if (Number.isFinite(lat) && Number.isFinite(lon)) return { nom: $os.getenv("METEO_VILLE") || "Ici", lat, lon };
  return M.VILLE_DEFAUT;
}

/** Météo d'un lieu : { texte, court, ... } ; erreur si Open-Meteo ne répond pas. */
function meteoDe(v, jour) {
  const M = require(`${__hooks}/lib/meteo.js`);
  const r = enCache(`meteo:${v.lat},${v.lon}`, 3600, () => {
    const rep = $http.send({ url: M.adresse(v), method: "GET", timeout: 10 });
    if (rep.statusCode !== 200) throw new Error("Open-Meteo a répondu " + rep.statusCode);
    return rep.json;
  });
  const res = M.resumeDuJour(r, jour, v.nom);
  if (!res) throw new Error("pas de prévision pour " + jour);
  return res;
}

/** Position du téléphone enregistrée par l'appli (si l'utilisateur l'a permis), ou null. */
function position(user) {
  if (!user || !user.getBool("meteo_ici")) return null;
  try {
    const p = JSON.parse(toString(user.get("position")) || "null");
    return p && Number.isFinite(p.lat) && Number.isFinite(p.lon) && p.le ? p : null;
  } catch (_) {
    return null;
  }
}

/** Météo du jour : ville de référence, plus « là où tu es » si utile. Le lieu en plus ne fait jamais échouer. */
function meteo(jour, user) {
  const M = require(`${__hooks}/lib/meteo.js`);
  const [ref, ...autres] = M.lieux(ville(), position(user), Date.now());
  const resumes = [meteoDe(ref, jour)];
  for (const l of autres) {
    try {
      resumes.push(meteoDe(l, jour));
    } catch (_) {}
  }
  return M.combiner(resumes);
}

/** Adresses ICS de l'utilisateur : [{ nom, url }] (champ caché). */
function sourcesAgenda(user) {
  try {
    const v = JSON.parse(toString(user.get("agenda_ics")) || "[]");
    return Array.isArray(v) ? v.filter((x) => x && x.url) : [];
  } catch (_) {
    return [];
  }
}

/** Contenu d'un flux ICS (cache 15 min). */
function lireIcs(url) {
  return enCache("ics:" + url, 900, () => {
    const rep = $http.send({ url, method: "GET", timeout: 15 });
    if (rep.statusCode !== 200) throw new Error("le calendrier a répondu " + rep.statusCode);
    const t = toString(rep.body);
    if (t.indexOf("BEGIN:VCALENDAR") < 0) throw new Error("ce n'est pas un calendrier ICS");
    return t;
  });
}

/**
 * Événements de tous les calendriers de l'utilisateur entre deux jours.
 * @returns {{ evenements: any[], erreurs: string[] } | undefined}  undefined : aucun calendrier configuré
 */
function agenda(user, de, a) {
  const A = require(`${__hooks}/lib/agenda.js`);
  const sources = sourcesAgenda(user);
  if (!sources.length) return undefined;
  let evenements = [];
  const erreurs = [];
  for (const s of sources) {
    try {
      evenements = evenements.concat(A.entre(lireIcs(s.url), de, a).map((e) => ({ ...e, calendrier: s.nom })));
    } catch (err) {
      erreurs.push(`${s.nom} : ${err.message || err}`);
    }
  }
  if (erreurs.length === sources.length) throw new Error(erreurs.join(" ; "));
  evenements.sort((x, y) => (x.debut < y.debut ? -1 : x.debut > y.debut ? 1 : 0));
  return { evenements, erreurs };
}

/** État des services de la maison (cache 5 min) : [{ nom, ok }]. */
function maison() {
  const M = require(`${__hooks}/lib/maison.js`);
  return enCache("maison", 300, () =>
    M.services($os.getenv("MAISON_SERVICES"), $os.getenv("NAS_IP")).map((s) => {
      try {
        $http.send({ url: s.url, method: "GET", timeout: 4 });
        return { nom: s.nom, ok: true }; // toute réponse HTTP = le service tourne
      } catch (_) {
        return { nom: s.nom, ok: false };
      }
    }),
  );
}

module.exports = { position, enCache, meteo, sourcesAgenda, lireIcs, agenda, maison };
