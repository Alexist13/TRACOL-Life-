const test = require("node:test");
const assert = require("node:assert/strict");
const S = require("../pb_hooks/lib/semaine_repas.js");
const H = require("../pb_hooks/lib/historique.js");

test("semaine visée : la semaine en cours le dimanche, sinon la précédente", () => {
  assert.deepEqual(S.semaineVisee("2026-12-13"), { lundi: "2026-12-07", dimanche: "2026-12-13" }); // dimanche
  assert.deepEqual(S.semaineVisee("2026-12-11"), { lundi: "2026-11-30", dimanche: "2026-12-06" }); // vendredi
  assert.deepEqual(S.semaineVisee("2026-12-07"), { lundi: "2026-11-30", dimanche: "2026-12-06" }); // lundi
  assert.equal(S.lundiDe("2026-12-06"), "2026-11-30");
  assert.equal(S.jourSemaine("2026-12-07"), 0);
});

const cibles = { proteines: 5, legumes: 6, feculents: 4, gras: 4, plaisir: 1 };
const jour = (j, p, score, extra = {}) => ({ jour: j, nbRepas: 3, score, kcal: 1800, alcool: 0, exterieur: 0, portions: p, cibles, ...extra });

test("présentation : ce qui va, ce qui coince, pistes liées aux écarts", () => {
  const peuLegumes = { proteines: 5, legumes: 2, feculents: 4, gras: 6, plaisir: 1 };
  const jours = S.jours7("2026-12-07").map((j, i) => jour(j, peuLegumes, 60 + i));
  const p = S.presentation({ lundi: "2026-12-07", jours, repas: [{ id: "a", jour: "2026-12-08", photo: "x.jpg" }, { id: "b", jour: "2026-12-07", description: "salade" }, { id: "c", jour: "2026-12-07" }], resume: H.resumePeriode(jours), precedente: { scoreMoyen: 55 }, poids: { variation7: -0.4 } });
  assert.equal(p.chiffres.joursSaisis, 7);
  assert.equal(p.portions.find((x) => x.type === "legumes").statut, "manque");
  assert.equal(p.portions.find((x) => x.type === "gras").statut, "exces");
  assert.equal(p.portions.find((x) => x.type === "proteines").statut, "ok");
  assert.ok(p.vaBien.some((t) => /régularité/.test(t)));
  assert.ok(p.vaBien.some((t) => /hausse de 8 points/.test(t)));
  assert.ok(p.vaBien.some((t) => /baisse de 0,4 kg/.test(t)));
  assert.ok(p.coince.some((t) => /Pas assez de légumes : 2 par jour pour une cible de 6/.test(t)));
  assert.ok(p.pistes[0].startsWith("Ajoute un poing de légumes"));
  assert.deepEqual(p.marquants.map((x) => x.id), ["a", "b"]);
  assert.deepEqual(p.meilleur, { jour: "2026-12-13", score: 66 });
  assert.deepEqual(p.moinsBon, { jour: "2026-12-07", score: 60 });
  assert.deepEqual(p.manques, ["legumes"]);
});

test("présentation : semaine peu notée → piste de régularité, rien d'inventé", () => {
  const jours = S.jours7("2026-12-07").map((j, i) => (i < 2 ? jour(j, cibles, 80) : { jour: j, nbRepas: 0, score: null, kcal: 0, alcool: 0, portions: {}, cibles }));
  const p = S.presentation({ lundi: "2026-12-07", jours, repas: [], resume: H.resumePeriode(jours) });
  assert.ok(p.coince[0].startsWith("Seulement 2 jours notés"));
  assert.ok(p.pistes[0].startsWith("Note au moins un repas"));
});

test("idées en déplacement : trois moments, priorité à ce qui manque, variété selon la graine", () => {
  const a = S.idees({ manques: ["legumes"], graine: 0 });
  assert.deepEqual(a.map((m) => m.moment), ["petit_dej", "midi", "soir"]);
  assert.equal(a[1].idees.length, 2);
  const midiLegumes = S.IDEES.filter((i) => i.moment === "midi").sort((x, y) => (y.apporte.legumes || 0) - (x.apporte.legumes || 0))[0];
  assert.ok(a[1].idees.some((i) => i.texte === midiLegumes.texte) || a[1].idees.every((i) => S.IDEES.find((x) => x.texte === i.texte).apporte.legumes >= 1.5));
  const b = S.idees({ manques: ["legumes"], graine: 1 });
  assert.notDeepEqual(a[1].idees, b[1].idees);
});

test("déplacements : jours de la semaine, nettoyage", () => {
  const carte = S.nettoyerDeplacements({ "2026-12-08": "deplacement", "2026-12-09": "maison", "x": "deplacement", "2026-01-01": "deplacement", "2026-12-10": "autre" }, "2026-12-11");
  assert.deepEqual(carte, { "2026-12-08": "deplacement", "2026-12-09": "maison" });
  assert.deepEqual(S.deplacementsDe(carte, "2026-12-07"), ["2026-12-08"]);
});

test("faits pour l'IA : période, déplacements, descriptions seulement si fournies", () => {
  const t = S.faitsSemaine("Période : les 7 derniers jours ; repas notés 5 jour(s) sur 7.\nScore d'équilibre moyen : 70/100.", { lundi: "2026-12-07", dimanche: "2026-12-13", deplacements: ["2026-12-15", "2026-12-16"], descriptions: [] });
  assert.ok(t.startsWith("Semaine du 2026-12-07 au 2026-12-13 ; repas notés 5 jour(s) sur 7."));
  assert.ok(!/derniers jours/.test(t));
  assert.ok(/en déplacement : mardi, mercredi/.test(t));
  assert.ok(!/Repas décrits/.test(t));
  const t2 = S.faitsSemaine("x", { lundi: "2026-12-07", dimanche: "2026-12-13", descriptions: ["phở bœuf"] });
  assert.ok(/pas de déplacement/.test(t2) && /- phở bœuf/.test(t2));
  const q = S.requeteClaude("claude-opus-5-5", t);
  assert.equal(q.messages[0].role, "user");
  assert.ok(/Ce qui coince/.test(q.system));
});
