const test = require("node:test");
const assert = require("node:assert/strict");
const Y = require("../pb_hooks/lib/youtube.js");

test("adresses YouTube reconnues", () => {
  for (const u of [
    "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
    "https://youtube.com/watch?v=dQw4w9WgXcQ&list=PL123&t=42",
    "https://youtu.be/dQw4w9WgXcQ?si=abc",
    "https://m.youtube.com/watch?v=dQw4w9WgXcQ",
    "https://music.youtube.com/watch?v=dQw4w9WgXcQ",
    "https://www.youtube.com/shorts/dQw4w9WgXcQ",
    " https://www.youtube.com/live/dQw4w9WgXcQ ",
  ])
    assert.equal(Y.idVideo(u), "dQw4w9WgXcQ", u);
});

test("adresses refusées", () => {
  for (const u of ["", "pas une adresse", "https://evil.com/watch?v=dQw4w9WgXcQ", "file:///etc/passwd", "https://www.youtube.com/watch?v=--exec=rm", "https://youtube.com.evil.com/watch?v=dQw4w9WgXcQ", "https://www.youtube.com/playlist?list=PL123"])
    assert.equal(Y.idVideo(u), null, u);
});

test("arguments : adresse reconstruite après --, audio seul", () => {
  const a = Y.argsTelechargement("dQw4w9WgXcQ", "/tmp/x");
  assert.equal(a[a.length - 2], "--");
  assert.equal(a[a.length - 1], "https://www.youtube.com/watch?v=dQw4w9WgXcQ");
  assert.ok(a.includes("--no-playlist"));
  assert.ok(a.includes("/tmp/x/audio.%(ext)s"));
  const r = Y.argsRecherche("  Toto   Rosanna\n", 5);
  assert.equal(r[r.length - 1], "ytsearch5:Toto Rosanna");
});

test("titre et artiste", () => {
  assert.deepEqual(Y.titreArtiste({ track: "Rosanna", artist: "Toto, Someone", title: "x" }), { titre: "Rosanna", artiste: "Toto" });
  assert.deepEqual(Y.titreArtiste({ title: "Toto - Rosanna (Official Video)" }), { titre: "Rosanna", artiste: "Toto" });
  assert.deepEqual(Y.titreArtiste({ title: "Foo Fighters – Everlong [HD] | Lyrics" }), { titre: "Everlong", artiste: "Foo Fighters" });
  assert.deepEqual(Y.titreArtiste({ title: "Everlong", uploader: "Foo Fighters - Topic" }), { titre: "Everlong", artiste: "Foo Fighters" });
});

test("résultats de recherche", () => {
  const r = Y.resultats({ entries: [{ id: "dQw4w9WgXcQ", title: "T", channel: "C", duration: 212.0 }, { id: "court" }, null] });
  assert.equal(r.length, 1);
  assert.equal(r[0].duree, 212);
  assert.match(r[0].miniature, /dQw4w9WgXcQ/);
});

test("erreurs lisibles", () => {
  assert.match(Y.erreurLisible("ERROR: [youtube] x: Sign in to confirm you're not a bot"), /anti-robot/);
  assert.match(Y.erreurLisible("ERROR: [youtube] x: Video unavailable"), /indisponible/);
  assert.equal(Y.erreurLisible("bla\nERROR: autre chose"), "autre chose");
});
