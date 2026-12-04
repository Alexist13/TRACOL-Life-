// Objectifs court / moyen / long terme (collection goals). L'avancement est calculé par le serveur.
import { pb } from "#lib/pb.js";
import { aujourdhui } from "#lib/jour.js";

const owner = () => pb.authStore.record?.id;

export const HORIZONS = [
  { cle: "court", nom: "Court terme", aide: "semaine ou mois" },
  { cle: "moyen", nom: "Moyen terme", aide: "trimestre ou année" },
  { cle: "long", nom: "Long terme", aide: "plusieurs années" },
];
export const TYPES = [
  { cle: "etapes", nom: "Par étapes", aide: "une liste d'actions à cocher" },
  { cle: "chiffre", nom: "Chiffré", aide: "une valeur à atteindre (€, km, livres…)" },
  { cle: "poids", nom: "Mon poids", aide: "avance tout seul avec la balance" },
];
export const nomHorizon = (c) => HORIZONS.find((h) => h.cle === c)?.nom || c;

export const objectifsApi = {
  tous: () => pb.send(`/api/tracol/objectifs?aujourdhui=${aujourdhui()}`, { method: "GET" }).then((r) => r.objectifs),
  lire: (id) => pb.collection("goals").getOne(id),
  creer: (data) => pb.collection("goals").create({ etat: "en_cours", ...data, owner: owner() }),
  modifier: (id, data) => pb.collection("goals").update(id, data),
  supprimer: (id) => pb.collection("goals").delete(id),
};

/** Arbre (racines + enfants), long terme d'abord. */
export function arbre(liste) {
  const ordre = { long: 0, moyen: 1, court: 2 };
  const parId = new Map(liste.map((g) => [g.id, { ...g, enfants: [] }]));
  const racines = [];
  for (const g of parId.values()) {
    const p = g.parent && parId.get(g.parent);
    (p ? p.enfants : racines).push(g);
  }
  const trier = (l) => (l.sort((a, b) => ordre[a.horizon] - ordre[b.horizon] || (a.echeance || "9999").localeCompare(b.echeance || "9999")), l.forEach((g) => trier(g.enfants)));
  trier(racines);
  return racines;
}
