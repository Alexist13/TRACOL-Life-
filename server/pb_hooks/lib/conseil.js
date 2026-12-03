// Conseil du jour : calculé sur le NAS à partir des repas, du poids et de l'objectif (aucune
// donnée n'est envoyée ailleurs). Fonctions pures, testées par `npm test`.

const UNITES = {
  proteines: ["paume", "paumes", "de protéines"],
  legumes: ["poing", "poings", "de légumes"],
  feculents: ["main", "mains", "de féculents"],
  gras: ["pouce", "pouces", "de matières grasses"],
};

const NOM_REPAS = { petit_dej: "Au petit-déj", dejeuner: "Au déjeuner", diner: "Au dîner", demain: "Demain" };

// Idées concrètes, cuisine maison et vietnamienne. Une idée différente selon le jour.
const IDEES = {
  legumes: [
    "un poing de crudités ou d'herbes (salade, concombre, rau) à côté du bol",
    "une soupe de légumes (canh) en entrée du dîner : 1 à 2 poings sans effort",
    "des légumes sautés à l'ail (rau muống, brocoli, haricots verts) en accompagnement",
    "dans un phở, plus de pousses de soja et d'herbes : un poing gagné",
  ],
  proteines: [
    "une paume à chaque repas : œufs, tofu, poulet, poisson, crevettes",
    "au petit-déj, 2 œufs ou un fromage blanc (1 paume)",
    "dans un bún ou un phở, la portion de viande complète plutôt que plus de nouilles",
  ],
  feculents: [
    "le riz en petit bol (une main en coupe), pas en grand",
    "dans un bún ou un phở, laisse un tiers des nouilles et garde le bouillon et les herbes",
    "le soir, remplace la moitié du riz par des légumes",
  ],
  gras: [
    "au restaurant, la sauce à part",
    "l'huile de cuisson à la cuillère plutôt qu'à l'œil",
    "nems et fritures comptent vite (environ 1 pouce par pièce) : un ou deux, pas l'assiette",
  ],
  plaisir: [
    "garde le plaisir pour un moment choisi plutôt qu'au fil de la journée",
    "un fruit après le repas remplace souvent le dessert",
  ],
};

const demi = (x) => Math.round(x * 2) / 2;
// Au plus par repas : ce qui manque ne se rattrape pas en un seul repas.
const MAX_REPAS = { proteines: 2, legumes: 3, feculents: 2, gras: 2 };
const fr = (x) => String(x).replace(".", ",");

/** Repas suivant selon l'heure (0-23). Les collations ne comptent pas. */
function repasSuivant(heure) {
  if (heure < 10) return { cle: "petit_dej", restants: 3 };
  if (heure < 15) return { cle: "dejeuner", restants: 2 };
  if (heure < 21) return { cle: "diner", restants: 1 };
  return { cle: "demain", restants: 0 };
}

/**
 * Portions conseillées pour le prochain repas : ce qui reste à atteindre aujourd'hui, réparti sur
 * les repas restants (le petit-déj en prend moins et pas de légumes). Demain : une journée type.
 */
function prochainRepas(bilan, heure) {
  const { cle, restants } = repasSuivant(heure);
  const cibles = bilan.cibles;
  const portions = {};
  for (const t of Object.keys(UNITES)) {
    if (cle === "demain") {
      portions[t] = demi(cibles[t] / 3); // un repas type
      continue;
    }
    const reste = Math.max(0, cibles[t] - (bilan.portions[t] || 0));
    let part = reste / restants;
    if (cle === "petit_dej") part = t === "legumes" ? 0 : reste * ({ proteines: 0.25, feculents: 0.3, gras: 0.25 }[t] || 0);
    portions[t] = Math.min(MAX_REPAS[t], demi(part));
  }
  const morceaux = Object.entries(portions)
    .filter(([, v]) => v > 0)
    .map(([t, v]) => `${fr(v)} ${v >= 2 ? UNITES[t][1] : UNITES[t][0]} ${UNITES[t][2]}`);
  let texte = morceaux.length ? `${NOM_REPAS[cle]} : ${morceaux.join(", ")}.` : `${NOM_REPAS[cle]} : tes cibles du jour sont atteintes, reste léger (légumes, bouillon).`;
  if (cle === "demain") texte = `Demain, par repas principal : ${morceaux.join(", ")}.`;
  return { repas: cle, portions, texte };
}

/**
 * Conseil du jour.
 * @param {{ bilan: any, heure: number, semaine: any[], faims: number[], objectif: any, ajustement: any, numeroJour: number }} d
 *   bilan : bilan d'aujourd'hui (lib/nutrition.js) ; semaine : bilans des 7 jours précédents ;
 *   faims : faim avant repas (1-5) des 7 derniers jours ; objectif : lib/objectif.js progression.
 * @returns {{ prochain: any, points: { ton: "bien"|"attention"|"idee", texte: string }[] }}
 */
