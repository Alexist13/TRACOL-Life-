// Bilan du matin : calculé sur le NAS à partir des modules disponibles (aucune donnée envoyée
// ailleurs). Fonction pure, testée par `npm test`. Chaque source est facultative :
//   - valeur absente (undefined) : module pas encore fait → section omise ;
//   - valeur null : module en panne → section marquée « indisponible » ;
// le bilan part toujours, même sans aucune donnée.

const fr = (x) => String(x).replace(".", ",");
const signe = (x) => (x > 0 ? "+" : x < 0 ? "−" : "±") + fr(Math.abs(x));
const MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
const JOURS = ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"];

/** « jeudi 4 décembre » */
function dateLongue(jour) {
  const [a, m, j] = jour.split("-").map(Number);
  const d = new Date(Date.UTC(a, m - 1, j));
  return `${JOURS[d.getUTCDay()]} ${j} ${MOIS[m - 1]}`;
}

function ecartJours(a, b) {
  const n = (s) => {
    const [y, m, d] = s.split("-").map(Number);
    return Date.UTC(y, m - 1, d) / 86400000;
  };
  return Math.round(n(a) - n(b));
}

/** Section « Alimentation d'hier ». */
function sectionHier(hier, energie) {
  if (hier === null) return { cle: "hier", horizon: "aujourdhui", titre: "Alimentation d'hier", etat: "indisponible", lignes: [] };
  if (!hier || !hier.nbRepas) {
    return { cle: "hier", horizon: "aujourdhui", titre: "Alimentation d'hier", etat: "vide", lignes: ["Aucun repas noté hier."], court: "Hier : aucun repas noté." };
  }
  const ecarts = (hier.ecarts || []).filter((e) => e.type !== "vide").map((e) => e.texte);
  const lignes = [`Score d'équilibre : ${hier.score}/100 · environ ${hier.kcal} kcal (${hier.nbRepas} repas).`];
  const vise = energie && (energie.cible ?? energie.entretien);
  if (vise) {
    const ecart = hier.kcal - vise;
    lignes.push(`Repère calories : environ ${vise} kcal par jour${energie.cible != null ? " pour ton objectif" : ""}${Math.abs(ecart) >= 150 ? ` (hier ${ecart > 0 ? "+" : "−"}${Math.abs(ecart)}, estimation)` : " : hier, c'était dans la cible"}.`);
  }
  if (ecarts.length) lignes.push(`À surveiller : ${ecarts.join(" ; ")}.`);
  else lignes.push("Toutes les cibles sont respectées. 👏");
  return {
    cle: "hier", horizon: "aujourdhui", titre: "Alimentation d'hier", etat: "ok", lignes,
    court: `Hier : ${hier.score}/100${ecarts.length ? ` (${ecarts[0]})` : ""}.`,
  };
}

/** Section « Poids ». */
function sectionPoids(poids, jour) {
  if (poids === null) return { cle: "poids", horizon: "aujourdhui", titre: "Poids", etat: "indisponible", lignes: [] };
  if (!poids || !poids.dernier) {
    return { cle: "poids", horizon: "aujourdhui", titre: "Poids", etat: "vide", lignes: ["Pas encore de pesée : note ton poids ce matin."] };
  }
  const lignes = [];
  const r1 = (x) => fr(Math.round(x * 10) / 10);
  const depuis = ecartJours(jour, poids.dernier.jour);
  const quand = depuis <= 0 ? "ce matin" : depuis === 1 ? "hier" : `le ${dateLongue(poids.dernier.jour)}`;
  lignes.push(`Dernière pesée : ${r1(poids.dernier.poids)} kg (${quand}).`);
  let l = "";
  if (poids.tendance != null) {
    l = `Tendance : ${r1(poids.tendance)} kg`;
    if (poids.variation7 != null) l += ` (${signe(Math.round(poids.variation7 * 10) / 10)} kg en 7 jours)`;
    lignes.push(l + ".");
  }
  if (depuis >= 3) lignes.push(`C'était il y a ${depuis} jours : pèse-toi ce matin, à jeun.`);
  const evo = poids.variation7 != null ? ` (${signe(Math.round(poids.variation7 * 10) / 10)} sur 7 j)` : "";
  const court = `Poids : ${r1(poids.dernier.poids)} kg${poids.tendance != null ? ` · tendance ${r1(poids.tendance)}${evo}` : ""}.`;
  return { cle: "poids", horizon: "aujourdhui", titre: "Poids", etat: "ok", lignes, court };
}

