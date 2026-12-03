/// <reference path="../../.pb/pb_data/types.d.ts" />
// Schéma de départ : profil utilisateur.
// Convention pour toutes les collections métier à venir : un champ `owner` (relation vers users)
// et les règles `owner = @request.auth.id`, pour ouvrir l'appli au foyer sans rien réécrire.
migrate(
  (app) => {
    const settings = app.settings();
    settings.meta.appName = "TRACOL Life";
    app.save(settings);

    const users = app.findCollectionByNameOrId("users");
    users.fields.add(new TextField({ name: "prenom", max: 60 }));
    users.fields.add(new TextField({ name: "fuseau", max: 60 })); // vide = Europe/Paris
    users.fields.add(new TextField({ name: "ntfy_sujet", max: 120 }));
    users.fields.add(new TextField({ name: "bilan_heure", pattern: "^([01]\\d|2[0-3]):[0-5]\\d$" })); // vide = 07:00
    users.fields.add(new JSONField({ name: "cibles_portions", maxSize: 2000 })); // vide = valeurs par défaut

    // Chacun ne voit et ne modifie que son propre profil ; pas d'inscription publique
    // (les comptes se créent dans l'admin PocketBase).
    users.listRule = "id = @request.auth.id";
    users.viewRule = "id = @request.auth.id";
    users.createRule = null;
    users.updateRule = "id = @request.auth.id";
    users.deleteRule = null;
    app.save(users);
  },
  (app) => {
    const users = app.findCollectionByNameOrId("users");
    for (const name of ["prenom", "fuseau", "ntfy_sujet", "bilan_heure", "cibles_portions"]) {
      users.fields.removeByName(name);
    }
    app.save(users);
  },
);
