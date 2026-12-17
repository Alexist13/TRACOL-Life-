/// <reference path="../../.pb/pb_data/types.d.ts" />
// Routes de l'appli. Chaque gestionnaire s'exécute dans son propre contexte :
// les modules partagés sont chargés avec require() à l'intérieur du gestionnaire.

// Version de l'appli (affichée dans les Réglages, utile pour vérifier une mise à jour).
routerAdd("GET", "/api/tracol/version", (e) => {
  const { versionInfo } = require(`${__hooks}/lib/version.js`);
  return e.json(200, versionInfo($os.getenv("BUILD_ID")));
});

// Bilan alimentaire d'une journée : totaux, kcal estimées, score et écarts (calculés par lib/nutrition.js).
// GET /api/tracol/nutrition/jour?date=AAAA-MM-JJ
routerAdd(
  "GET",
  "/api/tracol/nutrition/jour",
  (e) => {
    const { bilanJour } = require(`${__hooks}/lib/nutrition.js`);
    const jour = String(e.request.url.query().get("date") || "");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(jour)) throw new BadRequestError("Paramètre date attendu au format AAAA-MM-JJ.");

    const owner = e.auth.id;
    const champs = (r, noms) => Object.fromEntries(noms.map((k) => [k, r.get(k)]));
    const repas = $app
      .findRecordsByFilter("meals", "owner = {:owner} && jour = {:jour}", "created", 0, 0, { owner, jour })
      .map((r) => champs(r, ["lieu", "proteines", "legumes", "feculents", "gras", "plaisir"]));
    const boissons = $app
      .findRecordsByFilter("drinks", "owner = {:owner} && jour = {:jour}", "", 0, 0, { owner, jour })
      .map((r) => champs(r, ["type", "quantite"]));

    let perso = null;
    try {
      perso = JSON.parse(toString(e.auth.get("cibles_portions")) || "null");
    } catch (_) {
      perso = null;
    }
    const R = require(`${__hooks}/lib/nutrition.js`).reglages(perso);
    return e.json(200, { jour, ...bilanJour(repas, boissons, perso), kcalParPortion: R.kcal, coefGrasExterieur: R.coefGrasExterieur });
  },
  $apis.requireAuth("users"),
);

// Poids : série, tendance sur 7 jours et variations (calculées par lib/poids.js).
// GET /api/tracol/poids?jours=90&aujourdhui=AAAA-MM-JJ (le jour local est donné par l'appareil)
routerAdd(
  "GET",
  "/api/tracol/poids",
  (e) => {
    const P = require(`${__hooks}/lib/poids.js`);
    const q = e.request.url.query();
    const auj = String(q.get("aujourdhui") || "");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(auj)) throw new BadRequestError("Paramètre aujourdhui attendu au format AAAA-MM-JJ.");
    const jours = Math.max(7, Math.min(730, parseInt(q.get("jours") || "90", 10) || 90));
    // On remonte 7 jours de plus pour que la tendance du premier jour affiché soit complète.
    const depuis = P.versJour(P.numJour(auj) - jours - 7);
    const mesures = $app
      .findRecordsByFilter("weights", "owner = {:owner} && jour >= {:depuis} && jour <= {:auj}", "jour", 0, 0, {
        owner: e.auth.id,
        depuis,
        auj,
      })
      .map((r) => ({ jour: r.getString("jour"), poids: r.getFloat("poids") }));
    const res = P.resume(mesures, auj);
    const debut = P.versJour(P.numJour(auj) - jours);
    res.serie = res.serie.filter((x) => x.jour >= debut);
    return e.json(200, { aujourdhui: auj, jours, ...res });
  },
  $apis.requireAuth("users"),
);

// ------------------------------------------------------------------ Withings
// Les secrets (client_secret, jetons) restent côté serveur : ces routes ne les renvoient jamais.

// État de la connexion
routerAdd(
  "GET",
  "/api/tracol/withings",
  (e) => {
    const i = require(`${__hooks}/lib/withings_sync.js`).integrationWithings(e.auth.id, false);
    return e.json(200, {
      configure: !!(i && i.getString("client_id") && i.getString("client_secret")),
      connecte: !!(i && i.getString("refresh_token")),
      client_id: i ? i.getString("client_id") : "",
      derniere_synchro: i ? i.getString("derniere_synchro") : "",
      erreur: i ? i.getString("erreur") : "",
    });
  },
  $apis.requireAuth("users"),
);

// Identifiants de l'application Withings (créée par l'utilisateur sur developer.withings.com)
routerAdd(
  "POST",
  "/api/tracol/withings/config",
  (e) => {
    const b = e.requestInfo().body || {};
    const id = String(b.client_id || "").trim();
    const secret = String(b.client_secret || "").trim();
    if (!id || !secret) throw new BadRequestError("Client ID et Client Secret sont nécessaires.");
    const i = require(`${__hooks}/lib/withings_sync.js`).integrationWithings(e.auth.id, true);
    i.set("client_id", id);
    i.set("client_secret", secret);
    $app.save(i);
    return e.json(200, { ok: true });
  },
  $apis.requireAuth("users"),
);

// Début de la connexion : renvoie l'adresse Withings où autoriser l'accès.
routerAdd(
  "POST",
  "/api/tracol/withings/connecter",
  (e) => {
    const W = require(`${__hooks}/lib/withings.js`);
    const origine = String((e.requestInfo().body || {}).origine || "").replace(/\/+$/, "");
    if (!/^https:\/\/[^/]+$/.test(origine)) throw new BadRequestError("L'appli doit être ouverte en HTTPS (adresse Tailscale).");
    const i = require(`${__hooks}/lib/withings_sync.js`).integrationWithings(e.auth.id, false);
    if (!i || !i.getString("client_id")) throw new BadRequestError("Renseigne d'abord le Client ID et le Client Secret.");
    const etat = $security.randomString(32);
    const redirectUri = `${origine}/api/tracol/withings/retour`;
    i.set("etat", etat);
    i.set("redirect_uri", redirectUri);
    $app.save(i);
    return e.json(200, { url: W.urlAutorisation({ clientId: i.getString("client_id"), redirectUri, state: etat }) });
  },
  $apis.requireAuth("users"),
);

// Retour depuis Withings (le navigateur y est redirigé, sans session PocketBase) : le « state »
// identifie la demande en cours.
routerAdd("GET", "/api/tracol/withings/retour", (e) => {
  const S = require(`${__hooks}/lib/withings_sync.js`);
  const q = e.request.url.query();
  const code = q.get("code");
  const etat = q.get("state");
  let i = null;
  try {
    if (!etat) throw new Error("state absent");
    i = $app.findFirstRecordByFilter("integrations", "service = 'withings' && etat = {:etat}", { etat });
  } catch (_) {
    return e.redirect(302, "/plus?withings=" + encodeURIComponent("Demande de connexion inconnue ou expirée : recommence."));
  }
  if (!code) return e.redirect(302, "/plus?withings=" + encodeURIComponent("Accès refusé sur Withings."));
  try {
    S.echangerCode(i, code);
  } catch (err) {
    return e.redirect(302, "/plus?withings=" + encodeURIComponent(String(err.message || err)));
  }
  try {
    S.synchroniser(i);
  } catch (_) {
    // l'erreur est enregistrée et affichée dans les Réglages
  }
  return e.redirect(302, "/plus?withings=ok");
});

