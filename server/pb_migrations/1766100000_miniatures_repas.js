/// <reference path="../../.pb/pb_data/types.d.ts" />
// Journal des repas : miniatures des photos (générées par PocketBase à la demande, puis gardées).
migrate(
  (app) => {
    const meals = app.findCollectionByNameOrId("meals");
    const f = meals.fields.getByName("photo");
    f.thumbs = ["160x160", "600x0"];
    app.save(meals);
  },
  (app) => {
    const meals = app.findCollectionByNameOrId("meals");
    meals.fields.getByName("photo").thumbs = [];
    app.save(meals);
  },
);
