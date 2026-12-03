const test = require("node:test");
const assert = require("node:assert/strict");
const N = require("../pb_hooks/lib/nutrition.js");

const repas = (o) => ({ lieu: "maison", proteines: 0, legumes: 0, feculents: 0, gras: 0, plaisir: 0, ...o });

test("journée vide : pas de score, écart « aucun repas saisi »", () => {
  const b = N.bilanJour([], []);
  assert.equal(b.score, null);
  assert.equal(b.kcal, 0);
  assert.equal(b.ecarts[0].texte, "aucun repas saisi");
});

test("journée parfaite : 100, aucun écart", () => {
  const jour = [
    repas({ proteines: 1, feculents: 1, gras: 1 }),
    repas({ proteines: 2, legumes: 3, feculents: 1.5, gras: 1.5 }),
    repas({ proteines: 2, legumes: 3, feculents: 1.5, gras: 1.5, plaisir: 1 }),
  ];
  const b = N.bilanJour(jour, []);
  assert.deepEqual(b.portions, { proteines: 5, legumes: 6, feculents: 4, gras: 4, plaisir: 1 });
  assert.equal(b.score, 100);
  assert.deepEqual(b.ecarts, []);
  // 5×120 + 6×25 + 4×110 + 4×90 + 1×200
  assert.equal(b.kcal, 1750);
});

test("manque de légumes et excès de féculents : les deux écarts principaux", () => {
  const b = N.bilanJour([repas({ proteines: 5, legumes: 2, feculents: 8, gras: 4 })], []);
  assert.equal(b.ecarts.length, 2);
  assert.deepEqual(b.ecarts.map((e) => e.type).sort(), ["feculents", "legumes"]);
  assert.ok(b.ecarts.some((e) => e.texte === "féculents : 8/4 (+4)"));
  assert.ok(b.ecarts.some((e) => e.texte === "légumes : 2/6"));
  // légumes 30×2/6 = 10, protéines 25, féculents 0 (excès = 100 % de la cible), gras 15, plaisir 15
  assert.equal(b.score, 65);
});

test("restaurant : le gras est majoré de 25 %", () => {
  const resto = N.portionsRepas(repas({ lieu: "restaurant", gras: 2 }));
  assert.equal(resto.gras, 2.5);
  const cantine = N.portionsRepas(repas({ lieu: "cantine", gras: 1 }));
  assert.equal(cantine.gras, 1.3);
  const maison = N.portionsRepas(repas({ gras: 2 }));
  assert.equal(maison.gras, 2);
});

test("alcool : kcal ajoutées et malus de 5 points par verre, plafonné à 20", () => {
  const jour = [repas({ proteines: 5, legumes: 6, feculents: 4, gras: 4 })];
  const deux = N.bilanJour(jour, [{ type: "alcool", quantite: 2 }, { type: "cafe", quantite: 3 }]);
  assert.equal(deux.score, 90);
  assert.equal(deux.alcool, 2);
  assert.equal(deux.cafe, 3);
  assert.equal(deux.kcal, 5 * 120 + 6 * 25 + 4 * 110 + 4 * 90 + 2 * 120);
  assert.equal(deux.ecarts[0].texte, "alcool : 2 verres");
  const six = N.bilanJour(jour, [{ type: "alcool", quantite: 6 }]);
  assert.equal(six.score, 80);
});

test("plaisir : pente douce (2 au lieu de 1 → moitié des points)", () => {
  const b = N.bilanJour([repas({ proteines: 5, legumes: 6, feculents: 4, gras: 4, plaisir: 2 })], []);
  assert.equal(b.score, 93); // 100 − 15 × 0,5 = 92,5 → 93
});

test("réglages personnels : cibles et kcal modifiées, valeurs invalides ignorées", () => {
  const r = N.reglages({ cibles: { feculents: 3, gras: "x", legumes: -1 }, kcal: { plaisir: 250 }, coefGrasExterieur: 1.5 });
  assert.equal(r.cibles.feculents, 3);
  assert.equal(r.cibles.gras, 4);
  assert.equal(r.cibles.legumes, 6);
  assert.equal(r.kcal.plaisir, 250);
  assert.equal(r.coefGrasExterieur, 1.5);
  assert.deepEqual(N.reglages(null).cibles, N.CIBLES_DEFAUT);
});

test("valeurs vides ou négatives comptent pour zéro", () => {
  const b = N.bilanJour([{ lieu: "maison", proteines: "", legumes: null, feculents: -2 }], [{ type: "alcool", quantite: -1 }]);
  assert.equal(b.kcal, 0);
  assert.equal(b.alcool, 0);
});
