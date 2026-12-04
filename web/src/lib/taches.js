// Tâches et projets (collections tasks / projects). La récurrence est gérée par le serveur.
import { pb } from "#lib/pb.js";
import { aujourdhui, decaler } from "#lib/jour.js";

const owner = () => pb.authStore.record?.id;

export const COULEURS = ["#3f9e2f", "#2f7dd1", "#d1732f", "#a43fd1", "#d13f6a", "#2fa3a3", "#8a8a2f", "#666666"];
export const PRIORITES = [
  { cle: "haute", nom: "Haute", emoji: "🔴" },
  { cle: "normale", nom: "Normale", emoji: "" },
  { cle: "basse", nom: "Basse", emoji: "🔵" },
];
export const RECURRENCES = [
  { cle: "", nom: "Jamais" },
  { cle: "quotidien", nom: "Chaque jour" },
  { cle: "hebdo", nom: "Chaque semaine" },
  { cle: "mensuel", nom: "Chaque mois" },
  { cle: "annuel", nom: "Chaque année" },
];

/** Raccourcis d'échéance : aujourd'hui, demain, ce week-end (samedi), la semaine prochaine (lundi). */
export function raccourcis() {
  const auj = aujourdhui();
  const j = new Date().getDay(); // 0 = dimanche
  const samedi = j === 6 || j === 0 ? auj : decaler(auj, 6 - j);
  const lundi = decaler(auj, ((8 - j) % 7) || 7);
  return [
    { nom: "Aujourd'hui", jour: auj },
    { nom: "Demain", jour: decaler(auj, 1) },
    { nom: "Ce week-end", jour: samedi },
    { nom: "Semaine pro.", jour: lundi },
  ];
}

/** « Aujourd'hui », « Demain », « lun. 8 déc. », « En retard (2 déc.) » */
export function libelleEcheance(jour) {
  if (!jour) return "";
  const auj = aujourdhui();
  if (jour === auj) return "Aujourd'hui";
  if (jour === decaler(auj, 1)) return "Demain";
  const [a, m, d] = jour.split("-").map(Number);
  const txt = new Date(a, m - 1, d).toLocaleDateString("fr-FR", { weekday: "short", day: "numeric", month: "short" });
  return jour < auj ? `En retard (${txt})` : txt;
}

export const tachesApi = {
  ouvertes: () => pb.collection("tasks").getFullList({ filter: "etat = 'a_faire'", sort: "echeance,-priorite,created", expand: "projet" }),
  faitesRecemment: () =>
    pb.collection("tasks").getList(1, 20, { filter: pb.filter("etat = 'fait' && fait_le >= {:d}", { d: new Date(Date.now() - 7 * 86400000).toISOString().replace("T", " ") }), sort: "-fait_le", expand: "projet" }),
  lire: (id) => pb.collection("tasks").getOne(id),
  creer: (data) => pb.collection("tasks").create({ etat: "a_faire", source: "appli", priorite: "normale", ...data, owner: owner() }),
  modifier: (id, data) => pb.collection("tasks").update(id, data),
  cocher: (t, fait = true) => pb.collection("tasks").update(t.id, { etat: fait ? "fait" : "a_faire" }),
  supprimer: (id) => pb.collection("tasks").delete(id),
};

export const projetsApi = {
  tous: () => pb.collection("projects").getFullList({ filter: "archive = false", sort: "ordre,nom" }),
  creer: (nom, couleur) => pb.collection("projects").create({ nom, couleur, owner: owner() }),
  modifier: (id, data) => pb.collection("projects").update(id, data),
};
