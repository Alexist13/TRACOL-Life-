const test = require("node:test");
const assert = require("node:assert/strict");
const E = require("../pb_hooks/lib/energie.js");

const p = { taille: 180, annee_naissance: 1986, sexe: "homme", activite: "sedentaire" };

test("profil incomplet : on dit ce qui manque", () => {
  assert.deepEqual(E.besoins({}, 137, 0.5, "2026-12-05").manque, ["taille", "année de naissance", "sexe", "activité"]);
  assert.deepEqual(E.besoins(p, null, 0.5, "2026-12-05").manque, ["poids"]);
});

test("Mifflin-St Jeor, entretien et cible pour 0,5 kg/semaine", () => {
  const b = E.besoins(p, 137, 0.5, "2026-12-05");
  // 10×137 + 6,25×180 − 5×40 + 5 = 2300
  assert.equal(b.age, 40);
  assert.equal(b.metabolisme, 2300);
  assert.equal(b.entretien, 2750); // 2300 × 1,2 = 2760 → 2750
  assert.equal(b.cible, 2200); // 2750 − 550
  assert.equal(b.limite, false);
  assert.equal(E.phrase(b, 0.5), "Environ 2 200 kcal par jour pour perdre 0,5 kg par semaine (pour garder ton poids : 2 750).");
});

test("plancher : jamais sous 1500 (homme) ni 1000 sous l'entretien", () => {
  const b = E.besoins({ ...p, taille: 160, annee_naissance: 1950 }, 60, 0.75, "2026-12-05");
  assert.equal(b.cible, 1500);
  assert.equal(b.limite, true);
  const sans = E.besoins(p, 137, null, "2026-12-05");
  assert.equal(sans.cible, undefined);
  assert.equal(E.phrase(sans, null), "Environ 2 750 kcal par jour pour garder ton poids.");
});
