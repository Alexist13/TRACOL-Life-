// Objectif de poids et conseil du jour (calculés sur le NAS, voir server/pb_hooks/lib/).
import { pb } from "#lib/pb.js";
import { aujourdhui } from "#lib/jour.js";

export const RYTHMES = [
  { cle: "lent", kg: 0.25, nom: "Doux", detail: "0,25 kg/sem. · le plus facile à tenir" },
  { cle: "normal", kg: 0.5, nom: "Normal", detail: "0,5 kg/sem. · recommandé" },
  { cle: "rapide", kg: 0.75, nom: "Soutenu", detail: "0,75 kg/sem. · demande plus de rigueur" },
];

const envoyer = (chemin, body) => pb.send(chemin, { method: "POST", body: { aujourdhui: aujourdhui(), ...body } });

export const objectifApi = {
  lire: () => pb.send(`/api/tracol/objectif?aujourdhui=${aujourdhui()}`, { method: "GET" }),
  fixer: (cible, rythme) => envoyer("/api/tracol/objectif", { cible, rythme }),
  supprimer: () => envoyer("/api/tracol/objectif", { supprimer: true }),
  recommencer: () => envoyer("/api/tracol/objectif/recommencer", {}),
  ajuster: () => envoyer("/api/tracol/objectif/ajuster", {}),
  conseil: () => pb.send(`/api/tracol/conseil?aujourdhui=${aujourdhui()}&heure=${new Date().getHours()}`, { method: "GET" }),
};

/** « 18 mars 2027 » */
export const dateLongue = (j) => new Date(j + "T12:00").toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });
export const kg = (v) => `${String(Math.round(v * 10) / 10).replace(".", ",")} kg`;
