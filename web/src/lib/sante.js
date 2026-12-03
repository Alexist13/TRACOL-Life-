// Mesures santé : définitions d'affichage, regroupement par jour et statistiques.
import { pb } from "#lib/pb.js";

const h = (s) => `${Math.floor(s / 3600)} h ${String(Math.round((s % 3600) / 60)).padStart(2, "0")}`;
const nb = (d) => (v) => Number(v).toLocaleString("fr-FR", { maximumFractionDigits: d });

/** Groupes affichés sur la page Santé. `sens` : 1 = plus c'est haut mieux c'est, -1 = l'inverse, 0 = neutre. */
export const GROUPES = [
  {
    titre: "Poids et composition",
    mesures: [
      { cle: "poids", nom: "Poids", unite: "kg", fmt: nb(1), sens: 0 },
      { cle: "masse_grasse_pct", nom: "Masse grasse", unite: "%", fmt: nb(1), sens: -1 },
      { cle: "masse_grasse", nom: "Masse grasse", unite: "kg", fmt: nb(1), sens: -1 },
      { cle: "muscle", nom: "Masse musculaire", unite: "kg", fmt: nb(1), sens: 1 },
      { cle: "masse_maigre", nom: "Masse maigre", unite: "kg", fmt: nb(1), sens: 1 },
      { cle: "eau", nom: "Eau", unite: "kg", fmt: nb(1), sens: 0 },
      { cle: "os", nom: "Masse osseuse", unite: "kg", fmt: nb(1), sens: 0 },
      { cle: "graisse_viscerale", nom: "Graisse viscérale", unite: "", fmt: nb(1), sens: -1 },
    ],
  },
  {
    titre: "Cœur",
    mesures: [
      { cle: "pouls", nom: "Fréquence cardiaque", unite: "bpm", fmt: nb(0), sens: -1 },
      { cle: "pouls_moyen", nom: "Fréquence cardiaque moyenne", unite: "bpm", fmt: nb(0), sens: -1 },
      { cle: "tension_sys", nom: "Tension systolique", unite: "mmHg", fmt: nb(0), sens: -1 },
      { cle: "tension_dia", nom: "Tension diastolique", unite: "mmHg", fmt: nb(0), sens: -1 },
      { cle: "vop", nom: "Vitesse de l'onde de pouls", unite: "m/s", fmt: nb(1), sens: -1 },
      { cle: "age_vasculaire", nom: "Âge vasculaire", unite: "ans", fmt: nb(0), sens: -1 },
      { cle: "spo2", nom: "SpO2", unite: "%", fmt: nb(0), sens: 1 },
    ],
  },
  {
    titre: "Activité",
    mesures: [
      { cle: "pas", nom: "Pas", unite: "", fmt: nb(0), sens: 1, barres: true },
      { cle: "distance", nom: "Distance", unite: "km", fmt: nb(1), sens: 1, barres: true, conv: (v) => v / 1000 },
      { cle: "calories_actives", nom: "Calories actives", unite: "kcal", fmt: nb(0), sens: 1, barres: true },
    ],
  },
  {
    titre: "Sommeil",
    mesures: [
      { cle: "sommeil_duree", nom: "Durée de sommeil", unite: "", fmt: h, sens: 1, barres: true },
      { cle: "sommeil_score", nom: "Score de sommeil", unite: "", fmt: nb(0), sens: 1 },
      { cle: "sommeil_profond", nom: "Sommeil profond", unite: "", fmt: h, sens: 1, barres: true },
      { cle: "sommeil_paradoxal", nom: "Sommeil paradoxal", unite: "", fmt: h, sens: 1, barres: true },
      { cle: "sommeil_reveils", nom: "Réveils", unite: "", fmt: nb(0), sens: -1 },
      { cle: "sommeil_pouls", nom: "Pouls pendant le sommeil", unite: "bpm", fmt: nb(0), sens: -1 },
    ],
  },
];

/** Toutes les mesures depuis `debut` (AAAA-MM-JJ), regroupées par clé et moyennées par jour. */
export async function chargerSante(debut) {
  const [mesures, pesees] = await Promise.all([
    pb.collection("health_measures").getFullList({ filter: pb.filter("jour >= {:d}", { d: debut }), sort: "jour", fields: "jour,cle,valeur" }),
    pb.collection("weights").getFullList({ filter: pb.filter("jour >= {:d}", { d: debut }), sort: "jour", fields: "jour,poids" }),
  ]);
  /** @type {Record<string, Record<string, number[]>>} */
  const brut = {};
  const ajouter = (cle, jour, v) => ((brut[cle] ??= {})[jour] ??= []).push(v);
  for (const m of mesures) ajouter(m.cle, m.jour, m.valeur);
  for (const p of pesees) ajouter("poids", p.jour, p.poids);
  /** @type {Record<string, { jour: string, valeur: number }[]>} */
  const series = {};
  for (const [cle, jours] of Object.entries(brut)) {
    series[cle] = Object.keys(jours)
      .sort()
      .map((jour) => ({ jour, valeur: jours[jour].reduce((s, v) => s + v, 0) / jours[jour].length }));
  }
  return series;
}

/** Dernière valeur, moyenne de la période, évolution (moyenne des 7 derniers jours mesurés vs 7 premiers). */
export function stats(serie) {
  const moy = (a) => a.reduce((s, p) => s + p.valeur, 0) / a.length;
  const n = Math.min(7, Math.floor(serie.length / 2));
  return {
    dernier: serie[serie.length - 1],
    moyenne: moy(serie),
    min: Math.min(...serie.map((p) => p.valeur)),
    max: Math.max(...serie.map((p) => p.valeur)),
    evolution: n >= 2 ? moy(serie.slice(-n)) - moy(serie.slice(0, n)) : null,
  };
}
