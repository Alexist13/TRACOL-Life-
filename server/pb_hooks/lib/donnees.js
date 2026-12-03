// Lecture des données d'un utilisateur dans la base (utilise $app) pour les calculs purs de lib/.
const N = require(`${__hooks}/lib/nutrition.js`);
const P = require(`${__hooks}/lib/poids.js`);
const O = require(`${__hooks}/lib/objectif.js`);

function json(user, champ) {
  try {
    return JSON.parse(toString(user.get(champ)) || "null");
  } catch (_) {
    return null;
  }
}

/** Repas (avec faim) et boissons d'une période, regroupés par jour. */
function alimentation(owner, debut, fin) {
  const repas = $app.findRecordsByFilter("meals", "owner = {:owner} && jour >= {:debut} && jour <= {:fin}", "created", 0, 0, { owner, debut, fin });
  const boissons = $app.findRecordsByFilter("drinks", "owner = {:owner} && jour >= {:debut} && jour <= {:fin}", "", 0, 0, { owner, debut, fin });
  const parJour = {};
  const jour = (j) => (parJour[j] ??= { repas: [], boissons: [], faims: [] });
  for (const r of repas) {
    const j = jour(r.getString("jour"));
    j.repas.push(Object.fromEntries(["lieu", "proteines", "legumes", "feculents", "gras", "plaisir"].map((k) => [k, r.get(k)])));
    if (r.getInt("faim") > 0) j.faims.push(r.getInt("faim"));
  }
  for (const b of boissons) jour(b.getString("jour")).boissons.push({ type: b.getString("type"), quantite: b.get("quantite") });
  return parJour;
}

/** Bilan nutritionnel d'un jour à partir des données groupées. */
function bilan(parJour, jour, perso) {
  const d = parJour[jour] || { repas: [], boissons: [] };
  return { jour, ...N.bilanJour(d.repas, d.boissons, perso) };
}

/** Résumé du poids (tendance, rythme sur 30 jours). */
function poids(owner, auj) {
  const depuis = P.versJour(P.numJour(auj) - 40);
  const mesures = $app
    .findRecordsByFilter("weights", "owner = {:owner} && jour >= {:depuis} && jour <= {:auj}", "jour", 0, 0, { owner, depuis, auj })
    .map((r) => ({ jour: r.getString("jour"), poids: r.getFloat("poids") }));
  return P.resume(mesures, auj);
}

/** Objectif : progression et ajustement proposé des portions. */
function objectif(user, auj) {
  const perso = json(user, "cibles_portions");
  const cibles = N.reglages(perso).cibles;
  const prog = O.progression(json(user, "objectif_poids"), poids(user.id, auj), auj);
  return { prog, ajustement: O.ajustement(prog, cibles), cibles, perso };
}

module.exports = { json, alimentation, bilan, poids, objectif };
