// Bilan des repas de la semaine (une « mini présentation ») et idées de repas en déplacement.
// Tout est calculé ici par le code ; l'IA, si on la sollicite, ne fait que commenter ces faits.
// Fonctions pures, testées par `npm test`.

const TYPES = ["proteines", "legumes", "feculents", "gras", "plaisir"];
const NOMS = { proteines: "protéines", legumes: "légumes", feculents: "féculents", gras: "matières grasses", plaisir: "plaisir" };
const MANQUE = ["legumes", "proteines"]; // à atteindre
const EXCES = ["feculents", "gras", "plaisir"]; // à ne pas dépasser
const r1 = (x) => Math.round(x * 10) / 10 || 0;
const fr = (x) => String(r1(x)).replace(".", ",");

const numJour = (j) => {
  const [a, m, d] = j.split("-").map(Number);
  return Math.round(Date.UTC(a, m - 1, d) / 86400000);
};
const versJour = (n) => new Date(n * 86400000).toISOString().slice(0, 10);
/** 0 = lundi … 6 = dimanche */
const jourSemaine = (j) => (numJour(j) + 3) % 7;

/** Lundi de la semaine d'un jour. */
function lundiDe(jour) {
  return versJour(numJour(jour) - jourSemaine(jour));
}

/**
 * Semaine à présenter : la semaine en cours le dimanche (le bilan sort le dimanche soir),
 * sinon la dernière semaine complète.
 */
function semaineVisee(auj) {
  const lundi = jourSemaine(auj) === 6 ? lundiDe(auj) : versJour(numJour(lundiDe(auj)) - 7);
  return { lundi, dimanche: versJour(numJour(lundi) + 6) };
}

const jours7 = (lundi) => [0, 1, 2, 3, 4, 5, 6].map((i) => versJour(numJour(lundi) + i));

/** Statut d'un type de portion par rapport à sa cible. */
function statut(t, moyenne, cible) {
  if (moyenne == null || cible == null) return "inconnu";
  if (MANQUE.includes(t)) return moyenne >= cible * 0.9 ? "ok" : moyenne >= cible * 0.6 ? "proche" : "manque";
  if (t === "plaisir") return moyenne <= cible ? "ok" : moyenne <= cible + 0.5 ? "proche" : "exces";
  return moyenne <= cible * 1.1 ? "ok" : moyenne <= cible * 1.3 ? "proche" : "exces";
}

// Pistes concrètes, choisies selon ce qui coince (cuisine familiale française et vietnamienne).
const PISTES = {
  legumes: "Ajoute un poing de légumes au déjeuner et au dîner : crudités en entrée, rau muống ou haricots verts sautés, soupe de légumes, plus d'herbes dans le phở.",
  proteines: "Mets une paume de protéines à chaque repas : œufs au petit-déj, poulet, poisson, tofu ou crevettes le midi et le soir.",
  feculents: "Garde une main de féculents par repas : un bol de riz ou de nouilles, pas deux ; complète avec des légumes.",
  gras: "Réduis le gras de cuisson : une cuillère d'huile par poêle, sauces à part, fritures (nems, frites) une fois dans la semaine.",
  plaisir: "Choisis tes plaisirs : un dessert ou une gourmandise par jour au plus, savouré, plutôt que grignoté.",
  alcool: "Garde l'alcool pour le week-end, et alterne chaque verre avec un verre d'eau.",
  regularite: "Note au moins un repas par jour, même rapidement (une description suffit) : le bilan sera plus juste.",
};

/**
 * Données de la présentation.
 * @param {{ jours: any[], repas: any[], precedente?: { scoreMoyen: number|null, kcalMoyen: number|null } | null,
 *   resume: any, poids?: any, repere?: number|null, lundi: string }} d
 *   jours : un bilan par jour (jour, nbRepas, score, kcal, portions, cibles, alcool, exterieur)
 *   repas : { id, jour, type, description, photo, lieu } ; resume : historique.resumePeriode(jours)
 */
