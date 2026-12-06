import { pb } from "./pb.js";
import { aujourdhui } from "./jour.js";

const owner = () => pb.authStore.record?.id;

/** 1234.5 → « 1 234,50 € » ; entier si rond. */
export function euros(x, { signe = false, decimales } = {}) {
  const n = Number(x) || 0;
  const d = decimales ?? (Math.abs(n) >= 1000 || Number.isInteger(n) ? 0 : 2);
  const s = Math.abs(n).toFixed(d).replace(".", ",").replace(/\B(?=(\d{3})+(?!\d))/g, " ");
  return `${n < 0 ? "−" : signe && n > 0 ? "+" : ""}${s} €`;
}

/** « 2026-12 » → « décembre 2026 » */
export function nomMois(mois) {
  const [a, m] = mois.split("-").map(Number);
  return new Date(a, m - 1, 1).toLocaleDateString("fr-FR", { month: "long", year: "numeric" });
}
export function decalerMois(mois, n) {
  const [a, m] = mois.split("-").map(Number);
  const t = a * 12 + (m - 1) + n;
  return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, "0")}`;
}

export const FREQUENCES = [
  { cle: "mensuel", nom: "Chaque mois" },
  { cle: "trimestriel", nom: "Chaque trimestre" },
  { cle: "annuel", nom: "Chaque année" },
  { cle: "hebdo", nom: "Chaque semaine" },
];

export const financesApi = {
  resume: (mois) => pb.send(`/api/tracol/finances?aujourdhui=${aujourdhui()}${mois ? `&mois=${mois}` : ""}`, { method: "GET" }),
  importer: (compte, contenu, confirmer = false) => pb.send("/api/tracol/finances/import", { method: "POST", body: { compte, contenu, confirmer } }),
  categoriser: (operation, categorie, toujours) => pb.send("/api/tracol/finances/categoriser", { method: "POST", body: { operation, categorie, toujours } }),
  budget: (budget) => pb.send("/api/tracol/finances/budget", { method: "POST", body: { budget } }),
  simulation: (reglages) => pb.send("/api/tracol/finances/simulation", { method: "POST", body: reglages }),
  reglagesSimulation: () => pb.send("/api/tracol/finances/simulation", { method: "GET" }),
};

export const comptesApi = {
  creer: (data) => pb.collection("fin_comptes").create({ ...data, owner: owner() }),
  modifier: (id, data) => pb.collection("fin_comptes").update(id, data),
  supprimer: (id) => pb.collection("fin_comptes").delete(id),
};

export const operationsApi = {
  liste: (filtre, page = 1) => pb.collection("fin_operations").getList(page, 50, { filter: filtre, sort: "-date,-created", expand: "compte" }),
  creer: (data) => pb.collection("fin_operations").create({ ...data, owner: owner(), source: "manuel" }),
  modifier: (id, data) => pb.collection("fin_operations").update(id, data),
  supprimer: (id) => pb.collection("fin_operations").delete(id),
};

export const echeancesApi = {
  creer: (data) => pb.collection("fin_echeances").create({ ...data, owner: owner() }),
  modifier: (id, data) => pb.collection("fin_echeances").update(id, data),
  supprimer: (id) => pb.collection("fin_echeances").delete(id),
};

/** Lit un fichier de relevé : UTF-8, sinon Windows-1252 (fichiers des banques françaises). */
export async function lireFichier(fichier) {
  const octets = await fichier.arrayBuffer();
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(octets);
  } catch {
    return new TextDecoder("windows-1252").decode(octets);
  }
}
