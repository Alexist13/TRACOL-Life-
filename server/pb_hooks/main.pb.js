/// <reference path="../pb_data/types.d.ts" />

// Note : chaque handler PocketBase s'exécute dans un contexte isolé,
// d'où les require() à l'intérieur des fonctions.

// Nouveau compte : heure de rappel par défaut…
onRecordCreate((e) => {
  const defaults = require(`${__hooks}/lib/defaults.js`);
  if (!e.record.getInt("reminder_hour")) e.record.set("reminder_hour", defaults.REMINDER_HOUR);
  e.next();
}, "users");

// …et habitudes de départ.
onRecordAfterCreateSuccess((e) => {
  const defaults = require(`${__hooks}/lib/defaults.js`);
  const col = e.app.findCollectionByNameOrId("habits");
  defaults.HABITS.forEach((h, i) => {
    const r = new Record(col);
    r.set("owner", e.record.id);
    r.set("title", h.title);
    r.set("domain", h.domain);
    r.set("kind", h.kind);
    r.set("unit", h.unit);
    r.set("xp", h.xp);
    r.set("active", true);
    r.set("sort", i);
    e.app.save(r);
  });
  e.next();
}, "users");

// Tableau de bord du jour (série, XP, habitudes, objectifs, foyer)
routerAdd(
  "GET",
  "/api/tracol/dashboard",
  (e) => {
    const service = require(`${__hooks}/lib/service.js`);
    return e.json(200, service.dashboard(e.app, e.auth));
  },
  $apis.requireAuth("users")
);

// Validation de la journée
routerAdd(
  "POST",
  "/api/tracol/checkin",
  (e) => {
    const service = require(`${__hooks}/lib/service.js`);
    const body = e.requestInfo().body || {};
    return e.json(200, service.checkin(e.app, e.auth, body));
  },
  $apis.requireAuth("users")
);

// Notification de test vers le sujet ntfy de l'utilisateur
routerAdd(
  "POST",
  "/api/tracol/notify-test",
  (e) => {
    const service = require(`${__hooks}/lib/service.js`);
    const topic = e.auth.getString("ntfy_topic");
    if (!topic) throw new BadRequestError("Aucun sujet ntfy enregistré.");
    const status = service.notify(topic, "TRACOL Life", "Ça marche ! Tu recevras ton rappel ici 🔥", "tada");
    return e.json(200, { status });
  },
  $apis.requireAuth("users")
);

// Rappels : vérifié toutes les heures, l'heure locale est calculée dans le code.
cronAdd("tracol-rappels", "0 * * * *", () => {
  const service = require(`${__hooks}/lib/service.js`);
  service.sendReminders($app);
});
