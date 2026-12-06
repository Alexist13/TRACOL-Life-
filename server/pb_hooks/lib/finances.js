// Finances : soldes, budget du mois, opérations récurrentes, projection, patrimoine et simulation
// de prêt immobilier. Tout est calculé par le code ; fonctions pures, testées par `npm test`.

const { PAR_CLE } = require(`${typeof __hooks === "undefined" ? __dirname + "/.." : __hooks}/lib/categories.js`);

const r2 = (x) => Math.round(x * 100) / 100;
const r10 = (x) => Math.round(x / 10) * 10;
const numJour = (j) => {
  const [a, m, d] = j.split("-").map(Number);
  return Math.round(Date.UTC(a, m - 1, d) / 86400000);
};
const versJour = (n) => new Date(n * 86400000).toISOString().slice(0, 10);
const joursDuMois = (mois) => {
  const [a, m] = mois.split("-").map(Number);
  return new Date(Date.UTC(a, m, 0)).getUTCDate();
};
/** « 2026-12 » + n mois */
function decalerMois(mois, n) {
  const [a, m] = mois.split("-").map(Number);
  const t = a * 12 + (m - 1) + n;
  return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, "0")}`;
}
/** Même jour n mois plus tard (le 31 devient le dernier jour du mois). */
function ajouterMois(jour, n) {
  const mois = decalerMois(jour.slice(0, 7), n);
  const j = Math.min(Number(jour.slice(8, 10)), joursDuMois(mois));
  return `${mois}-${String(j).padStart(2, "0")}`;
}

const TYPES_COMPTE = {
  courant: { nom: "Compte courant", groupe: "liquidites" },
  especes: { nom: "Espèces", groupe: "liquidites" },
  epargne: { nom: "Épargne (livret)", groupe: "epargne" },
  placement: { nom: "Placement (PEA, assurance vie…)", groupe: "placements" },
  credit: { nom: "Crédit (reste dû)", groupe: "dettes" },
};

/** Opération comptée dans les dépenses/revenus (les virements entre comptes ne le sont pas). */
const compte = (op) => op.categorie !== "transfert";

/**
 * Solde de chaque compte : solde de référence (au soir de sa date) + opérations postérieures.
 * @param {{ id: string, solde_initial: number, date_solde: string }[]} comptes
 * @param {{ compte: string, date: string, montant: number }[]} operations
 */
function soldes(comptes, operations, auj) {
  const out = {};
  for (const c of comptes) out[c.id] = Number(c.solde_initial) || 0;
  const ref = Object.fromEntries(comptes.map((c) => [c.id, c.date_solde || "0000-00-00"]));
  for (const o of operations) {
    if (!(o.compte in out)) continue;
    if (o.date > ref[o.compte] && (!auj || o.date <= auj)) out[o.compte] += o.montant;
  }
  for (const k of Object.keys(out)) out[k] = r2(out[k]);
  return out;
}

/** Patrimoine par grande famille. Les crédits sont saisis en reste dû (positif) et comptés en moins. */
function patrimoine(comptes, soldesParCompte) {
  const p = { liquidites: 0, epargne: 0, placements: 0, dettes: 0 };
  for (const c of comptes) {
    if (c.archive) continue;
    const g = (TYPES_COMPTE[c.type] || TYPES_COMPTE.courant).groupe;
    const s = soldesParCompte[c.id] || 0;
    p[g] += g === "dettes" ? -Math.abs(s) : s;
  }
  for (const k of Object.keys(p)) p[k] = r2(p[k]);
  return { ...p, net: r2(p.liquidites + p.epargne + p.placements + p.dettes) };
}

/**
 * Budget d'un mois.
 * @param {{ date: string, montant: number, categorie: string }[]} ops  opérations du mois
 * @param {Record<string, number>} budgets  montant mensuel prévu par catégorie de dépense
 * @param {string} mois  AAAA-MM
 * @param {string} auj   AAAA-MM-JJ
 */
function budgetMois(ops, budgets, mois, auj) {
  const dansMois = ops.filter((o) => o.date.slice(0, 7) === mois && compte(o));
  let revenus = 0, depenses = 0, epargne = 0;
  const parCat = {};
  for (const o of dansMois) {
    if (o.categorie === "epargne") { epargne -= o.montant; continue; }
    const groupe = (PAR_CLE[o.categorie] || PAR_CLE.divers).groupe;
    if (o.montant > 0 && groupe === "revenus") { revenus += o.montant; continue; }
    // dépense (un remboursement reçu dans une catégorie de dépense la diminue)
    parCat[o.categorie] = (parCat[o.categorie] || 0) - o.montant;
    depenses -= o.montant;
  }
  const cles = new Set([...Object.keys(parCat), ...Object.keys(budgets || {}).filter((k) => budgets[k] > 0)]);
  const lignes = [...cles].map((cle) => {
    const depense = r2(parCat[cle] || 0);
    const budget = budgets && budgets[cle] > 0 ? Number(budgets[cle]) : null;
    return { cle, depense, budget, reste: budget != null ? r2(budget - depense) : null, pct: budget ? Math.round((depense / budget) * 100) : null };
  }).sort((a, b) => b.depense - a.depense);
  const totalBudget = r2(lignes.reduce((s, l) => s + (l.budget || 0), 0));
  const nbJours = joursDuMois(mois);
  const jourCourant = auj.slice(0, 7) === mois ? Number(auj.slice(8, 10)) : auj.slice(0, 7) > mois ? nbJours : 0;
  return {
    mois,
    revenus: r2(revenus),
    depenses: r2(depenses),
    epargne: r2(epargne),
    solde: r2(revenus - depenses - epargne),
    lignes,
    totalBudget: totalBudget || null,
    resteADepenser: totalBudget ? r2(totalBudget - lignes.filter((l) => l.budget != null).reduce((s, l) => s + l.depense, 0)) : null,
    depasses: lignes.filter((l) => l.budget != null && l.depense > l.budget).map((l) => l.cle),
    avancement: Math.round((jourCourant / nbJours) * 100),
  };
}

/** Budget proposé : moyenne mensuelle des dépenses de chaque catégorie sur les mois complets donnés. */
function suggestionBudget(ops, moisListe) {
  const tot = {};
  for (const o of ops) {
    if (!compte(o) || o.categorie === "epargne" || !moisListe.includes(o.date.slice(0, 7))) continue;
    if ((PAR_CLE[o.categorie] || PAR_CLE.divers).groupe === "revenus") continue;
    tot[o.categorie] = (tot[o.categorie] || 0) - o.montant;
  }
  const out = {};
  for (const [k, v] of Object.entries(tot)) if (v > 0) out[k] = Math.max(10, Math.ceil(v / moisListe.length / 10) * 10);
  return out;
}

const motifRecurrent = (libelle) =>
  String(libelle || "").toLowerCase().replace(/\d+/g, " ").replace(/[^a-zà-ÿ ]/g, " ").replace(/\s+/g, " ").trim().split(" ").filter((m) => m.length > 2).slice(0, 2).join(" ");

/**
 * Opérations qui reviennent chaque mois (salaire, loyer, abonnements…) : au moins 3 des 4 derniers
 * mois, montants proches (±15 %). Proposées comme échéances pour la projection.
 */
function recurrents(ops, auj) {
  const moisVises = [1, 2, 3, 4].map((n) => decalerMois(auj.slice(0, 7), -n)).concat([auj.slice(0, 7)]);
  const groupes = {};
  for (const o of ops) {
    if (!compte(o) || !moisVises.includes(o.date.slice(0, 7))) continue;
    const m = motifRecurrent(o.libelle);
    if (!m) continue;
    const k = `${m}|${o.montant > 0 ? "+" : "-"}`;
    (groupes[k] = groupes[k] || []).push(o);
  }
  const out = [];
  for (const [k, l] of Object.entries(groupes)) {
    const parMois = {};
    for (const o of l) (parMois[o.date.slice(0, 7)] = parMois[o.date.slice(0, 7)] || []).push(o);
    const mois = Object.keys(parMois).filter((m) => m !== auj.slice(0, 7));
    if (mois.length < 3) continue;
    // une opération par mois (la plus grosse) ; montants proches
    const une = Object.values(parMois).map((x) => x.sort((a, b) => Math.abs(b.montant) - Math.abs(a.montant))[0]);
    const montants = une.map((o) => o.montant).sort((a, b) => a - b);
    const median = montants[Math.floor(montants.length / 2)];
    if (!une.every((o) => Math.abs(o.montant - median) <= Math.abs(median) * 0.15 + 1)) continue;
    const jours = une.map((o) => Number(o.date.slice(8, 10))).sort((a, b) => a - b);
    const jour = jours[Math.floor(jours.length / 2)];
    const derniere = une.map((o) => o.date).sort().pop();
    let prochaine = `${derniere.slice(0, 7)}-${String(Math.min(jour, 28)).padStart(2, "0")}`;
    while (prochaine <= auj) prochaine = ajouterMois(prochaine, 1);
    out.push({ libelle: une[une.length - 1].libelle, montant: r2(median), frequence: "mensuel", prochaine, categorie: une[0].categorie, mois: mois.length, cle: k });
  }
  return out.sort((a, b) => Math.abs(b.montant) - Math.abs(a.montant));
}

const PAS = { hebdo: null, mensuel: 1, trimestriel: 3, annuel: 12 };
/** Montant mensuel équivalent d'une échéance. */
const mensuel = (e) => (e.frequence === "hebdo" ? (e.montant * 52) / 12 : e.montant / (PAS[e.frequence] || 1));

/** Dates d'une échéance entre deux jours (inclus). */
function occurrences(e, de, a) {
  const out = [];
  if (!e.prochaine) return out;
  let d = e.prochaine, i = 0;
  while (d <= a && i < 600 && (!e.fin || d <= e.fin)) {
    if (d >= de) out.push(d);
    d = e.frequence === "hebdo" ? versJour(numJour(d) + 7) : ajouterMois(e.prochaine, PAS[e.frequence || "mensuel"] * ++i);
    if (e.frequence === "hebdo") i++;
  }
  return out;
}

/**
 * Projection du solde des comptes courants, mois par mois.
 * @param {{ solde: number, echeances: any[], depensesVariables: number, auj: string, mois?: number }} p
 *   depensesVariables : dépenses mensuelles hors échéances (courses, essence…), étalées sur le mois.
 */
function projection(p) {
  const nb = p.mois || 12;
  const auj = p.auj;
  const finMois = (m) => `${m}-${String(joursDuMois(m)).padStart(2, "0")}`;
  const evenements = [];
  const horizon = finMois(decalerMois(auj.slice(0, 7), nb - 1));
  for (const e of p.echeances || []) {
    if (e.actif === false) continue;
    for (const d of occurrences(e, versJour(numJour(auj) + 1), horizon)) evenements.push({ date: d, montant: e.montant, libelle: e.libelle });
  }
  evenements.sort((a, b) => (a.date < b.date ? -1 : 1));
  const parJour = (p.depensesVariables || 0) / 30.4;
  const points = [];
  let solde = p.solde, k = 0, min = { solde: p.solde, date: auj };
  let jour = numJour(auj);
  for (let i = 0; i < nb; i++) {
    const m = decalerMois(auj.slice(0, 7), i);
    const fin = numJour(finMois(m));
    for (; jour < fin; ) {
      jour++;
      const d = versJour(jour);
      solde -= parJour;
      while (k < evenements.length && evenements[k].date === d) solde += evenements[k++].montant;
      if (solde < min.solde) min = { solde, date: d };
    }
    points.push({ mois: m, solde: r2(solde) });
  }
  return { points, min: { solde: r2(min.solde), date: min.date }, prochaines: evenements.filter((e) => numJour(e.date) <= numJour(auj) + 31).slice(0, 15) };
}

/** Synthèse mensuelle : revenus et charges fixes (échéances), dépenses variables, épargne possible. */
function capacite(echeances, depensesVariables) {
  let revenus = 0, charges = 0;
  for (const e of echeances) {
    if (e.actif === false || e.categorie === "transfert") continue;
    const m = mensuel(e);
    if (m > 0) revenus += m;
    else charges -= m;
  }
  return { revenus: r2(revenus), charges: r2(charges), variables: r2(depensesVariables), epargnePossible: r2(revenus - charges - depensesVariables) };
}

/** Dépenses variables mensuelles moyennes : dépenses des mois complets moins les charges fixes. */
function depensesVariables(ops, moisListe, echeances) {
  if (!moisListe.length) return 0;
  let tot = 0;
  for (const o of ops) {
    if (!compte(o) || o.categorie === "epargne" || !moisListe.includes(o.date.slice(0, 7))) continue;
    if ((PAR_CLE[o.categorie] || PAR_CLE.divers).groupe === "revenus") continue;
    tot -= o.montant;
  }
  const fixes = echeances.filter((e) => e.actif !== false && e.montant < 0 && e.categorie !== "transfert" && e.categorie !== "epargne").reduce((s, e) => s - mensuel(e), 0);
  return Math.max(0, r10(tot / moisListe.length - fixes));
}

/**
 * Simulation de prêt immobilier (taux fixe, mensualités constantes).
 * @param {{ revenus: number, credits?: number, apport?: number, taux: number, duree: number,
 *           assurance?: number, endettement?: number, neuf?: boolean, prix?: number }} s
 *   revenus : revenus nets mensuels du foyer ; credits : mensualités de crédits en cours ;
 *   taux et assurance en % par an ; duree en années ; endettement max en % (35 par défaut).
 */
function simulationPret(s) {
  const revenus = Number(s.revenus) || 0;
  const n = Math.round((Number(s.duree) || 25) * 12);
  const r = (Number(s.taux) || 0) / 100 / 12;
  const a = (Number(s.assurance) || 0) / 100 / 12;
  const facteur = r > 0 ? r / (1 - Math.pow(1 + r, -n)) : 1 / n;
  const fraisPct = s.neuf ? 0.025 : 0.075;
  const apport = Number(s.apport) || 0;
  const mensualiteMax = Math.max(0, revenus * ((Number(s.endettement) || 35) / 100) - (Number(s.credits) || 0));
  const capitalMax = mensualiteMax / (facteur + a);
  const prixMax = (capitalMax + apport) / (1 + fraisPct);
  const out = {
    mensualiteMax: r2(mensualiteMax),
    capitalMax: r10(capitalMax),
    prixMax: Math.floor(prixMax / 1000) * 1000,
    fraisNotaireMax: r10(prixMax * fraisPct),
    coutCreditMax: r10((facteur + a) * capitalMax * n - capitalMax),
  };
  if (Number(s.prix) > 0) {
    const prix = Number(s.prix);
    const frais = prix * fraisPct;
    const capital = Math.max(0, prix + frais - apport);
    const mensualite = capital * (facteur + a);
    out.projet = {
      prix,
      fraisNotaire: r10(frais),
      capital: r10(capital),
      mensualite: r2(mensualite),
      coutCredit: r10(mensualite * n - capital),
      endettement: revenus ? Math.round(((mensualite + (Number(s.credits) || 0)) / revenus) * 1000) / 10 : null,
      faisable: mensualite <= mensualiteMax + 0.5,
    };
  }
  return out;
}

module.exports = {
  TYPES_COMPTE, soldes, patrimoine, budgetMois, suggestionBudget, recurrents, occurrences, projection,
  capacite, depensesVariables, simulationPret, mensuel, decalerMois, ajouterMois, motifRecurrent,
};
