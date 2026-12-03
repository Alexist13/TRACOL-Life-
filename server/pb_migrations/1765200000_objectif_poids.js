/// <reference path="../../.pb/pb_data/types.d.ts" />
// Objectif de perte de poids : { cible, rythme: lent|normal|rapide, depart, debut }.
migrate(
  (app) => {
    const users = app.findCollectionByNameOrId("users");
    users.fields.add(new JSONField({ name: "objectif_poids", maxSize: 500 }));
    app.save(users);
  },
  (app) => {
    const users = app.findCollectionByNameOrId("users");
    users.fields.removeByName("objectif_poids");
    app.save(users);
  },
);
