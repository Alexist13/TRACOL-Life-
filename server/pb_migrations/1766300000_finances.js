/// <reference path="../../.pb/pb_data/types.d.ts" />
// Finances : comptes, opérations (importées des relevés), échéances (pour la projection) et règles
// de classement. Chaque enregistrement appartient à un utilisateur ; tout reste sur le NAS.
migrate(
  (app) => {
    const users = app.findCollectionByNameOrId("users");
    const JOUR = "^\\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\\d|3[01])$";
    const JOUR_VIDE = "^(\\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\\d|3[01]))?$";
    const owner = () => new RelationField({ name: "owner", collectionId: users.id, maxSelect: 1, required: true, cascadeDelete: true });
    const dates = () => [new AutodateField({ name: "created", onCreate: true }), new AutodateField({ name: "updated", onCreate: true, onUpdate: true })];
    const regles = {
      listRule: "owner = @request.auth.id",
      viewRule: "owner = @request.auth.id",
      createRule: "@request.auth.id != '' && @request.body.owner = @request.auth.id",
      updateRule: "owner = @request.auth.id && (@request.body.owner:isset = false || @request.body.owner = @request.auth.id)",
      deleteRule: "owner = @request.auth.id",
    };
    const CATS = ["salaire", "aides", "autres_revenus", "logement", "energie", "courses", "transport", "sante", "assurances", "telecom", "impots", "enfants", "credit", "restaurants", "shopping", "maison", "abonnements", "loisirs", "voyages", "cadeaux", "especes", "frais_bancaires", "epargne", "transfert", "divers"];

    const comptes = new Collection({ type: "base", name: "fin_comptes" });
    for (const f of [
      owner(),
      new TextField({ name: "nom", required: true, max: 80 }),
      new SelectField({ name: "type", required: true, maxSelect: 1, values: ["courant", "epargne", "placement", "credit", "especes"] }),
      new TextField({ name: "banque", max: 80 }),
      // Solde de référence, au soir de date_solde ; les opérations postérieures s'y ajoutent.
      new NumberField({ name: "solde_initial" }),
      new TextField({ name: "date_solde", pattern: JOUR_VIDE }),
      new BoolField({ name: "commun" }), // compte du foyer (partageable plus tard)
      new BoolField({ name: "archive" }),
      new TextField({ name: "couleur", max: 7, pattern: "^(#[0-9a-fA-F]{6})?$" }),
      ...dates(),
    ]) comptes.fields.add(f);
    comptes.indexes = ["CREATE INDEX idx_fin_comptes_owner ON fin_comptes (owner)"];
    Object.assign(comptes, regles);
    app.save(comptes);

    const ops = new Collection({ type: "base", name: "fin_operations" });
    for (const f of [
      owner(),
      new RelationField({ name: "compte", collectionId: comptes.id, maxSelect: 1, required: true, cascadeDelete: true }),
      new TextField({ name: "date", required: true, pattern: JOUR }),
      new TextField({ name: "libelle", required: true, max: 200 }),
      new TextField({ name: "brut", max: 300 }),
      new NumberField({ name: "montant", required: true }),
      new SelectField({ name: "categorie", maxSelect: 1, values: CATS }),
      new TextField({ name: "note", max: 500 }),
      new TextField({ name: "ext_id", max: 40 }),
      new SelectField({ name: "source", maxSelect: 1, values: ["import", "manuel"] }),
      ...dates(),
    ]) ops.fields.add(f);
    ops.indexes = [
      "CREATE INDEX idx_fin_ops_owner_date ON fin_operations (owner, date)",
      "CREATE UNIQUE INDEX idx_fin_ops_ext ON fin_operations (compte, ext_id) WHERE ext_id != ''",
    ];
    Object.assign(ops, regles);
    app.save(ops);

    const ech = new Collection({ type: "base", name: "fin_echeances" });
    for (const f of [
      owner(),
      new TextField({ name: "libelle", required: true, max: 120 }),
      new NumberField({ name: "montant", required: true }), // négatif = dépense
      new SelectField({ name: "frequence", required: true, maxSelect: 1, values: ["hebdo", "mensuel", "trimestriel", "annuel"] }),
      new TextField({ name: "prochaine", required: true, pattern: JOUR }),
      new TextField({ name: "fin", pattern: JOUR_VIDE }),
      new SelectField({ name: "categorie", maxSelect: 1, values: CATS }),
      new RelationField({ name: "compte", collectionId: comptes.id, maxSelect: 1 }),
      new BoolField({ name: "inactif" }),
      ...dates(),
    ]) ech.fields.add(f);
    ech.indexes = ["CREATE INDEX idx_fin_ech_owner ON fin_echeances (owner)"];
    Object.assign(ech, regles);
    app.save(ech);

    const rg = new Collection({ type: "base", name: "fin_regles" });
    for (const f of [
      owner(),
      new TextField({ name: "motif", required: true, max: 60 }),
      new SelectField({ name: "categorie", required: true, maxSelect: 1, values: CATS }),
      ...dates(),
    ]) rg.fields.add(f);
    Object.assign(rg, regles);
    app.save(rg);

    // Budget mensuel par catégorie, et réglages du simulateur de prêt.
    users.fields.add(new JSONField({ name: "budget", maxSize: 5000 }));
    users.fields.add(new JSONField({ name: "simulation_pret", maxSize: 2000 }));
    app.save(users);
  },
  (app) => {
    for (const n of ["fin_regles", "fin_echeances", "fin_operations", "fin_comptes"]) app.delete(app.findCollectionByNameOrId(n));
    const users = app.findCollectionByNameOrId("users");
    users.fields.removeByName("budget");
    users.fields.removeByName("simulation_pret");
    app.save(users);
  },
);
