/// <reference path="../../.pb/pb_data/types.d.ts" />
// Objectifs court / moyen / long terme, découpables (objectif parent) ; tâches liées = prochaines actions.
migrate(
  (app) => {
    const users = app.findCollectionByNameOrId("users");
    const JOUR = "^(\\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\\d|3[01]))?$";
    const goals = new Collection({
      type: "base",
      name: "goals",
      listRule: "owner = @request.auth.id",
      viewRule: "owner = @request.auth.id",
      createRule: "@request.auth.id != '' && @request.body.owner = @request.auth.id",
      updateRule: "owner = @request.auth.id && (@request.body.owner:isset = false || @request.body.owner = @request.auth.id)",
      deleteRule: "owner = @request.auth.id",
    });
    for (const f of [
      new RelationField({ name: "owner", collectionId: users.id, maxSelect: 1, required: true, cascadeDelete: true }),
      new TextField({ name: "titre", required: true, max: 200 }),
      new TextField({ name: "note", max: 5000 }),
      new SelectField({ name: "horizon", required: true, maxSelect: 1, values: ["court", "moyen", "long"] }),
      // chiffre : départ → cible, valeur actuelle saisie ; etapes : tâches liées ; poids : objectif de poids du profil
      new SelectField({ name: "type", required: true, maxSelect: 1, values: ["chiffre", "etapes", "poids"] }),
      new NumberField({ name: "depart" }),
      new NumberField({ name: "cible" }),
      new NumberField({ name: "actuel" }),
      new TextField({ name: "unite", max: 20 }),
      new TextField({ name: "echeance", pattern: JOUR }),
      new SelectField({ name: "etat", required: true, maxSelect: 1, values: ["en_cours", "atteint", "abandonne"] }),
      new AutodateField({ name: "created", onCreate: true }),
      new AutodateField({ name: "updated", onCreate: true, onUpdate: true }),
    ]) goals.fields.add(f);
    goals.indexes = ["CREATE INDEX idx_goals_owner ON goals (owner, etat)"];
    app.save(goals);
    goals.fields.add(new RelationField({ name: "parent", collectionId: goals.id, maxSelect: 1 }));
    app.save(goals);

    const tasks = app.findCollectionByNameOrId("tasks");
    tasks.fields.add(new RelationField({ name: "objectif", collectionId: goals.id, maxSelect: 1 }));
    app.save(tasks);
  },
  (app) => {
    const tasks = app.findCollectionByNameOrId("tasks");
    tasks.fields.removeByName("objectif");
    app.save(tasks);
    app.delete(app.findCollectionByNameOrId("goals"));
  },
);
