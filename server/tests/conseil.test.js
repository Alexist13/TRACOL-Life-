const test = require("node:test");
const assert = require("node:assert/strict");
const C = require("../pb_hooks/lib/conseil.js");

const cibles = { proteines: 5, legumes: 6, feculents: 4, gras: 4, plaisir: 1 };
const bilan = (p, o = {}) => ({ cibles, portions: { proteines: 0, legumes: 0, feculents: 0, gras: 0, plaisir: 0, ...p }, nbRepas: 1, score: 70, alcool: 0, ...o });

test("prochain repas : le reste du jour réparti sur les repas restants", () => {
  // Midi : petit-déj fait (1 protéine, 1 féculent, 1 gras) → reste réparti sur déjeuner + dîner
  const r = C.prochainRepas(bilan({ proteines: 1, feculents: 1, gras: 1 }), 12);
  assert.equal(r.repas, "dejeuner");
  assert.deepEqual(r.portions, { proteines: 2, legumes: 3, feculents: 1.5, gras: 1.5 });
  assert.equal(r.texte, "Au déjeuner : 2 paumes de protéines, 3 poings de légumes, 1,5 main de féculents, 1,5 pouce de matières grasses.");
});

test("prochain repas : dîner avec cibles atteintes, petit-déj sans légumes, et le soir → demain", () => {
  assert.match(C.prochainRepas(bilan({ proteines: 5, legumes: 6, feculents: 4, gras: 4 }), 19).texte, /cibles du jour sont atteintes/);
  assert.equal(C.prochainRepas(bilan({}), 7).portions.legumes, 0);
  assert.equal(C.prochainRepas(bilan({}), 22).repas, "demain");
});

test("écarts qui reviennent : les deux plus fréquents, avec une idée", () => {
  const semaine = Array.from({ length: 6 }, () => bilan({ proteines: 5, legumes: 2, feculents: 7, gras: 4 }));
  const c = C.conseilDuJour({ bilan: bilan({}), heure: 12, semaine, faims: [], numeroJour: 0 });
  assert.equal(c.points.length, 2);
  assert.match(c.points[0].texte, /^Légumes sous la cible 6 jours sur 6\. Idée : /);
  assert.match(c.points[1].texte, /^Féculents au-dessus de la cible 6 jours sur 6/);
});

test("bonne semaine : encouragement ; alcool et faim signalés", () => {
  const semaine = Array.from({ length: 7 }, () => bilan({ proteines: 5, legumes: 6, feculents: 4, gras: 4, plaisir: 1 }, { score: 90, alcool: 1 }));
  const c = C.conseilDuJour({ bilan: bilan({}), heure: 12, semaine, faims: [4, 5, 4, 4], numeroJour: 1 });
  assert.deepEqual(c.points.map((p) => p.ton), ["attention", "idee", "bien"]);
  assert.match(c.points[0].texte, /7 verres/);
  assert.match(c.points[2].texte, /score moyen 90/);
});

test("objectif en retard : l'ajustement des portions passe en premier", () => {
  const objectif = { statut: "retard", ecart: 1.2 };
  const ajustement = { sens: -1, texte: "retire 1 main de féculents" };
  const c = C.conseilDuJour({ bilan: bilan({}), heure: 12, semaine: [], faims: [], objectif, ajustement });
  assert.equal(c.points[0].texte, "retire 1 main de féculents");
});

test("peu de repas notés : invitation à noter", () => {
  const semaine = Array.from({ length: 5 }, () => bilan({}, { nbRepas: 0 }));
  const c = C.conseilDuJour({ bilan: bilan({}), heure: 12, semaine, faims: [] });
  assert.match(c.points[0].texte, /Peu de repas notés/);
});

test("le soir avec presque rien mangé : portions plafonnées à un vrai repas", () => {
  const r = C.prochainRepas(bilan({ proteines: 1, feculents: 1, gras: 1 }), 20);
  assert.deepEqual(r.portions, { proteines: 2, legumes: 3, feculents: 2, gras: 2 });
});
