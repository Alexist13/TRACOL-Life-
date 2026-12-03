// Withings : appels réseau et enregistrement (utilise $app et $http de PocketBase).
// La lecture des réponses est dans withings.js (testée).

const W = require(`${__hooks}/lib/withings.js`);

const maintenant = () => Math.floor(Date.now() / 1000);

function appel(chemin, corps, jeton) {
  const headers = { "Content-Type": "application/x-www-form-urlencoded" };
  if (jeton) headers.Authorization = `Bearer ${jeton}`;
  // WITHINGS_API : uniquement pour les tests (faux serveur) ; vide en production.
  const base = $os.getenv("WITHINGS_API") || W.API;
  const res = $http.send({ url: `${base}${chemin}`, method: "POST", body: corps, headers, timeout: 60 });
  if (res.statusCode !== 200) throw new Error(`Withings : HTTP ${res.statusCode}`);
  return res.json;
}

/** Échange le code reçu au retour de Withings contre des jetons, et les enregistre. */
function echangerCode(integ, code) {
  const rep = appel("/v2/oauth2", W.corpsJeton({
    clientId: integ.getString("client_id"),
    clientSecret: integ.getString("client_secret"),
    code,
    redirectUri: integ.getString("redirect_uri"),
  }));
  enregistrerJeton(integ, W.lireJeton(rep, maintenant()));
}

function enregistrerJeton(integ, j) {
  integ.set("access_token", j.access_token);
  integ.set("refresh_token", j.refresh_token);
  integ.set("expire", j.expire);
  if (j.userid) integ.set("userid", j.userid);
  integ.set("etat", "");
  integ.set("erreur", "");
  $app.save(integ);
}

/** Jeton d'accès valide (renouvelé si besoin ; le jeton de renouvellement change à chaque fois). */
function jetonValide(integ) {
  if (!integ.getString("refresh_token")) throw new Error("Withings n'est pas connecté.");
  if (integ.getInt("expire") > maintenant() && integ.getString("access_token")) return integ.getString("access_token");
  const rep = appel("/v2/oauth2", W.corpsJeton({
    clientId: integ.getString("client_id"),
    clientSecret: integ.getString("client_secret"),
    refreshToken: integ.getString("refresh_token"),
  }));
  enregistrerJeton(integ, W.lireJeton(rep, maintenant()));
  return integ.getString("access_token");
}

function trouver(collection, owner, extId) {
  try {
    return $app.findFirstRecordByFilter(collection, "owner = {:owner} && ext_id = {:ext}", { owner, ext: extId });
  } catch (_) {
    return null;
  }
}

/** Enregistre les lignes lues ; renvoie le nombre de nouvelles lignes. */
function enregistrer(owner, lignes) {
  let nouvelles = 0;
  const colPoids = $app.findCollectionByNameOrId("weights");
  const colSante = $app.findCollectionByNameOrId("health_measures");
  for (const l of lignes) {
    const poids = l.cle === "poids";
    const col = poids ? colPoids : colSante;
    let r = trouver(col.name, owner, l.ext_id);
    if (!r) {
      r = new Record(col);
      r.set("owner", owner);
      r.set("ext_id", l.ext_id);
      nouvelles++;
    }
    r.set("jour", l.jour);
    if (l.ts) r.set("ts", l.ts);
    r.set("source", "withings");
    if (poids) {
      r.set("poids", l.valeur);
    } else {
      r.set("cle", l.cle);
      r.set("valeur", l.valeur);
    }
    $app.save(r);
  }
  return nouvelles;
}

/** Lit toutes les pages d'un appel paginé (offset). */
function toutesLesPages(chemin, parametres, jeton, lire) {
  const lignes = [];
  let offset = null;
  for (let page = 0; page < 50; page++) {
    const rep = appel(chemin, W.formulaire({ ...parametres, offset: offset || undefined }), jeton);
    const r = lire(rep);
    lignes.push(...r.lignes);
    if (r.suite == null) break;
    offset = r.suite;
  }
  return lignes;
}

/**
 * Synchronise un compte : mesures de la balance, puis activité et sommeil (s'il y en a).
 * Ne récupère que ce qui a changé depuis la dernière synchro (tout l'historique la première fois).
 */
function synchroniser(integ) {
  const owner = integ.getString("owner");
  const debut = maintenant();
  const depuis = integ.getInt("derniere_maj") || 0;
  const res = { mesures: 0, activite: 0, sommeil: 0, avertissements: [] };
  try {
    const jeton = jetonValide(integ);
    const mesures = toutesLesPages("/measure", { action: "getmeas", meastypes: W.MEASTYPES, category: 1, lastupdate: depuis }, jeton, W.lireMesures);
    res.mesures = enregistrer(owner, mesures);

    // Activité et sommeil : facultatifs (aucun appareil, ou autorisation absente).
    try {
      const act = toutesLesPages("/v2/measure", { action: "getactivity", lastupdate: depuis, data_fields: Object.keys(W.ACTIVITE).join(",") }, jeton, W.lireActivite);
      res.activite = enregistrer(owner, act);
    } catch (e) {
      res.avertissements.push(`activité : ${e.message}`);
    }
    try {
      const som = toutesLesPages("/v2/sleep", { action: "getsummary", lastupdate: depuis, data_fields: Object.keys(W.SOMMEIL).join(",") }, jeton, W.lireSommeil);
      res.sommeil = enregistrer(owner, som);
    } catch (e) {
      res.avertissements.push(`sommeil : ${e.message}`);
    }

    integ.set("derniere_maj", debut - 3600); // recouvrement d'une heure : rien n'est manqué
    integ.set("derniere_synchro", new Date().toISOString());
    integ.set("erreur", "");
    $app.save(integ);
  } catch (e) {
    const msg = String(e.message || e);
    // Jeton de renouvellement refusé : il faut reconnecter le compte.
    integ.set("erreur", /erreur (401|503|601)/.test(msg) ? `${msg} – reconnecte Withings dans les Réglages.` : msg);
    $app.save(integ);
    throw e;
  }
  return res;
}

function integrationWithings(owner, creer) {
  try {
    return $app.findFirstRecordByFilter("integrations", "owner = {:owner} && service = 'withings'", { owner });
  } catch (_) {
    if (!creer) return null;
    const r = new Record($app.findCollectionByNameOrId("integrations"));
    r.set("owner", owner);
    r.set("service", "withings");
    return r;
  }
}

module.exports = { echangerCode, synchroniser, integrationWithings };
