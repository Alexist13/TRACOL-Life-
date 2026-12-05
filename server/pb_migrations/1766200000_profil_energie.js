/// <reference path="../../.pb/pb_data/types.d.ts" />
// Profil pour estimer les besoins en calories : taille, année de naissance, sexe, activité ;
// et dernier avis de l'IA sur l'alimentation.
migrate(
  (app) => {
    const users = app.findCollectionByNameOrId("users");
    users.fields.add(new NumberField({ name: "taille", min: 0, max: 250 }));
    users.fields.add(new NumberField({ name: "annee_naissance", min: 0, max: 2100, onlyInt: true }));
    users.fields.add(new SelectField({ name: "sexe", maxSelect: 1, values: ["homme", "femme"] }));
    users.fields.add(new SelectField({ name: "activite", maxSelect: 1, values: ["sedentaire", "leger", "modere", "actif"] }));
    // Dernier avis de l'IA sur l'alimentation (texte, date, moteur), relu par l'appli.
    users.fields.add(new JSONField({ name: "avis_ia", maxSize: 20000 }));
    app.save(users);
  },
  (app) => {
    const users = app.findCollectionByNameOrId("users");
    for (const n of ["taille", "annee_naissance", "sexe", "activite", "avis_ia"]) users.fields.removeByName(n);
    app.save(users);
  },
);
