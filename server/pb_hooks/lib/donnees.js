// Lecture des données d'un utilisateur dans la base (utilise $app) pour les calculs purs de lib/.
const N = require(`${__hooks}/lib/nutrition.js`);
const P = require(`${__hooks}/lib/poids.js`);
const O = require(`${__hooks}/lib/objectif.js`);

function json(user, champ) {
  try {
    return JSON.parse(toString(user.get(champ)) || "null");
  } catch (_) {
    return null;
  }
}

/** Repas (avec faim) et boissons d'une période, regroupés par jour. */
function alimentation(owner, debut, fin) {
  const repas = $app.findRecordsByFilter("meals", "owner = {:owner} && jour >= {:debut} && jour <= {:fin}", "created", 0, 0, { owner, debut, fin });
  const boissons = $app.findRecordsByFilter("drinks", "owner = {:owner} && jour >= {:debut} && jour <= {:fin}", "", 0, 0, { owner, debut, fin });
  const parJour = {};
  const jour = (j) => (parJour[j] ??= { repas: [], boissons: [], faims: [] });
  for (const r of repas) {
    const j = jour(r.getString("jour"));
    j.repas.push(Object.fromEntries(["lieu", "proteines", "legumes", "feculents", "gras", "plaisir"].map((k) => [k, r.get(k)])));
    if (r.getInt("faim") > 0) j.faims.push(r.getInt("faim"));
  }
  for (const b of boissons) jour(b.getString("jour")).boissons.push({ type: b.getString("type"), quantite: b.get("quantite") });
  return parJour;
}

/** Bilan nutritionnel d'un jour à partir des données groupées. */
function bilan(parJour, jour, perso) {
  const d = parJour[jour] || { repas: [], boissons: [] };
  return { jour, ...N.bilanJour(d.repas, d.boissons, perso) };
}

/** Résumé du poids (tendance, rythme sur 30 jours). */
function poids(owner, auj) {
  const depuis = P.versJour(P.numJour(auj) - 40);
  const mesures = $app
    .findRecordsByFilter("weights", "owner = {:owner} && jour >= {:depuis} && jour <= {:auj}", "jour", 0, 0, { owner, depuis, auj })
    .map((r) => ({ jour: r.getString("jour"), poids: r.getFloat("poids") }));
  return P.resume(mesures, auj);
}

/** Besoins en calories (lib/energie.js) d'après le profil et la tendance du poids. */
function energieDe(user, p, prog, auj) {
  const E = require(`${__hooks}/lib/energie.js`);
  const profil = { taille: user.getFloat("taille"), annee_naissance: user.getInt("annee_naissance"), sexe: user.getString("sexe"), activite: user.getString("activite") };
  const kg = p.tendance ?? (p.dernier ? p.dernier.poids : null);
  const kgSemaine = prog && prog.statut !== "atteint" ? prog.kgSemaine : null;
  const b = E.besoins(profil, kg, kgSemaine, auj);
  return { ...b, kgSemaine, phrase: E.phrase(b, kgSemaine) };
}

/** Objectif : progression et ajustement proposé des portions. */
function objectif(user, auj) {
  const perso = json(user, "cibles_portions");
  const cibles = N.reglages(perso).cibles;
  const p = poids(user.id, auj);
  const prog = O.progression(json(user, "objectif_poids"), p, auj);
  return { prog, ajustement: O.ajustement(prog, cibles), cibles, perso, energie: energieDe(user, p, prog, auj) };
}

/** Conseil du jour, avec les bilans des 7 jours précédents (réutilisés par le bilan du matin). */
function conseil(user, auj, heure) {
  const C = require(`${__hooks}/lib/conseil.js`);
  const n = P.numJour(auj);
  const o = objectif(user, auj);
  const parJour = alimentation(user.id, P.versJour(n - 7), auj);
  const semaine = [];
  let faims = [];
  for (let i = 7; i >= 1; i--) {
    const j = P.versJour(n - i);
    semaine.push(bilan(parJour, j, o.perso));
    faims = faims.concat((parJour[j] || { faims: [] }).faims);
  }
  const c = C.conseilDuJour({ bilan: bilan(parJour, auj, o.perso), heure, semaine, faims, objectif: o.prog, ajustement: o.ajustement, numeroJour: n });
  return { conseil: c, objectif: o, semaine };
}

