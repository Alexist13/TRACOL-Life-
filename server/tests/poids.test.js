const test = require("node:test");
const assert = require("node:assert/strict");
const P = require("../pb_hooks/lib/poids.js");

const jours = (debut, valeurs) =>
  valeurs.map((poids, i) => ({ jour: P.versJour(P.numJour(debut) + i), poids })).filter((m) => m.poids != null);

test("aucune mesure", () => {
  const r = P.resume([], "2026-12-03");
  assert.equal(r.tendance, null);
  assert.deepEqual(r.serie, []);
});

test("moyenne mobile sur 7 jours, ordre et doublons du jour gérés", () => {
  const s = P.serie([
    { jour: "2026-12-02", poids: 80 },
    { jour: "2026-12-01", poids: 81 },
    { jour: "2026-12-02", poids: 79 }, // deux pesées le même jour → moyenne 79,5
  ]);
  assert.deepEqual(s.map((x) => x.jour), ["2026-12-01", "2026-12-02"]);
  assert.equal(s[1].poids, 79.5);
  assert.equal(s[1].tendance, 80.25);
});

test("la fenêtre glisse : une mesure de plus de 7 jours ne compte plus", () => {
  const s = P.serie(jours("2026-11-01", [90, null, null, null, null, null, null, 80]));
  assert.equal(s[1].tendance, 80);
});

test("variation sur 7 jours et rythme hebdomadaire", () => {
  // −0,1 kg par jour pendant 40 jours
  const m = jours("2026-10-25", Array.from({ length: 40 }, (_, i) => 85 - i * 0.1));
  const r = P.resume(m, "2026-12-03");
  assert.equal(r.dernier.poids, 81.1);
  assert.equal(r.variation7, -0.7);
  assert.equal(r.variation30, -3);
  assert.equal(r.rythme, -0.7);
});

test("pesées espacées : la tendance reste celle du dernier jour mesuré pendant 7 jours", () => {
  const m = [{ jour: "2026-11-30", poids: 80 }];
  assert.equal(P.resume(m, "2026-12-03").tendance, 80);
  assert.equal(P.resume(m, "2026-12-10").tendance, null);
});
