import { pb } from "./pb.js";

// Libellés et repères affichés (les calculs sont faits côté serveur, lib/nutrition.js).
export const PORTIONS = [
  { cle: "proteines", nom: "Protéines", emoji: "🥩", repere: "une paume", exemples: "viande, poisson, œufs, tofu, crevettes" },
  { cle: "legumes", nom: "Légumes", emoji: "🥦", repere: "un poing", exemples: "crudités, légumes cuits, soupe, herbes du phở" },
  { cle: "feculents", nom: "Féculents / fruits", emoji: "🍚", repere: "une main en coupe", exemples: "riz, nouilles, vermicelles, pain, pâtes, fruits" },
  { cle: "gras", nom: "Matières grasses", emoji: "🧈", repere: "un pouce", exemples: "huile, beurre, sauce, fromage, cacahuètes" },
  { cle: "plaisir", nom: "Plaisir", emoji: "🍰", repere: "une unité", exemples: "dessert, viennoiserie, chips, soda, bánh" },
];

export const TYPES_REPAS = [
  { cle: "petit_dej", nom: "Petit-déj" },
  { cle: "dejeuner", nom: "Déjeuner" },
  { cle: "diner", nom: "Dîner" },
  { cle: "collation", nom: "Collation" },
];

export const LIEUX = [
  { cle: "maison", nom: "Maison" },
  { cle: "restaurant", nom: "Restaurant" },
  { cle: "cantine", nom: "Cantine" },
];

export const nomType = (cle) => TYPES_REPAS.find((t) => t.cle === cle)?.nom ?? cle;
export const nomLieu = (cle) => LIEUX.find((l) => l.cle === cle)?.nom ?? cle;

/** 2.5 → « 2,5 » */
export const fmt = (x) => String(Math.round((Number(x) || 0) * 10) / 10).replace(".", ",");

/** Résumé court d'un repas : « 🥩2 🥦1 🍚2 » */
export function resume(r) {
  return PORTIONS.filter((p) => Number(r[p.cle]) > 0)
    .map((p) => `${p.emoji}${fmt(r[p.cle])}`)
    .join(" ") || "rien de noté";
}

const owner = () => pb.authStore.record?.id;

export const repasApi = {
  bilan: (jour) => pb.send(`/api/tracol/nutrition/jour?date=${jour}`, { method: "GET" }),
  duJour: (jour) => pb.collection("meals").getFullList({ filter: pb.filter("jour = {:jour}", { jour }), sort: "created", expand: "plats" }),
  lire: (id) => pb.collection("meals").getOne(id, { expand: "plats" }),
  /** Journal : les repas du plus récent au plus ancien, par pages. */
  journal: (page, avecPhoto) =>
    pb.collection("meals").getList(page, 30, { sort: "-jour,-created", expand: "plats", filter: avecPhoto ? "photo != ''" : "" }),
  creer: (data) => pb.collection("meals").create({ ...data, owner: owner() }),
  modifier: (id, data) => pb.collection("meals").update(id, data),
  supprimer: (id) => pb.collection("meals").delete(id),
};

export const platsApi = {
  tous: () => pb.collection("dishes").getFullList({ sort: "-favori,-derniere_utilisation,nom" }),
  lire: (id) => pb.collection("dishes").getOne(id),
  creer: (data) => pb.collection("dishes").create({ ...data, owner: owner() }),
  modifier: (id, data) => pb.collection("dishes").update(id, data),
  supprimer: (id) => pb.collection("dishes").delete(id),
  /** Compte une utilisation (pour classer les plats récents et fréquents). */
  utilise: (plat) =>
    pb.collection("dishes").update(plat.id, { "utilisations+": 1, derniere_utilisation: new Date().toISOString() }),
};

export const boissonsApi = {
  duJour: (jour) => pb.collection("drinks").getFullList({ filter: pb.filter("jour = {:jour}", { jour }) }),
  /** Fixe la quantité d'un type de boisson pour un jour (une seule ligne par jour et par type). */
  async fixer(jour, type, quantite, existante) {
    if (existante) return pb.collection("drinks").update(existante.id, { quantite });
    return pb.collection("drinks").create({ owner: owner(), jour, type, quantite });
  },
};

// Plats d'exemple, proposés quand la liste est vide (compositions approximatives, à ajuster).
export const PLATS_EXEMPLES = [
  { nom: "Phở bò (grand bol)", proteines: 1.5, legumes: 0.5, feculents: 2.5, gras: 0.5, plaisir: 0 },
  { nom: "Bún chả", proteines: 1.5, legumes: 1, feculents: 2, gras: 1.5, plaisir: 0 },
  { nom: "Cơm tấm sườn", proteines: 1.5, legumes: 0.5, feculents: 2.5, gras: 1.5, plaisir: 0 },
  { nom: "Bún bò Nam Bộ", proteines: 1.5, legumes: 1.5, feculents: 2, gras: 1.5, plaisir: 0 },
  { nom: "Gỏi cuốn (3 rouleaux)", proteines: 1, legumes: 1, feculents: 1, gras: 0.5, plaisir: 0 },
  { nom: "Riz sauté maison", proteines: 1, legumes: 1, feculents: 2, gras: 1.5, plaisir: 0 },
  { nom: "Pâtes bolognaise", proteines: 1, legumes: 0.5, feculents: 3, gras: 1.5, plaisir: 0 },
  { nom: "Salade composée", proteines: 1, legumes: 2, feculents: 1, gras: 1.5, plaisir: 0 },
  { nom: "Tartines beurre confiture", proteines: 0, legumes: 0, feculents: 2, gras: 1, plaisir: 0.5 },
];