// Synchronisation à la demande
routerAdd(
  "POST",
  "/api/tracol/withings/synchroniser",
  (e) => {
    const S = require(`${__hooks}/lib/withings_sync.js`);
    const i = require(`${__hooks}/lib/withings_sync.js`).integrationWithings(e.auth.id, false);
    if (!i || !i.getString("refresh_token")) throw new BadRequestError("Withings n'est pas connecté.");
    try {
      return e.json(200, S.synchroniser(i));
    } catch (err) {
      throw new BadRequestError(String(err.message || err));
    }
  },
  $apis.requireAuth("users"),
);

// Déconnexion (les mesures déjà importées sont gardées)
routerAdd(
  "POST",
  "/api/tracol/withings/deconnecter",
  (e) => {
    const i = require(`${__hooks}/lib/withings_sync.js`).integrationWithings(e.auth.id, false);
    if (i) {
      for (const k of ["access_token", "refresh_token", "etat", "erreur"]) i.set(k, "");
      i.set("expire", 0);
      i.set("derniere_maj", 0);
      $app.save(i);
    }
    return e.json(200, { ok: true });
  },
  $apis.requireAuth("users"),
);

// Synchronisation automatique toutes les heures (à la minute 23, pour étaler les appels).
cronAdd("withings", "23 * * * *", () => {
  const S = require(`${__hooks}/lib/withings_sync.js`);
  const liste = $app.findRecordsByFilter("integrations", "service = 'withings' && refresh_token != ''", "", 0, 0);
  for (const i of liste) {
    try {
      S.synchroniser(i);
    } catch (err) {
      console.log("withings : " + (err.message || err));
    }
  }
});

// Dernières mesures de santé : valeur la plus récente par type, et celle d'il y a environ 30 jours.
// GET /api/tracol/sante/dernieres
routerAdd(
  "GET",
  "/api/tracol/sante/dernieres",
  (e) => {
    const W = require(`${__hooks}/lib/withings.js`);
    const defs = {};
    for (const d of [...Object.values(W.MESURES), ...Object.values(W.ACTIVITE), ...Object.values(W.SOMMEIL)]) defs[d.cle] = d;
    const lignes = $app.findRecordsByFilter("health_measures", "owner = {:owner}", "-jour,-ts", 2000, 0, { owner: e.auth.id });
    const out = {};
    for (const r of lignes) {
      const cle = r.getString("cle");
      const jour = r.getString("jour");
      const v = r.getFloat("valeur");
      if (!out[cle]) out[cle] = { cle, nom: defs[cle] ? defs[cle].nom : cle, unite: defs[cle] ? defs[cle].unite : "", valeur: v, jour, avant: null };
      else if (!out[cle].avant && jour <= decalerJour(out[cle].jour, -28)) out[cle].avant = { valeur: v, jour };
    }
    return e.json(200, out);

    function decalerJour(j, n) {
      const [a, m, d] = j.split("-").map(Number);
      return new Date(Date.UTC(a, m - 1, d + n)).toISOString().slice(0, 10);
    }
  },
  $apis.requireAuth("users"),
);

// Mise à jour de l'appli : l'état est écrit par le conteneur tracol-life-updater (deploy/update.sh)
// dans pb_data ; une demande est un simple fichier que ce conteneur surveille.
// GET /api/tracol/maj → { version, demande, etat: { verifie, resultat } | null }
routerAdd(
  "GET",
  "/api/tracol/maj",
  (e) => {
    const { versionInfo } = require(`${__hooks}/lib/version.js`);
    const dossier = $app.dataDir();
    let etat = null;
    try {
      etat = JSON.parse(toString($os.readFile(`${dossier}/.maj_etat.json`)));
    } catch (_) {}
    let demande = false;
    try {
      $os.stat(`${dossier}/.maj_demandee`);
      demande = true;
    } catch (_) {}
    return e.json(200, { version: versionInfo($os.getenv("BUILD_ID")).version, demande, etat });
  },
  $apis.requireAuth("users"),
);

// POST /api/tracol/maj → demande une vérification immédiate
routerAdd(
  "POST",
  "/api/tracol/maj",
  (e) => {
    $os.writeFile(`${$app.dataDir()}/.maj_demandee`, String(Date.now()), 0o644);
    return e.json(200, { demande: true });
  },
  $apis.requireAuth("users"),
);

// ------------------------------------------------------------------ Objectif de poids et conseil du jour
// Tout est calculé ici, sur le NAS : aucune donnée n'est envoyée à un service extérieur.

// Avis de l'IA sur l'alimentation de la semaine (chiffres calculés par le NAS, commentés par l'IA).
// GET  /api/tracol/avis → dernier avis enregistré (ou null)
// POST /api/tracol/avis { aujourdhui, moteur: pc|claude } → nouvel avis
routerAdd(
  "GET",
  "/api/tracol/avis",
  (e) => {
    let a = null;
    try {
      a = JSON.parse(toString(e.auth.get("avis_ia")) || "null");
    } catch (_) {
      a = null;
    }
    return e.json(200, { avis: a });
  },
  $apis.requireAuth("users"),
);
routerAdd(
  "POST",
  "/api/tracol/avis",
  (e) => {
    const b = e.requestInfo().body || {};
    const auj = String(b.aujourdhui || "");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(auj)) throw new BadRequestError("aujourdhui attendu au format AAAA-MM-JJ.");
    const moteur = b.moteur === "claude" ? "claude" : "pc";
    try {
      return e.json(200, require(`${__hooks}/lib/donnees.js`).avis(e.auth, auj, moteur));
    } catch (err) {
      throw new BadRequestError(`Avis de ${moteur === "claude" ? "Claude" : "ton PC"} impossible : ${err.message || err}.`);
    }
  },
  $apis.requireAuth("users"),
);

// ------------------------------------------------------------ Bilan des repas de la semaine

// GET /api/tracol/repas/semaine?aujourdhui=AAAA-MM-JJ[&lundi=AAAA-MM-JJ] → présentation de la semaine
routerAdd(
  "GET",
  "/api/tracol/repas/semaine",
  (e) => {
    const q = e.request.url.query();
    const auj = String(q.get("aujourdhui") || "");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(auj)) throw new BadRequestError("aujourdhui attendu au format AAAA-MM-JJ.");
    const SR = require(`${__hooks}/lib/semaine_repas.js`);
    const lundi = /^\d{4}-\d{2}-\d{2}$/.test(String(q.get("lundi") || "")) ? SR.lundiDe(String(q.get("lundi"))) : SR.semaineVisee(auj).lundi;
    const user = $app.findRecordById("users", e.auth.id);
    const { _repas, ...s } = require(`${__hooks}/lib/donnees.js`).semaineRepas(user, lundi, auj);
    return e.json(200, { ...s, derniere: SR.semaineVisee(auj).lundi });
  },
  $apis.requireAuth("users"),
);

// POST /api/tracol/repas/semaine/avis { lundi, aujourdhui, moteur: pc|claude } → avis de l'IA sur la semaine
routerAdd(
  "POST",
  "/api/tracol/repas/semaine/avis",
  (e) => {
    const b = e.requestInfo().body || {};
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(b.aujourdhui || "")) || !/^\d{4}-\d{2}-\d{2}$/.test(String(b.lundi || ""))) throw new BadRequestError("Dates attendues au format AAAA-MM-JJ.");
    const moteur = b.moteur === "claude" ? "claude" : "pc";
    const user = $app.findRecordById("users", e.auth.id);
    try {
      return e.json(200, require(`${__hooks}/lib/donnees.js`).avisSemaine(user, require(`${__hooks}/lib/semaine_repas.js`).lundiDe(b.lundi), b.aujourdhui, moteur));
    } catch (err) {
      throw new BadRequestError(`Avis de ${moteur === "claude" ? "Claude" : "ton PC"} impossible : ${err.message || err}.`);
    }
  },
  $apis.requireAuth("users"),
);

