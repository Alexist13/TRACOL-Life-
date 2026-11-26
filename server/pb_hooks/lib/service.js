// Logique métier côté serveur (lecture du tableau de bord, validation d'une journée,
// rappels ntfy). Chargé à la demande par main.pb.js.

var stats = require(__hooks + "/lib/stats.js");
var defaults = require(__hooks + "/lib/defaults.js");

function today() {
  return stats.localDayKey(new Date()); // TZ=Europe/Paris dans le conteneur
}

function displayName(u) {
  var n = u.getString("name");
  return n ? n : u.email().split("@")[0];
}

function checkinRecords(app, uid) {
  return app.findRecordsByFilter("checkins", "owner = {:o}", "day", 0, 0, { o: uid });
}

function streakFor(app, uid, t) {
  var recs = checkinRecords(app, uid);
  var days = [];
  var xp = 0;
  for (var i = 0; i < recs.length; i++) {
    days.push(recs[i].getString("day"));
    xp += recs[i].getInt("xp");
  }
  return { streak: stats.computeStreak(days, t), xp: xp };
}

function lastValue(app, habitId, beforeOrOn) {
  var recs = app.findRecordsByFilter(
    "entries",
    "habit = {:h} && value != 0 && day <= {:d}",
    "-day",
    1,
    0,
    { h: habitId, d: beforeOrOn }
  );
  return recs.length ? recs[0].getFloat("value") : null;
}

function findOne(app, collection, filter, params) {
  try {
    return app.findFirstRecordByFilter(collection, filter, params);
  } catch (_) {
    return null;
  }
}

function dashboard(app, user) {
  var t = today();
  var uid = user.id;
  var mine = streakFor(app, uid, t);

  // Habitudes actives + réponses du jour
  var habits = app.findRecordsByFilter("habits", "owner = {:o} && active = true", "sort,created", 0, 0, { o: uid });
  var entries = app.findRecordsByFilter("entries", "owner = {:o} && day = {:d}", "", 0, 0, { o: uid, d: t });
  var byHabit = {};
  for (var i = 0; i < entries.length; i++) byHabit[entries[i].getString("habit")] = entries[i];

  var habitsOut = habits.map(function (h) {
    var e = byHabit[h.id];
    var kind = h.getString("kind");
    return {
      id: h.id,
      title: h.getString("title"),
      domain: h.getString("domain"),
      kind: kind,
      unit: h.getString("unit"),
      xp: h.getInt("xp"),
      entry: e ? { done: e.getBool("done"), value: e.getFloat("value") || null, source: e.getString("source") } : null,
      last: kind === "number" ? lastValue(app, h.id, stats.addDays(t, -1)) : null,
    };
  });

  // XP par domaine (calcul SQL, pas de chargement de tout l'historique)
  var rows = arrayOf(new DynamicModel({ domain: "", xp: 0 }));
  app
    .db()
    .newQuery("SELECT domain, COALESCE(SUM(xp), 0) AS xp FROM entries WHERE owner = {:o} GROUP BY domain")
    .bind({ o: uid })
    .all(rows);
  var byDomain = {};
  for (var j = 0; j < rows.length; j++) byDomain[rows[j].domain] = rows[j].xp;

  // Objectifs perso + communs
  var goals = app.findRecordsByFilter(
    "goals",
    "archived = false && (owner = {:o} || scope = 'commun')",
    "scope,created",
    0,
    0,
    { o: uid }
  );
  var names = {};
  var users = app.findAllRecords("users");
  for (var k = 0; k < users.length; k++) names[users[k].id] = displayName(users[k]);

  var goalsOut = goals.map(function (g) {
    var habitId = g.getString("habit");
    var current = habitId ? lastValue(app, habitId, t) : g.getFloat("current_value");
    if (current === null && habitId) current = g.getFloat("start_value");
    var start = g.getFloat("start_value");
    var target = g.getFloat("target_value");
    return {
      id: g.id,
      scope: g.getString("scope"),
      title: g.getString("title"),
      domain: g.getString("domain"),
      unit: g.getString("unit"),
      start: start,
      target: target,
      current: current,
      habit: habitId,
      deadline: g.getString("deadline").slice(0, 10),
      owner: g.getString("owner"),
      ownerName: names[g.getString("owner")] || "",
      mine: g.getString("owner") === uid,
      progress: stats.goalProgress(start, target, current),
    };
  });

  // Le reste du foyer : uniquement la série et « fait aujourd'hui » (rien de privé)
  var household = [];
  for (var m = 0; m < users.length; m++) {
    if (users[m].id === uid) continue;
    var other = streakFor(app, users[m].id, t);
    household.push({ name: names[users[m].id], streak: other.streak.current, todayDone: other.streak.todayDone });
  }

  var level = stats.levelFromXp(mine.xp);
  return {
    today: t,
    user: {
      id: uid,
      name: displayName(user),
      ntfyTopic: user.getString("ntfy_topic"),
      reminderHour: user.getInt("reminder_hour") || defaults.REMINDER_HOUR,
    },
    streak: {
      current: mine.streak.current,
      best: mine.streak.best,
      todayDone: mine.streak.todayDone,
      freezesLeft: mine.streak.freezesLeft,
      freezesPerWeek: stats.FREEZES_PER_WEEK,
    },
    xp: { total: mine.xp, level: level.level, floor: level.floor, next: level.next, byDomain: byDomain },
    history: stats.history(mine.streak, t, 28),
    habits: habitsOut,
    goals: goalsOut,
    household: household,
  };
}

