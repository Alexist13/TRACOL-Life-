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