export const poidsApi = {
  resume: (aujourdhui, jours = 90) => pb.send(`/api/tracol/poids?aujourdhui=${aujourdhui}&jours=${jours}`, { method: "GET" }),
  /** Une pesée par jour : une nouvelle saisie le même jour remplace la précédente. */
  async noter(jour, poids) {
    // Seule la saisie manuelle du jour est remplacée (les pesées Withings ne sont jamais modifiées).
    const existant = await pb.collection("weights").getFirstListItem(pb.filter("jour = {:jour} && source = 'manuel'", { jour })).catch(() => null);
    if (existant) return pb.collection("weights").update(existant.id, { poids, source: "manuel" });
    return pb.collection("weights").create({ owner: owner(), jour, poids, source: "manuel" });
  },
};

export const santeApi = {
  dernieres: () => pb.send("/api/tracol/sante/dernieres", { method: "GET" }),
};

/** Variation signée : « −0,7 kg », « +0,2 kg », « stable ». */
export function variation(v) {
  if (v == null) return "–";
  if (Math.abs(v) < 0.05) return "stable";
  return `${v > 0 ? "+" : "−"}${fmt(Math.abs(v))} kg`;
}

// ------------------------------------------------------------------ Photo de l'assiette
/**
 * Réduit une photo (1280 px au plus, JPEG) : plus légère à envoyer et à garder sur le NAS.
 * @param {File} fichier
 * @returns {Promise<{ fichier: File, base64: string, apercu: string }>}
 */
export async function reduirePhoto(fichier) {
  const url = URL.createObjectURL(fichier);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const echelle = Math.min(1, 1280 / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement("canvas");
    c.width = Math.round(img.naturalWidth * echelle);
    c.height = Math.round(img.naturalHeight * echelle);
    c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
    const apercu = c.toDataURL("image/jpeg", 0.82);
    const blob = await (await fetch(apercu)).blob();
    return { fichier: new File([blob], "repas.jpg", { type: "image/jpeg" }), base64: apercu.split(",")[1], apercu };
  } finally {
    URL.revokeObjectURL(url);
  }
}

export const photoApi = {
  /** L'IA locale (Ollama sur le PC) propose des portions. → { proposition } ou { indisponible, message } */
  /** moteur : auto (selon le réglage), pc ou claude */
  analyser: (base64, moteur = "auto") => pb.send("/api/tracol/photo/analyser", { method: "POST", body: { image: base64, moteur } }),
  /** Analyse maintenant la photo d'un repas déjà enregistré. */
  analyserRepas: (id, moteur) => pb.send(`/api/tracol/repas/${id}/analyser`, { method: "POST", body: { moteur } }),
  /** Portions estimées à partir de la description du repas (écrite ou corrigée). */
  estimer: (description, moteur = "auto") => pb.send("/api/tracol/repas/estimer", { method: "POST", body: { description, moteur } }),
  etat: () => pb.send("/api/tracol/ia", { method: "GET" }),
  url: (r) => (r.photo ? pb.files.getURL(r, r.photo) : ""),
  /** Miniature carrée (journal, liste du jour). */
  miniature: (r) => (r.photo ? pb.files.getURL(r, r.photo, { thumb: "160x160" }) : ""),
};

export const historiqueApi = {
  lire: (de, a) => pb.send(`/api/tracol/historique?de=${de}&a=${a}`, { method: "GET" }),
  reglages: (cibles, kcal) => pb.send("/api/tracol/reglages/portions", { method: "POST", body: kcal ? { cibles, kcal } : { cibles } }),
  defaut: () => pb.send("/api/tracol/reglages/portions", { method: "POST", body: { defaut: true } }),
};

/** IA locale (Ollama sur le PC) : état pour l'indicateur, et lancement à distance. */
export const iaLocaleApi = {
  etat: () => pb.send("/api/tracol/ia/locale", { method: "GET" }),
  lancer: () => pb.send("/api/tracol/ia/locale/lancer", { method: "POST" }),
};

/** Bilan des repas de la semaine (présentation) et avis de l'IA. */
export const semaineApi = {
  lire: (lundi) => pb.send(`/api/tracol/repas/semaine?aujourdhui=${aujourdhuiLocal()}${lundi ? `&lundi=${lundi}` : ""}`, { method: "GET" }),
  avis: (lundi, moteur) => pb.send("/api/tracol/repas/semaine/avis", { method: "POST", body: { lundi, aujourdhui: aujourdhuiLocal(), moteur } }),
};

/** Jours de déplacement (« es-tu en déplacement ? ») et idées de repas. */
export const deplacementsApi = {
  lire: (graine) => pb.send(`/api/tracol/deplacements?aujourdhui=${aujourdhuiLocal()}${graine ? `&graine=${graine}` : ""}`, { method: "GET" }),
  /** jours : { "AAAA-MM-JJ": "deplacement" | "maison" | null } */
  enregistrer: (jours) => pb.send("/api/tracol/deplacements", { method: "POST", body: { aujourdhui: aujourdhuiLocal(), jours } }),
};

function aujourdhuiLocal() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
