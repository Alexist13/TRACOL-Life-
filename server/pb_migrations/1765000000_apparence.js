/// <reference path="../../.pb/pb_data/types.d.ts" />
// Apparence de l'appli (thème, couleur, fond), enregistrée dans le profil pour être la même
// sur tous les appareils.
migrate(
  (app) => {
    const users = app.findCollectionByNameOrId("users");
    users.fields.add(new JSONField({ name: "apparence", maxSize: 500 }));
    app.save(users);
  },
  (app) => {
    const users = app.findCollectionByNameOrId("users");
    users.fields.removeByName("apparence");
    app.save(users);
  },
);
