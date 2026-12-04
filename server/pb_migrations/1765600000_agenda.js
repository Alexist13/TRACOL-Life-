/// <reference path="../../.pb/pb_data/types.d.ts" />
// Agenda : adresses ICS privées de l'utilisateur. Champ caché : jamais renvoyé par l'API de PocketBase
// (les routes /api/tracol/agenda/* n'en montrent qu'une version masquée).
migrate(
  (app) => {
    const users = app.findCollectionByNameOrId("users");
    users.fields.add(new JSONField({ name: "agenda_ics", maxSize: 5000, hidden: true })); // [{ nom, url }]
    app.save(users);
  },
  (app) => {
    const users = app.findCollectionByNameOrId("users");
    users.fields.removeByName("agenda_ics");
    app.save(users);
  },
);
