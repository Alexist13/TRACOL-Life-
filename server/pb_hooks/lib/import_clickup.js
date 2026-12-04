// Import unique des tâches ouvertes de ClickUp. Le fichier est préparé par Claude via le connecteur
// ClickUp ; l'appli montre un aperçu et n'importe que ce qu'Alexis a coché. Relancer l'import ne crée
// pas de doublon (source = clickup + identifiant d'origine). Fonctions pures, testées par `npm test`.

const PRIORITES = { urgent: "haute", high: "haute", haute: "haute", normal: "normale", normale: "normale", low: "basse", basse: "basse" };
const JOUR = /^\d{4}-\d{2}-\d{2}$/;
const texte = (x, max) => String(x == null ? "" : x).replace(/&amp;/g, "&").replace(/\s+/g, " ").trim().slice(0, max);

/** Fichier d'import → tâches propres, ou { erreur }. */
function lire(fichier) {
  const f = typeof fichier === "string" ? (() => { try { return JSON.parse(fichier); } catch (_) { return null; } })() : fichier;
  if (!f || f.format !== "tracol-clickup" || !Array.isArray(f.taches)) return { erreur: "Ce n'est pas un fichier d'import ClickUp pour TRACOL." };
  if (f.taches.length > 2000) return { erreur: "Fichier trop gros (2000 tâches au plus)." };
  const vus = new Set();
  const taches = [];
  for (const t of f.taches) {
    const id = texte(t && t.id, 100);
    const titre = texte(t && t.titre, 200);
    if (!id || !titre || vus.has(id)) continue;
    vus.add(id);
    taches.push({
      id,
      titre,
      projet: texte(t.projet, 80),
      priorite: PRIORITES[String(t.priorite || "").toLowerCase()] || "normale",
      echeance: JOUR.test(String(t.echeance || "")) ? t.echeance : "",
      note: String(t.note || "").slice(0, 5000),
      proposee: t.proposee !== false, // false : Claude pense que c'est déjà fait (raison donnée)
      raison: texte(t.raison, 300),
    });
  }
  if (!taches.length) return { erreur: "Aucune tâche dans le fichier." };
  return { taches };
}

/**
 * Aperçu : projets à créer, tâches déjà importées (doublons), groupement par projet.
 * @param {any[]} taches  sortie de lire()
 * @param {{ nom: string }[]} projets  projets existants de l'utilisateur
 * @param {string[]} dejaImportees  source_id des tâches clickup déjà dans l'appli
 */
function apercu(taches, projets, dejaImportees) {
  const existants = new Set(projets.map((p) => p.nom.toLowerCase()));
  const deja = new Set(dejaImportees);
  const groupes = new Map();
  for (const t of taches) {
    const nom = t.projet || "";
    if (!groupes.has(nom)) groupes.set(nom, []);
    groupes.get(nom).push({ ...t, doublon: deja.has(t.id) });
  }
  const parProjet = [...groupes.entries()]
    .sort((a, b) => (a[0] === "" ? 1 : b[0] === "" ? -1 : a[0].localeCompare(b[0], "fr")))
    .map(([nom, liste]) => ({ nom, nouveau: !!nom && !existants.has(nom.toLowerCase()), taches: liste }));
  return {
    parProjet,
    total: taches.length,
    doublons: taches.filter((t) => deja.has(t.id)).length,
    proposees: taches.filter((t) => t.proposee && !deja.has(t.id)).length,
  };
}

module.exports = { lire, apercu, PRIORITES };
