// Le script d'installation embarque docker-compose.yml, update.sh et updater.sh : ils doivent rester
// identiques aux fichiers de deploy/ (sinon une modification serait oubliée dans l'un des deux).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const deploy = path.join(__dirname, "..", "..", "deploy");
const lire = (f) => fs.readFileSync(path.join(deploy, f), "utf8");
const blocDe = (script) => (marque) => {
  const m = script.match(new RegExp(`<< '${marque}'\\n([\\s\\S]*?)\\n${marque}\\n`));
  assert.ok(m, `bloc ${marque} introuvable`);
  return m[1] + "\n";
};
const bloc = blocDe(lire("install.sh"));
const blocNtfy = blocDe(lire("ntfy/install.sh"));

test("install.sh contient le docker-compose.yml de deploy/", () => {
  assert.equal(bloc("FIN_COMPOSE"), fs.readFileSync(path.join(deploy, "docker-compose.yml"), "utf8"));
});

test("install.sh contient le update.sh de deploy/", () => {
  assert.equal(bloc("FIN_UPDATE"), fs.readFileSync(path.join(deploy, "update.sh"), "utf8"));
});

test("install.sh contient le updater.sh de deploy/", () => {
  assert.equal(bloc("FIN_UPDATER"), fs.readFileSync(path.join(deploy, "updater.sh"), "utf8"));
});

test("ntfy/install.sh contient le docker-compose.yml de deploy/ntfy/", () => {
  assert.equal(blocNtfy("FIN_NTFY_COMPOSE"), lire("ntfy/docker-compose.yml"));
});

test("ntfy/install.sh contient le ntfy-appli.sh de deploy/ntfy/", () => {
  assert.equal(blocNtfy("FIN_NTFY_APPLI"), lire("ntfy/ntfy-appli.sh"));
});