function toNumber(v) {
  if (v === null || v === undefined || v === "") return null;
  var n = typeof v === "number" ? v : parseFloat(String(v).replace(",", "."));
  return isNaN(n) ? null : n;
}

// Valide une journée : enregistre les réponses, calcule les XP, met à jour la série.
function checkin(app, user, body) {
  var t = today();
  var day = body && body.day ? String(body.day) : t;
  if (day !== t && day !== stats.addDays(t, -1)) {
    throw new BadRequestError("On ne peut valider qu'aujourd'hui ou hier.");
  }
  var answers = body && body.answers ? body.answers : [];
  var uid = user.id;
  var gained = 0;

  app.runInTransaction(function (tx) {
    var entriesCol = tx.findCollectionByNameOrId("entries");
    for (var i = 0; i < answers.length; i++) {
      var a = answers[i];
      var habit = findOne(tx, "habits", "id = {:id} && owner = {:o}", { id: String(a.habit || ""), o: uid });
      if (!habit) throw new BadRequestError("Habitude inconnue.");

      var isNumber = habit.getString("kind") === "number";
      var value = isNumber ? toNumber(a.value) : null;
      var done = isNumber ? value !== null && value > 0 : !!a.done;

      var e = findOne(tx, "entries", "habit = {:h} && day = {:d}", { h: habit.id, d: day });
      if (!e) {
        e = new Record(entriesCol);
        e.set("owner", uid);
        e.set("habit", habit.id);
        e.set("day", day);
      }
      e.set("done", done);
      e.set("value", value === null ? 0 : value);
      e.set("xp", done ? habit.getInt("xp") : 0);
      e.set("domain", habit.getString("domain"));
      e.set("source", "checkin");
      tx.save(e);
    }

    var dayEntries = tx.findRecordsByFilter("entries", "owner = {:o} && day = {:d}", "", 0, 0, { o: uid, d: day });
    var xp = stats.checkinXp(
      dayEntries.map(function (r) {
        return r.getInt("xp");
      })
    );

    var c = findOne(tx, "checkins", "owner = {:o} && day = {:d}", { o: uid, d: day });
    var before = c ? c.getInt("xp") : 0;
    if (!c) {
      c = new Record(tx.findCollectionByNameOrId("checkins"));
      c.set("owner", uid);
      c.set("day", day);
    }
    c.set("xp", xp);
    tx.save(c);
    gained = xp - before;
  });

  var out = dashboard(app, user);
  out.gained = gained;
  return out;
}

function notify(topic, title, message, tags) {
  var base = ($os.getenv("NTFY_URL") || "https://ntfy.sh").replace(/\/+$/, "");
  var headers = { Title: title, Tags: tags || "fire" };
  var click = $os.getenv("APP_URL");
  if (click) headers["Click"] = click;
  var res = $http.send({
    url: base + "/" + encodeURIComponent(topic),
    method: "POST",
    body: message,
    headers: headers,
    timeout: 15,
  });
  return res.statusCode;
}

// Appelé toutes les heures : premier rappel à l'heure choisie, relance une heure après.
function sendReminders(app) {
  var hour = new Date().getHours();
  var t = today();
  var users = app.findAllRecords("users");
  for (var i = 0; i < users.length; i++) {
    var u = users[i];
    var topic = u.getString("ntfy_topic");
    if (!topic) continue;
    var h = u.getInt("reminder_hour") || defaults.REMINDER_HOUR;
    var isFirst = hour === h;
    var isLast = hour === h + 1;
    if (!isFirst && !isLast) continue;

    var s = streakFor(app, u.id, t).streak;
    if (s.todayDone) continue;

    var msg;
    if (isFirst) {
      msg = s.current > 0
        ? "🔥 Série de " + s.current + " jour" + (s.current > 1 ? "s" : "") + ". 2 minutes pour valider ta journée."
        : "2 minutes pour démarrer une nouvelle série 🔥";
    } else if (s.current > 0 && s.freezesLeft > 0) {
      msg = "Dernier rappel : sans validation, un joker ❄️ protégera tes " + s.current + " jours.";
    } else if (s.current > 0) {
      msg = "⚠️ Dernier rappel : ta série de " + s.current + " jours s'arrête à minuit !";
    } else {
      msg = "Dernier rappel de la journée 💪";
    }
    try {
      notify(topic, "TRACOL Life", msg, isFirst ? "fire" : "warning");
    } catch (err) {
      app.logger().error("Rappel ntfy en échec", "user", u.id, "error", String(err));
    }
  }
}

module.exports = {
  today: today,
  dashboard: dashboard,
  checkin: checkin,
  notify: notify,
  sendReminders: sendReminders,
};
