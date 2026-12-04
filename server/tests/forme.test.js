const test = require("node:test");
const assert = require("node:assert/strict");
const F = require("../pb_hooks/lib/forme.js");

const l = (jour, cle, valeur) => ({ jour, cle, valeur });

test("durées et milliers en français", () => {
  assert.equal(F.duree(24000), "6 h 40");
  assert.equal(F.duree(7200), "2 h");
  assert.equal(F.duree(1500), "25 min");
  assert.equal(F.milliers(8213), "8 213");
});

test("nuit de ce matin, pas d'hier et moyenne", () => {
  const lignes = [
    l("2026-12-04", "sommeil_duree", 24000), l("2026-12-04", "sommeil_profond", 4200), l("2026-12-04", "sommeil_reveils", 2),
    l("2026-12-03", "pas", 8200), l("2026-12-02", "pas", 6000), l("2026-12-01", "pas", 10000),
    l("2026-12-04", "pas", 500), // aujourd'hui : ignoré
  ];
  const r = F.resume(lignes, "2026-12-04");
  assert.equal(r.nuit.duree, 24000);
  assert.equal(r.nuit.cetteNuit, true);
  assert.equal(r.pasHier, 8200);
  assert.equal(r.pasMoy7, 8067);
  const b = F.lignesBilan(r);
  assert.deepEqual(b.lignes, ["Cette nuit : 6 h 40 de sommeil (profond 1 h 10, 2 réveils).", "Hier : 8 200 pas (moyenne sur 7 jours : 8 067)."]);
  assert.equal(b.court, "😴 Nuit : 6 h 40 · 8 200 pas hier.");
});

test("synchro pas encore passée : nuit d'avant ; rien → vide", () => {
  const r = F.resume([l("2026-12-03", "sommeil_duree", 25200)], "2026-12-04");
  assert.equal(r.nuit.cetteNuit, false);
  assert.equal(r.pasMoy7, null);
  assert.match(F.lignesBilan(r).lignes[0], /^Nuit précédente : 7 h/);
  assert.deepEqual(F.lignesBilan(F.resume([], "2026-12-04")), { lignes: [], court: "" });
});
