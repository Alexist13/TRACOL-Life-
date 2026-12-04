const test = require("node:test");
const assert = require("node:assert/strict");
const M = require("../pb_hooks/lib/maison.js");

test("tout va bien : une seule ligne, rien dans la notification", () => {
  assert.deepEqual(M.resume([{ nom: "Plex", ok: true }, { nom: "n8n", ok: true }]), { texte: "Tout va bien (2 services en ligne).", court: "", pannes: [] });
});

test("pannes : seulement ce qui est anormal", () => {
  assert.equal(M.resume([{ nom: "Plex", ok: true }, { nom: "Sonarr", ok: false }]).texte, "⚠️ Sonarr ne répond pas.");
  assert.equal(M.resume([{ nom: "Radarr", ok: false }, { nom: "Sonarr", ok: false }, { nom: "n8n", ok: false }]).court, "⚠️ Radarr, Sonarr et n8n ne répondent pas.");
});

test("liste réglable en JSON, sinon services du NAS", () => {
  assert.deepEqual(M.services('[{"nom":"X","url":"http://a:1/"}]'), [{ nom: "X", url: "http://a:1/" }]);
  assert.equal(M.services("pas du json")[0].url, "http://192.168.1.31:5678/healthz");
  assert.equal(M.services("", "10.0.0.2")[1].url, "http://10.0.0.2:32400/identity");
  assert.equal(M.services('[{"nom":"X","url":"ftp://a"}]').length, 10);
});