function presentation(d) {
  const r = d.resume;
  const saisis = d.jours.filter((j) => j.nbRepas > 0);
  const cibles = (saisis[0] || d.jours[0] || {}).cibles || {};
  const portions = TYPES.map((t) => {
    const moy = r.portions ? r.portions[t] : null;
    return { type: t, nom: NOMS[t], moyenne: moy, cible: cibles[t] ?? null, statut: statut(t, moy, cibles[t]) };
  });
  const avecScore = saisis.filter((j) => j.score != null).sort((a, b) => b.score - a.score);
  const meilleur = avecScore[0] || null;
  const moinsBon = avecScore.length > 1 ? avecScore[avecScore.length - 1] : null;

  const vaBien = [], coince = [], progres = [];
  if (r.joursSaisis >= 6) vaBien.push(`Tu as noté tes repas ${r.joursSaisis} jours sur 7 : bravo pour la régularité.`);
  else if (r.joursSaisis <= 3) coince.push(`Seulement ${r.joursSaisis} jour${r.joursSaisis > 1 ? "s" : ""} noté${r.joursSaisis > 1 ? "s" : ""} sur 7 : le bilan est incomplet.`);
  for (const p of portions) {
    if (p.statut === "ok" && MANQUE.includes(p.type) && p.moyenne) vaBien.push(`${cap(p.nom)} : ${fr(p.moyenne)} par jour pour une cible de ${fr(p.cible)}.`);
    if (p.statut === "ok" && !MANQUE.includes(p.type) && saisis.length) vaBien.push(`${cap(p.nom)} dans la limite : ${fr(p.moyenne || 0)} par jour (${fr(p.cible)} au plus).`);
    if (p.statut === "manque") coince.push(`Pas assez de ${p.nom} : ${fr(p.moyenne)} par jour pour une cible de ${fr(p.cible)}.`);
    if (p.statut === "exces") coince.push(`Trop de ${p.nom} : ${fr(p.moyenne)} par jour pour une cible de ${fr(p.cible)}.`);
  }
  if (!r.alcool && saisis.length) vaBien.push("Pas d'alcool noté cette semaine.");
  else if (r.alcool >= 5) coince.push(`${fr(r.alcool)} verres d'alcool sur la semaine.`);
  if (d.precedente && d.precedente.scoreMoyen != null && r.scoreMoyen != null) {
    const ecart = r.scoreMoyen - d.precedente.scoreMoyen;
    if (ecart >= 5) progres.push(`Score en hausse de ${ecart} points par rapport à la semaine d'avant.`);
    if (ecart <= -5) coince.push(`Score en baisse de ${-ecart} points par rapport à la semaine d'avant.`);
  }
  const p = d.poids || {};
  if (p.variation7 != null && p.variation7 <= -0.2) progres.push(`Poids tendance en baisse de ${fr(-p.variation7)} kg sur 7 jours.`);
  if (p.variation7 != null && p.variation7 >= 0.3) coince.push(`Poids tendance en hausse de ${fr(p.variation7)} kg sur 7 jours.`);

  // Pistes : les écarts les plus fréquents d'abord, 3 au plus.
  const cles = [];
  for (const e of r.ecarts || []) if (PISTES[e.type] && !cles.includes(e.type)) cles.push(e.type);
  for (const q of portions) if ((q.statut === "manque" || q.statut === "exces") && !cles.includes(q.type)) cles.push(q.type);
  if (r.joursSaisis <= 3) cles.unshift("regularite");
  const pistes = cles.slice(0, 3).map((k) => PISTES[k]);

  // Repas à montrer : ceux avec photo d'abord, puis avec description ; 9 au plus.
  const marquants = d.repas
    .filter((x) => x.photo || x.description)
    .sort((a, b) => (b.photo ? 1 : 0) - (a.photo ? 1 : 0) || (a.jour < b.jour ? -1 : 1))
    .slice(0, 9);

  return {
    lundi: d.lundi,
    dimanche: versJour(numJour(d.lundi) + 6),
    chiffres: {
      joursSaisis: r.joursSaisis,
      nbRepas: d.repas.length,
      scoreMoyen: r.scoreMoyen,
      scorePrecedent: d.precedente ? d.precedente.scoreMoyen : null,
      kcalMoyen: r.kcalMoyen,
      repere: d.repere ?? null,
      repasExterieur: r.repasExterieur,
      alcool: r.alcool,
      variationPoids: p.variation7 ?? null,
    },
    jours: d.jours.map((j) => ({ jour: j.jour, nbRepas: j.nbRepas, score: j.score, kcal: j.kcal })),
    portions,
    meilleur: meilleur ? { jour: meilleur.jour, score: meilleur.score } : null,
    moinsBon: moinsBon && moinsBon.jour !== (meilleur && meilleur.jour) ? { jour: moinsBon.jour, score: moinsBon.score } : null,
    vaBien: progres.concat(vaBien).slice(0, 5),
    coince: coince.slice(0, 5),
    pistes,
    marquants,
    manques: portions.filter((q) => q.statut === "manque" || q.statut === "proche").filter((q) => MANQUE.includes(q.type)).map((q) => q.type),
    exces: portions.filter((q) => q.statut === "exces").map((q) => q.type),
  };
}

