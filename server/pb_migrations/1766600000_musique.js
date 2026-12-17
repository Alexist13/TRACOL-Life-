/// <reference path="../../.pb/pb_data/types.d.ts" />
// Musique (batterie) : morceaux à travailler (audio, partition Guitar Pro, sections) et séances.
//   mus_morceaux.sections : [{ nom, debut, fin }] en secondes de l'enregistrement
//   mus_morceaux.synchro : [{ barIndex, millisecondOffset }] : où commencent ces mesures de la
//     partition dans l'enregistrement (calage de la partition sur l'audio, voir alphaTab)
//   mus_seances : une ligne par séance (durée jouée, vitesse max atteinte, sections travaillées)
migrate(
  (app) => {
    const users = app.findCollectionByNameOrId("users");
    const JOUR = "^\\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\\d|3[01])$";
    const owner = () => new RelationField({ name: "owner", collectionId: users.id, maxSelect: 1, required: true, cascadeDelete: true });
    const dates = () => [new AutodateField({ name: "created", onCreate: true }), new AutodateField({ name: "updated", onCreate: true, onUpdate: true })];
    const regles = {
      listRule: "owner = @request.auth.id",
      viewRule: "owner = @request.auth.id",
      createRule: "@request.auth.id != '' && @request.body.owner = @request.auth.id",
      updateRule: "owner = @request.auth.id && (@request.body.owner:isset = false || @request.body.owner = @request.auth.id)",
      deleteRule: "owner = @request.auth.id",
    };

    const morceaux = new Collection({ type: "base", name: "mus_morceaux" });
    for (const f of [
      owner(),
      new TextField({ name: "titre", required: true, max: 120 }),
      new TextField({ name: "artiste", max: 120 }),
      new FileField({ name: "audio", maxSelect: 1, maxSize: 60 * 1024 * 1024, protected: true }),
      new FileField({ name: "partition", maxSelect: 1, maxSize: 10 * 1024 * 1024, protected: true }),
      new NumberField({ name: "bpm", min: 0, max: 400 }),
      new JSONField({ name: "synchro", maxSize: 20000 }),
      new JSONField({ name: "sections", maxSize: 20000 }),
      new NumberField({ name: "vitesse_cible", min: 0, max: 200 }), // % de la vitesse d'origine
      new TextField({ name: "notes", max: 2000 }),
      new BoolField({ name: "archive" }),
      ...dates(),
    ]) morceaux.fields.add(f);
    morceaux.indexes = ["CREATE INDEX idx_mus_morceaux_owner ON mus_morceaux (owner)"];
    Object.assign(morceaux, regles);
    app.save(morceaux);

    const seances = new Collection({ type: "base", name: "mus_seances" });
    for (const f of [
      owner(),
      new RelationField({ name: "morceau", collectionId: morceaux.id, maxSelect: 1, cascadeDelete: true }),
      new TextField({ name: "jour", required: true, pattern: JOUR }),
      new NumberField({ name: "duree", min: 0 }), // secondes de jeu
      new NumberField({ name: "vitesse_max", min: 0, max: 200 }), // %
      new JSONField({ name: "sections", maxSize: 5000 }), // noms des sections travaillées
      new NumberField({ name: "ressenti", min: 0, max: 5 }),
      new TextField({ name: "note", max: 1000 }),
      ...dates(),
    ]) seances.fields.add(f);
    seances.indexes = ["CREATE INDEX idx_mus_seances_owner_jour ON mus_seances (owner, jour)"];
    Object.assign(seances, regles);
    app.save(seances);
  },
  (app) => {
    for (const n of ["mus_seances", "mus_morceaux"]) app.delete(app.findCollectionByNameOrId(n));
  },
);
