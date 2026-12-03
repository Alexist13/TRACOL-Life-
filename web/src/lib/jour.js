// Jours au format AAAA-MM-JJ, dans le fuseau de l'appareil (celui de l'utilisateur).

/** @param {Date} d */
export function versJour(d) {
  const p = (x) => String(x).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export function aujourdhui() {
  return versJour(new Date());
}

/** @param {string} jour @param {number} n */
export function decaler(jour, n) {
  const [a, m, j] = jour.split("-").map(Number);
  return versJour(new Date(a, m - 1, j + n));
}

/** « Aujourd'hui », « Hier », sinon « mardi 1 décembre ». @param {string} jour */
export function libelleJour(jour) {
  const auj = aujourdhui();
  if (jour === auj) return "Aujourd'hui";
  if (jour === decaler(auj, -1)) return "Hier";
  if (jour === decaler(auj, 1)) return "Demain";
  const [a, m, j] = jour.split("-").map(Number);
  return new Date(a, m - 1, j).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" });
}

/** Type de repas le plus probable selon l'heure. @param {number} h */
export function typeSelonHeure(h) {
  if (h >= 4 && h < 10) return "petit_dej";
  if (h >= 11 && h < 15) return "dejeuner";
  if (h >= 18 && h < 23) return "diner";
  return "collation";
}
