const test = require("node:test");
const assert = require("node:assert/strict");
const B = require("../pb_hooks/lib/banque_import.js");
const C = require("../pb_hooks/lib/categories.js");
const F = require("../pb_hooks/lib/finances.js");

test("montants et dates à la française", () => {
  assert.equal(B.montantDe("-1 234,56"), -1234.56);
  assert.equal(B.montantDe("1,234.50"), 1234.5);
  assert.equal(B.montantDe("12,30 €"), 12.3);
  assert.equal(B.montantDe("(5,00)"), -5);
  assert.equal(B.montantDe("abc"), null);
  assert.equal(B.dateDe("05/12/2026"), "2026-12-05");
  assert.equal(B.dateDe("2026-12-05 14:03:11"), "2026-12-05");
  assert.equal(B.dateDe("5/1/26"), "2026-01-05");
  assert.equal(B.dateDe("20261205120000[+1:CET]"), "2026-12-05");
});

test("CSV Boursorama", () => {
  const csv = 'dateOp;dateVal;label;category;categoryParent;supplierFound;amount;comment;accountNum;accountLabel;accountbalance\n2026-12-01;2026-12-01;"CARTE 30/11/26 CARREFOUR MARKET CB*1234";"Alimentation";"Vie quotidienne";"carrefour";"-54,20";;"0001";"BoursoBank";1000\n2026-12-02;2026-12-02;"VIR SEPA RECU /DE: SOCIETE X /MOTIF SALAIRE DECEMBRE";"Salaires";"Revenus";"";"2 850,00";;"0001";"BoursoBank";3800';
  const r = B.lire(csv);
  assert.equal(r.format, "Boursorama");
  assert.equal(r.operations.length, 2);
  assert.deepEqual([r.operations[0].date, r.operations[0].montant, r.operations[0].libelle], ["2026-12-01", -54.2, "CARREFOUR MARKET CB*1234"]);
  assert.equal(r.operations[1].montant, 2850);
  assert.equal(C.categoriser(r.operations[0]), "courses");
  assert.equal(C.categoriser(r.operations[1]), "salaire");
});

test("CSV Fortuneo (débit / crédit séparés, latin)", () => {
  const csv = "Date opération;Date valeur;libellé;Débit;Crédit;\n03/12/2026;03/12/2026;PRLV SEPA FREE MOBILE;-19,99;;\n04/12/2026;04/12/2026;VIR LIVRET A;;150,00;";
  const r = B.lire(csv);
  assert.deepEqual(r.operations.map((o) => o.montant), [-19.99, 150]);
  assert.equal(r.operations[0].libelle, "FREE MOBILE");
  assert.equal(C.categoriser(r.operations[0]), "telecom");
});

test("CSV Revolut : frais déduits, opérations annulées ignorées", () => {
  const csv = "Type,Product,Started Date,Completed Date,Description,Amount,Fee,Currency,State,Balance\nCARD_PAYMENT,Current,2026-12-01 10:00:00,2026-12-02 09:00:00,Uber Eats,-23.50,0.00,EUR,COMPLETED,100\nCARD_PAYMENT,Current,2026-12-03 10:00:00,,Netflix,-13.49,0.00,EUR,REVERTED,100\nEXCHANGE,Current,2026-12-04 10:00:00,2026-12-04 10:00:00,Exchanged to USD,-50.00,0.50,EUR,COMPLETED,49.5";
  const r = B.lire(csv);
  assert.equal(r.format, "Revolut");
  assert.deepEqual(r.operations.map((o) => [o.date, o.montant]), [["2026-12-02", -23.5], ["2026-12-04", -50.5]]);
  assert.equal(r.ignorees, 1);
  assert.equal(C.categoriser(r.operations[0]), "restaurants");
});

test("CSV N26", () => {
  const csv = '"Date","Payee","Account number","Transaction type","Payment reference","Amount (EUR)","Amount (Foreign Currency)","Type Foreign Currency","Exchange Rate"\n"2026-12-01","Spotify","","MasterCard Payment","","-10.99","","",""';
  const r = B.lire(csv);
  assert.equal(r.format, "N26");
  assert.equal(r.operations[0].montant, -10.99);
  assert.equal(C.categoriser(r.operations[0]), "abonnements");
});