/** Date et heure locales du serveur (fuseau du conteneur, Europe/Paris). */
function maintenant() {
  const d = new Date();
  const p = (x) => String(x).padStart(2, "0");
  return { jour: `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`, heure: d.getHours(), minute: d.getMinutes() };
}

/** Sommeil de la nuit et pas d'hier (health_measures, remplie par Withings). */
function formeDe(owner, auj) {
  const F = require(`${__hooks}/lib/forme.js`);
  const de = P.versJour(P.numJour(auj) - 8);
  const recs = $app.findRecordsByFilter("health_measures", "owner = {:owner} && jour >= {:de} && jour <= {:auj}", "jour", 500, 0, { owner, de, auj });
  const lignes = recs.map((r) => ({ jour: r.getString("jour"), cle: r.getString("cle"), valeur: r.getFloat("valeur") }));
  const r = F.lignesBilan(F.resume(lignes, auj));
  return r.lignes.length ? r : undefined;
}

/**
 * Avis de l'IA sur la semaine. moteur : « pc » (Ollama, rien ne sort) ou « claude » (en ligne, choisi
 * par l'utilisateur ; seuls les chiffres de la semaine partent, jamais les photos).
 */
function avis(user, auj, moteur) {
  const A = require(`${__hooks}/lib/avis.js`);
  const n = P.numJour(auj);
  const h = historique(user, P.versJour(n - 7), P.versJour(n - 1));
  const o = objectif(user, auj);
  const p = poids(user.id, auj);
  const f = A.faits({ semaine: h.resume, cibles: o.cibles, poids: p, objectif: o.prog, energie: o.energie });
  let rep;
  if (moteur === "claude") {
    const C = require(`${__hooks}/lib/claude.js`);
    rep = C.discuter(A.requeteClaude(C.modele(), f.texte));
  } else {
    const OL = require(`${__hooks}/lib/ollama.js`);
    if (!OL.disponible()) return { indisponible: true, message: "Le PC est éteint ou Ollama ne répond pas." };
    rep = OL.discuter(A.requeteOllama(OL.modeleTexte(), f.texte));
  }
  const texte = A.nettoyer(rep.texte);
  const resultat = { texte, nonVerifies: A.nonVerifies(texte, f.nombres), faits: f.texte, moteur, modele: rep.modele, le: new Date().toISOString(), jour: auj };
  const u = $app.findRecordById("users", user.id);
  u.set("avis_ia", resultat);
  $app.save(u);
  return resultat;
}

// ------------------------------------------------------------ Bilan des repas de la semaine

/** Ce qui manque ou déborde sur les 7 derniers jours (pour orienter les idées de repas). */
function ecartsRecents(user, auj) {
  const SR = require(`${__hooks}/lib/semaine_repas.js`);
  const n = P.numJour(auj);
  const h = historique(user, P.versJour(n - 7), P.versJour(n - 1));
  const cibles = objectif(user, auj).cibles;
  const p = SR.presentation({ lundi: P.versJour(n - 7), jours: h.jours.map((j) => ({ ...j, cibles })), repas: [], resume: h.resume });
  return { manques: p.manques, exces: p.exces };
}

/** Idées du jour si l'utilisateur a dit être en déplacement aujourd'hui (sinon undefined). */
function deplacementDuJour(user, auj, graine) {
  const SR = require(`${__hooks}/lib/semaine_repas.js`);
  const carte = json(user, "deplacements") || {};
  if (carte[auj] !== "deplacement") return undefined;
  const e = ecartsRecents(user, auj);
  return { idees: SR.idees({ ...e, graine: graine ?? P.numJour(auj) }), ...e };
}

