/// <reference path="../../.pb/pb_data/types.d.ts" />
// Tâches et projets (remplace ClickUp). Chaque enregistrement appartient à un utilisateur.
migrate(
  (app) => {
    const users = app.findCollectionByNameOrId("users");
    const JOUR = "^(\\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\\d|3[01]))?$"; // vide = sans échéance
    const owner = () => new RelationField({ name: "owner", collectionId: users.id, maxSelect: 1, required: true, cascadeDelete: true });
    const dates = () => [new AutodateField({ name: "created", onCreate: true }), new AutodateField({ name: "updated", onCreate: true, onUpdate: true })];
    const regles = {
      listRule: "owner = @request.auth.id",
      viewRule: "owner = @request.auth.id",
      createRule: "@request.auth.id != '' && @request.body.owner = @request.auth.id",
      updateRule: "owner = @request.auth.id && (@request.body.owner:isset = false || @request.body.owner = @request.auth.id)",
      deleteRule: "owner = @request.auth.id",
    };

    const projects = new Collection({ type: "base", name: "projects" });
    for (const f of [
      owner(),
      new TextField({ name: "nom", required: true, max: 80 }),
      new TextField({ name: "couleur", max: 7, pattern: "^(#[0-9a-fA-F]{6})?$" }),
      new BoolField({ name: "archive" }),
      new NumberField({ name: "ordre", onlyInt: true }),
      new TextField({ name: "source_id", max: 100 }), // identifiant d'origine (import ClickUp)
      ...dates(),
    ]) projects.fields.add(f);
    projects.indexes = ["CREATE INDEX idx_projects_owner ON projects (owner)"];
    Object.assign(projects, regles);
    app.save(projects);

    const tasks = new Collection({ type: "base", name: "tasks" });
    for (const f of [
      owner(),
      new TextField({ name: "titre", required: true, max: 200 }),
      new TextField({ name: "note", max: 5000 }),
      new RelationField({ name: "projet", collectionId: projects.id, maxSelect: 1 }),
      new TextField({ name: "echeance", pattern: JOUR }),
      new SelectField({ name: "priorite", maxSelect: 1, values: ["haute", "normale", "basse"] }),
      new SelectField({ name: "etat", required: true, maxSelect: 1, values: ["a_faire", "fait"] }),
      new DateField({ name: "fait_le" }),
      new SelectField({ name: "recurrence", maxSelect: 1, values: ["quotidien", "hebdo", "mensuel", "annuel"] }),
      new SelectField({ name: "source", maxSelect: 1, values: ["appli", "clickup"] }),
      new TextField({ name: "source_id", max: 100 }),
      ...dates(),
    ]) tasks.fields.add(f);
    tasks.indexes = ["CREATE INDEX idx_tasks_owner_etat ON tasks (owner, etat, echeance)"];
    Object.assign(tasks, regles);
    app.save(tasks);
  },
  (app) => {
    app.delete(app.findCollectionByNameOrId("tasks"));
    app.delete(app.findCollectionByNameOrId("projects"));
  },
);
