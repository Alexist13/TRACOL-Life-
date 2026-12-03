/// <reference path="../../.pb/pb_data/types.d.ts" />
// Données de santé : connexion Withings (jetons, gardés côté serveur) et mesures reçues.
migrate(
  (app) => {
    const users = app.findCollectionByNameOrId("users");
    const owner = () => new RelationField({ name: "owner", collectionId: users.id, maxSelect: 1, required: true, cascadeDelete: true });
    const dates = () => [
      new AutodateField({ name: "created", onCreate: true }),
      new AutodateField({ name: "updated", onCreate: true, onUpdate: true }),
    ];

    // Connexions aux services externes. Aucune règle d'accès : seuls le serveur (hooks) et
    // l'administrateur y accèdent. Les secrets ne sont jamais renvoyés à l'interface.
    const integrations = new Collection({ type: "base", name: "integrations" });
    for (const f of [
      owner(),
      new SelectField({ name: "service", required: true, maxSelect: 1, values: ["withings"] }),
      new TextField({ name: "client_id", max: 200 }),
      new TextField({ name: "client_secret", max: 200 }),
      new TextField({ name: "access_token", max: 2000 }),
      new TextField({ name: "refresh_token", max: 2000 }),
      new NumberField({ name: "expire", onlyInt: true }),
      new TextField({ name: "userid", max: 100 }),
      new TextField({ name: "etat", max: 100 }), // « state » OAuth en cours
      new TextField({ name: "redirect_uri", max: 500 }),
      new NumberField({ name: "derniere_maj", onlyInt: true }), // horodatage Unix de la dernière synchro réussie
      new DateField({ name: "derniere_synchro" }),
      new TextField({ name: "erreur", max: 1000 }),
      ...dates(),
    ]) integrations.fields.add(f);
    integrations.indexes = ["CREATE UNIQUE INDEX idx_integrations_owner_service ON integrations (owner, service)"];
    app.save(integrations);

    // Mesures de santé (hors poids, qui reste dans `weights`). Écrites uniquement par le serveur.
    const mesures = new Collection({ type: "base", name: "health_measures" });
    for (const f of [
      owner(),
      new TextField({ name: "jour", required: true, pattern: "^\\d{4}-\\d{2}-\\d{2}$" }),
      new NumberField({ name: "ts", onlyInt: true }),
      new TextField({ name: "cle", required: true, max: 40 }),
      new NumberField({ name: "valeur" }),
      new SelectField({ name: "source", maxSelect: 1, values: ["withings", "apple_sante", "manuel"] }),
      new TextField({ name: "ext_id", required: true, max: 100 }),
      ...dates(),
    ]) mesures.fields.add(f);
    mesures.indexes = [
      "CREATE UNIQUE INDEX idx_health_owner_ext ON health_measures (owner, ext_id)",
      "CREATE INDEX idx_health_owner_cle_jour ON health_measures (owner, cle, jour)",
    ];
    mesures.listRule = "owner = @request.auth.id";
    mesures.viewRule = "owner = @request.auth.id";
    app.save(mesures);

    // Poids : identifiant externe pour ne jamais importer deux fois la même pesée.
    const weights = app.findCollectionByNameOrId("weights");
    weights.fields.add(new TextField({ name: "ext_id", max: 100 }));
    weights.fields.add(new NumberField({ name: "ts", onlyInt: true }));
    weights.indexes = [...weights.indexes, "CREATE UNIQUE INDEX idx_weights_owner_ext ON weights (owner, ext_id) WHERE ext_id != ''"];
    app.save(weights);
  },
  (app) => {
    const weights = app.findCollectionByNameOrId("weights");
    weights.indexes = weights.indexes.filter((i) => !i.includes("idx_weights_owner_ext"));
    weights.fields.removeByName("ext_id");
    weights.fields.removeByName("ts");
    app.save(weights);
    app.delete(app.findCollectionByNameOrId("health_measures"));
    app.delete(app.findCollectionByNameOrId("integrations"));
  },
);
