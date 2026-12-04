const test = require("node:test");
const assert = require("node:assert/strict");
const M = require("../pb_hooks/lib/meteo.js");

const heures = (jour, probas) => ({
  time: probas.map((_, k) => `${jour}T${String(k).padStart(2, "0")}:00`),
  precipitation_probability: probas,
  precipitation: probas.map(() => 0),
});

const reponse = (o = {}, probas = Array(24).fill(0)) => ({
  daily: {
    time: ["2026-12-04", "2026-12-05"],
    weather_code: [o.code ?? 0, 3],
    temperature_2m_min: [o.min ?? 3.6, 5],
    temperature_2m_max: [o.max ?? 12.4, 14],
    precipitation_sum: [o.pluie ?? 0, 0],
    precipitation_probability_max: [o.proba ?? 0, 0],
    wind_gusts_10m_max: [o.rafales ?? 20, 10],
  },
  hourly: heures("2026-12-04", probas),
});

test("beau temps : une phrase courte", () => {
  const r = M.resumeDuJour(reponse(), "2026-12-04");
  assert.equal(r.texte, "☀️ Gardanne : ensoleillé, 4 à 12 °C.");
  assert.equal(r.court, "☀️ 4 à 12 °C");
});

test("pluie l'après-midi : parapluie", () => {
  const probas = Array(24).fill(10);
  probas[14] = 70;
  probas[15] = 60;
  const r = M.resumeDuJour(reponse({ code: 61, pluie: 4.2, proba: 70 }, probas), "2026-12-04");
  assert.equal(r.texte, "🌧️ Gardanne : pluie, 4 à 12 °C. Pluie probable l'après-midi (70 %) : prends un parapluie.");
  assert.equal(r.court, "🌧️ 4 à 12 °C, pluie l'après-midi");
});

test("mistral et gel", () => {
  const r = M.resumeDuJour(reponse({ min: -1.2, rafales: 82 }), "2026-12-04");
  assert.equal(r.texte, "☀️ Gardanne : ensoleillé, -1 à 12 °C. Vent très fort (rafales à 82 km/h). Gel possible le matin.");
  assert.equal(r.court, "☀️ -1 à 12 °C, rafales 82 km/h");
});

test("jour absent ou réponse vide : null", () => {
  assert.equal(M.resumeDuJour(reponse(), "2026-12-09"), null);
  assert.equal(M.resumeDuJour({}, "2026-12-04"), null);
});

test("adresse : Gardanne, fuseau de Paris, sans clé", () => {
  const a = M.adresse();
  assert.match(a, /^https:\/\/api\.open-meteo\.com\/v1\/forecast\?latitude=43\.4547&longitude=5\.4692/);
  assert.match(a, /timezone=Europe%2FParis/);
});
