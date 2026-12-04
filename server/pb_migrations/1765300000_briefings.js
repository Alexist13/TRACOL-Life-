/// <reference path="../../.pb/pb_data/types.d.ts" />
// Bilans du matin : un par utilisateur et par jour (calculé par le serveur, lu par l'appli).
migrate(
  (app) => {
    const users = app.findCollectionByNameOrId("users");
    const c = new Collection({ type: "base", name: "briefings" });
    c.fields.add(new RelationField({ name: "owner", collectionId: users.id, maxSelect: 1, required: true, cascadeDelete: true }));
    c.fields.add(new TextField({ name: "jour", required: true, pattern: "^\\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\\d|3[01])$" }));
    c.fields.add(new JSONField({ name: "contenu", maxSize: 50000 }));
    c.fields.add(new DateField({ name: "envoye_le" })); // vide = pas encore envoyé par ntfy
    c.fields.add(new TextField({ name: "erreur_envoi", max: 500 }));
    c.fields.add(new AutodateField({ name: "created", onCreate: true }));
    c.fields.add(new AutodateField({ name: "updated", onCreate: true, onUpdate: true }));
    c.indexes = ["CREATE UNIQUE INDEX idx_briefings_owner_jour ON briefings (owner, jour)"];
    // Lecture seule pour l'utilisateur : seul le serveur écrit.
    c.listRule = "owner = @request.auth.id";
    c.viewRule = "owner = @request.auth.id";
    c.createRule = null;
    c.updateRule = null;
    c.deleteRule = null;
    app.save(c);
  },
  (app) => {
    app.delete(app.findCollectionByNameOrId("briefings"));
  },
);
