/// <reference path="../../.pb/pb_data/types.d.ts" />
// Revue de la semaine : priorités de la semaine visée et photo des chiffres au moment de la revue.
migrate(
  (app) => {
    const users = app.findCollectionByNameOrId("users");
    const reviews = new Collection({
      type: "base",
      name: "reviews",
      listRule: "owner = @request.auth.id",
      viewRule: "owner = @request.auth.id",
      // Écriture par la route /api/tracol/revue seulement (validation et photo des chiffres côté serveur).
      createRule: null,
      updateRule: null,
      deleteRule: "owner = @request.auth.id",
    });
    for (const f of [
      new RelationField({ name: "owner", collectionId: users.id, maxSelect: 1, required: true, cascadeDelete: true }),
      new TextField({ name: "semaine", required: true, pattern: "^\\d{4}-\\d{2}-\\d{2}$" }), // lundi de la semaine visée
      new JSONField({ name: "priorites", maxSize: 5000 }),
      new TextField({ name: "notes", max: 5000 }),
      new JSONField({ name: "resume", maxSize: 20000 }),
      new AutodateField({ name: "created", onCreate: true }),
      new AutodateField({ name: "updated", onCreate: true, onUpdate: true }),
    ]) reviews.fields.add(f);
    reviews.indexes = ["CREATE UNIQUE INDEX idx_reviews_owner_semaine ON reviews (owner, semaine)"];
    app.save(reviews);

    // Rappel du dimanche : heure « HH:MM » (vide = 18:00) ou « aucun ».
    users.fields.add(new TextField({ name: "revue_heure", pattern: "^(([01]\\d|2[0-3]):[0-5]\\d|aucun)?$" }));
    users.fields.add(new TextField({ name: "revue_rappele", hidden: true, max: 10 })); // jour du dernier rappel envoyé
    app.save(users);
  },
  (app) => {
    app.delete(app.findCollectionByNameOrId("reviews"));
    const users = app.findCollectionByNameOrId("users");
    users.fields.removeByName("revue_heure");
    users.fields.removeByName("revue_rappele");
    app.save(users);
  },
);