const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

// --------------------------------------------------------------- Idées de repas en déplacement
// apporte : portions approximatives (méthode de la main) pour choisir selon ce qui manque.
const IDEES = [
  { moment: "petit_dej", lieu: "Hôtel", texte: "Œufs (brouillés ou durs) + pain complet + un fruit ; une viennoiserie au plus.", apporte: { proteines: 1, feculents: 1 } },
  { moment: "petit_dej", lieu: "Boulangerie", texte: "Une tranche de pain aux céréales + un yaourt nature ou un fromage blanc + une pomme.", apporte: { proteines: 0.5, feculents: 1.5 } },
  { moment: "petit_dej", lieu: "Gare ou station", texte: "Yaourt à boire + banane + une poignée d'amandes, plutôt qu'un croissant.", apporte: { proteines: 0.5, feculents: 1, gras: 0.5 } },
  { moment: "petit_dej", lieu: "Supermarché", texte: "Skyr ou fromage blanc + flocons d'avoine + un fruit.", apporte: { proteines: 1, feculents: 1 } },
  { moment: "midi", lieu: "Boulangerie", texte: "Sandwich poulet-crudités (ou jambon-crudités) + un fruit ; pas de dessert en plus.", apporte: { proteines: 1, legumes: 0.5, feculents: 2, gras: 0.5 } },
  { moment: "midi", lieu: "Boulangerie", texte: "Salade composée (poulet, thon ou œuf) + un petit pain.", apporte: { proteines: 1, legumes: 1.5, feculents: 1, gras: 1 } },
  { moment: "midi", lieu: "Supermarché", texte: "Salade de lentilles ou de quinoa en barquette + 2 tranches de jambon + tomates cerises.", apporte: { proteines: 1, legumes: 1, feculents: 1.5 } },
  { moment: "midi", lieu: "Supermarché", texte: "Boîte de sardines ou de maquereaux + pain + concombre et carottes à croquer.", apporte: { proteines: 1, legumes: 1.5, feculents: 1, gras: 1 } },
  { moment: "midi", lieu: "Supermarché", texte: "Poulet rôti en barquette + salade en sachet + un fruit.", apporte: { proteines: 1.5, legumes: 1.5 } },
  { moment: "midi", lieu: "Restaurant", texte: "Plat du jour viande ou poisson, avec légumes à la place des frites (ça se demande).", apporte: { proteines: 1.5, legumes: 1.5, feculents: 0.5, gras: 1 } },
  { moment: "midi", lieu: "Restaurant vietnamien", texte: "Phở au bœuf ou au poulet avec beaucoup d'herbes et de pousses de soja ; pas de nems en plus.", apporte: { proteines: 1, legumes: 1, feculents: 1.5 } },
  { moment: "midi", lieu: "Restaurant asiatique", texte: "Poké bowl moitié riz, moitié salade, avec saumon ou poulet, sauce à part.", apporte: { proteines: 1, legumes: 1.5, feculents: 1, gras: 0.5 } },
  { moment: "midi", lieu: "Gare ou station", texte: "Wrap au poulet + une salade de fruits + de l'eau.", apporte: { proteines: 1, legumes: 0.5, feculents: 1.5 } },
  { moment: "midi", lieu: "Fast-food", texte: "Burger simple (pas double) + salade à la place des frites + eau ou boisson zéro.", apporte: { proteines: 1, legumes: 0.5, feculents: 1.5, gras: 1 } },
  { moment: "soir", lieu: "Restaurant", texte: "Poisson grillé ou poulet + légumes ; dessert seulement si tu n'en as pas pris le midi.", apporte: { proteines: 1.5, legumes: 1.5, gras: 1 } },
  { moment: "soir", lieu: "Restaurant vietnamien", texte: "Bún chả ou bún bò (beaucoup de crudités et d'herbes), sauce à part.", apporte: { proteines: 1, legumes: 1.5, feculents: 1.5, gras: 0.5 } },
  { moment: "soir", lieu: "Hôtel", texte: "Soupe de légumes + omelette ou poulet + un peu de pain.", apporte: { proteines: 1, legumes: 1.5, feculents: 0.5 } },
  { moment: "soir", lieu: "Supermarché", texte: "Taboulé + œufs durs + crudités : un vrai repas sans cuisine.", apporte: { proteines: 1, legumes: 1, feculents: 1.5 } },
  { moment: "soir", lieu: "Restaurant italien", texte: "Pâtes aux légumes ou aux fruits de mer (pas à la crème) + une salade en entrée.", apporte: { proteines: 0.5, legumes: 1.5, feculents: 2, gras: 1 } },
  { moment: "encas", lieu: "Partout", texte: "Une pomme, une banane ou une poignée de noix plutôt qu'une barre chocolatée.", apporte: { feculents: 0.5, gras: 0.5 } },
];