/** Présentation de la semaine qui commence le lundi donné. */
function semaineRepas(user, lundi, auj) {
  const SR = require(`${__hooks}/lib/semaine_repas.js`);
  const H = require(`${__hooks}/lib/historique.js`);
  const dimanche = P.versJour(P.numJour(lundi) + 6);
  const o = objectif(user, auj);
  const avecCibles = (h) => h.jours.map((j) => ({ ...j, cibles: o.cibles }));
  const h = historique(user, lundi, dimanche);
  const hp = historique(user, P.versJour(P.numJour(lundi) - 7), P.versJour(P.numJour(lundi) - 1));
  const repas = $app.findRecordsByFilter("meals", "owner = {:o} && jour >= {:de} && jour <= {:a}", "jour,created", 0, 0, { o: user.id, de: lundi, a: dimanche }).map((r) => ({
    id: r.id, jour: r.getString("jour"), type: r.getString("type"), lieu: r.getString("lieu"), photo: r.getString("photo"),
    description: r.getString("description"), collectionId: r.collection().id,
  }));
  const pz = poids(user.id, dimanche);
  const pres = SR.presentation({
    lundi, jours: avecCibles(h), repas, resume: H.resumePeriode(avecCibles(h)), precedente: H.resumePeriode(avecCibles(hp)),
    poids: pz, repere: o.energie && !o.energie.manque ? o.energie.cible ?? o.energie.entretien : null,
  });
  const carte = json(user, "deplacements") || {};
  const lundiSuivant = P.versJour(P.numJour(lundi) + 7);
  const avis = json(user, "bilan_repas");
  return {
    ...pres,
    suivante: { lundi: lundiSuivant, jours: SR.jours7(lundiSuivant).map((j) => ({ jour: j, deplacement: carte[j] === "deplacement" })) },
    idees: SR.idees({ manques: pres.manques, exces: pres.exces, graine: Math.floor(P.numJour(lundi) / 7), parMoment: 3 }),
    avis: avis && avis.lundi === lundi ? avis : null,
    _repas: repas,
  };
}

/**
 * Avis de l'IA sur la semaine de repas. Le PC (rien ne sort) reçoit aussi les descriptions des
 * repas ; Claude (en ligne, choisi par l'utilisateur) ne reçoit que les chiffres de la semaine.
 */
function avisSemaine(user, lundi, auj, moteur) {
  const A = require(`${__hooks}/lib/avis.js`);
  const SR = require(`${__hooks}/lib/semaine_repas.js`);
  const s = semaineRepas(user, lundi, auj);
  const o = objectif(user, auj);
  const h = historique(user, lundi, s.dimanche);
  const f = A.faits({ semaine: h.resume, cibles: o.cibles, poids: poids(user.id, s.dimanche), objectif: o.prog, energie: o.energie });
  const deplacements = s.suivante.jours.filter((j) => j.deplacement).map((j) => j.jour);
  const texteFaits = SR.faitsSemaine(f.texte, { lundi, dimanche: s.dimanche, deplacements, descriptions: moteur === "pc" ? s._repas.map((r) => r.description).filter(Boolean) : [] });
  let rep;
  if (moteur === "claude") {
    const C = require(`${__hooks}/lib/claude.js`);
    rep = C.discuter(SR.requeteClaude(C.modele(), texteFaits));
  } else {
    const OL = require(`${__hooks}/lib/ollama.js`);
    if (!OL.disponible()) return { indisponible: true, message: "Le PC est éteint ou Ollama ne répond pas." };
    rep = OL.discuter(SR.requeteOllama(OL.modeleTexte(), texteFaits));
  }
  const texte = A.nettoyer(rep.texte);
  const resultat = { lundi, texte, nonVerifies: A.nonVerifies(texte, A.nombresDe(texteFaits)), moteur, modele: rep.modele, le: new Date().toISOString() };
  const u = $app.findRecordById("users", user.id);
  u.set("bilan_repas", resultat);
  $app.save(u);
  return resultat;
}

