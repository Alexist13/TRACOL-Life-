// Finances : lecture des enregistrements (PocketBase) et assemblage des calculs de lib/finances.js.
// Utilise $app : pas testé par npm test (les calculs, eux, le sont).
const F = require(`${__hooks}/lib/finances.js`);
const C = require(`${__hooks}/lib/categories.js`);

const json = (rec, champ) => {
  try {
    return JSON.parse(toString(rec.get(champ)) || "null");
  } catch (_) {
    return null;
  }
};

function comptesDe(owner) {
  return $app.findRecordsByFilter("fin_comptes", "owner = {:o}", "nom", 0, 0, { o: owner }).map((r) => ({
    id: r.id, nom: r.getString("nom"), type: r.getString("type"), banque: r.getString("banque"),
    solde_initial: r.getFloat("solde_initial"), date_solde: r.getString("date_solde"), commun: r.getBool("commun"),
    archive: r.getBool("archive"), couleur: r.getString("couleur"),
  }));
}

function operationsDe(owner, de, a) {
  return $app.findRecordsByFilter("fin_operations", "owner = {:o} && date >= {:de} && date <= {:a}", "date", 0, 0, { o: owner, de, a }).map((r) => ({
    id: r.id, compte: r.getString("compte"), date: r.getString("date"), libelle: r.getString("libelle"),
    montant: r.getFloat("montant"), categorie: r.getString("categorie") || "divers",
  }));
}

function echeancesDe(owner) {
  return $app.findRecordsByFilter("fin_echeances", "owner = {:o}", "prochaine", 0, 0, { o: owner }).map((r) => ({
    id: r.id, libelle: r.getString("libelle"), montant: r.getFloat("montant"), frequence: r.getString("frequence"),
    prochaine: r.getString("prochaine"), fin: r.getString("fin"), categorie: r.getString("categorie"),
    compte: r.getString("compte"), actif: !r.getBool("inactif"),
  }));
}

function reglesDe(owner) {
  return $app.findRecordsByFilter("fin_regles", "owner = {:o}", "-created", 0, 0, { o: owner }).map((r) => ({ motif: r.getString("motif"), categorie: r.getString("categorie") }));
}

/** Avance les échéances passées à leur prochaine date (une fois par calcul). */
function avancerEcheances(owner, auj) {
  for (const r of $app.findRecordsByFilter("fin_echeances", "owner = {:o} && prochaine <= {:auj}", "", 0, 0, { o: owner, auj })) {
    const e = { prochaine: r.getString("prochaine"), frequence: r.getString("frequence"), fin: "" };
    const suivantes = F.occurrences(e, auj, "9999-12-31").filter((d) => d > auj);
    if (suivantes.length) {
      r.set("prochaine", suivantes[0]);
      $app.save(r);
    }
  }
}

/**
 * Tout ce qu'affiche la page Finances.
 * @param {any} user
 * @param {string} auj   AAAA-MM-JJ
 * @param {string} mois  AAAA-MM (mois du budget affiché)
 */
