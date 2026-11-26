const test = require("node:test");
const assert = require("node:assert/strict");
const s = require("../pb_hooks/lib/stats.js");

test("jours et semaines", () => {
  assert.equal(s.addDays("2026-02-28", 1), "2026-03-01");
  assert.equal(s.addDays("2026-01-01", -1), "2025-12-31");
  assert.equal(s.weekKey("2026-11-26"), "2026-11-23"); // jeudi → lundi
  assert.equal(s.weekKey("2026-11-29"), "2026-11-23"); // dimanche → même semaine
  assert.equal(s.weekKey("2026-11-30"), "2026-11-30");
  assert.ok(s.isValidDay("2026-11-26"));
  assert.ok(!s.isValidDay("2026-02-30"));
  assert.ok(!s.isValidDay("26/11/2026"));
});

test("série vide", () => {
  const r = s.computeStreak([], "2026-11-26");
  assert.equal(r.current, 0);
  assert.equal(r.best, 0);
  assert.equal(r.todayDone, false);
});

test("série continue, aujourd'hui pas encore fait = pas cassée", () => {
  const r = s.computeStreak(["2026-11-23", "2026-11-24", "2026-11-25"], "2026-11-26");
  assert.equal(r.current, 3);
  assert.equal(r.todayDone, false);
  assert.equal(r.freezesLeft, 2);
});

test("aujourd'hui fait", () => {
  const r = s.computeStreak(["2026-11-25", "2026-11-26"], "2026-11-26");
  assert.equal(r.current, 2);
  assert.equal(r.todayDone, true);
});

test("un jour manqué consomme un joker", () => {
  const r = s.computeStreak(["2026-11-23", "2026-11-25", "2026-11-26"], "2026-11-26");
  assert.equal(r.current, 3);
  assert.equal(r.status["2026-11-24"], "freeze");
  assert.equal(r.freezesLeft, 1);
});

test("trois jours manqués dans la même semaine cassent la série", () => {
  const r = s.computeStreak(["2026-11-23", "2026-11-27"], "2026-11-27");
  // 24 et 25 : jokers, 26 : plus de joker → repart à 0, puis 27 = 1
  assert.equal(r.status["2026-11-26"], "missed");
  assert.equal(r.current, 1);
  assert.equal(r.best, 1);
});

test("les jokers se rechargent chaque lundi", () => {
  const days = ["2026-11-20", "2026-11-23", "2026-11-26"];
  // manqués : 21, 22 (semaine du 16) puis 24, 25 (semaine du 23)
  const r = s.computeStreak(days, "2026-11-26");
  assert.equal(r.current, 3);
  assert.equal(r.freezesLeft, 0);
});

test("meilleure série conservée après une rupture", () => {
  const days = ["2026-11-01", "2026-11-02", "2026-11-03", "2026-11-04", "2026-11-20"];
  const r = s.computeStreak(days, "2026-11-20");
  assert.equal(r.best, 4);
  assert.equal(r.current, 1);
});

test("historique des n derniers jours", () => {
  const r = s.computeStreak(["2026-11-25"], "2026-11-26");
  const h = s.history(r, "2026-11-26", 3);
  assert.deepEqual(h, [
    { day: "2026-11-24", status: "none" },
    { day: "2026-11-25", status: "done" },
    { day: "2026-11-26", status: "pending" },
  ]);
});

test("niveaux", () => {
  assert.deepEqual(s.levelFromXp(0), { level: 1, floor: 0, next: 100 });
  assert.deepEqual(s.levelFromXp(99), { level: 1, floor: 0, next: 100 });
  assert.deepEqual(s.levelFromXp(100), { level: 2, floor: 100, next: 300 });
  assert.equal(s.levelFromXp(1000).level, 5);
});

test("XP d'une journée", () => {
  assert.equal(s.checkinXp([]), s.PRESENCE_XP);
  assert.equal(s.checkinXp([10, 15]), s.PRESENCE_XP + 25);
});

test("progression des objectifs (perte de poids et épargne)", () => {
  assert.equal(s.goalProgress(90, 80, 86), 0.4);
  assert.equal(s.goalProgress(0, 3000, 750), 0.25);
  assert.equal(s.goalProgress(90, 80, 92), 0);
  assert.equal(s.goalProgress(90, 80, 78), 1);
  assert.equal(s.goalProgress(90, 80, null), 0);
});
