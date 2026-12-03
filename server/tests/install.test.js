// Le script d'installation embarque docker-compose.yml, update.sh et updater.sh : ils doivent rester
// identiques aux fichiers de deploy/ (sinon une modification serait oubliée dans l'un des deux).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const deploy = path.join(__dirname, "..", "..", "deploy");
const script = fs.readFileSync(path.join(deploy, "install.sh"), "utf8");
const bloc = (marque) => {
  const m = script.match(new RegExp(`<< '${marque}'\\n([\\s\\S]*?)\\n${marque}\\n`));
  assert.ok(m, `bloc ${marque} introuvable`);
  return m[1] + "\n";
};

test("install.sh contient le docker-compose.yml de deploy/", () => {
  assert.equal(bloc("FIN_COMPOSE"), fs.readFileSync(path.join(deploy, "docker-compose.yml"), "utf8"));
});

test("install.sh contient le update.sh de deploy/", () => {
  assert.equal(bloc("FIN_UPDATE"), fs.readFileSync(path.join(deploy, "update.sh"), "utf8"));
});

test("install.sh contient le updater.sh de deploy/", () => {
  assert.equal(bloc("FIN_UPDATER"), fs.readFileSync(path.join(deploy, "updater.sh"), "utf8"));
});