// GET /api/tracol/deplacements?aujourdhui=AAAA-MM-JJ[&graine=n] → { aujourdhui: deplacement|maison|null, idees? }
// POST /api/tracol/deplacements { aujourdhui, jours: { "AAAA-MM-JJ": "deplacement" | "maison" | null } }
routerAdd(
  "GET",
  "/api/tracol/deplacements",
  (e) => {
    const q = e.request.url.query();
    const auj = String(q.get("aujourdhui") || "");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(auj)) throw new BadRequestError("aujourdhui attendu au format AAAA-MM-JJ.");
    const D = require(`${__hooks}/lib/donnees.js`);
    const user = $app.findRecordById("users", e.auth.id);
    const carte = D.json(user, "deplacements") || {};
    const graine = Number(q.get("graine")) || undefined;
    const dep = D.deplacementDuJour(user, auj, graine);
    return e.json(200, { aujourdhui: carte[auj] || null, idees: dep ? dep.idees : null, carte });
  },
  $apis.requireAuth("users"),
);
routerAdd(
  "POST",
  "/api/tracol/deplacements",
  (e) => {
    const b = e.requestInfo().body || {};
    const auj = String(b.aujourdhui || "");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(auj)) throw new BadRequestError("aujourdhui attendu au format AAAA-MM-JJ.");
    const SR = require(`${__hooks}/lib/semaine_repas.js`);
    const user = $app.findRecordById("users", e.auth.id);
    const carte = require(`${__hooks}/lib/donnees.js`).json(user, "deplacements") || {};
    for (const [j, v] of Object.entries(b.jours || {})) {
      if (v === null) delete carte[j];
      else carte[j] = v;
    }
    const propre = SR.nettoyerDeplacements(carte, auj);
    user.set("deplacements", propre);
    $app.save(user);
    return e.json(200, { carte: propre });
  },
  $apis.requireAuth("users"),
);

// Le dimanche à 19 h : bilan des repas de la semaine prêt (avec l'avis du PC s'il est allumé).
cronAdd("bilan_repas_semaine", "*/10 * * * *", () => {
  const D = require(`${__hooks}/lib/donnees.js`);
  const SR = require(`${__hooks}/lib/semaine_repas.js`);
  const N = require(`${__hooks}/lib/ntfy.js`);
  const t = D.maintenant();
  if (SR.jourSemaine(t.jour) !== 6 || t.heure < 19) return;
  const lundi = SR.lundiDe(t.jour);
  for (const user of $app.findAllRecords("users")) {
    if (user.getString("bilan_repas_envoye") === lundi) continue;
    if (!$app.findRecordsByFilter("meals", "owner = {:o} && jour >= {:l}", "", 1, 0, { o: user.id, l: lundi }).length) continue;
    user.set("bilan_repas_envoye", lundi);
    $app.save(user);
    let message = "Ce qui va, ce qui coince, et des idées pour la semaine prochaine. Touche pour voir la présentation.";
    try {
      const s = D.semaineRepas(user, lundi, t.jour);
      if (s.chiffres.scoreMoyen != null) message = `Score moyen ${s.chiffres.scoreMoyen}/100, ${s.chiffres.joursSaisis} jours notés. ` + message;
      if (require(`${__hooks}/lib/ollama.js`).disponible()) D.avisSemaine(user, lundi, t.jour, "pc");
    } catch (err) {
      console.log("bilan repas semaine : " + (err.message || err));
    }
    try {
      if (N.configure()) N.envoyer(user, { titre: "🍽️ Ton bilan repas de la semaine", message, tags: "bar_chart", lien: "/alimentation/semaine" });
    } catch (err) {
      console.log("bilan repas semaine : notification impossible : " + (err.message || err));
    }
  }
});

// GET /api/tracol/objectif?aujourdhui=AAAA-MM-JJ → { objectif, ajustement, cibles }
routerAdd(
  "GET",
  "/api/tracol/objectif",
  (e) => {
    const auj = String(e.request.url.query().get("aujourdhui") || "");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(auj)) throw new BadRequestError("Paramètre aujourdhui attendu au format AAAA-MM-JJ.");
    const D = require(`${__hooks}/lib/donnees.js`);
    const o = D.objectif(e.auth, auj);
    return e.json(200, { objectif: o.prog, ajustement: o.ajustement, cibles: o.cibles, energie: o.energie });
  },
  $apis.requireAuth("users"),
);

// POST /api/tracol/objectif { cible, rythme, aujourdhui } : fixe l'objectif à partir du poids actuel.
// POST /api/tracol/objectif { supprimer: true } : retire l'objectif.
routerAdd(
  "POST",
  "/api/tracol/objectif",
  (e) => {
    const D = require(`${__hooks}/lib/donnees.js`);
    const O = require(`${__hooks}/lib/objectif.js`);
    const b = e.requestInfo().body || {};
    const user = $app.findRecordById("users", e.auth.id);
    if (b.supprimer) {
      user.set("objectif_poids", null);
      $app.save(user);
      return e.json(200, { objectif: null });
    }
    const auj = String(b.aujourdhui || "");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(auj)) throw new BadRequestError("aujourdhui attendu au format AAAA-MM-JJ.");
    const p = D.poids(e.auth.id, auj);
    const brut = p.tendance ?? (p.dernier ? p.dernier.poids : null);
    if (brut == null) throw new BadRequestError("Note d'abord ton poids du jour : il sert de point de départ.");
    const depart = Math.round(brut * 10) / 10;
    const ancien = D.json(user, "objectif_poids");
    // Changer seulement la cible ou le rythme garde la date et le poids de départ.
    const garder = ancien && O.normaliser(ancien);
    const objectif = O.normaliser({ cible: Number(b.cible), rythme: b.rythme, depart: garder ? garder.depart : depart, debut: garder ? garder.debut : auj, ajuste: garder ? garder.ajuste : null });
    if (!objectif) throw new BadRequestError("Poids cible invalide.");
    if (objectif.cible >= depart) throw new BadRequestError(`Le poids cible doit être sous ton poids actuel (${String(depart).replace(".", ",")} kg).`);
    user.set("objectif_poids", objectif);
    $app.save(user);
    return e.json(200, { objectif });
  },
  $apis.requireAuth("users"),
);

// POST /api/tracol/objectif/recommencer { aujourdhui } : repart du poids actuel (nouvelle date de départ).
routerAdd(
  "POST",
  "/api/tracol/objectif/recommencer",
  (e) => {
    const D = require(`${__hooks}/lib/donnees.js`);
    const auj = String((e.requestInfo().body || {}).aujourdhui || "");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(auj)) throw new BadRequestError("aujourdhui attendu au format AAAA-MM-JJ.");
    const user = $app.findRecordById("users", e.auth.id);
    const o = D.json(user, "objectif_poids");
    const p = D.poids(e.auth.id, auj);
    const brut = p.tendance ?? (p.dernier ? p.dernier.poids : null);
    const depart = brut == null ? null : Math.round(brut * 10) / 10;
    if (!o || depart == null) throw new BadRequestError("Pas d'objectif ou pas de poids récent.");
    user.set("objectif_poids", { ...o, depart, debut: auj });
    $app.save(user);
    return e.json(200, { ok: true });
  },
  $apis.requireAuth("users"),
);

