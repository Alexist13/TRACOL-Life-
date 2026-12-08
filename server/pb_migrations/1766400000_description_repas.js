/// <reference path="../../.pb/pb_data/types.d.ts" />
// Description du repas : écrite par l'utilisateur, ou proposée par l'IA à partir de la photo (et
// modifiable). C'est d'elle que l'IA estime ensuite les portions.
migrate(
  (app) => {
    const meals = app.findCollectionByNameOrId("meals");
    meals.fields.add(new TextField({ name: "description", max: 1000 }));
    app.save(meals);
  },
  (app) => {
    const meals = app.findCollectionByNameOrId("meals");
    meals.fields.removeByName("description");
    app.save(meals);
  },
);