/** Calcule le bilan du matin d'un utilisateur et l'enregistre (un par jour, recalculé si besoin). */
function bilanDuMatin(user, auj, heure) {
  const B = require(`${__hooks}/lib/bilan.js`);
  const avec = (f) => {
    try {
      return f();
    } catch (err) {
      console.log("bilan : source indisponible : " + (err.message || err));
      return null; // section marquée « indisponible », le bilan part quand même
    }
  };
  const c = avec(() => conseil(user, auj, heure));
  const hier = avec(() => {
    const h = P.versJour(P.numJour(auj) - 1);
    return bilan(alimentation(user.id, h, h), h, c ? c.objectif.perso : json(user, "cibles_portions"));
  });
  const contenu = B.bilanDuMatin({
    jour: auj,
    prenom: user.getString("prenom"),
    hier,
    poids: avec(() => poids(user.id, auj)),
    forme: avec(() => formeDe(user.id, auj)),
    deplacement: avec(() => deplacementDuJour(user, auj)),
    finances: avec(() => require(`${__hooks}/lib/finances_donnees.js`).pourBilan(user, auj)),
    conseil: c ? c.conseil : null,
    semaine: c ? c.semaine : null,
    meteo: avec(() => require(`${__hooks}/lib/sources.js`).meteo(auj, user)),
    taches: tachesDuBilan(user, auj, avec),
    maison: avec(() => require(`${__hooks}/lib/maison.js`).resume(require(`${__hooks}/lib/sources.js`).maison())),
    ...agendaDuBilan(user, auj, avec),
    objectif: c ? c.objectif.prog : undefined,
    energie: c && c.objectif.energie && !c.objectif.energie.manque ? c.objectif.energie : undefined,
    ajustement: c ? c.objectif.ajustement : undefined,
    priorites: avec(() => prioritesDuBilan(user, auj)),
    objectifs: avec(() => {
      const liste = objectifsDe(user, auj, c ? c.objectif.prog : null);
      return liste.length ? require(`${__hooks}/lib/objectifs.js`).lignesBilan(liste) : undefined;
    }),
  });
  let rec;
  try {
    rec = $app.findFirstRecordByFilter("briefings", "owner = {:owner} && jour = {:jour}", { owner: user.id, jour: auj });
  } catch (_) {
    rec = new Record($app.findCollectionByNameOrId("briefings"));
    rec.set("owner", user.id);
    rec.set("jour", auj);
  }
  rec.set("contenu", contenu);
  $app.save(rec);
  return rec;
}

/**
 * Objectifs de l'utilisateur avec leur avancement calculé (pct, texte, prochaine action).
 * @param {any} progPoids progression de l'objectif de poids (calculée si non fournie)
 */
function objectifsDe(user, auj, progPoids) {
  const G = require(`${__hooks}/lib/objectifs.js`);
  const recs = $app.findRecordsByFilter("goals", "owner = {:owner}", "created", 0, 0, { owner: user.id });
  if (!recs.length) return [];
  const taches = $app.findRecordsByFilter("tasks", "owner = {:owner} && objectif != ''", "", 0, 0, { owner: user.id });
  const parObjectif = {};
  for (const t of taches) {
    const k = t.getString("objectif");
    (parObjectif[k] = parObjectif[k] || []).push({ id: t.id, titre: t.getString("titre"), etat: t.getString("etat"), echeance: t.getString("echeance"), priorite: t.getString("priorite") });
  }
  let prog = progPoids;
  if (prog === undefined || (prog === null && recs.some((r) => r.getString("type") === "poids"))) prog = objectif(user, auj).prog;
  return recs.map((r) => {
    const g = {
      id: r.id,
      titre: r.getString("titre"),
      note: r.getString("note"),
      horizon: r.getString("horizon"),
      type: r.getString("type"),
      depart: r.get("depart"),
      cible: r.get("cible"),
      actuel: r.get("actuel"),
      unite: r.getString("unite"),
      echeance: r.getString("echeance"),
      etat: r.getString("etat"),
      parent: r.getString("parent"),
    };
    const t = parObjectif[r.id] || [];
    return { ...g, ...G.avancement(g, t, g.type === "poids" ? prog : null), taches: t };
  });
}