// POST /api/tracol/objectif/ajuster { aujourdhui } : applique l'ajustement de portions proposé.
routerAdd(
  "POST",
  "/api/tracol/objectif/ajuster",
  (e) => {
    const D = require(`${__hooks}/lib/donnees.js`);
    const auj = String((e.requestInfo().body || {}).aujourdhui || "");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(auj)) throw new BadRequestError("aujourdhui attendu au format AAAA-MM-JJ.");
    const user = $app.findRecordById("users", e.auth.id);
    const o = D.objectif(user, auj);
    if (!o.ajustement) throw new BadRequestError("Aucun ajustement à faire pour l'instant.");
    const perso = o.perso && typeof o.perso === "object" ? o.perso : {};
    user.set("cibles_portions", { ...perso, cibles: { ...(perso.cibles || {}), ...o.ajustement.cibles } });
    user.set("objectif_poids", { ...D.json(user, "objectif_poids"), ajuste: auj });
    $app.save(user);
    return e.json(200, { cibles: o.ajustement.cibles });
  },
  $apis.requireAuth("users"),
);

// GET /api/tracol/conseil?aujourdhui=AAAA-MM-JJ&heure=H → { prochain, points, objectif }
routerAdd(
  "GET",
  "/api/tracol/conseil",
  (e) => {
    const D = require(`${__hooks}/lib/donnees.js`);
    const q = e.request.url.query();
    const auj = String(q.get("aujourdhui") || "");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(auj)) throw new BadRequestError("Paramètre aujourdhui attendu au format AAAA-MM-JJ.");
    const heure = Math.max(0, Math.min(23, parseInt(q.get("heure") || "12", 10) || 0));
    const r = D.conseil(e.auth, auj, heure);
    const c = r.conseil, o = r.objectif;
    return e.json(200, { ...c, objectif: o.prog, ajustement: o.ajustement });
  },
  $apis.requireAuth("users"),
);

// ------------------------------------------------------------------ Notifications (ntfy)
// ntfy tourne à côté de l'appli (deploy/docker-compose.yml) ; l'adresse et le jeton viennent de
// l'environnement du conteneur (fichier .env écrit par install.sh), jamais du code.

// GET /api/tracol/ntfy → { configure, sujet }
routerAdd(
  "GET",
  "/api/tracol/ntfy",
  (e) => {
    const N = require(`${__hooks}/lib/ntfy.js`);
    return e.json(200, { configure: N.configure(), sujet: N.sujet(e.auth) });
  },
  $apis.requireAuth("users"),
);

// POST /api/tracol/ntfy/test → envoie une notification de test
routerAdd(
  "POST",
  "/api/tracol/ntfy/test",
  (e) => {
    const N = require(`${__hooks}/lib/ntfy.js`);
    N.envoyer(e.auth, { titre: "TRACOL Life", message: "Notification de test : tout fonctionne.", tags: "white_check_mark", lien: "/aujourdhui" });
    return e.json(200, { envoye: true, sujet: N.sujet(e.auth) });
  },
  $apis.requireAuth("users"),
);

// ------------------------------------------------------------------ Bilan du matin
// Calculé sur le NAS (lib/bilan.js), enregistré dans « briefings », envoyé par ntfy à l'heure choisie.

// GET /api/tracol/bilan?aujourdhui=AAAA-MM-JJ → bilan du jour (calculé s'il n'existe pas encore)
// POST /api/tracol/bilan { aujourdhui, heure } → le recalcule
routerAdd("GET", "/api/tracol/bilan", (e) => require(`${__hooks}/lib/donnees.js`).routeBilan(e, false), $apis.requireAuth("users"));
routerAdd("POST", "/api/tracol/bilan", (e) => require(`${__hooks}/lib/donnees.js`).routeBilan(e, true), $apis.requireAuth("users"));

// POST /api/tracol/bilan/envoyer → recalcule et envoie le bilan maintenant (pour tester)
routerAdd(
  "POST",
  "/api/tracol/bilan/envoyer",
  (e) => {
    const D = require(`${__hooks}/lib/donnees.js`);
    const N = require(`${__hooks}/lib/ntfy.js`);
    const t = D.maintenant();
    const rec = D.bilanDuMatin(e.auth, t.jour, t.heure);
    const n = JSON.parse(toString(rec.get("contenu"))).notification;
    N.envoyer(e.auth, { titre: n.titre, message: n.texte, tags: "sunrise", lien: "/aujourdhui" });
    return e.json(200, { envoye: true });
  },
  $apis.requireAuth("users"),
);

// Toutes les 5 minutes : envoie le bilan du jour à ceux dont l'heure est atteinte (07:00 par défaut).
// Un seul envoi par jour (envoye_le) ; si le NAS redémarre après l'heure, l'envoi est rattrapé.
// En cas d'échec, on note l'erreur et on réessaie au plus toutes les 30 minutes.
cronAdd("bilan_du_matin", "*/5 * * * *", () => {
  const D = require(`${__hooks}/lib/donnees.js`);
  const B = require(`${__hooks}/lib/bilan.js`);
  const N = require(`${__hooks}/lib/ntfy.js`);
  if (!N.configure()) return;
  const t = D.maintenant();
  for (const user of $app.findAllRecords("users")) {
    if (!B.heureAtteinte(user.getString("bilan_heure"), t.heure, t.minute)) continue;
    let rec = null;
    try {
      rec = $app.findFirstRecordByFilter("briefings", "owner = {:owner} && jour = {:jour}", { owner: user.id, jour: t.jour });
    } catch (_) {}
    if (rec && rec.getString("envoye_le")) continue;
    if (rec && rec.getString("erreur_envoi") && Date.now() - new Date(rec.getString("updated").replace(" ", "T")).getTime() < 30 * 60 * 1000) continue;
    try {
      rec = D.bilanDuMatin(user, t.jour, t.heure);
      const n = JSON.parse(toString(rec.get("contenu"))).notification;
      N.envoyer(user, { titre: n.titre, message: n.texte, tags: "sunrise", lien: "/aujourdhui" });
      rec.set("envoye_le", new Date().toISOString());
      rec.set("erreur_envoi", "");
      $app.save(rec);
    } catch (err) {
      const msg = String(err.message || err).slice(0, 500);
      console.log("bilan du matin : " + msg);
      if (rec) {
        rec.set("erreur_envoi", msg);
        try {
          $app.save(rec);
        } catch (_) {}
      }
    }
  }
});

// ------------------------------------------------------------------ Photo de l'assiette (IA locale)
// L'IA du PC (Ollama) propose des portions ; l'utilisateur valide ; le code calcule kcal et score.

// GET /api/tracol/ia → { pc: { configure, disponible, modele }, claude: { configure, modele }, preference }
routerAdd("GET", "/api/tracol/ia", (e) => e.json(200, require(`${__hooks}/lib/photos.js`).etat(e.auth)), $apis.requireAuth("users"));

// GET /api/tracol/ia/locale → { etat: pret|arrete|injoignable|desactive, lanceur }
// POST /api/tracol/ia/locale/lancer → demande au PC de démarrer Ollama → { ok, message }
routerAdd("GET", "/api/tracol/ia/locale", (e) => e.json(200, require(`${__hooks}/lib/ollama.js`).etat()), $apis.requireAuth("users"));
routerAdd("POST", "/api/tracol/ia/locale/lancer", (e) => e.json(200, require(`${__hooks}/lib/ollama.js`).lancer()), $apis.requireAuth("users"));

