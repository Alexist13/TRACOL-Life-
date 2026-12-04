const test = require("node:test");
const assert = require("node:assert/strict");
const H = require("../pb_hooks/lib/historique.js");

const cibles = { proteines: 5, legumes: 6, feculents: 4, gras: 4, plaisir: 1 };
const jour = (i, o = {}) => ({
  jour: `2026-12-0${i}`,
  nbRepas: o.vide ? 0 : 3,
  score: o.vide ? null : o.score ?? 75,
  kcal: o.vide ? 0 : 1800,
  alcool: o.alcool || 0,
  exterieur: o.exterieur || 0,
  portions: o.vide ? { proteines: 0, legumes: 0, feculents: 0, gras: 0, plaisir: 0 } : { proteines: 5, legumes: o.legumes ?? 6, feculents: o.feculents ?? 4, gras: 4, plaisir: 1 },
  cibles,
});

test("semaine : moyennes sur les jours notés, écarts récurrents", () => {
  const r = H.resumePeriode([
    jour(1, { legumes: 3 }), jour(2, { legumes: 4, alcool: 2 }), jour(3, { legumes: 2, exterieur: 1 }),
    jour(4, { legumes: 6, feculents: 6 }), jour(5, { legumes: 5 }), jour(6, { vide: true }), jour(7, { legumes: 6, score: 90 }),
  ]);
  assert.equal(r.joursSaisis, 6);
  assert.equal(r.scoreMoyen, 78);
  assert.equal(r.portions.legumes, 4.3);
  assert.equal(r.repasExterieur, 1);
  assert.equal(r.alcool, 2);
  assert.deepEqual(r.ecarts.map((e) => e.texte), ["Légumes sous la cible 4 jours sur 6."]);
  assert.equal(r.ciblesRespectees, true);
  assert.equal(H.phrase(r), "6 jours notés sur 7, score moyen 78/100, 1 repas dehors, 2 verres d'alcool.");
});

test("période vide ou trop courte : pas d'écarts inventés", () => {
  const r = H.resumePeriode([jour(1, { vide: true }), jour(2, { legumes: 1 })]);
  assert.equal(r.scoreMoyen, 75);
  assert.deepEqual(r.ecarts, []);
  assert.equal(r.ciblesRespectees, false);
  assert.equal(H.phrase(H.resumePeriode([jour(1, { vide: true })])), "Aucun repas noté sur cette période.");
});

test("réglages : demi-portions, bornes", () => {
  const ok = H.validerReglages({ cibles: { ...cibles, legumes: 6.5 }, kcal: { proteines: 120, legumes: 25, feculents: 110, gras: 90, plaisir: 200 } });
  assert.equal(ok.cibles.legumes, 6.5);
  assert.match(H.validerReglages({ cibles: { ...cibles, gras: 2.3 }, kcal: ok.kcal }).erreur, /matières grasses/);
  assert.match(H.validerReglages({ cibles, kcal: { ...ok.kcal, plaisir: -1 } }).erreur, /plaisir/);
});

test("suggestion : seulement si la tendance stagne et que les cibles sont respectées", () => {
  assert.equal(H.suggestion({ ciblesRespectees: true, variation14: -0.6, cibles }), null);
  assert.equal(H.suggestion({ ciblesRespectees: false, variation14: 0.2, cibles }), null);
  const s = H.suggestion({ ciblesRespectees: true, variation14: 0.2, cibles });
  assert.equal(s.cibles.feculents, 3);
  assert.equal(s.texte, "Ta tendance a pris 0,2 kg en 14 jours alors que tu respectes tes cibles : essaie 1 main de féculents par jour en moins.");
  assert.equal(H.suggestion({ ciblesRespectees: true, variation14: 0, cibles: { ...cibles, feculents: 2 } }).cibles.gras, 3);
  assert.equal(H.suggestion({ ajustementObjectif: { cibles: { a: 1 }, texte: "x" } }).texte, "x");
});
