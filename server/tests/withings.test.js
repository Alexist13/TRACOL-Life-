const test = require("node:test");
const assert = require("node:assert/strict");
const W = require("../pb_hooks/lib/withings.js");

test("adresse d'autorisation", () => {
  const u = new URL(W.urlAutorisation({ clientId: "abc", redirectUri: "https://nas.ts.net:8443/api/tracol/withings/retour", state: "xyz" }));
  assert.equal(u.origin + u.pathname, "https://account.withings.com/oauth2_user/authorize2");
  assert.equal(u.searchParams.get("response_type"), "code");
  assert.equal(u.searchParams.get("client_id"), "abc");
  assert.equal(u.searchParams.get("scope"), "user.info,user.metrics,user.activity");
  assert.equal(u.searchParams.get("redirect_uri"), "https://nas.ts.net:8443/api/tracol/withings/retour");
  assert.equal(u.searchParams.get("state"), "xyz");
});

test("corps des demandes de jeton", () => {
  const p1 = new URLSearchParams(W.corpsJeton({ clientId: "c", clientSecret: "s", code: "k", redirectUri: "https://r" }));
  assert.equal(p1.get("action"), "requesttoken");
  assert.equal(p1.get("grant_type"), "authorization_code");
  assert.equal(p1.get("code"), "k");
  assert.equal(p1.get("redirect_uri"), "https://r");
  const p2 = new URLSearchParams(W.corpsJeton({ clientId: "c", clientSecret: "s", refreshToken: "r" }));
  assert.equal(p2.get("grant_type"), "refresh_token");
  assert.equal(p2.get("refresh_token"), "r");
  assert.equal(p2.get("code"), null);
});

test("lecture du jeton et des erreurs", () => {
  const j = W.lireJeton({ status: 0, body: { userid: 42, access_token: "a", refresh_token: "r", expires_in: 10800 } }, 1000);
  assert.deepEqual(j, { access_token: "a", refresh_token: "r", expire: 1000 + 10800 - 300, userid: "42" });
  assert.throws(() => W.lireJeton({ status: 503, error: "Invalid code" }, 0), /erreur 503 – Invalid code/);
});

test("mesures de la balance : valeurs, unités, jour local, doublons évitables", () => {
  const rep = {
    status: 0,
    body: {
      more: 0,
      measuregrps: [
        {
          grpid: 111,
          date: 1796281200, // 2026-12-03 07:00 UTC = 08:00 à Paris
          category: 1,
          measures: [
            { value: 81250, type: 1, unit: -3 },
            { value: 2245, type: 6, unit: -2 },
            { value: 6020, type: 76, unit: -2 },
            { value: 999, type: 12345, unit: 0 }, // type inconnu : ignoré
          ],
        },
        { grpid: 112, date: 1796281200, category: 2, measures: [{ value: 75, type: 1, unit: 0 }] }, // objectif : ignoré
      ],
    },
  };
  const { lignes, suite } = W.lireMesures(rep);
  assert.equal(suite, null);
  assert.deepEqual(
    lignes.map((l) => [l.ext_id, l.cle, l.valeur, l.jour]),
    [
      ["w111-1", "poids", 81.25, "2026-12-03"],
      ["w111-6", "masse_grasse_pct", 22.45, "2026-12-03"],
      ["w111-76", "muscle", 60.2, "2026-12-03"],
    ],
  );
});

test("pagination : offset renvoyé quand il reste des mesures", () => {
  assert.equal(W.lireMesures({ status: 0, body: { more: 1, offset: 300, measuregrps: [] } }).suite, 300);
});

test("jour local : une pesée à 23 h 30 à Paris reste sur le bon jour (été et hiver)", () => {
  // 2026-07-14 21:30 UTC = 23:30 à Paris (été, +2 h)
  assert.equal(W.jourLocal(1784064600, W.decalageParis(1784064600)), "2026-07-14");
  // 2026-12-03 22:30 UTC = 23:30 à Paris (hiver, +1 h)
  assert.equal(W.jourLocal(1796337000, W.decalageParis(1796337000)), "2026-12-03");
  // 2026-12-03 23:30 UTC = 00:30 le 4 à Paris
  assert.equal(W.jourLocal(1796340600, W.decalageParis(1796340600)), "2026-12-04");
});

test("activité et sommeil", () => {
  const a = W.lireActivite({ status: 0, body: { activities: [{ date: "2026-12-02", steps: 8432, distance: 6100.4, calories: 310.2, totalcalories: 0 }] } });
  assert.deepEqual(a.lignes.map((l) => [l.cle, l.valeur]), [["pas", 8432], ["distance", 6100.4], ["calories_actives", 310.2]]);
  const s = W.lireSommeil({ status: 0, body: { series: [{ id: 9, date: "2026-12-03", enddate: 1796281200, data: { total_sleep_time: 25200, sleep_score: 78, wakeupcount: 2 } }] } });
  assert.deepEqual(s.lignes.map((l) => [l.ext_id, l.cle, l.valeur, l.jour]), [
    ["s9-sommeil_duree", "sommeil_duree", 25200, "2026-12-03"],
    ["s9-sommeil_score", "sommeil_score", 78, "2026-12-03"],
    ["s9-sommeil_reveils", "sommeil_reveils", 2, "2026-12-03"],
  ]);
});
