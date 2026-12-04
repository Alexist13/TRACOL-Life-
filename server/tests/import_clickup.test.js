const test = require("node:test");
const assert = require("node:assert/strict");
const I = require("../pb_hooks/lib/import_clickup.js");

const fichier = {
  format: "tracol-clickup",
  taches: [
    { id: "a1", titre: "Réserver les billets", projet: "Voyage Vietnam", priorite: "high" },
    { id: "a2", titre: "Budget &amp; admin", projet: "Budget &amp; administratif", priorite: "urgent", echeance: "2026-12-10" },
    { id: "a2", titre: "doublon dans le fichier", projet: "x" },
    { id: "a3", titre: "Héberger ntfy", projet: "Infra", priorite: null, proposee: false, raison: "déjà fait dans TRACOL" },
    { id: "a4", titre: "Sans projet", priorite: "low", echeance: "demain" },
    { id: "", titre: "sans identifiant" },
  ],
};

test("lecture : nettoyage, priorités, doublons du fichier", () => {
  const { taches } = I.lire(JSON.stringify(fichier));
  assert.deepEqual(taches.map((t) => [t.id, t.titre, t.projet, t.priorite, t.echeance, t.proposee]), [
    ["a1", "Réserver les billets", "Voyage Vietnam", "haute", "", true],
    ["a2", "Budget & admin", "Budget & administratif", "haute", "2026-12-10", true],
    ["a3", "Héberger ntfy", "Infra", "normale", "", false],
    ["a4", "Sans projet", "", "basse", "", true],
  ]);
  assert.match(I.lire("{}").erreur, /pas un fichier/);
  assert.match(I.lire("pas du json").erreur, /pas un fichier/);
});

test("aperçu : projets nouveaux, tâches déjà importées, sans projet en dernier", () => {
  const { taches } = I.lire(fichier);
  const a = I.apercu(taches, [{ nom: "infra" }], ["a1"]);
  assert.deepEqual(a.parProjet.map((g) => [g.nom, g.nouveau, g.taches.length]), [
    ["Budget & administratif", true, 1],
    ["Infra", false, 1],
    ["Voyage Vietnam", true, 1],
    ["", false, 1],
  ]);
  assert.equal(a.doublons, 1);
  assert.equal(a.proposees, 2); // a2 et a4 (a1 déjà importée, a3 non proposée)
});
