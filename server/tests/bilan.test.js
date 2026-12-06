const test = require("node:test");
const assert = require("node:assert/strict");
const B = require("../pb_hooks/lib/bilan.js");

const complet = {
  jour: "2026-12-04",
  prenom: "Alexis",
  meteo: { texte: "Ensoleillé, 3 à 11 °C.", court: "☀️ 3 à 11 °C" },
  agenda: [{ titre: "Dentiste", debut: "2026-12-04T10:30:00" }],
  taches: [{ titre: "Payer la cantine" }, { titre: "Rappeler le garage", retard: true }],
  hier: { nbRepas: 3, score: 72, kcal: 1850, alcool: 1, ecarts: [{ type: "legumes", texte: "légumes : 3/6" }] },
  poids: { dernier: { jour: "2026-12-04", poids: 81.2 }, tendance: 81.43, variation7: -0.42 },
  conseil: { prochain: { texte: "Au petit-déj : 1 paume de protéines." }, points: [{ ton: "attention", texte: "Légumes sous la cible 4 jours sur 6." }] },
  semaine: [{ nbRepas: 3, score: 70, alcool: 1 }, { nbRepas: 0, score: null }, { nbRepas: 2, score: 80, alcool: 0 }],
  prochainsJours: [{ jour: "2026-12-06", titre: "Anniversaire de Lan" }],
  objectif: { statut: "en_cours", cible: 75, perdu: 2.5, total: 8, pct: 31, reste: 5.5, ecart: 0.2, dateEstimee: "2027-03-18" },
  ajustement: null,
  objectifs: ["Lire 2 livres (50 %)", "Maison (10 %) → Simuler le prêt"],
};

test("bilan complet : toutes les sections, dans l'ordre des horizons", () => {
  const b = B.bilanDuMatin(complet);
  assert.equal(b.titre, "Bonjour Alexis, nous sommes vendredi 4 décembre");
  assert.deepEqual(b.sections.map((s) => s.cle), ["meteo", "agenda", "taches", "hier", "poids", "conseil", "semaine", "prochainsJours", "objectif", "objectifs"]);
  assert.ok(b.sections.every((s) => s.etat === "ok"));
  const s = Object.fromEntries(b.sections.map((x) => [x.cle, x]));
  assert.deepEqual(s.agenda.lignes, ["10 h 30 · Dentiste"]);
  assert.deepEqual(s.taches.lignes, ["Payer la cantine", "⚠️ Rappeler le garage (en retard)"]);
  assert.equal(s.hier.lignes[0], "Score d'équilibre : 72/100 · environ 1850 kcal (3 repas).");
  assert.deepEqual(s.poids.lignes, ["Dernière pesée : 81,2 kg (ce matin).", "Tendance : 81,4 kg (−0,4 kg en 7 jours)."]);
  assert.equal(s.semaine.lignes[0], "2 jours notés sur 7, score moyen 75/100.");
  assert.equal(s.prochainsJours.lignes[0], "dimanche 6 décembre · Anniversaire de Lan");
  assert.equal(s.objectif.lignes[2], "Arrivée estimée : jeudi 18 mars 2027.");
  assert.equal(s.objectif.horizon, "long");
});

test("notification : 4 lignes au plus, les plus utiles d'abord", () => {
  const n = B.bilanDuMatin(complet).notification;
  assert.equal(n.titre, "Bilan du jour");
  assert.deepEqual(n.texte.split("\n"), ["☀️ 3 à 11 °C", "1 rendez-vous et 2 tâches aujourd'hui.", "Hier : 72/100 (légumes : 3/6).", "Poids : 81,2 kg · tendance 81,4 (−0,4 sur 7 j)."]);
});

test("bilan sans aucune donnée : il part quand même", () => {
  const b = B.bilanDuMatin({ jour: "2026-12-04" });
  assert.equal(b.titre, "Bonjour, nous sommes vendredi 4 décembre");
  assert.deepEqual(b.sections.map((s) => [s.cle, s.etat]), [["hier", "vide"], ["poids", "vide"]]);
  assert.equal(b.notification.texte, "Hier : aucun repas noté.");
  assert.ok(b.notification.texte.split("\n").length <= 4);
});

test("source en panne (null) : section marquée indisponible", () => {
  const b = B.bilanDuMatin({ jour: "2026-12-04", meteo: null, agenda: null, poids: null });
  const etats = Object.fromEntries(b.sections.map((s) => [s.cle, s.etat]));
  assert.equal(etats.meteo, "indisponible");
  assert.equal(etats.agenda, "indisponible");
  assert.equal(etats.poids, "indisponible");
});

test("pesée ancienne : rappel de se peser", () => {
  const b = B.bilanDuMatin({ jour: "2026-12-04", poids: { dernier: { jour: "2026-11-28", poids: 82 }, tendance: 82, variation7: null } });
  const p = b.sections.find((s) => s.cle === "poids");
  assert.deepEqual(p.lignes, ["Dernière pesée : 82 kg (le samedi 28 novembre).", "Tendance : 82 kg.", "C'était il y a 6 jours : pèse-toi ce matin, à jeun."]);
});

test("heure d'envoi : 07:00 par défaut, réglable", () => {
  assert.equal(B.heureAtteinte("", 6, 59), false);
  assert.equal(B.heureAtteinte("", 7, 0), true);
  assert.equal(B.heureAtteinte("06:30", 6, 45), true);
  assert.equal(B.heureAtteinte("08:15", 8, 0), false);
  assert.equal(B.heureAtteinte("n'importe quoi", 9, 0), true);
});

test("maison : panne signalée dans la notification, rien sinon", () => {
  const panne = B.bilanDuMatin({ jour: "2026-12-04", maison: { texte: "⚠️ Sonarr ne répond pas.", court: "⚠️ Sonarr ne répond pas.", pannes: ["Sonarr"] } });
  assert.equal(panne.notification.texte.split("\n")[0], "⚠️ Sonarr ne répond pas.");
  assert.equal(panne.sections[0].etat, "alerte");
  const ok = B.bilanDuMatin({ jour: "2026-12-04", maison: { texte: "Tout va bien (10 services en ligne).", court: "", pannes: [] } });
  assert.ok(!ok.notification.texte.includes("services"));
});

test("priorités de la semaine : section et première priorité ouverte dans la notification", () => {
  const b = B.bilanDuMatin({ jour: "2026-12-08", priorites: ["✓ Simuler le prêt", "Courir 3 fois"] });
  assert.deepEqual(b.sections.find((s) => s.cle === "priorites").lignes, ["✓ Simuler le prêt", "Courir 3 fois"]);
  assert.equal(b.notification.texte.split("\n")[0], "🎯 Courir 3 fois");
});

test("finances : section et alerte dans la notification", () => {
  const b = B.bilanDuMatin({ jour: "2026-12-04", finances: { lignes: ["Comptes courants : 1 200 €.", "⚠️ Solde prévu négatif vers le 27/12 (−36 €)."], court: "⚠️ Solde prévu négatif vers le 27/12 (−36 €)." } });
  const f = b.sections.find((s) => s.cle === "finances");
  assert.equal(f.etat, "alerte");
  assert.ok(b.notification.texte.includes("Solde prévu négatif"));
  assert.equal(B.bilanDuMatin({ jour: "2026-12-04" }).sections.find((s) => s.cle === "finances"), undefined);
});