test("OFX et doublons à la réimportation", () => {
  const ofx = "OFXHEADER:100\n<OFX><BANKMSGSRSV1><STMTTRNRS><STMTRS><BANKTRANLIST><STMTTRN><TRNTYPE>DEBIT<DTPOSTED>20261201<TRNAMT>-42.10<FITID>ABC1<NAME>LECLERC<MEMO>CB</STMTTRN><STMTTRN><TRNTYPE>CREDIT<DTPOSTED>20261202<TRNAMT>100.00<FITID>ABC2<NAME>CAF</STMTTRN></BANKTRANLIST><LEDGERBAL><BALAMT>1500.00<DTASOF>20261205</LEDGERBAL></STMTRS></STMTTRNRS></BANKMSGSRSV1></OFX>";
  const r = B.lire(ofx);
  assert.equal(r.format, "OFX");
  assert.equal(r.solde, 1500);
  assert.equal(r.operations.length, 2);
  const a = B.apercu(r.operations, [r.operations[0].ext_id]);
  assert.deepEqual([a.total, a.nouvelles, a.doublons, a.entrees, a.sorties], [2, 1, 1, 100, 0]);
  // même fichier relu : mêmes identifiants
  assert.deepEqual(B.lire(ofx).operations.map((o) => o.ext_id), r.operations.map((o) => o.ext_id));
});

test("deux opérations identiques le même jour restent deux", () => {
  const csv = "Date;Libellé;Montant\n01/12/2026;BOULANGERIE;-2,50\n01/12/2026;BOULANGERIE;-2,50";
  const r = B.lire(csv);
  assert.equal(new Set(r.operations.map((o) => o.ext_id)).size, 2);
});

test("fichier illisible : message clair", () => {
  assert.match(B.lire("bonjour").erreur, /vide|En-tête/);
  assert.match(B.lire("Date;Truc\n01/12/2026;x").erreur, /montant/);
});

test("catégories : règles perso d'abord, remboursements, virements internes", () => {
  assert.equal(C.categoriser({ libelle: "TANG FRERES IVRY", montant: -80 }), "courses");
  assert.equal(C.categoriser({ libelle: "TANG FRERES IVRY", montant: -80 }, [{ motif: "tang freres", categorie: "restaurants" }]), "restaurants");
  assert.equal(C.categoriser({ libelle: "AMAZON PAYMENTS", montant: 25 }), "aides");
  assert.equal(C.categoriser({ libelle: "Virement interne vers Livret A", montant: -200 }), "transfert");
  assert.equal(C.categoriser({ libelle: "XYZ SARL", montant: -10 }), "divers");
  assert.equal(C.categoriser({ libelle: "ECHEANCE PRET IMMO", montant: -900 }), "credit");
  assert.equal(C.motifDe("CARREFOUR MARKET 05/12 1234567"), "carrefour market");
});

const ops = [
  { compte: "a", date: "2026-12-01", montant: 2850, categorie: "salaire", libelle: "SALAIRE DECEMBRE" },
  { compte: "a", date: "2026-12-02", montant: -900, categorie: "logement", libelle: "LOYER" },
  { compte: "a", date: "2026-12-03", montant: -120, categorie: "courses", libelle: "CARREFOUR" },
  { compte: "a", date: "2026-12-04", montant: -200, categorie: "epargne", libelle: "LIVRET A" },
  { compte: "a", date: "2026-12-04", montant: -300, categorie: "transfert", libelle: "VIR INTERNE" },
  { compte: "a", date: "2026-11-20", montant: -50, categorie: "courses", libelle: "LIDL" },
];

test("soldes et patrimoine", () => {
  const comptes = [
    { id: "a", type: "courant", solde_initial: 1000, date_solde: "2026-11-30" },
    { id: "l", type: "epargne", solde_initial: 5000, date_solde: "2026-11-30" },
    { id: "p", type: "credit", solde_initial: 12000, date_solde: "2026-11-30" },
  ];
  const s = F.soldes(comptes, ops, "2026-12-06");
  assert.equal(s.a, 1000 + 2850 - 900 - 120 - 200 - 300); // l'opération du 20/11 est déjà dans le solde de référence
  assert.deepEqual(F.patrimoine(comptes, s), { liquidites: 2330, epargne: 5000, placements: 0, dettes: -12000, net: -4670 });
});

