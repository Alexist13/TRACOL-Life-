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
    return e.json(200, { jour, ...bilanJour(repas, boissons, perso) });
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
