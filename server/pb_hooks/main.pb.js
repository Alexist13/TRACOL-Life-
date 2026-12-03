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