/**
 * Historique de l'alimentation entre deux jours inclus : un bilan par jour et le résumé de la période,
 * plus la suggestion d'ajustement des portions (calculée sur les 14 derniers jours jusqu'à `a`).
 */
function historique(user, de, a) {
  const H = require(`${__hooks}/lib/historique.js`);
  const perso = json(user, "cibles_portions");
  const n1 = P.numJour(de), n2 = P.numJour(a);
  const debut14 = Math.min(n1, n2 - 13);
  const parJour = alimentation(user.id, P.versJour(debut14), a);
  const jourDe = (n) => {
    const j = P.versJour(n);
    const b = bilan(parJour, j, perso);
    const exterieur = ((parJour[j] || {}).repas || []).filter((r) => r.lieu === "restaurant" || r.lieu === "cantine").length;
    return { jour: j, nbRepas: b.nbRepas, score: b.score, kcal: b.kcal, alcool: b.alcool, portions: b.portions, cibles: b.cibles, exterieur };
  };
  const jours = [];
  for (let n = n1; n <= n2; n++) jours.push(jourDe(n));
  const resume = H.resumePeriode(jours);
  const quinze = [];
  for (let n = n2 - 13; n <= n2; n++) quinze.push(jourDe(n));
  const mesures = $app
    .findRecordsByFilter("weights", "owner = {:owner} && jour >= {:d} && jour <= {:a}", "jour", 0, 0, { owner: user.id, d: P.versJour(n2 - 30), a })
    .map((r) => ({ jour: r.getString("jour"), poids: r.getFloat("poids") }));
  const s = P.serie(mesures);
  const t0 = P.tendanceAu(s, P.versJour(n2 - 14)), t1 = P.tendanceAu(s, a);
  const o = objectif(user, a);
  const sugg = H.suggestion({
    ciblesRespectees: H.resumePeriode(quinze).ciblesRespectees,
    variation14: t0 != null && t1 != null ? Math.round((t1 - t0) * 10) / 10 : null,
    cibles: o.cibles,
    ajustementObjectif: o.ajustement,
  });
  return { de, a, jours: jours.map(({ cibles, ...j }) => j), resume: { ...resume, phrase: H.phrase(resume) }, suggestion: sugg, reglages: N.reglages(perso) };
}

/** Revue de la semaine : tout ce qu'il faut pour la faire, calculé pour la semaine visée. */
function revue(user, auj) {
  const R = require(`${__hooks}/lib/revue.js`);
  const semaine = R.semaineVisee(auj);
  const { de, a } = R.periodeRevue(semaine);
  const h = historique(user, de, a);
  const p = poids(user.id, a);
  const t = (r) => ({ id: r.id, titre: r.getString("titre"), echeance: r.getString("echeance"), priorite: r.getString("priorite"), etat: r.getString("etat"), objectif: r.getString("objectif") });
  const faites = $app.findRecordsByFilter("tasks", "owner = {:o} && etat = 'fait' && fait_le >= {:de} && fait_le <= {:a}", "fait_le", 0, 0, { o: user.id, de: de + " 00:00:00", a: a + " 23:59:59" }).map(t);
  const enRetard = $app.findRecordsByFilter("tasks", "owner = {:o} && etat = 'a_faire' && echeance != '' && echeance < {:l}", "echeance", 0, 0, { o: user.id, l: semaine }).map(t);
  const fin = P.versJour(P.numJour(semaine) + 6);
  const aVenir = $app.findRecordsByFilter("tasks", "owner = {:o} && etat = 'a_faire' && echeance >= {:l} && echeance <= {:f}", "echeance", 0, 0, { o: user.id, l: semaine, f: fin }).map(t);
  let existante = null;
  try {
    const r = $app.findFirstRecordByFilter("reviews", "owner = {:o} && semaine = {:s}", { o: user.id, s: semaine });
    existante = { priorites: JSON.parse(toString(r.get("priorites")) || "[]"), notes: r.getString("notes"), updated: r.getString("updated") };
  } catch (_) {}
  return {
    semaine,
    periode: { de, a },
    alimentation: h.resume,
    suggestion: h.suggestion,
    poids: { tendance: p.tendance, variation7: p.variation7 },
    taches: { faites, enRetard, aVenir },
    objectifs: objectifsDe(user, a).filter((g) => g.etat === "en_cours"),
    revue: existante,
  };
}