test("budget du mois : revenus, dépenses, épargne, reste à dépenser", () => {
  const b = F.budgetMois(ops, { courses: 400, logement: 900, loisirs: 100 }, "2026-12", "2026-12-06");
  assert.deepEqual([b.revenus, b.depenses, b.epargne, b.solde], [2850, 1020, 200, 1630]);
  assert.equal(b.totalBudget, 1400);
  assert.equal(b.resteADepenser, 380);
  const courses = b.lignes.find((l) => l.cle === "courses");
  assert.deepEqual([courses.depense, courses.reste, courses.pct], [120, 280, 30]);
  assert.equal(b.avancement, 19);
});

test("récurrents détectés et projection", () => {
  const hist = [];
  for (const m of ["2026-08", "2026-09", "2026-10", "2026-11"]) {
    hist.push({ date: `${m}-28`, montant: 2850 + (m === "2026-10" ? 40 : 0), categorie: "salaire", libelle: "SALAIRE SOCIETE X" });
    hist.push({ date: `${m}-05`, montant: -900, categorie: "logement", libelle: "LOYER FONCIA" });
    hist.push({ date: `${m}-10`, montant: -60 - Math.random() * 100, categorie: "courses", libelle: `CARREFOUR ${m}` });
  }
  const rec = F.recurrents(hist, "2026-12-06");
  const sal = rec.find((r) => r.categorie === "salaire");
  assert.equal(sal.montant, 2850);
  assert.equal(sal.prochaine, "2026-12-28");
  assert.equal(rec.find((r) => r.categorie === "logement").prochaine, "2027-01-05");

  const ech = [
    { libelle: "Salaire", montant: 2850, frequence: "mensuel", prochaine: "2026-12-28", categorie: "salaire" },
    { libelle: "Loyer", montant: -900, frequence: "mensuel", prochaine: "2027-01-05", categorie: "logement" },
    { libelle: "Taxe foncière", montant: -1200, frequence: "annuel", prochaine: "2027-10-15", categorie: "impots" },
  ];
  assert.deepEqual(F.occurrences(ech[0], "2026-12-01", "2027-02-28"), ["2026-12-28", "2027-01-28", "2027-02-28"]);
  const p = F.projection({ solde: 1000, echeances: ech, depensesVariables: 1500, auj: "2026-12-06", mois: 12 });
  assert.equal(p.points.length, 12);
  assert.equal(p.points[0].mois, "2026-12");
  assert.equal(p.points[0].solde, 2616.45); // 1000 − 25 jours de dépenses variables + salaire
  assert.ok(p.min.solde < 1000);
  const c = F.capacite(ech, 1500);
  assert.deepEqual([c.revenus, c.charges, c.epargnePossible], [2850, 1000, 350]);
  assert.equal(F.depensesVariables(hist, ["2026-10", "2026-11"], ech), Math.max(0, F.depensesVariables(hist, ["2026-10", "2026-11"], ech)));
});

test("mois et dates", () => {
  assert.equal(F.decalerMois("2026-12", 1), "2027-01");
  assert.equal(F.decalerMois("2026-01", -2), "2025-11");
  assert.equal(F.ajouterMois("2026-01-31", 1), "2026-02-28");
});

test("simulation de prêt immobilier", () => {
  const s = F.simulationPret({ revenus: 5000, credits: 0, apport: 30000, taux: 3.5, duree: 25, assurance: 0.3 });
  assert.equal(s.mensualiteMax, 1750);
  assert.ok(s.capitalMax > 330000 && s.capitalMax < 340000, String(s.capitalMax));
  const p = F.simulationPret({ revenus: 5000, apport: 30000, taux: 3.5, duree: 25, assurance: 0.3, prix: 300000 });
  assert.equal(p.projet.fraisNotaire, 22500);
  assert.equal(p.projet.capital, 292500);
  assert.ok(p.projet.mensualite > 1500 && p.projet.mensualite < 1560, String(p.projet.mensualite));
  assert.equal(p.projet.faisable, true);
  assert.ok(p.projet.endettement > 30 && p.projet.endettement < 31.5);
});
