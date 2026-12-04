const test = require("node:test");
const assert = require("node:assert/strict");
const G = require("../pb_hooks/lib/objectifs.js");

test("objectif chiffré : pourcentage dans les deux sens, borné", () => {
  assert.deepEqual(G.avancement({ type: "chiffre", depart: 0, cible: 5000, actuel: 1250, unite: "€" }), { pct: 25, texte: "1250 € sur 5000 € (départ 0 €).", prochaine: null });
  assert.equal(G.avancement({ type: "chiffre", depart: 30, cible: 20, actuel: 25 }).pct, 50); // on vise une baisse
  assert.equal(G.avancement({ type: "chiffre", depart: 0, cible: 10, actuel: 14 }).pct, 100);
  assert.equal(G.avancement({ type: "chiffre", depart: 5, cible: 5, actuel: 5 }).pct, null);
});

test("objectif par étapes : avancement et prochaine action", () => {
  const t = [
    { titre: "Choisir le notaire", etat: "fait" },
    { titre: "Visiter", etat: "a_faire" },
    { titre: "Demander le prêt", etat: "a_faire", echeance: "2026-12-10" },
    { titre: "Simuler", etat: "a_faire", echeance: "2026-12-10", priorite: "haute" },
  ];
  assert.deepEqual(G.avancement({ type: "etapes" }, t), { pct: 25, texte: "1 étape sur 4.", prochaine: "Simuler" });
  assert.equal(G.avancement({ type: "etapes" }, []).pct, null);
});

test("objectif de poids : repris de la progression", () => {
  const r = G.avancement({ type: "poids" }, [], { statut: "en_cours", cible: 75, perdu: 2.5, total: 8, pct: 31, reste: 5.5 });
  assert.deepEqual(r, { pct: 31, texte: "2,5 kg perdus sur 8, reste 5,5 kg.", prochaine: null });
  assert.equal(G.avancement({ type: "poids" }, [], null).pct, null);
});

test("arbre et lignes du bilan", () => {
  const a = G.arbre([
    { id: "c", horizon: "court", parent: "l", titre: "C" },
    { id: "l", horizon: "long", titre: "L" },
    { id: "m", horizon: "moyen", parent: "absent", titre: "M" },
  ]);
  assert.deepEqual(a.map((g) => [g.id, g.enfants.map((e) => e.id)]), [["l", ["c"]], ["m", []]]);
  assert.deepEqual(
    G.lignesBilan([
      { titre: "Maison", horizon: "long", etat: "en_cours", pct: 10, prochaine: "Simuler" },
      { titre: "Lire 2 livres", horizon: "court", etat: "en_cours", pct: 50 },
      { titre: "Vieux", horizon: "court", etat: "abandonne", pct: 0 },
    ]),
    ["Lire 2 livres (50 %)", "Maison (10 %) → Simuler"],
  );
});