// POST /api/tracol/repas/estimer { description, moteur?: auto|pc|claude }
//   → { proposition: { portions, confiance, … } } ou { attente, choix?, message }
routerAdd(
  "POST",
  "/api/tracol/repas/estimer",
  (e) => {
    const b = e.requestInfo().body || {};
    const description = require(`${__hooks}/lib/vision.js`).nettoyerDescription(b.description);
    if (description.length < 3) throw new BadRequestError("Décris le repas en quelques mots.");
    const moteur = ["pc", "claude"].includes(b.moteur) ? b.moteur : "auto";
    return e.json(200, require(`${__hooks}/lib/photos.js`).estimer(e.auth, description, moteur));
  },
  $apis.requireAuth("users"),
);

// POST /api/tracol/photo/analyser { image: JPEG en base64, moteur?: auto|pc|claude }
//   → { proposition } ou { attente, choix?, message }
routerAdd(
  "POST",
  "/api/tracol/photo/analyser",
  (e) => {
    const b = e.requestInfo().body || {};
    const image = String(b.image || "").replace(/^data:[^,]*,/, "");
    if (!image || image.length > 12 * 1024 * 1024) throw new BadRequestError("Photo manquante ou trop lourde.");
    const moteur = ["pc", "claude"].includes(b.moteur) ? b.moteur : "auto";
    return e.json(200, require(`${__hooks}/lib/photos.js`).analyser(e.auth, image, moteur));
  },
  $apis.requireAuth("users"),
);

// POST /api/tracol/repas/{id}/analyser { moteur: claude|pc } → analyse maintenant la photo d'un repas
// enregistré (par exemple en attente du PC) et enregistre la proposition (à valider).
routerAdd(
  "POST",
  "/api/tracol/repas/{id}/analyser",
  (e) => {
    const O = require(`${__hooks}/lib/ollama.js`);
    const rec = $app.findRecordById("meals", e.request.pathValue("id"));
    if (rec.getString("owner") !== e.auth.id) throw new ForbiddenError("Ce repas n'est pas à toi.");
    const V = require(`${__hooks}/lib/vision.js`);
    const P = require(`${__hooks}/lib/photos.js`);
    const moteur = (e.requestInfo().body || {}).moteur === "pc" ? "pc" : "claude";
    const description = V.nettoyerDescription(rec.getString("description"));
    let r;
    if (rec.getString("photo") && !description) r = P.analyser(e.auth, O.photoDuRepas(rec), moteur);
    else if (description) r = P.estimer(e.auth, description, moteur);
    else throw new BadRequestError("Ce repas n'a ni photo ni description.");
    if (r.proposition) {
      if (!description && r.proposition.description) rec.set("description", r.proposition.description);
      rec.set("analyse", r.proposition);
      rec.set("analyse_etat", "proposee");
      $app.save(rec);
    }
    return e.json(200, r);
  },
  $apis.requireAuth("users"),
);

// Toutes les 10 minutes : analyse les photos en attente (PC éteint au moment du repas) dès que le PC
// répond, puis prévient par ntfy. 3 essais au plus par photo ; photos de moins de 3 jours.
cronAdd("photos_repas", "*/10 * * * *", () => {
  const O = require(`${__hooks}/lib/ollama.js`);
  const V = require(`${__hooks}/lib/vision.js`);
  const N = require(`${__hooks}/lib/ntfy.js`);
  if (!O.configure()) return;
  const depuis = new Date(Date.now() - 3 * 86400000).toISOString().replace("T", " ");
  const liste = $app.findRecordsByFilter("meals", "analyse_etat = 'attente' && (photo != '' || description != '') && created >= {:depuis}", "created", 5, 0, { depuis });
  if (!liste.length || !O.disponible()) return;
  const NOMS = { petit_dej: "petit-déj", dejeuner: "déjeuner", diner: "dîner", collation: "collation" };
  for (const rec of liste) {
    let a = {};
    try {
      a = JSON.parse(toString(rec.get("analyse")) || "{}") || {};
    } catch (_) {}
    try {
      // La description (écrite ou corrigée par l'utilisateur) passe avant la photo.
      const description = V.nettoyerDescription(rec.getString("description"));
      const p = description ? { ...O.estimer(description), moteur: "pc", depuis: "description" } : { ...O.analyser(O.photoDuRepas(rec)), moteur: "pc" };
      if (!description && p.description) rec.set("description", p.description);
      rec.set("analyse", { ...p, essais: (a.essais || 0) + 1 });
      rec.set("analyse_etat", "proposee");
      $app.save(rec);
      try {
        const user = $app.findRecordById("users", rec.getString("owner"));
        N.envoyer(user, { titre: `Portions proposées (${NOMS[rec.getString("type")] || "repas"})`, message: V.texteProposition(p), tags: "camera", lien: "/alimentation/repas?id=" + rec.id });
      } catch (err) {
        console.log("photos : notification impossible : " + (err.message || err));
      }
    } catch (err) {
      const essais = (a.essais || 0) + 1;
      console.log("photos : analyse impossible : " + (err.message || err));
      rec.set("analyse", { ...a, essais, erreur: String(err.message || err).slice(0, 300) });
      if (essais >= 3) rec.set("analyse_etat", "echec");
      $app.save(rec);
    }
  }
});

// ------------------------------------------------------------------ Agenda (flux ICS privés)
// Les adresses sont secrètes : gardées dans un champ caché, jamais renvoyées en clair.

// GET /api/tracol/agenda/sources → [{ nom, adresse }] (adresse masquée)
routerAdd(
  "GET",
  "/api/tracol/agenda/sources",
  (e) => {
    const S = require(`${__hooks}/lib/sources.js`);
    const A = require(`${__hooks}/lib/agenda.js`);
    const user = $app.findRecordById("users", e.auth.id);
    return e.json(200, S.sourcesAgenda(user).map((s) => ({ nom: s.nom, adresse: A.masquer(s.url) })));
  },
  $apis.requireAuth("users"),
);

// POST /api/tracol/agenda/sources { nom, url } : ajoute (après vérification) ; { supprimer: index } : retire
routerAdd(
  "POST",
  "/api/tracol/agenda/sources",
  (e) => {
    const S = require(`${__hooks}/lib/sources.js`);
    const A = require(`${__hooks}/lib/agenda.js`);
    const b = e.requestInfo().body || {};
    const user = $app.findRecordById("users", e.auth.id);
    const liste = S.sourcesAgenda(user);
    if (b.supprimer !== undefined) {
      liste.splice(Number(b.supprimer), 1);
    } else {
      const url = A.adresseValide(b.url);
      if (!url) throw new BadRequestError("Adresse invalide : colle l'adresse secrète au format iCal (https://… ou webcal://…).");
      if (liste.length >= 10) throw new BadRequestError("10 calendriers au plus.");
      let n = 0;
      try {
        const auj = new Date().toISOString().slice(0, 10);
        n = A.entre(S.lireIcs(url), auj, new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10)).length;
      } catch (err) {
        throw new BadRequestError("Calendrier illisible : " + (err.message || err) + ".");
      }
      liste.push({ nom: String(b.nom || "Agenda").trim().slice(0, 40) || "Agenda", url });
      user.set("agenda_ics", liste);
      $app.save(user);
      return e.json(200, { ajoute: true, evenements30j: n });
    }
    user.set("agenda_ics", liste);
    $app.save(user);
    return e.json(200, { ok: true });
  },
  $apis.requireAuth("users"),
);