/** Section « Conseil du jour » (lib/conseil.js). */
function sectionConseil(conseil) {
  if (conseil === null) return { cle: "conseil", horizon: "aujourdhui", titre: "Conseil du jour", etat: "indisponible", lignes: [] };
  if (!conseil) return null;
  const lignes = [];
  if (conseil.prochain && conseil.prochain.texte) lignes.push(conseil.prochain.texte);
  for (const p of conseil.points || []) lignes.push(p.texte);
  if (!lignes.length) return null;
  return { cle: "conseil", horizon: "aujourdhui", titre: "Conseil du jour", etat: "ok", lignes, court: conseil.points && conseil.points[0] ? conseil.points[0].texte : lignes[0] };
}

/** Liste datée générique (agenda, tâches). */
function sectionListe(cle, titre, horizon, liste, vide, fmt) {
  if (liste === undefined) return null;
  if (liste === null) return { cle, horizon, titre, etat: "indisponible", lignes: [] };
  if (!liste.length) return { cle, horizon, titre, etat: "vide", lignes: [vide] };
  const lignes = liste.slice(0, 6).map(fmt);
  if (liste.length > 6) lignes.push(`… et ${liste.length - 6} de plus.`);
  return { cle, horizon, titre, etat: "ok", lignes, nombre: liste.length };
}

/** Section « Semaine » : régularité et score moyen des 7 derniers jours. */
function sectionSemaine(semaine) {
  if (semaine === undefined) return null;
  if (semaine === null) return { cle: "semaine", horizon: "court", titre: "Ta semaine", etat: "indisponible", lignes: [] };
  const notes = semaine.filter((b) => b && b.nbRepas > 0);
  if (!notes.length) return { cle: "semaine", horizon: "court", titre: "Ta semaine", etat: "vide", lignes: ["Aucun repas noté ces 7 derniers jours."] };
  const scores = notes.map((b) => b.score).filter((s) => s != null);
  const moyenne = scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : null;
  const alcool = semaine.reduce((s, b) => s + ((b && b.alcool) || 0), 0);
  const lignes = [`${notes.length} jour${notes.length > 1 ? "s" : ""} noté${notes.length > 1 ? "s" : ""} sur 7${moyenne != null ? `, score moyen ${moyenne}/100` : ""}.`];
  if (alcool > 0) lignes.push(`Alcool : ${fr(alcool)} verre${alcool > 1 ? "s" : ""} sur 7 jours.`);
  return { cle: "semaine", horizon: "court", titre: "Ta semaine", etat: "ok", lignes };
}

/** Section « Objectif de poids » (lib/objectif.js). */
function sectionObjectif(objectif, ajustement) {
  if (objectif === undefined) return null;
  if (objectif === null) return null; // pas d'objectif fixé : rien à dire
  const o = objectif;
  const lignes = [];
  let court;
  if (o.statut === "sans_mesure") lignes.push(`Objectif ${fr(o.cible)} kg : note ton poids pour suivre ta progression.`);
  else if (o.statut === "atteint") {
    lignes.push(`Objectif ${fr(o.cible)} kg atteint. Bravo ! Pense à un objectif de maintien.`);
    court = "Objectif de poids atteint 🎉";
  } else {
    lignes.push(`${o.perdu >= 0 ? `${fr(o.perdu)} kg perdus` : `${fr(-o.perdu)} kg pris`} sur ${fr(o.total)} à perdre (${o.pct} %), reste ${fr(o.reste)} kg.`);
    const rythme = { debut: "C'est le début : la balance a besoin de 2 semaines pour parler.", en_cours: "Tu es dans le rythme prévu.", avance: "Tu es en avance sur le rythme prévu.", retard: `Tu es ${fr(o.ecart)} kg au-dessus du rythme prévu.` }[o.statut];
    if (rythme) lignes.push(rythme);
    if (o.dateEstimee) lignes.push(`Arrivée estimée : ${dateLongue(o.dateEstimee)} ${o.dateEstimee.slice(0, 4)}.`);
    court = `Objectif : ${o.pct} % (reste ${fr(o.reste)} kg).`;
  }
  if (ajustement && ajustement.texte) lignes.push(ajustement.texte);
  return { cle: "objectif", horizon: "long", titre: "Objectif de poids", etat: "ok", lignes, court };
}

