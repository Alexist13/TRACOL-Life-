/// <reference path="../../.pb/pb_data/types.d.ts" />
// Météo « là où tu es » : réglage, et dernière position du téléphone (arrondie à ~5 km, champ caché).
migrate(
  (app) => {
    const users = app.findCollectionByNameOrId("users");
    users.fields.add(new BoolField({ name: "meteo_ici" }));
    users.fields.add(new JSONField({ name: "position", maxSize: 200, hidden: true }));
    app.save(users);
  },
  (app) => {
    const users = app.findCollectionByNameOrId("users");
    users.fields.removeByName("meteo_ici");
    users.fields.removeByName("position");
    app.save(users);
  },
);