function conseilDuJour(d) {
  const { bilan, heure, semaine = [], faims = [], objectif, ajustement } = d;
  const idee = (t) => IDEES[t][(d.numeroJour || 0) % IDEES[t].length];
  const notes = semaine.filter((b) => b.nbRepas > 0);
  const points = [];

  // Objectif de poids
  if (objectif) {
    if (objectif.statut === "atteint") points.push({ ton: "bien", texte: `Objectif atteint : ${fr(objectif.cible)} kg. Bravo ! Fixe-toi un objectif de maintien.` });
    else if (objectif.statut === "retard" && ajustement) points.push({ ton: "attention", texte: ajustement.texte });
    else if (objectif.statut === "retard") points.push({ ton: "attention", texte: `${fr(objectif.ecart)} kg au-dessus du rythme prévu : vise les légumes et protéines d'abord, les féculents ensuite.` });
    else if (ajustement && ajustement.sens > 0) points.push({ ton: "attention", texte: ajustement.texte });
    else if (objectif.statut === "avance" || objectif.statut === "en_cours") points.push({ ton: "bien", texte: `${fr(objectif.perdu)} kg perdus, ${objectif.pct} % du chemin : tu es ${objectif.statut === "avance" ? "en avance" : "dans le rythme"}.` });
  }

  // Écarts qui reviennent sur la semaine (au moins 3 jours notés)
  if (notes.length >= 3) {
    const moitie = notes.length / 2;
    const compte = (f) => notes.filter(f).length;
    const regles = [
      { t: "legumes", n: compte((b) => b.portions.legumes < b.cibles.legumes * 0.7), texte: (n) => `Légumes sous la cible ${n} jours sur ${notes.length}. Idée : ${idee("legumes")}.` },
      { t: "proteines", n: compte((b) => b.portions.proteines < b.cibles.proteines * 0.7), texte: (n) => `Protéines trop basses ${n} jours sur ${notes.length} (la faim revient plus vite). Idée : ${idee("proteines")}.` },
      { t: "feculents", n: compte((b) => b.portions.feculents > b.cibles.feculents + 1), texte: (n) => `Féculents au-dessus de la cible ${n} jours sur ${notes.length}. Idée : ${idee("feculents")}.` },
      { t: "gras", n: compte((b) => b.portions.gras > b.cibles.gras + 1), texte: (n) => `Matières grasses élevées ${n} jours sur ${notes.length}. Idée : ${idee("gras")}.` },
      { t: "plaisir", n: compte((b) => b.portions.plaisir > b.cibles.plaisir), texte: (n) => `Plaisir au-dessus d'une unité ${n} jours sur ${notes.length}. Idée : ${idee("plaisir")}.` },
    ].filter((r) => r.n >= moitie).sort((a, b) => b.n - a.n);
    for (const r of regles.slice(0, 2)) points.push({ ton: "attention", texte: r.texte(r.n) });

    const alcool = semaine.reduce((s, b) => s + (b.alcool || 0), 0);
    if (alcool >= 7) points.push({ ton: "attention", texte: `${alcool} verres d'alcool sur 7 jours (≈ ${alcool * 120} kcal) : vise 2 ou 3 jours sans.` });

    const scores = notes.map((b) => b.score).filter((s) => s != null);
    const moyenne = scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : null;
    if (moyenne != null && moyenne >= 80) points.push({ ton: "bien", texte: `Belle semaine : score moyen ${moyenne}/100. Continue comme ça.` });
  } else if (semaine.length >= 3) {
    points.push({ ton: "idee", texte: "Peu de repas notés cette semaine : même approximatifs, ils rendent les conseils plus justes." });
  }

  // Faim
  if (faims.length >= 4) {
    const f = faims.reduce((a, b) => a + b, 0) / faims.length;
    if (f >= 4) points.push({ ton: "idee", texte: "Tu arrives souvent affamé aux repas : ajoute une protéine au petit-déj ou une collation (yaourt, œuf, fruit + quelques noix) l'après-midi." });
  }

  // Priorité : attention, puis idées, puis encouragements ; au plus 3, avec au moins un encouragement s'il y en a.
  const ordre = { attention: 0, idee: 1, bien: 2 };
  points.sort((a, b) => ordre[a.ton] - ordre[b.ton]);
  let choisis = points.slice(0, 3);
  const bien = points.find((p) => p.ton === "bien");
  if (bien && !choisis.includes(bien)) choisis = [...choisis.slice(0, 2), bien];

  return { prochain: prochainRepas(bilan, heure), points: choisis };
}

module.exports = { conseilDuJour, prochainRepas, repasSuivant, IDEES };