/** Section « Objectifs » : lignes prêtes (lib/objectifs.js), une par objectif en cours. */
function sectionObjectifs(lignes) {
  if (lignes === undefined) return null;
  if (lignes === null) return { cle: "objectifs", horizon: "long", titre: "Objectifs", etat: "indisponible", lignes: [] };
  if (!lignes.length) return null;
  return { cle: "objectifs", horizon: "long", titre: "Objectifs", etat: "ok", lignes: lignes.slice(0, 6) };
}

/** Section « Météo » : { texte } ou null. */
function sectionMeteo(meteo) {
  if (meteo === undefined) return null;
  if (meteo === null) return { cle: "meteo", horizon: "aujourdhui", titre: "Météo", etat: "indisponible", lignes: [] };
  return { cle: "meteo", horizon: "aujourdhui", titre: "Météo", etat: "ok", lignes: meteo.lignes || [meteo.texte], court: meteo.court || meteo.texte };
}

/** Section « Maison » : { texte, court, pannes } (lib/maison.js) ou null. */
function sectionMaison(maison) {
  if (maison === undefined) return null;
  if (maison === null) return { cle: "maison", horizon: "aujourdhui", titre: "Maison", etat: "indisponible", lignes: [] };
  return { cle: "maison", horizon: "aujourdhui", titre: "Maison", etat: maison.pannes.length ? "alerte" : "ok", lignes: [maison.texte], court: maison.court };
}

const heureDe = (iso) => (iso && iso.length > 10 ? iso.slice(11, 16).replace(":", " h ") : "");

/**
 * Bilan complet.
 * @param {{ jour: string, prenom?: string, hier?: any, poids?: any, conseil?: any, semaine?: any[],
 *   objectif?: any, ajustement?: any, agenda?: any[]|null, taches?: any[]|null, meteo?: any, prochainsJours?: any[]|null }} d
 * @returns {{ jour: string, titre: string, sections: any[], notification: { titre: string, texte: string } }}
 */
