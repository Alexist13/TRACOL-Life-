// Apparence : thème (auto / clair / sombre), couleur principale et fond.
// Appliquée par des attributs sur <html> (data-mode, data-accent, data-fond) que lit app.css.
// Gardée dans le profil (même apparence partout) et copiée sur l'appareil pour s'afficher
// dès l'ouverture, avant même la connexion au serveur (voir le petit script de app.html).

export const CLE_LOCALE = "tracol-apparence";

export const THEMES = [
  { cle: "auto", nom: "Auto" },
  { cle: "clair", nom: "Clair" },
  { cle: "sombre", nom: "Sombre" },
];

// Pastilles : [couleur en clair, couleur en sombre]
export const ACCENTS = [
  { cle: "citron", nom: "Citron", pastille: ["#4d7c0f", "#b6f24a"] },
  { cle: "vert", nom: "Vert", pastille: ["#3f9e2f", "#5cc24a"] },
  { cle: "bleu", nom: "Bleu", pastille: ["#2f6fd6", "#6aa5ff"] },
  { cle: "violet", nom: "Violet", pastille: ["#7546c9", "#a98cf2"] },
  { cle: "orange", nom: "Orange", pastille: ["#c25e0c", "#f59a4a"] },
  { cle: "rose", nom: "Rose", pastille: ["#c4386f", "#f07aa8"] },
  { cle: "ardoise", nom: "Ardoise", pastille: ["#4a5b6c", "#a3b5c8"] },
];

export const FONDS = [
  { cle: "nuit", nom: "Tableau de bord", pastille: ["#f3f5f6", "#0f1214"] },
  { cle: "doux", nom: "Doux", pastille: ["#f4f6f2", "#121611"] },
  { cle: "blanc", nom: "Blanc / Noir", pastille: ["#ffffff", "#000000"] },
  { cle: "chaud", nom: "Chaud", pastille: ["#f8f2e8", "#18130d"] },
  { cle: "froid", nom: "Froid", pastille: ["#edf1f7", "#0e131c"] },
];

// Style « tableau de bord » (piste B validée le 4 décembre 2026) : sombre, citron, fond nuit.
export const DEFAUT = { theme: "sombre", accent: "citron", fond: "nuit" };

/** Complète et nettoie une apparence (valeurs inconnues → défaut). */
export function normaliser(a) {
  const x = a && typeof a === "object" ? a : {};
  return {
    theme: THEMES.some((t) => t.cle === x.theme) ? x.theme : DEFAUT.theme,
    accent: ACCENTS.some((t) => t.cle === x.accent) ? x.accent : DEFAUT.accent,
    fond: FONDS.some((t) => t.cle === x.fond) ? x.fond : DEFAUT.fond,
  };
}

const sombreSysteme = () => typeof matchMedia !== "undefined" && matchMedia("(prefers-color-scheme: dark)").matches;

let courante = DEFAUT;

/** Applique une apparence à la page et la garde sur l'appareil. */
export function appliquer(a) {
  courante = normaliser(a);
  const html = document.documentElement;
  const sombre = courante.theme === "sombre" || (courante.theme === "auto" && sombreSysteme());
  html.dataset.mode = sombre ? "dark" : "light";
  html.dataset.accent = courante.accent;
  html.dataset.fond = courante.fond;
  // Couleur de la barre d'état / de l'onglet = couleur du fond
  const fond = getComputedStyle(html).getPropertyValue("--bg").trim();
  for (const m of document.querySelectorAll('meta[name="theme-color"]')) m.setAttribute("content", fond);
  try {
    localStorage.setItem(CLE_LOCALE, JSON.stringify(courante));
  } catch {
    /* navigation privée : sans importance */
  }
  return courante;
}

/** Suit le réglage clair/sombre du système quand le thème est sur « Auto ». */
export function suivreSysteme() {
  if (typeof matchMedia === "undefined") return;
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => {
    if (courante.theme === "auto") appliquer(courante);
  });
}

export function locale() {
  try {
    return normaliser(JSON.parse(localStorage.getItem(CLE_LOCALE) || "null"));
  } catch {
    return DEFAUT;
  }
}
