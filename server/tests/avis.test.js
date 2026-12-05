const test = require("node:test");
const assert = require("node:assert/strict");
const A = require("../pb_hooks/lib/avis.js");

const d = {
  semaine: { joursSaisis: 4, scoreMoyen: 52, kcalMoyen: 2588, portions: { proteines: 2.5, legumes: 2.5, feculents: 4, gras: 3, plaisir: 2 }, alcool: 1, repasExterieur: 2, ecarts: [{ texte: "Légumes sous la cible 4 jours sur 4." }] },
  cibles: { proteines: 5, legumes: 6, feculents: 3.5, gras: 4, plaisir: 1 },
  poids: { dernier: { poids: 138.11 }, tendance: 137.1, variation7: 0.3 },
  objectif: { cible: 130, kgSemaine: 0.5, reste: 7.1 },
  energie: { entretien: 3300, cible: 2750 },
};

test("faits : tous les chiffres viennent du NAS", () => {
  const f = A.faits(d);
  assert.match(f.texte, /repas notés 4 jour\(s\) sur 7/);
  assert.match(f.texte, /Portions de légumes \(poings\) : 2,5 par jour en moyenne, cible 6\./);
  assert.match(f.texte, /Dernière pesée : 138,1 kg\./);
  assert.match(f.texte, /Repère pour son objectif : environ 2750 kcal par jour\./);
  assert.ok(f.nombres.includes(2588) && f.nombres.includes(137.1));
});

test("vérification : un chiffre inventé est signalé, les petites quantités passent", () => {
  const f = A.faits(d);
  assert.deepEqual(A.nonVerifies("Tu manges environ 2588 kcal, vise 2 750. Ajoute 2 poings de légumes.", f.nombres), []);
  assert.deepEqual(A.nonVerifies("Tu as perdu 12 kg et mangé 1800 kcal.", f.nombres), [12, 1800]);
});

test("nettoyage du Markdown", () => {
  assert.equal(A.nettoyer("## Avis\n**Bien** joué\n* un conseil"), "Avis\nBien joué\n- un conseil");
});

test("sans repas : faits minimaux", () => {
  assert.equal(A.faits({}).texte, "Période : les 7 derniers jours ; repas notés 0 jour(s) sur 7.");
});
