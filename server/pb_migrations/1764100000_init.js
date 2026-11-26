/// <reference path="../pb_data/types.d.ts" />

// Schéma initial. Un serveur = un foyer (Alexis + sa femme).
// Les entrées et les journées validées ne s'écrivent QUE par la route
// /api/tracol/checkin : c'est le serveur qui calcule les XP, pas le navigateur.

migrate(
  (app) => {
    const OWNER_ONLY = "owner = @request.auth.id";

    // --- Utilisateurs : pas d'inscription publique, comptes créés dans l'admin.
    const users = app.findCollectionByNameOrId("users");
    users.fields.add(new TextField({ name: "ntfy_topic", max: 200 }));
    users.fields.add(new NumberField({ name: "reminder_hour", min: 0, max: 23, onlyInt: true }));
    users.createRule = null;
    app.save(users);

    // --- Habitudes : ce qu'on coche chaque jour.
    const habits = new Collection({
      type: "base",
      name: "habits",
      listRule: OWNER_ONLY,
      viewRule: OWNER_ONLY,
      createRule: "@request.auth.id != '' && @request.body.owner = @request.auth.id",
      updateRule: OWNER_ONLY + " && @request.body.owner:changed = false",
      deleteRule: OWNER_ONLY,
      fields: [
        { type: "relation", name: "owner", collectionId: users.id, required: true, maxSelect: 1, cascadeDelete: true },
        { type: "text", name: "title", required: true, max: 80 },
        { type: "select", name: "domain", required: true, maxSelect: 1, values: ["sante", "sport", "finance", "projets", "perso"] },
        { type: "select", name: "kind", required: true, maxSelect: 1, values: ["check", "number"] },
        { type: "text", name: "unit", max: 12 },
        { type: "number", name: "xp", min: 0, max: 100, onlyInt: true },
        { type: "bool", name: "active" },
        { type: "number", name: "sort", onlyInt: true },
        { type: "autodate", name: "created", onCreate: true },
        { type: "autodate", name: "updated", onCreate: true, onUpdate: true },
      ],
    });
    app.save(habits);

    // --- Entrées : la réponse à une habitude pour un jour donné.
    const entries = new Collection({
      type: "base",
      name: "entries",
      listRule: OWNER_ONLY,
      viewRule: OWNER_ONLY,
      createRule: null,
      updateRule: null,
      deleteRule: null,
      fields: [
        { type: "relation", name: "owner", collectionId: users.id, required: true, maxSelect: 1, cascadeDelete: true },
        { type: "relation", name: "habit", collectionId: habits.id, required: true, maxSelect: 1, cascadeDelete: true },
        { type: "text", name: "day", required: true, pattern: "^\\d{4}-\\d{2}-\\d{2}$" },
        { type: "bool", name: "done" },
        { type: "number", name: "value" },
        { type: "number", name: "xp", onlyInt: true },
        { type: "text", name: "domain", max: 20 },
        { type: "text", name: "source", max: 20 }, // "checkin", plus tard "withings", "banque"…
        { type: "autodate", name: "created", onCreate: true },
        { type: "autodate", name: "updated", onCreate: true, onUpdate: true },
      ],
      indexes: [
        "CREATE UNIQUE INDEX idx_entries_habit_day ON entries (habit, day)",
        "CREATE INDEX idx_entries_owner_day ON entries (owner, day)",
      ],
    });
    app.save(entries);

    // --- Journées validées : c'est ce qui fait la série (streak).
    const checkins = new Collection({
      type: "base",
      name: "checkins",
      listRule: OWNER_ONLY,
      viewRule: OWNER_ONLY,
      createRule: null,
      updateRule: null,
      deleteRule: null,
      fields: [
        { type: "relation", name: "owner", collectionId: users.id, required: true, maxSelect: 1, cascadeDelete: true },
        { type: "text", name: "day", required: true, pattern: "^\\d{4}-\\d{2}-\\d{2}$" },
        { type: "number", name: "xp", onlyInt: true },
        { type: "autodate", name: "created", onCreate: true },
        { type: "autodate", name: "updated", onCreate: true, onUpdate: true },
      ],
      indexes: ["CREATE UNIQUE INDEX idx_checkins_owner_day ON checkins (owner, day)"],
    });
    app.save(checkins);

    // --- Objectifs : personnels ou communs au foyer.
    const goals = new Collection({
      type: "base",
      name: "goals",
      listRule: "@request.auth.id != '' && (owner = @request.auth.id || scope = 'commun')",
      viewRule: "@request.auth.id != '' && (owner = @request.auth.id || scope = 'commun')",
      createRule: "@request.auth.id != '' && @request.body.owner = @request.auth.id",
      updateRule:
        "@request.auth.id != '' && (owner = @request.auth.id || scope = 'commun') && @request.body.owner:changed = false",
      deleteRule: OWNER_ONLY,
      fields: [
        { type: "relation", name: "owner", collectionId: users.id, required: true, maxSelect: 1, cascadeDelete: true },
        { type: "select", name: "scope", required: true, maxSelect: 1, values: ["perso", "commun"] },
        { type: "text", name: "title", required: true, max: 120 },
        { type: "select", name: "domain", required: true, maxSelect: 1, values: ["sante", "sport", "finance", "projets", "perso"] },
        { type: "text", name: "unit", max: 12 },
        { type: "number", name: "start_value" },
        { type: "number", name: "target_value" },
        { type: "number", name: "current_value" },
        // Si renseigné, la valeur actuelle = dernière valeur saisie pour cette habitude (ex. « Pesée »).
        { type: "relation", name: "habit", collectionId: habits.id, maxSelect: 1, cascadeDelete: false },
        { type: "date", name: "deadline" },
        { type: "bool", name: "archived" },
        { type: "autodate", name: "created", onCreate: true },
        { type: "autodate", name: "updated", onCreate: true, onUpdate: true },
      ],
    });
    app.save(goals);
  },
  (app) => {
    for (const name of ["goals", "checkins", "entries", "habits"]) {
      try {
        app.delete(app.findCollectionByNameOrId(name));
      } catch (_) {}
    }
    const users = app.findCollectionByNameOrId("users");
    users.fields.removeByName("ntfy_topic");
    users.fields.removeByName("reminder_hour");
    users.createRule = "";
    app.save(users);
  }
);