function bilanDuMatin(d) {
  const jour = d.jour;
  const sections = [
    sectionMeteo(d.meteo),
    sectionListe("agenda", "Agenda du jour", "aujourdhui", d.agenda, "Rien de prévu aujourd'hui.", (e) => `${heureDe(e.debut) ? heureDe(e.debut) + " · " : ""}${e.titre}`),
    sectionListe("taches", "Tâches du jour", "aujourdhui", d.taches, "Aucune tâche prévue aujourd'hui.", (t) => (t.retard ? `⚠️ ${t.titre} (en retard)` : t.titre)),
    sectionMaison(d.maison),
    sectionDeplacement(d.deplacement),
    sectionListe("priorites", "Priorités de la semaine", "court", d.priorites, "", (x) => x),
    sectionForme(d.forme),
    sectionHier(d.hier, d.energie),
    sectionPoids(d.poids, jour),
    sectionConseil(d.conseil),
    sectionSemaine(d.semaine),
    sectionFinances(d.finances),
    sectionListe("prochainsJours", "7 prochains jours", "court", d.prochainsJours, "Rien de prévu cette semaine.", (e) => `${dateLongue(e.jour)}${heureDe(e.debut) ? " " + heureDe(e.debut) : ""} · ${e.titre}`),
    sectionObjectif(d.objectif, d.ajustement),
    sectionObjectifs(d.objectifs),
  ].filter(Boolean);

  // Notification : 4 lignes au plus, les plus utiles d'abord.
  const lignesNotif = [];
  const parCle = Object.fromEntries(sections.map((s) => [s.cle, s]));
  const ajouter = (t) => t && lignesNotif.length < 4 && lignesNotif.push(t);
  if (parCle.meteo && parCle.meteo.etat === "ok") ajouter(parCle.meteo.court);
  const agenda = parCle.agenda && parCle.agenda.etat === "ok" ? parCle.agenda.nombre : 0;
  const taches = parCle.taches && parCle.taches.etat === "ok" ? parCle.taches.nombre : 0;
  if (agenda || taches) ajouter([agenda && `${agenda} rendez-vous`, taches && `${taches} tâche${taches > 1 ? "s" : ""}`].filter(Boolean).join(" et ") + " aujourd'hui.");
  if (parCle.deplacement) ajouter(parCle.deplacement.court);
  if (parCle.maison && parCle.maison.court) ajouter(parCle.maison.court);
  if (parCle.finances && parCle.finances.court) ajouter(parCle.finances.court);
  const prio = parCle.priorites && parCle.priorites.etat === "ok" ? parCle.priorites.lignes.find((l) => !l.startsWith("✓")) : null;
  if (prio) ajouter(`🎯 ${prio}`);
  ajouter(parCle.forme && parCle.forme.court);
  ajouter(parCle.hier && parCle.hier.court);
  ajouter(parCle.poids && parCle.poids.court);
  ajouter(parCle.objectif && parCle.objectif.court);
  ajouter(parCle.conseil && parCle.conseil.court);
  if (!lignesNotif.length) ajouter("Note tes repas et ton poids : ton bilan se remplira tout seul.");

  const prenom = (d.prenom || "").trim();
  return {
    jour,
    titre: `Bonjour${prenom ? " " + prenom : ""}, nous sommes ${dateLongue(jour)}`,
    sections,
    notification: { titre: "Bilan du jour", texte: lignesNotif.join("\n") },
  };
}

/** Finances : soldes, budget du mois, échéances de la semaine, alerte si le solde prévu passe sous zéro. */
function sectionFinances(f) {
  if (f === undefined) return null;
  if (f === null) return { cle: "finances", horizon: "court", titre: "Finances", etat: "indisponible", lignes: [] };
  return { cle: "finances", horizon: "court", titre: "Finances", etat: f.court ? "alerte" : "ok", lignes: f.lignes, court: f.court };
}

/** En déplacement aujourd'hui : idées de repas (lib/semaine_repas.js). Omise sinon. */
function sectionDeplacement(dep) {
  if (!dep || !dep.idees) return null;
  const lignes = dep.idees.filter((m) => m.idees.length).map((m) => `${m.nom} : ${m.idees[0].texte} (${m.idees[0].lieu.toLowerCase()})`);
  const midi = dep.idees.find((m) => m.moment === "midi");
  return { cle: "deplacement", horizon: "aujourdhui", titre: "🧳 En déplacement", etat: "ok", lignes, court: midi && midi.idees[0] ? `🧳 Midi en déplacement : ${midi.idees[0].texte}` : "" };
}

/** Sommeil et pas (Withings / Apple Santé). Omise s'il n'y a rien. */
function sectionForme(forme) {
  if (forme === undefined) return null;
  if (forme === null) return { cle: "forme", horizon: "aujourdhui", titre: "Sommeil et activité", etat: "indisponible", lignes: [] };
  if (!forme.lignes || !forme.lignes.length) return null;
  return { cle: "forme", horizon: "aujourdhui", titre: "Sommeil et activité", etat: "ok", lignes: forme.lignes, court: forme.court };
}

/** L'heure d'envoi (« HH:MM », 07:00 par défaut) est-elle atteinte ? */
function heureAtteinte(reglage, heure, minute) {
  const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(String(reglage || ""));
  const [h, mi] = m ? [Number(m[1]), Number(m[2])] : [7, 0];
  return heure * 60 + minute >= h * 60 + mi;
}

module.exports = { bilanDuMatin, heureAtteinte, dateLongue };
