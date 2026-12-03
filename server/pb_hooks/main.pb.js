/// <reference path="../../.pb/pb_data/types.d.ts" />
// Routes de l'appli. Chaque gestionnaire s'exécute dans son propre contexte :
// les modules partagés sont chargés avec require() à l'intérieur du gestionnaire.

// Version de l'appli (affichée dans les Réglages, utile pour vérifier une mise à jour).
routerAdd("GET", "/api/tracol/version", (e) => {
  const { versionInfo } = require(`${__hooks}/lib/version.js`);
  return e.json(200, versionInfo($os.getenv("BUILD_ID")));
});
