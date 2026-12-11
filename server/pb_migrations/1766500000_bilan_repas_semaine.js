/// <reference path="../../.pb/pb_data/types.d.ts" />
// Bilan des repas de la semaine et déplacements :
//   deplacements : { "AAAA-MM-JJ": "deplacement" | "maison" } (réponse à « es-tu en déplacement ? »)
//   bilan_repas : dernier avis de l'IA sur la semaine ; bilan_repas_envoye : lundi de la dernière semaine notifiée
migrate(
  (app) => {
    const users = app.findCollectionByNameOrId("users");
    users.fields.add(new JSONField({ name: "deplacements", maxSize: 10000 }));
    users.fields.add(new JSONField({ name: "bilan_repas", maxSize: 20000 }));
    users.fields.add(new TextField({ name: "bilan_repas_envoye", max: 10 }));
    app.save(users);
  },
  (app) => {
    const users = app.findCollectionByNameOrId("users");
    for (const n of ["deplacements", "bilan_repas", "bilan_repas_envoye"]) users.fields.removeByName(n);
    app.save(users);
  },
);
