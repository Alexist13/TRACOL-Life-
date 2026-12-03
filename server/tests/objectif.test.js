const test = require("node:test");
const assert = require("node:assert/strict");
const O = require("../pb_hooks/lib/objectif.js");

const obj = { cible: 75, depart: 85, rythme: "normal", debut: "2026-11-01" };

test("objectif invalide ignoré", () => {
  assert.equal(O.normaliser(null), null);
  assert.equal(O.normaliser({ cible: 10, depart: 85, debut: "2026-11-01" }), null);
  assert.equal(O.normaliser({ ...obj, rythme: "turbo" }).rythme, "normal");
});

test("progression dans le rythme : pourcentage et date estimée", () => {
  // 32 jours ≈ 4,6 semaines × 0,5 = 2,3 kg attendus → 82,7 ; actuel 82,5
  const p = O.progression(obj, { tendance: 82.5, rythme: -0.5 }, "2026-12-03");
  assert.equal(p.perdu, 2.5);
  assert.equal(p.reste, 7.5);
  assert.equal(p.pct, 25);
  assert.equal(p.attendu, 82.7);
  assert.equal(p.statut, "en_cours");
  assert.equal(p.dateEstimee, "2027-03-18"); // 7,5 / 0,5 = 15 semaines = 105 jours
  assert.equal(O.ajustement(p, { feculents: 4, gras: 4 }), null);
});

test("en retard et trop lent : retirer une main de féculents", () => {
  const p = O.progression(obj, { tendance: 84.5, rythme: -0.1 }, "2026-12-03");
  assert.equal(p.statut, "retard");
  const a = O.ajustement(p, { proteines: 5, legumes: 6, feculents: 4, gras: 4, plaisir: 1 });
  assert.equal(a.sens, -1);
  assert.equal(a.cibles.feculents, 3);
  assert.match(a.texte, /0,1 kg par semaine pour 0,5 visé/);
});

test("féculents déjà au minimum : on retire du gras ; puis plus rien", () => {
  const p = O.progression(obj, { tendance: 84.5, rythme: 0.2 }, "2026-12-03");
  assert.equal(O.ajustement(p, { feculents: 2, gras: 4 }).type, "gras");
  assert.equal(O.ajustement(p, { feculents: 2, gras: 2 }), null);
});

test("perte trop rapide : rajouter des féculents", () => {
  const p = O.progression(obj, { tendance: 80, rythme: -1.2 }, "2026-12-03");
  assert.equal(p.statut, "avance");
  assert.equal(O.ajustement(p, { feculents: 4, gras: 4 }).sens, 1);
});

test("premières semaines : pas de jugement ; objectif atteint", () => {
  assert.equal(O.progression({ ...obj, debut: "2026-11-25" }, { tendance: 85, rythme: 0 }, "2026-12-03").statut, "debut");
  assert.equal(O.progression(obj, { tendance: 74.8 }, "2026-12-03").statut, "atteint");
  assert.equal(O.progression(obj, { tendance: null, dernier: null }, "2026-12-03").statut, "sans_mesure");
});

test("pas de nouvel ajustement moins de 14 jours après le précédent", () => {
  const p = O.progression({ ...obj, ajuste: "2026-11-25" }, { tendance: 84.5, rythme: -0.1 }, "2026-12-03");
  assert.equal(p.depuisAjuste, 8);
  assert.equal(O.ajustement(p, { feculents: 4, gras: 4 }), null);
  const q = O.progression({ ...obj, ajuste: "2026-11-15" }, { tendance: 84.5, rythme: -0.1 }, "2026-12-03");
  assert.equal(O.ajustement(q, { feculents: 4, gras: 4 }).sens, -1);
});