const MOMENTS = [
  { cle: "petit_dej", nom: "Petit-déj" },
  { cle: "midi", nom: "Midi" },
  { cle: "soir", nom: "Soir" },
];

/**
 * Idées de repas en déplacement, une liste par moment de la journée, en privilégiant ce qui
 * corrige les écarts de la semaine.
 * @param {{ manques?: string[], exces?: string[], graine?: number, parMoment?: number }} p
 *   graine : change la sélection d'un jour à l'autre (ou d'un appui sur « autres idées » à l'autre)
 */
function idees(p = {}) {
  const manques = p.manques || [], exces = p.exces || [];
  const n = p.parMoment || 2;
  const graine = Math.floor(Math.abs(Number(p.graine) || 0));
  const note = (i) => manques.reduce((s, t) => s + (i.apporte[t] || 0), 0) - exces.reduce((s, t) => s + (i.apporte[t] || 0) * 0.7, 0);
  return MOMENTS.map((m) => {
    const liste = IDEES.filter((i) => i.moment === m.cle);
    // Tri par intérêt, puis rotation selon la graine parmi les meilleures
    const triees = liste.map((i, k) => ({ i, k, s: note(i) })).sort((a, b) => b.s - a.s || a.k - b.k);
    const meilleures = triees.filter((x) => x.s >= triees[Math.min(triees.length - 1, n)].s);
    const choix = [];
    for (let k = 0; k < meilleures.length && choix.length < n; k++) choix.push(meilleures[(k + graine) % meilleures.length].i);
    for (const x of triees) if (choix.length < n && !choix.includes(x.i)) choix.push(x.i);
    return { moment: m.cle, nom: m.nom, idees: choix.map((i) => ({ lieu: i.lieu, texte: i.texte })) };
  });
}

