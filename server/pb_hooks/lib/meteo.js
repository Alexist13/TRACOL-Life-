// Météo du jour (Open-Meteo, gratuit et sans clé ; modèles Météo-France pour la France).
// Seule la position de la ville est envoyée, aucune donnée personnelle. Fonctions pures testées.

const VILLE_DEFAUT = { nom: "Aix-en-Provence", lat: 43.5297, lon: 5.4474 };
const ICI = "Là où tu es";

/** Position arrondie à 0,05° (environ 5 km) : assez pour la météo, sans dire où tu es exactement. */
function arrondir(lat, lon) {
  const a = (x) => Math.round(Number(x) * 20) / 20;
  const la = a(lat), lo = a(lon);
  if (!Number.isFinite(la) || !Number.isFinite(lo) || Math.abs(la) > 90 || Math.abs(lo) > 180) return null;
  return { lat: la, lon: lo };
}

/** Distance en km entre deux positions (assez précis pour comparer des villes). */
function distanceKm(a, b) {
  const R = 6371, r = Math.PI / 180;
  const x = (b.lon - a.lon) * r * Math.cos(((a.lat + b.lat) / 2) * r), y = (b.lat - a.lat) * r;
  return Math.round(Math.sqrt(x * x + y * y) * R);
}

/**
 * Lieux de la météo : la ville de référence, plus « là où tu es » si la position du téléphone est
 * récente (moins de 36 h) et à plus de 15 km de la ville.
 * @param {{ lat: number, lon: number, le: string }|null} position
 * @param {number} maintenant  horodatage en ms
 */
function lieux(ville, position, maintenant) {
  const out = [ville];
  if (position && Number.isFinite(position.lat) && maintenant - Date.parse(position.le) < 36 * 3600 * 1000 && distanceKm(ville, position) > 15) {
    out.push({ nom: ICI, lat: position.lat, lon: position.lon });
  }
  return out;
}

/** Résumés de plusieurs lieux → { texte, court } du bilan (lignes multiples, court combiné). */
function combiner(resumes) {
  if (resumes.length === 1) return resumes[0];
  return {
    texte: resumes.map((r) => r.texte).join("\n"),
    lignes: resumes.map((r) => r.texte),
    court: resumes.map((r) => `${r.lieu === ICI ? "📍" : r.lieu.split("-")[0]} ${r.court}`).join(" · "),
  };
}

/** Adresse de l'appel (prévisions du jour et du lendemain, heure de Paris). */
function adresse(v = VILLE_DEFAUT) {
  const daily = "weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max,wind_gusts_10m_max";
  const hourly = "precipitation_probability,precipitation";
  return `https://api.open-meteo.com/v1/forecast?latitude=${v.lat}&longitude=${v.lon}&daily=${daily}&hourly=${hourly}&timezone=Europe%2FParis&forecast_days=2`;
}

// Codes météo WMO → libellé et emoji.
function ciel(code) {
  if (code === 0) return ["☀️", "ensoleillé"];
  if (code <= 2) return ["🌤️", "plutôt ensoleillé"];
  if (code === 3) return ["☁️", "couvert"];
  if (code <= 48) return ["🌫️", "brouillard"];
  if (code <= 57) return ["🌦️", "bruine"];
  if (code <= 67) return ["🌧️", "pluie"];
  if (code <= 77) return ["❄️", "neige"];
  if (code <= 82) return ["🌧️", "averses"];
  if (code <= 86) return ["🌨️", "averses de neige"];
  return ["⛈️", "orages"];
}

const MOMENTS = [
  { nom: "le matin", de: 7, a: 12 },
  { nom: "l'après-midi", de: 12, a: 18 },
  { nom: "le soir", de: 18, a: 22 },
];

/**
 * Résumé du jour à partir de la réponse d'Open-Meteo.
 * @param {any} r  réponse JSON
 * @param {string} jour  AAAA-MM-JJ
 * @param {string} ville
 * @returns {{ texte: string, court: string, min: number, max: number, pluie: number, rafales: number } | null}
 */
function resumeDuJour(r, jour, ville = VILLE_DEFAUT.nom) {
  const d = r && r.daily;
  if (!d || !Array.isArray(d.time)) return null;
  const i = d.time.indexOf(jour);
  if (i < 0) return null;
  const min = Math.round(d.temperature_2m_min[i]);
  const max = Math.round(d.temperature_2m_max[i]);
  const pluie = Math.round((d.precipitation_sum[i] || 0) * 10) / 10;
  const proba = d.precipitation_probability_max ? d.precipitation_probability_max[i] || 0 : 0;
  const rafales = Math.round(d.wind_gusts_10m_max ? d.wind_gusts_10m_max[i] || 0 : 0);
  const [emoji, libelle] = ciel(d.weather_code[i]);

  // Quand pleut-il ? (heures de la journée avec au moins 50 % de risque)
  const quand = [];
  const h = r.hourly;
  if (h && Array.isArray(h.time)) {
    for (const m of MOMENTS) {
      let pire = 0;
      h.time.forEach((t, k) => {
        if (t.slice(0, 10) !== jour) return;
        const heure = Number(t.slice(11, 13));
        if (heure >= m.de && heure < m.a) pire = Math.max(pire, h.precipitation_probability[k] || 0);
      });
      if (pire >= 50) quand.push(m.nom);
    }
  }

  const morceaux = [`${emoji} ${ville} : ${libelle}, ${min} à ${max} °C.`];
  if (quand.length) morceaux.push(`Pluie probable ${quand.join(" et ")} (${proba} %) : prends un parapluie.`);
  else if (pluie >= 1 && proba >= 40) morceaux.push(`Risque de pluie (${proba} %).`);
  if (rafales >= 70) morceaux.push(`Vent très fort (rafales à ${rafales} km/h).`);
  else if (rafales >= 50) morceaux.push(`Vent fort (rafales à ${rafales} km/h).`);
  if (min <= 0) morceaux.push("Gel possible le matin.");

  const court = `${emoji} ${min} à ${max} °C${quand.length ? ", pluie " + quand.join(" et ") : ""}${rafales >= 50 ? `, rafales ${rafales} km/h` : ""}`;
  return { texte: morceaux.join(" "), court, min, max, pluie, rafales, lieu: ville };
}

module.exports = { VILLE_DEFAUT, ICI, adresse, resumeDuJour, ciel, arrondir, distanceKm, lieux, combiner };
