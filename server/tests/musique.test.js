const test = require("node:test");
const assert = require("node:assert/strict");
const M = require("../pb_hooks/lib/musique.js");

test("aucune séance", () => {
  const b = M.bilan([], "2026-12-17");
  assert.equal(b.total_minutes, 0);
  assert.equal(b.serie, 0);
  assert.equal(b.sept_jours.length, 7);
  assert.equal(b.sept_jours[6].jour, "2026-12-17");
  assert.deepEqual(b.morceaux, {});
});

test("semaine du lundi au dimanche et semaine précédente", () => {
  // 2026-12-17 est un jeudi : la semaine commence le lundi 14.
  const b = M.bilan(
    [
      { jour: "2026-12-14", duree: 600 },
      { jour: "2026-12-17", duree: 1200 },
      { jour: "2026-12-13", duree: 300 }, // dimanche : semaine précédente
      { jour: "2026-12-18", duree: 999 }, // demain : ignoré
    ],
    "2026-12-17",
  );
  assert.equal(b.semaine_minutes, 30);
  assert.equal(b.semaine_prec_minutes, 5);
  assert.equal(b.jours_semaine, 2);
  assert.equal(b.total_minutes, 35);
});

test("série : pas cassée tant qu'aujourd'hui n'est pas fini", () => {
  const jours = ["2026-12-14", "2026-12-15", "2026-12-16"];
  assert.equal(M.serie(jours, "2026-12-17"), 3);
  assert.equal(M.serie([...jours, "2026-12-17"], "2026-12-17"), 4);
  assert.equal(M.serie(jours, "2026-12-18"), 0);
});

test("par morceau : durée, dernière séance, vitesse max par jour", () => {
  const b = M.bilan(
    [
      { jour: "2026-12-10", morceau: "a", duree: 600, vitesse_max: 60 },
      { jour: "2026-12-10", morceau: "a", duree: 300, vitesse_max: 70 },
      { jour: "2026-12-12", morceau: "a", duree: 600, vitesse_max: 80 },
      { jour: "2026-12-12", morceau: "b", duree: 60 },
      { jour: "2026-12-11", duree: 60 }, // sans morceau : compte dans le total seulement
    ],
    "2026-12-17",
  );
  assert.equal(b.morceaux.a.duree, 1500);
  assert.equal(b.morceaux.a.seances, 3);
  assert.equal(b.morceaux.a.dernier, "2026-12-12");
  assert.equal(b.morceaux.a.vitesse_max, 80);
  assert.deepEqual(b.morceaux.a.vitesses, [
    { jour: "2026-12-10", vitesse: 70 },
    { jour: "2026-12-12", vitesse: 80 },
  ]);
  assert.equal(b.morceaux.b.vitesse_max, 0);
  assert.equal(b.total_minutes, 27);
});