/** Jours de déplacement (« AAAA-MM-JJ » → true) d'une liste, pour une semaine donnée. */
function deplacementsDe(carte, lundi) {
  const c = carte && typeof carte === "object" ? carte : {};
  return jours7(lundi).filter((j) => c[j] === "deplacement");
}

/** Nettoie la carte des déplacements : dates valides, 60 jours en arrière au plus. */
function nettoyerDeplacements(carte, auj) {
  const out = {};
  const limite = numJour(auj) - 60;
  for (const [j, v] of Object.entries(carte && typeof carte === "object" ? carte : {})) {
    if (/^\d{4}-\d{2}-\d{2}$/.test(j) && (v === "deplacement" || v === "maison") && numJour(j) >= limite && numJour(j) <= numJour(auj) + 60) out[j] = v;
  }
  return out;
}

// --------------------------------------------------------------- Avis de l'IA sur la semaine

const CONSIGNE = `Tu es un coach en nutrition bienveillant et concret. Tu parles à Alexis, en français, en le tutoyant.
Il note ses repas avec la méthode de la main (portions) ; sa cuisine est familiale, française et vietnamienne.
On te donne le BILAN DE SA SEMAINE, calculé par son application. Règles :
- Utilise uniquement les chiffres présents dans les faits ; n'invente aucun chiffre.
- Structure ta réponse avec ces trois titres, chacun sur sa ligne : « Ce qui va », « Ce qui coince », « Pour la semaine prochaine ».
- Sous chaque titre, 2 ou 3 puces courtes commençant par « - ». Sous « Pour la semaine prochaine », des actions concrètes et faciles (un plat, un geste, un échange), adaptées à sa cuisine.
- Si des jours de déplacement sont prévus, ajoute un titre « En déplacement » avec 2 ou 3 idées de repas simples à trouver sur la route (boulangerie, supermarché, restaurant, hôtel).
- Les calories sont des estimations ; pas de diagnostic médical, pas de régime extrême, pas de jugement.
- 220 mots au plus.`;

const JOURS = ["lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi", "dimanche"];

/** Faits envoyés à l'IA : ceux de avis.faits, la période exacte, les déplacements prévus, et (PC seulement) les descriptions. */
function faitsSemaine(texteFaits, d) {
  const l = String(texteFaits).split("\n").map((x) => x.replace(/^Période : les 7 derniers jours ; /, `Semaine du ${d.lundi} au ${d.dimanche} ; `));
  if (!l[0].startsWith("Semaine du")) l.unshift(`Semaine du ${d.lundi} au ${d.dimanche}.`);
  if (d.deplacements && d.deplacements.length) l.push(`Semaine prochaine, en déplacement : ${d.deplacements.map((j) => JOURS[jourSemaine(j)]).join(", ")}.`);
  else l.push("Semaine prochaine : pas de déplacement prévu.");
  const desc = (d.descriptions || []).slice(0, 25);
  if (desc.length) l.push("Repas décrits cette semaine :\n" + desc.map((x) => "- " + String(x).slice(0, 160)).join("\n"));
  return l.join("\n");
}

function requeteOllama(modele, texteFaits) {
  return {
    model: modele,
    stream: false,
    think: "low",
    keep_alive: "5m",
    options: { temperature: 0.3, num_ctx: 8192 },
    messages: [
      { role: "system", content: CONSIGNE },
      { role: "user", content: `Bilan de la semaine :\n${texteFaits}\n\nFais le point.` },
    ],
  };
}

function requeteClaude(modele, texteFaits) {
  return {
    model: modele,
    max_tokens: 2000,
    system: CONSIGNE,
    output_config: { effort: "low" },
    fallbacks: "default",
    messages: [{ role: "user", content: `Bilan de la semaine :\n${texteFaits}\n\nFais le point.` }],
  };
}

module.exports = { CONSIGNE, faitsSemaine, requeteOllama, requeteClaude, semaineVisee, lundiDe, jours7, jourSemaine, statut, presentation, idees, IDEES, MOMENTS, deplacementsDe, nettoyerDeplacements, PISTES };