// GET /api/tracol/agenda?de=AAAA-MM-JJ&a=AAAA-MM-JJ → { evenements, erreurs } (au plus 62 jours)
routerAdd(
  "GET",
  "/api/tracol/agenda",
  (e) => {
    const S = require(`${__hooks}/lib/sources.js`);
    const q = e.request.url.query();
    const de = String(q.get("de") || ""), a = String(q.get("a") || "");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(de) || !/^\d{4}-\d{2}-\d{2}$/.test(a) || a < de) throw new BadRequestError("de et a attendus au format AAAA-MM-JJ.");
    if ((Date.parse(a) - Date.parse(de)) / 86400000 > 62) throw new BadRequestError("62 jours au plus.");
    const user = $app.findRecordById("users", e.auth.id);
    let r;
    try {
      r = S.agenda(user, de, a);
    } catch (err) {
      throw new BadRequestError("Agenda indisponible : " + (err.message || err));
    }
    return e.json(200, r || { evenements: [], erreurs: [], aucun: true });
  },
  $apis.requireAuth("users"),
);

// ------------------------------------------------------------------ Tâches
// Cocher une tâche : date « fait le » ; si elle est récurrente, la suivante est créée.
onRecordUpdate((e) => {
  const avant = e.record.original().getString("etat");
  const apres = e.record.getString("etat");
  if (apres === "fait" && avant !== "fait") e.record.set("fait_le", new Date().toISOString());
  if (apres !== "fait") e.record.set("fait_le", "");
  e.next();
  if (apres !== "fait" || avant === "fait" || !e.record.getString("recurrence")) return;
  const T = require(`${__hooks}/lib/taches.js`);
  const D = require(`${__hooks}/lib/donnees.js`);
  const prochaine = T.prochaineEcheance(e.record.getString("recurrence"), e.record.getString("echeance"), D.maintenant().jour);
  if (!prochaine) return;
  const suite = new Record(e.record.collection());
  for (const champ of ["owner", "titre", "note", "projet", "priorite", "recurrence"]) suite.set(champ, e.record.get(champ));
  suite.set("echeance", prochaine);
  suite.set("etat", "a_faire");
  suite.set("source", "appli");
  e.app.save(suite);
}, "tasks");

// GET /api/tracol/objectifs?aujourdhui=AAAA-MM-JJ → objectifs avec avancement calculé et tâches liées
routerAdd(
  "GET",
  "/api/tracol/objectifs",
  (e) => {
    const D = require(`${__hooks}/lib/donnees.js`);
    const auj = String(e.request.url.query().get("aujourdhui") || D.maintenant().jour);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(auj)) throw new BadRequestError("aujourdhui attendu au format AAAA-MM-JJ.");
    return e.json(200, { objectifs: D.objectifsDe(e.auth, auj) });
  },
  $apis.requireAuth("users"),
);

// GET /api/tracol/historique?de=AAAA-MM-JJ&a=AAAA-MM-JJ (92 jours au plus) → jours, résumé, suggestion, réglages
routerAdd(
  "GET",
  "/api/tracol/historique",
  (e) => {
    const P = require(`${__hooks}/lib/poids.js`);
    const q = e.request.url.query();
    const de = String(q.get("de") || ""), a = String(q.get("a") || "");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(de) || !/^\d{4}-\d{2}-\d{2}$/.test(a)) throw new BadRequestError("de et a attendus au format AAAA-MM-JJ.");
    const ecart = P.numJour(a) - P.numJour(de);
    if (ecart < 0 || ecart > 92) throw new BadRequestError("Période de 1 à 93 jours.");
    return e.json(200, require(`${__hooks}/lib/donnees.js`).historique(e.auth, de, a));
  },
  $apis.requireAuth("users"),
);

// POST /api/tracol/reglages/portions { cibles, kcal } ou { defaut: true } : cibles du jour et kcal par portion.
// POST /api/tracol/reglages/portions { cibles } seul : applique une suggestion validée (kcal inchangées).
routerAdd(
  "POST",
  "/api/tracol/reglages/portions",
  (e) => {
    const H = require(`${__hooks}/lib/historique.js`);
    const N = require(`${__hooks}/lib/nutrition.js`);
    const D = require(`${__hooks}/lib/donnees.js`);
    const b = e.requestInfo().body || {};
    const user = $app.findRecordById("users", e.auth.id);
    const perso = D.json(user, "cibles_portions") || {};
    if (b.defaut) {
      user.set("cibles_portions", null);
    } else {
      const actuels = N.reglages(perso);
      const v = H.validerReglages({ cibles: b.cibles, kcal: b.kcal || actuels.kcal });
      if (v.erreur) throw new BadRequestError(v.erreur);
      user.set("cibles_portions", { ...perso, cibles: v.cibles, kcal: v.kcal });
    }
    $app.save(user);
    return e.json(200, N.reglages(D.json(user, "cibles_portions")));
  },
  $apis.requireAuth("users"),
);

// GET /api/tracol/revue?aujourdhui=AAAA-MM-JJ → données de la revue de la semaine (et revue déjà faite)
routerAdd(
  "GET",
  "/api/tracol/revue",
  (e) => {
    const D = require(`${__hooks}/lib/donnees.js`);
    const auj = String(e.request.url.query().get("aujourdhui") || D.maintenant().jour);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(auj)) throw new BadRequestError("aujourdhui attendu au format AAAA-MM-JJ.");
    return e.json(200, D.revue(e.auth, auj));
  },
  $apis.requireAuth("users"),
);

// POST /api/tracol/revue { aujourdhui, priorites: [{ titre, tache?, objectif? }], notes } : enregistre la revue
routerAdd(
  "POST",
  "/api/tracol/revue",
  (e) => {
    const D = require(`${__hooks}/lib/donnees.js`);
    const R = require(`${__hooks}/lib/revue.js`);
    const b = e.requestInfo().body || {};
    const auj = String(b.aujourdhui || "");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(auj)) throw new BadRequestError("aujourdhui attendu au format AAAA-MM-JJ.");
    const v = R.validerPriorites(b.priorites);
    if (v.erreur) throw new BadRequestError(v.erreur);
    const d = D.revue(e.auth, auj);
    let rec;
    try {
      rec = $app.findFirstRecordByFilter("reviews", "owner = {:o} && semaine = {:s}", { o: e.auth.id, s: d.semaine });
    } catch (_) {
      rec = new Record($app.findCollectionByNameOrId("reviews"));
      rec.set("owner", e.auth.id);
      rec.set("semaine", d.semaine);
    }
    rec.set("priorites", v.priorites);
    rec.set("notes", String(b.notes || "").slice(0, 5000));
    rec.set("resume", {
      alimentation: d.alimentation.phrase,
      ecarts: d.alimentation.ecarts.map((x) => x.texte),
      poids: d.poids,
      faites: d.taches.faites.length,
      enRetard: d.taches.enRetard.length,
      objectifs: d.objectifs.map((g) => ({ titre: g.titre, pct: g.pct })),
    });
    $app.save(rec);
    return e.json(200, { semaine: d.semaine, priorites: v.priorites });
  },
  $apis.requireAuth("users"),
);

// Rappel de la revue, le dimanche à l'heure choisie (18:00 par défaut), une seule fois.
cronAdd("revue_rappel", "*/5 * * * *", () => {
  const D = require(`${__hooks}/lib/donnees.js`);
  const R = require(`${__hooks}/lib/revue.js`);
  const N = require(`${__hooks}/lib/ntfy.js`);
  if (!N.configure()) return;
  const t = D.maintenant();
  for (const user of $app.findAllRecords("users")) {
    const reglage = user.getString("revue_heure");
    let faite = false;
    try {
      $app.findFirstRecordByFilter("reviews", "owner = {:o} && semaine = {:s}", { o: user.id, s: R.semaineVisee(t.jour) });
      faite = true;
    } catch (_) {}
    if (!R.rappelDu({ jour: t.jour, heure: t.heure, minute: t.minute, reglage, desactive: reglage === "aucun", revueFaite: faite, dejaRappele: user.getString("revue_rappele") })) continue;
    try {
      N.envoyer(user, { titre: "Revue de la semaine", message: "15 minutes pour faire le point et choisir tes 3 priorités de la semaine.", tags: "dart", lien: "/objectifs/revue" });
      user.set("revue_rappele", t.jour);
      $app.save(user);
    } catch (err) {
      console.log("rappel de revue : " + (err.message || err));
    }
  }
});

