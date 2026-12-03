// Informations de version, calculées sans dépendre de PocketBase (testées par npm test).

/**
 * @param {string|undefined} buildId  "42-<sha>" fourni par GitHub Actions, ou vide en local
 * @returns {{ version: string, build: string, commit: string }}
 */
function versionInfo(buildId) {
  const raw = String(buildId || "").trim();
  if (!raw || raw === "dev") return { version: "dev", build: "dev", commit: "" };
  const i = raw.indexOf("-");
  const build = i > 0 ? raw.slice(0, i) : raw;
  const commit = i > 0 ? raw.slice(i + 1, i + 8) : "";
  return { version: `build ${build}${commit ? ` (${commit})` : ""}`, build, commit };
}

module.exports = { versionInfo };
