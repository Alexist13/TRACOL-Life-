/// <reference path="../../.pb/pb_data/types.d.ts" />
// Photo du repas analysée par l'IA locale : état de l'analyse et portions proposées.
migrate(
  (app) => {
    const meals = app.findCollectionByNameOrId("meals");
    // attente = PC éteint, analyse plus tard ; proposee = à valider ; validee ; echec
    meals.fields.add(new SelectField({ name: "analyse_etat", maxSelect: 1, values: ["attente", "proposee", "validee", "echec"] }));
    meals.fields.add(new JSONField({ name: "analyse", maxSize: 4000 })); // { plats, confiance, portions, modele, essais, erreur }
    app.save(meals);
  },
  (app) => {
    const meals = app.findCollectionByNameOrId("meals");
    meals.fields.removeByName("analyse_etat");
    meals.fields.removeByName("analyse");
    app.save(meals);
  },
);
