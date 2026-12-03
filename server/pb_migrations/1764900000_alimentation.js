/// <reference path="../../.pb/pb_data/types.d.ts" />
// Alimentation : repas en portions, plats enregistrés, boissons, poids.
// Chaque enregistrement appartient à un utilisateur (`owner`) et lui seul y a accès.
migrate(
  (app) => {
    const users = app.findCollectionByNameOrId("users");

    const JOUR = "^\\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\\d|3[01])$"; // AAAA-MM-JJ (jour local)
    const owner = () => new RelationField({ name: "owner", collectionId: users.id, maxSelect: 1, required: true, cascadeDelete: true });
    const dates = () => [
      new AutodateField({ name: "created", onCreate: true }),
      new AutodateField({ name: "updated", onCreate: true, onUpdate: true }),
    ];
    const portions = () =>
      ["proteines", "legumes", "feculents", "gras", "plaisir"].map((name) => new NumberField({ name, min: 0, max: 30 }));
    const regles = {
      listRule: "owner = @request.auth.id",
      viewRule: "owner = @request.auth.id",
      createRule: "@request.auth.id != '' && @request.body.owner = @request.auth.id",
      updateRule: "owner = @request.auth.id && (@request.body.owner:isset = false || @request.body.owner = @request.auth.id)",
      deleteRule: "owner = @request.auth.id",
    };

    // Les champs sont ajoutés avant les règles (qui y font référence).
    const creer = (name, fields, indexes) => {
      const c = new Collection({ type: "base", name });
      for (const f of fields) c.fields.add(f);
      c.indexes = indexes;
      Object.assign(c, regles);
      app.save(c);
      return c;
    };

    const dishes = creer("dishes", [
      owner(),
      new TextField({ name: "nom", required: true, max: 80 }),
      ...portions(),
      new BoolField({ name: "favori" }),
      new NumberField({ name: "utilisations", min: 0, onlyInt: true }),
      new DateField({ name: "derniere_utilisation" }),
      ...dates(),
    ], ["CREATE INDEX idx_dishes_owner ON dishes (owner)"]);

    const meals = creer("meals", [
      owner(),
      new TextField({ name: "jour", required: true, pattern: JOUR }),
      new SelectField({ name: "type", required: true, maxSelect: 1, values: ["petit_dej", "dejeuner", "diner", "collation"] }),
      new SelectField({ name: "lieu", required: true, maxSelect: 1, values: ["maison", "restaurant", "cantine"] }),
      ...portions(),
      new NumberField({ name: "faim", min: 0, max: 5, onlyInt: true }), // 0 = non renseigné
      new NumberField({ name: "energie", min: 0, max: 5, onlyInt: true }),
      new RelationField({ name: "plats", collectionId: dishes.id, maxSelect: 20 }),
      new FileField({ name: "photo", maxSelect: 1, maxSize: 10 * 1024 * 1024, mimeTypes: ["image/jpeg", "image/png", "image/heic", "image/webp"] }),
      new SelectField({ name: "source", maxSelect: 1, values: ["manuel", "plat", "photo"] }),
      new TextField({ name: "note", max: 500 }),
      ...dates(),
    ], ["CREATE INDEX idx_meals_owner_jour ON meals (owner, jour)"]);

    const drinks = creer("drinks", [
      owner(),
      new TextField({ name: "jour", required: true, pattern: JOUR }),
      new SelectField({ name: "type", required: true, maxSelect: 1, values: ["alcool", "cafe"] }),
      new NumberField({ name: "quantite", min: 0, max: 50 }),
      ...dates(),
    ], ["CREATE UNIQUE INDEX idx_drinks_owner_jour_type ON drinks (owner, jour, type)"]);

    const weights = creer("weights", [
      owner(),
      new TextField({ name: "jour", required: true, pattern: JOUR }),
      new NumberField({ name: "poids", required: true, min: 20, max: 300 }),
      new SelectField({ name: "source", maxSelect: 1, values: ["manuel", "withings"] }),
      ...dates(),
    ], ["CREATE INDEX idx_weights_owner_jour ON weights (owner, jour)"]);
  },
  (app) => {
    for (const name of ["weights", "drinks", "meals", "dishes"]) {
      app.delete(app.findCollectionByNameOrId(name));
    }
  },
);
