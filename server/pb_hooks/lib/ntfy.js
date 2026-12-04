// Envoi de notifications par le serveur ntfy du NAS (utilise $http et $os : pas testé par npm test).
const SUJET_DEFAUT = "tracol";

// En-têtes HTTP avec accents : encodés en RFC 2047 (que ntfy décode), sinon ils arrivent abîmés.
function entete(texte) {
  const s = String(texte);
  if (/^[\x20-\x7e]*$/.test(s)) return s;
  const { base64 } = require(`${__hooks}/lib/vision.js`);
  return "=?UTF-8?B?" + base64(toBytes(s)) + "?=";
}

function configure() {
  return !!($os.getenv("NTFY_URL") && $os.getenv("NTFY_TOKEN"));
}

/** Sujet de l'utilisateur : doit commencer par « tracol » (seuls ces sujets sont autorisés dans ntfy). */
function sujet(user) {
  const s = String(user.getString("ntfy_sujet") || "").trim();
  return /^tracol[A-Za-z0-9_-]{0,58}$/.test(s) ? s : SUJET_DEFAUT;
}

/**
 * Envoie une notification. Lève une erreur lisible si ntfy n'est pas configuré ou ne répond pas.
 * @param {any} user
 * @param {{ titre: string, message: string, tags?: string, lien?: string, priorite?: number }} n
 */
function envoyer(user, n) {
  if (!configure()) throw new BadRequestError("Le serveur ntfy n'est pas encore installé : relance la commande d'installation sur le NAS.");
  const headers = { Authorization: "Bearer " + $os.getenv("NTFY_TOKEN"), Title: entete(n.titre) };
  if (n.tags) headers.Tags = n.tags;
  if (n.priorite) headers.Priority = String(n.priorite);
  const base = $os.getenv("TRACOL_URL");
  if (n.lien && base) headers.Click = base.replace(/\/$/, "") + n.lien;
  let rep;
  try {
    rep = $http.send({ url: `${$os.getenv("NTFY_URL")}/${sujet(user)}`, method: "POST", body: n.message, headers, timeout: 10 });
  } catch (err) {
    throw new BadRequestError("Le serveur ntfy ne répond pas : " + err);
  }
  if (rep.statusCode !== 200) {
    const detail = rep.json && rep.json.error ? rep.json.error : "erreur " + rep.statusCode;
    throw new BadRequestError("Le serveur ntfy a refusé la notification : " + detail);
  }
}

module.exports = { configure, sujet, envoyer, SUJET_DEFAUT };