function resume(user, auj, mois) {
  const owner = user.id;
  avancerEcheances(owner, auj);
  const moisCourant = auj.slice(0, 7);
  const de = F.decalerMois(moisCourant, -12) + "-01";
  const comptes = comptesDe(owner);
  const ops = operationsDe(owner, de, auj);
  const soldes = F.soldes(comptes, $app.findRecordsByFilter("fin_operations", "owner = {:o}", "", 0, 0, { o: owner }).map((r) => ({ compte: r.getString("compte"), date: r.getString("date"), montant: r.getFloat("montant") })), auj);
  const echeances = echeancesDe(owner);
  const budgets = json(user, "budget") || {};
  const moisComplets = [1, 2, 3].map((n) => F.decalerMois(moisCourant, -n)).filter((m) => ops.some((o) => o.date.slice(0, 7) === m));
  const deja = new Set(echeances.map((e) => F.motifRecurrent(e.libelle)));
  const recurrents = F.recurrents(ops, auj).filter((r) => !deja.has(F.motifRecurrent(r.libelle)));
  // Tant qu'aucune échéance n'est saisie, la projection s'appuie sur les opérations récurrentes repérées.
  const actives = echeances.filter((e) => e.actif);
  const provisoire = !actives.length && recurrents.length > 0;
  const pourCalcul = provisoire ? recurrents : echeances;
  const variables = F.depensesVariables(ops, moisComplets, pourCalcul);
  const courants = comptes.filter((c) => !c.archive && (c.type === "courant" || c.type === "especes"));
  const soldeCourants = Math.round(courants.reduce((s, c) => s + (soldes[c.id] || 0), 0) * 100) / 100;
  return {
    auj,
    mois,
    categories: C.CATEGORIES,
    typesCompte: F.TYPES_COMPTE,
    comptes: comptes.map((c) => ({ ...c, solde: soldes[c.id] || 0, nbOps: ops.filter((o) => o.compte === c.id).length })),
    patrimoine: F.patrimoine(comptes, soldes),
    soldeCourants,
    budget: F.budgetMois(ops, budgets, mois, auj),
    budgets,
    suggestionBudget: F.suggestionBudget(ops, moisComplets),
    moisComplets: moisComplets.length,
    capacite: F.capacite(pourCalcul, variables),
    provisoire,
    projection: F.projection({ solde: soldeCourants, echeances: pourCalcul, depensesVariables: variables, auj, mois: 12 }),
    echeances,
    recurrents: recurrents.slice(0, 12),
    aClasser: ops.filter((o) => o.categorie === "divers").length,
    nbOperations: ops.length,
  };
}

/** Lignes du bilan du matin (undefined s'il n'y a aucun compte). */
function pourBilan(user, auj) {
  if (!$app.findRecordsByFilter("fin_comptes", "owner = {:o} && archive = false", "", 1, 0, { o: user.id }).length) return undefined;
  const r = resume(user, auj, auj.slice(0, 7));
  const fmt = (x) => String(Math.round(x)).replace("-", "−").replace(/\B(?=(\d{3})+(?!\d))/g, " ") + " €";
  const lignes = [`Comptes courants : ${fmt(r.soldeCourants)} · patrimoine net : ${fmt(r.patrimoine.net)}.`];
  const alertes = [];
  const b = r.budget;
  if (b.totalBudget) {
    lignes.push(`Ce mois-ci : ${fmt(b.depenses)} dépensés, reste ${fmt(b.resteADepenser)} sur ${fmt(b.totalBudget)} de budget (mois écoulé à ${b.avancement} %).`);
    for (const cle of b.depasses.slice(0, 2)) {
      const l = b.lignes.find((x) => x.cle === cle);
      const t = `${C.PAR_CLE[cle].emoji} ${C.PAR_CLE[cle].nom} : budget dépassé (${fmt(l.depense)} pour ${fmt(l.budget)}).`;
      lignes.push(t);
      alertes.push(t);
    }
  } else if (b.depenses) lignes.push(`Ce mois-ci : ${fmt(b.depenses)} dépensés, ${fmt(b.revenus)} reçus.`);
  const sept = r.projection.prochaines.filter((e) => {
    const [a, m, d] = e.date.split("-").map(Number), [a2, m2, d2] = auj.split("-").map(Number);
    return (Date.UTC(a, m - 1, d) - Date.UTC(a2, m2 - 1, d2)) / 86400000 <= 7;
  });
  if (sept.length) lignes.push(`Cette semaine : ${sept.slice(0, 3).map((e) => `${e.libelle} ${e.montant > 0 ? "+" : ""}${fmt(e.montant)}`).join(" ; ")}.`);
  const min = r.projection.min;
  if (min.solde < 0) {
    const t = `⚠️ Solde prévu négatif vers le ${Number(min.date.slice(8))}/${min.date.slice(5, 7)} (${fmt(min.solde)}).`;
    lignes.push(t);
    alertes.unshift(t);
  }
  return { lignes, court: alertes[0] || "" };
}

module.exports = { resume, pourBilan, comptesDe, operationsDe, echeancesDe, reglesDe, json };