// POST /api/tracol/import/clickup { fichier } → aperçu ; { fichier, choix: [id ClickUp] } → importe ces tâches.
routerAdd(
  "POST",
  "/api/tracol/import/clickup",
  (e) => {
    const I = require(`${__hooks}/lib/import_clickup.js`);
    const b = e.requestInfo().body || {};
    const lu = I.lire(b.fichier);
    if (lu.erreur) throw new BadRequestError(lu.erreur);
    const owner = e.auth.id;
    const projets = () => $app.findRecordsByFilter("projects", "owner = {:o}", "", 0, 0, { o: owner });
    const deja = () => $app.findRecordsByFilter("tasks", "owner = {:o} && source = 'clickup'", "", 0, 0, { o: owner }).map((r) => r.getString("source_id"));
    if (!Array.isArray(b.choix)) {
      return e.json(200, I.apercu(lu.taches, projets().map((p) => ({ nom: p.getString("nom") })), deja()));
    }
    const choix = new Set(b.choix.map(String));
    let crees = 0, projetsCrees = 0;
    $app.runInTransaction((tx) => {
      const parNom = {};
      for (const p of tx.findRecordsByFilter("projects", "owner = {:o}", "", 0, 0, { o: owner })) parNom[p.getString("nom").toLowerCase()] = p.id;
      const dejaLa = new Set(tx.findRecordsByFilter("tasks", "owner = {:o} && source = 'clickup'", "", 0, 0, { o: owner }).map((r) => r.getString("source_id")));
      const colP = tx.findCollectionByNameOrId("projects"), colT = tx.findCollectionByNameOrId("tasks");
      const couleurs = ["#3f9e2f", "#2f7dd1", "#d1732f", "#a43fd1", "#d13f6a", "#2fa3a3", "#8a8a2f", "#666666"];
      for (const t of lu.taches) {
        if (!choix.has(t.id) || dejaLa.has(t.id)) continue;
        let projet = "";
        if (t.projet) {
          const k = t.projet.toLowerCase();
          if (!parNom[k]) {
            const p = new Record(colP);
            p.set("owner", owner);
            p.set("nom", t.projet);
            p.set("couleur", couleurs[(Object.keys(parNom).length) % couleurs.length]);
            p.set("source_id", ("clickup:" + k).slice(0, 100));
            tx.save(p);
            parNom[k] = p.id;
            projetsCrees++;
          }
          projet = parNom[k];
        }
        const r = new Record(colT);
        r.set("owner", owner);
        r.set("titre", t.titre);
        r.set("note", t.note);
        r.set("projet", projet);
        r.set("echeance", t.echeance);
        r.set("priorite", t.priorite);
        r.set("etat", "a_faire");
        r.set("source", "clickup");
        r.set("source_id", t.id);
        tx.save(r);
        crees++;
      }
    });
    return e.json(200, { crees, projetsCrees });
  },
  $apis.requireAuth("users"),
);

// POST /api/tracol/position { lat, lon } : position du téléphone pour la météo « là où tu es »
// (arrondie à ~5 km avant d'être gardée). { effacer: true } l'oublie. → { change } : faut-il refaire le bilan ?
routerAdd(
  "POST",
  "/api/tracol/position",
  (e) => {
    const M = require(`${__hooks}/lib/meteo.js`);
    const b = e.requestInfo().body || {};
    const user = $app.findRecordById("users", e.auth.id);
    if (b.effacer) {
      user.set("position", null);
      $app.save(user);
      return e.json(200, { change: true });
    }
    if (!user.getBool("meteo_ici")) throw new BadRequestError("Active d'abord « Météo là où je suis » dans Plus.");
    const p = M.arrondir(b.lat, b.lon);
    if (!p) throw new BadRequestError("Position invalide.");
    let avant = null;
    try {
      avant = JSON.parse(toString(user.get("position")) || "null");
    } catch (_) {}
    const change = !avant || avant.lat !== p.lat || avant.lon !== p.lon;
    user.set("position", { ...p, le: new Date().toISOString() });
    $app.save(user);
    return e.json(200, { change });
  },
  $apis.requireAuth("users"),
);

// ------------------------------------------------------------------ Finances
// Relevés importés depuis le site de la banque (CSV / OFX) : rien ne passe par un tiers.

// GET /api/tracol/finances?aujourdhui=AAAA-MM-JJ&mois=AAAA-MM → comptes, budget, projection…
routerAdd(
  "GET",
  "/api/tracol/finances",
  (e) => {
    const q = e.request.url.query();
    const auj = String(q.get("aujourdhui") || "");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(auj)) throw new BadRequestError("Paramètre aujourdhui attendu au format AAAA-MM-JJ.");
    const mois = /^\d{4}-\d{2}$/.test(String(q.get("mois") || "")) ? String(q.get("mois")) : auj.slice(0, 7);
    const user = $app.findRecordById("users", e.auth.id);
    return e.json(200, require(`${__hooks}/lib/finances_donnees.js`).resume(user, auj, mois));
  },
  $apis.requireAuth("users"),
);

// POST /api/tracol/finances/import { compte, contenu } → aperçu ; { …, confirmer: true } → importe.
routerAdd(
  "POST",
  "/api/tracol/finances/import",
  (e) => {
    const B = require(`${__hooks}/lib/banque_import.js`);
    const C = require(`${__hooks}/lib/categories.js`);
    const FD = require(`${__hooks}/lib/finances_donnees.js`);
    const b = e.requestInfo().body || {};
    const owner = e.auth.id;
    let compte;
    try {
      compte = $app.findRecordById("fin_comptes", String(b.compte || ""));
    } catch (_) {
      throw new BadRequestError("Choisis d'abord le compte.");
    }
    if (compte.getString("owner") !== owner) throw new ForbiddenError("Ce compte n'est pas à toi.");
    const lu = B.lire(String(b.contenu || ""));
    if (lu.erreur) throw new BadRequestError(lu.erreur);
    const deja = $app.findRecordsByFilter("fin_operations", "compte = {:c} && ext_id != ''", "", 0, 0, { c: compte.id }).map((r) => r.getString("ext_id"));
    const ap = B.apercu(lu.operations, deja);
    if (!b.confirmer) return e.json(200, { ...ap, format: lu.format, ignorees: lu.ignorees || 0, solde: lu.solde ?? null });

    const regles = FD.reglesDe(owner);
    const dejaLa = new Set(deja);
    let crees = 0;
    $app.runInTransaction((tx) => {
      const col = tx.findCollectionByNameOrId("fin_operations");
      for (const o of lu.operations) {
        if (dejaLa.has(o.ext_id)) continue;
        dejaLa.add(o.ext_id);
        const r = new Record(col);
        r.set("owner", owner);
        r.set("compte", compte.id);
        r.set("date", o.date);
        r.set("libelle", o.libelle);
        r.set("brut", o.brut);
        r.set("montant", o.montant);
        r.set("categorie", C.categoriser(o, regles));
        r.set("ext_id", o.ext_id);
        r.set("source", "import");
        tx.save(r);
        crees++;
      }
    });
    return e.json(200, { importees: crees, doublons: lu.operations.length - crees });
  },
  $apis.requireAuth("users"),
);

