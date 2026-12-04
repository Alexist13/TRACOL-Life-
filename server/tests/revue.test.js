const test = require("node:test");
const assert = require("node:assert/strict");
const R = require("../pb_hooks/lib/revue.js");

test("semaine visée : le week-end prépare la suivante, en semaine la courante", () => {
  assert.equal(R.lundiDe("2026-12-06"), "2026-11-30"); // dimanche
  assert.equal(R.semaineVisee("2026-12-06"), "2026-12-07"); // dimanche → lundi suivant
  assert.equal(R.semaineVisee("2026-12-04"), "2026-12-07"); // vendredi
  assert.equal(R.semaineVisee("2026-12-08"), "2026-12-07"); // mardi : en retard, semaine courante
  assert.deepEqual(R.periodeRevue("2026-12-07"), { de: "2026-11-30", a: "2026-12-06" });
});

test("priorités : 1 à 3, liens propres", () => {
  assert.deepEqual(R.validerPriorites([{ titre: " Simuler le prêt ", tache: "abcdefghijklmno", objectif: "x" }, { titre: "" }]), {
    priorites: [{ titre: "Simuler le prêt", tache: "abcdefghijklmno", objectif: "" }],
  });
  assert.match(R.validerPriorites([]).erreur, /au moins une/);
  assert.match(R.validerPriorites([1, 2, 3, 4].map((i) => ({ titre: "p" + i }))).erreur, /Trois/);
});

test("bilan : priorité faite cochée", () => {
  assert.deepEqual(R.lignesBilan([{ titre: "A", tache: "t1" }, { titre: "B", tache: "" }], ["t1"]), ["✓ A", "B"]);
});

test("rappel du dimanche : une fois, après l'heure, si la revue n'est pas faite", () => {
  const base = { jour: "2026-12-06", heure: 18, minute: 5, reglage: "", revueFaite: false, dejaRappele: "" };
  assert.equal(R.rappelDu(base), true);
  assert.equal(R.rappelDu({ ...base, heure: 17 }), false);
  assert.equal(R.rappelDu({ ...base, jour: "2026-12-05" }), false);
  assert.equal(R.rappelDu({ ...base, revueFaite: true }), false);
  assert.equal(R.rappelDu({ ...base, dejaRappele: "2026-12-06" }), false);
  assert.equal(R.rappelDu({ ...base, reglage: "20:30", heure: 19 }), false);
  assert.equal(R.rappelDu({ ...base, desactive: true }), false);
});
