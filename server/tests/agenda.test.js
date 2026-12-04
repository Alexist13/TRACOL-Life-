process.env.TZ = "Europe/Paris";
const test = require("node:test");
const assert = require("node:assert/strict");
const A = require("../pb_hooks/lib/agenda.js");

const ics = (...evs) => ["BEGIN:VCALENDAR", "VERSION:2.0", ...evs.flat(), "END:VCALENDAR"].join("\r\n");
const ev = (lignes) => ["BEGIN:VEVENT", ...lignes, "END:VEVENT"];

test("événement simple en heure UTC : converti en heure de Paris", () => {
  const r = A.entre(ics(ev(["UID:1", "SUMMARY:Dentiste", "DTSTART:20261204T093000Z", "DTEND:20261204T100000Z", "LOCATION:Gardanne"])), "2026-12-04", "2026-12-04");
  assert.deepEqual(r, [{ titre: "Dentiste", jour: "2026-12-04", debut: "2026-12-04T10:30", fin: "2026-12-04T11:00", journee: false, lieu: "Gardanne" }]);
});

test("TZID et journée entière ; lignes repliées et texte échappé", () => {
  const r = A.entre(
    ics(
      ev(["UID:2", "SUMMARY:Réunion\\, école", "DTSTART;TZID=Europe/Paris:20261205T183000"]),
      ev(["UID:3", "SUMMARY:Anniversaire de", "  Lan", "DTSTART;VALUE=DATE:20261206", "DTEND;VALUE=DATE:20261207"]),
    ),
    "2026-12-04",
    "2026-12-10",
  );
  assert.deepEqual(r.map((e) => [e.debut, e.titre, e.journee]), [["2026-12-05T18:30", "Réunion, école", false], ["2026-12-06", "Anniversaire de Lan", true]]);
});

test("récurrence hebdomadaire avec BYDAY, exception et occurrence modifiée", () => {
  const r = A.entre(
    ics(
      ev(["UID:4", "SUMMARY:Piscine", "DTSTART;TZID=Europe/Paris:20261116T190000", "RRULE:FREQ=WEEKLY;BYDAY=MO,TH", "EXDATE;TZID=Europe/Paris:20261207T190000"]),
      ev(["UID:4", "SUMMARY:Piscine (décalée)", "RECURRENCE-ID;TZID=Europe/Paris:20261210T190000", "DTSTART;TZID=Europe/Paris:20261211T200000"]),
    ),
    "2026-12-03",
    "2026-12-14",
  );
  assert.deepEqual(r.map((e) => `${e.debut} ${e.titre}`), [
    "2026-12-03T19:00 Piscine",
    "2026-12-11T20:00 Piscine (décalée)",
    "2026-12-14T19:00 Piscine",
  ]);
});

test("récurrences quotidienne (COUNT), mensuelle, annuelle (UNTIL), annulée", () => {
  const r = A.entre(
    ics(
      ev(["UID:5", "SUMMARY:Cure", "DTSTART:20261203T080000", "RRULE:FREQ=DAILY;COUNT=3"]),
      ev(["UID:6", "SUMMARY:Loyer", "DTSTART;VALUE=DATE:20260505", "RRULE:FREQ=MONTHLY"]),
      ev(["UID:7", "SUMMARY:Fête", "DTSTART;VALUE=DATE:20201206", "RRULE:FREQ=YEARLY;UNTIL=20251231"]),
      ev(["UID:8", "SUMMARY:Annulé", "STATUS:CANCELLED", "DTSTART:20261204T120000"]),
      ev(["UID:9", "SUMMARY:Un jeudi sur deux", "DTSTART:20261119T100000", "RRULE:FREQ=WEEKLY;INTERVAL=2"]),
    ),
    "2026-12-04",
    "2026-12-10",
  );
  assert.deepEqual(r.map((e) => `${e.debut} ${e.titre}`), ["2026-12-04T08:00 Cure", "2026-12-05 Loyer", "2026-12-05T08:00 Cure"]);
});

test("adresses : https ou webcal, masquées à l'affichage", () => {
  assert.equal(A.adresseValide("webcal://p01-caldav.icloud.com/published/2/abc"), "https://p01-caldav.icloud.com/published/2/abc");
  assert.equal(A.adresseValide("http://exemple.fr/a.ics"), null);
  assert.equal(A.adresseValide("pas une adresse"), null);
  assert.equal(A.masquer("https://calendar.google.com/calendar/ical/secret/basic.ics"), "https://calendar.google.com/…");
});