/** Priorités de la semaine en cours pour le bilan du matin (undefined si pas de revue). */
function prioritesDuBilan(user, auj) {
  const R = require(`${__hooks}/lib/revue.js`);
  let r;
  try {
    r = $app.findFirstRecordByFilter("reviews", "owner = {:o} && semaine = {:s}", { o: user.id, s: R.lundiDe(auj) });
  } catch (_) {
    return undefined;
  }
  const prio = JSON.parse(toString(r.get("priorites")) || "[]");
  const ids = prio.map((x) => x.tache).filter(Boolean);
  const faites = ids.length ? $app.findRecordsByFilter("tasks", "owner = {:o} && etat = 'fait'", "", 0, 0, { o: user.id }).map((x) => x.id).filter((id) => ids.includes(id)) : [];
  return R.lignesBilan(prio, faites);
}

/** Tâches dues aujourd'hui ou en retard ; section omise si l'utilisateur n'a jamais créé de tâche. */
function tachesDuBilan(user, auj, avec) {
  const T = require(`${__hooks}/lib/taches.js`);
  return avec(() => {
    const ouvertes = $app.findRecordsByFilter("tasks", "owner = {:owner} && etat = 'a_faire'", "", 0, 0, { owner: user.id });
    if (!ouvertes.length && !$app.findRecordsByFilter("tasks", "owner = {:owner}", "", 1, 0, { owner: user.id }).length) return undefined;
    return T.duJour(ouvertes.map((r) => ({ titre: r.getString("titre"), etat: "a_faire", echeance: r.getString("echeance"), priorite: r.getString("priorite") })), auj);
  });
}

/** Agenda du jour et des 7 prochains jours (sections omises si aucun calendrier). */
function agendaDuBilan(user, auj, avec) {
  const S = require(`${__hooks}/lib/sources.js`);
  if (!S.sourcesAgenda(user).length) return {};
  const fin = P.versJour(P.numJour(auj) + 7);
  const r = avec(() => S.agenda(user, auj, fin));
  if (!r) return { agenda: null, prochainsJours: null };
  return {
    agenda: r.evenements.filter((e) => e.jour === auj),
    prochainsJours: r.evenements.filter((e) => e.jour > auj),
  };
}

/** Routes GET (lit, calcule si absent) et POST (recalcule) /api/tracol/bilan. */
function routeBilan(e, recalculer) {
  const b = recalculer ? e.requestInfo().body || {} : {};
  const q = e.request.url.query();
  const auj = String((recalculer ? b.aujourdhui : q.get("aujourdhui")) || "");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(auj)) throw new BadRequestError("aujourdhui attendu au format AAAA-MM-JJ.");
  const h = recalculer ? b.heure : q.get("heure");
  const heure = h === undefined || h === null || h === "" ? maintenant().heure : Math.max(0, Math.min(23, parseInt(String(h), 10) || 0));
  let rec = null;
  if (!recalculer) {
    try {
      rec = $app.findFirstRecordByFilter("briefings", "owner = {:owner} && jour = {:jour}", { owner: e.auth.id, jour: auj });
    } catch (_) {}
  }
  if (!rec) rec = bilanDuMatin(e.auth, auj, heure);
  return e.json(200, { ...JSON.parse(toString(rec.get("contenu"))), calcule: rec.getString("updated"), envoye: rec.getString("envoye_le") });
}
module.exports = { avis, semaineRepas, avisSemaine, deplacementDuJour, ecartsRecents, revue, historique, objectifsDe, json, alimentation, bilan, poids, objectif, conseil, maintenant, bilanDuMatin, routeBilan };
