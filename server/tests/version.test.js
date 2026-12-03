const test = require("node:test");
const assert = require("node:assert/strict");
const { versionInfo } = require("../pb_hooks/lib/version.js");

test("versionInfo : développement local", () => {
  assert.deepEqual(versionInfo(undefined), { version: "dev", build: "dev", commit: "" });
  assert.deepEqual(versionInfo("dev"), { version: "dev", build: "dev", commit: "" });
});

test("versionInfo : build GitHub Actions", () => {
  const v = versionInfo("42-0123456789abcdef");
  assert.equal(v.build, "42");
  assert.equal(v.commit, "0123456");
  assert.equal(v.version, "build 42 (0123456)");
});

test("versionInfo : numéro seul", () => {
  assert.equal(versionInfo("7").version, "build 7");
});
