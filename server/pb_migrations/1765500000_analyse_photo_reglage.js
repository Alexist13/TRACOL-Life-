/// <reference path="../../.pb/pb_data/types.d.ts" />
// Analyse des photos de repas : demander (défaut), toujours attendre le PC, ou toujours Claude.
migrate(
  (app) => {
    const users = app.findCollectionByNameOrId("users");
    users.fields.add(new SelectField({ name: "analyse_photo", maxSelect: 1, values: ["demander", "pc", "claude"] }));
    app.save(users);
  },
  (app) => {
    const users = app.findCollectionByNameOrId("users");
    users.fields.removeByName("analyse_photo");
    app.save(users);
  },
);