// POST /api/tracol/finances/categoriser { operation, categorie, toujours? }
// « toujours » : crée une règle sur le début du libellé et reclasse les opérations semblables.
routerAdd(
  "POST",
  "/api/tracol/finances/categoriser",
  (e) => {
    const C = require(`${__hooks}/lib/categories.js`);
    const b = e.requestInfo().body || {};
    if (!C.PAR_CLE[b.categorie]) throw new BadRequestError("Catégorie inconnue.");
    const op = $app.findRecordById("fin_operations", String(b.operation || ""));
    if (op.getString("owner") !== e.auth.id) throw new ForbiddenError("Cette opération n'est pas à toi.");
    op.set("categorie", b.categorie);
    $app.save(op);
    let autres = 0;
    if (b.toujours) {
      const motif = C.motifDe(op.getString("libelle"));
      if (motif.length >= 3) {
        const col = $app.findCollectionByNameOrId("fin_regles");
        let r;
        try {
          r = $app.findFirstRecordByFilter("fin_regles", "owner = {:o} && motif = {:m}", { o: e.auth.id, m: motif });
        } catch (_) {
          r = new Record(col);
          r.set("owner", e.auth.id);
          r.set("motif", motif);
        }
        r.set("categorie", b.categorie);
        $app.save(r);
        for (const x of $app.findRecordsByFilter("fin_operations", "owner = {:o} && id != {:id}", "", 0, 0, { o: e.auth.id, id: op.id })) {
          if (x.getString("categorie") === b.categorie) continue;
          if (C.normaliser(x.getString("libelle") + " " + x.getString("brut")).includes(motif)) {
            x.set("categorie", b.categorie);
            $app.save(x);
            autres++;
          }
        }
        return e.json(200, { motif, autres });
      }
    }
    return e.json(200, { autres });
  },
  $apis.requireAuth("users"),
);

// POST /api/tracol/finances/budget { budget: { categorie: montant mensuel } }
routerAdd(
  "POST",
  "/api/tracol/finances/budget",
  (e) => {
    const C = require(`${__hooks}/lib/categories.js`);
    const b = (e.requestInfo().body || {}).budget || {};
    const propre = {};
    for (const [k, v] of Object.entries(b)) {
      const n = Math.round(Number(v));
      if (C.PAR_CLE[k] && C.PAR_CLE[k].groupe !== "revenus" && k !== "transfert" && n > 0 && n < 1000000) propre[k] = n;
    }
    const user = $app.findRecordById("users", e.auth.id);
    user.set("budget", propre);
    $app.save(user);
    return e.json(200, { budget: propre });
  },
  $apis.requireAuth("users"),
);

// POST /api/tracol/finances/simulation { revenus, credits, apport, taux, duree, assurance, neuf, prix }
// → calcul (et réglages gardés pour la prochaine fois). GET → derniers réglages.
routerAdd(
  "GET",
  "/api/tracol/finances/simulation",
  (e) => e.json(200, { reglages: require(`${__hooks}/lib/finances_donnees.js`).json($app.findRecordById("users", e.auth.id), "simulation_pret") }),
  $apis.requireAuth("users"),
);
routerAdd(
  "POST",
  "/api/tracol/finances/simulation",
  (e) => {
    const F = require(`${__hooks}/lib/finances.js`);
    const b = e.requestInfo().body || {};
    const num = (v, min, max) => Math.min(max, Math.max(min, Number(v) || 0));
    const s = {
      revenus: num(b.revenus, 0, 100000), credits: num(b.credits, 0, 50000), apport: num(b.apport, 0, 10000000),
      taux: num(b.taux, 0, 20), duree: num(b.duree, 5, 30) || 25, assurance: num(b.assurance, 0, 2), neuf: !!b.neuf, prix: num(b.prix, 0, 10000000),
    };
    const user = $app.findRecordById("users", e.auth.id);
    user.set("simulation_pret", s);
    $app.save(user);
    return e.json(200, { reglages: s, resultat: F.simulationPret(s) });
  },
  $apis.requireAuth("users"),
);

// Musique : bilan des séances de batterie (calculé par lib/musique.js).
// GET /api/tracol/musique/bilan?aujourdhui=AAAA-MM-JJ
routerAdd(
  "GET",
  "/api/tracol/musique/bilan",
  (e) => {
    const { bilan } = require(`${__hooks}/lib/musique.js`);
    const auj = String(e.request.url.query().get("aujourdhui") || "");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(auj)) throw new BadRequestError("Paramètre aujourdhui attendu au format AAAA-MM-JJ.");
    const seances = $app
      .findRecordsByFilter("mus_seances", "owner = {:owner}", "jour", 0, 0, { owner: e.auth.id })
      .map((r) => ({ jour: r.get("jour"), morceau: r.get("morceau"), duree: r.get("duree"), vitesse_max: r.get("vitesse_max") }));
    return e.json(200, bilan(seances, auj));
  },
  $apis.requireAuth("users"),
);

// Musique : audio d'une vidéo YouTube (yt-dlp sur le NAS), pour le travailler dans le lecteur.
// GET  /api/tracol/musique/youtube?q=texte  → vidéos trouvées
// POST /api/tracol/musique/youtube { url }   → morceau créé { id, titre, artiste }
routerAdd(
  "GET",
  "/api/tracol/musique/youtube",
  (e) => {
    const q = String(e.request.url.query().get("q") || "").trim();
    if (q.length < 2) throw new BadRequestError("Tape au moins deux caractères.");
    return e.json(200, require(`${__hooks}/lib/youtube_exec.js`).chercher(q));
  },
  $apis.requireAuth("users"),
);
routerAdd(
  "POST",
  "/api/tracol/musique/youtube",
  (e) => {
    const corps = e.requestInfo().body || {};
    return e.json(200, require(`${__hooks}/lib/youtube_exec.js`).importer(e.auth.id, String(corps.url || "")));
  },
  $apis.requireAuth("users"),
);
cronAdd("ytdlp_maj", "17 4 * * *", () => require(`${__hooks}/lib/youtube_exec.js`).mettreAJour());

// Musique : partition récupérée depuis un lien direct vers un fichier (.gp, .gp5, MusicXML…).
// POST /api/tracol/musique/partition { id, url }
routerAdd(
  "POST",
  "/api/tracol/musique/partition",
  (e) => {
    const corps = e.requestInfo().body || {};
    const rec = $app.findRecordById("mus_morceaux", String(corps.id || ""));
    if (rec.get("owner") !== e.auth.id) throw new NotFoundError();
    const { lienPartition } = require(`${__hooks}/lib/partition_lien.js`);
    const verif = lienPartition(String(corps.url || ""));
    if (!verif.ok) throw new BadRequestError(verif.erreur);
    let f;
    try {
      f = $filesystem.fileFromURL(verif.url, 30);
    } catch (err) {
      throw new BadRequestError("Téléchargement impossible : le site refuse peut-être l'accès direct au fichier.");
    }
    if (f.size > 10 * 1024 * 1024) throw new BadRequestError("Fichier trop gros (plus de 10 Mo).");
    f.name = verif.nom;
    rec.set("partition", f);
    $app.save(rec);
    return e.json(200, { partition: rec.get("partition") });
  },
  $apis.requireAuth("users"),
);
