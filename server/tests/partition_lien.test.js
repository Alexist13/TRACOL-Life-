const test = require("node:test");
const assert = require("node:assert/strict");
const { lienPartition } = require("../pb_hooks/lib/partition_lien.js");

test("lien direct accepté", () => {
  const r = lienPartition("https://exemple.org/tabs/Toto%20-%20Rosanna.gp5?dl=1");
  assert.equal(r.ok, true);
  assert.equal(r.nom, "Toto - Rosanna.gp5");
});

test("liens refusés", () => {
  for (const u of ["http://exemple.org/a.gp5", "https://192.168.1.10/a.gp5", "https://localhost/a.gp", "https://nas.tail1234.ts.net/a.gp", "https://exemple.org/page-du-morceau", "pas un lien"])
    assert.equal(lienPartition(u).ok, false, u);
});
