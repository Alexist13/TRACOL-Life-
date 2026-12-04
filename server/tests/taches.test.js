const test = require("node:test");
const assert = require("node:assert/strict");
const T = require("../pb_hooks/lib/taches.js");

test("récurrence : prochaine échéance", () => {
  assert.equal(T.prochaineEcheance("hebdo", "2026-12-04", "2026-12-04"), "2026-12-11");
  assert.equal(T.prochaineEcheance("mensuel", "2026-01-31", "2026-01-31"), "2026-02-28");
  assert.equal(T.prochaineEcheance("annuel", "2028-02-29", "2028-02-29"), "2029-02-28");
  assert.equal(T.prochaineEcheance("quotidien", "", "2026-12-04"), "2026-12-05");
  assert.equal(T.prochaineEcheance("", "2026-12-04", "2026-12-04"), null);
});

test("récurrence oubliée : pas de rattrapage en série, on repart après aujourd'hui", () => {
  assert.equal(T.prochaineEcheance("quotidien", "2026-12-01", "2026-12-04"), "2026-12-05");
  assert.equal(T.prochaineEcheance("hebdo", "2026-11-20", "2026-12-04"), "2026-12-11");
});

test("tâches du jour : en retard d'abord, puis priorité", () => {
  const r = T.duJour(
    [
      { titre: "Plus tard", etat: "a_faire", echeance: "2026-12-09" },
      { titre: "Faite", etat: "fait", echeance: "2026-12-04" },
      { titre: "Basse", etat: "a_faire", echeance: "2026-12-04", priorite: "basse" },
      { titre: "Haute", etat: "a_faire", echeance: "2026-12-04", priorite: "haute" },
      { titre: "Oubliée", etat: "a_faire", echeance: "2026-12-01" },
      { titre: "Sans date", etat: "a_faire", echeance: "" },
    ],
    "2026-12-04",
  );
  assert.deepEqual(r.map((t) => [t.titre, t.retard]), [["Oubliée", true], ["Haute", false], ["Basse", false]]);
});
