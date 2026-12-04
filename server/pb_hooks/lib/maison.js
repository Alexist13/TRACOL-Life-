// Maison : services du NAS à surveiller et résumé pour le bilan. Fonctions pures, testées.
// N'importe quelle réponse HTTP (même 401 ou une redirection) veut dire « le service tourne » ;
// seuls un délai dépassé ou une connexion refusée comptent comme une panne.

/** Services par défaut (adresses de ton NAS) ; remplaçables par MAISON_SERVICES (JSON) dans .env. */
function servicesParDefaut(nas = "192.168.1.31") {
  return [
    { nom: "n8n", url: `http://${nas}:5678/healthz` },
    { nom: "Plex", url: `http://${nas}:32400/identity` },
    { nom: "Zigbee2MQTT", url: `http://${nas}:8099/` },
    { nom: "Homebridge", url: `http://${nas}:8581/` },
    { nom: "Open WebUI", url: `http://${nas}:3000/health` },
    { nom: "Radarr", url: `http://${nas}:7878/ping` },
    { nom: "Sonarr", url: `http://${nas}:8989/ping` },
    { nom: "Prowlarr", url: `http://${nas}:9696/ping` },
    { nom: "SABnzbd", url: `http://${nas}:8085/` },
    { nom: "ntfy", url: "http://ntfy/v1/health" },
  ];
}

/** Liste réglable : JSON [{ nom, url }] ; sinon la liste par défaut. */
function services(json, nas) {
  try {
    const l = JSON.parse(json || "");
    if (Array.isArray(l) && l.every((s) => s && s.nom && /^https?:\/\//.test(s.url))) return l;
  } catch (_) {}
  return servicesParDefaut(nas || undefined);
}

/**
 * Section « Maison » du bilan à partir des résultats [{ nom, ok }].
 * Seul ce qui est anormal est détaillé ; sinon une ligne « tout va bien ».
 */
function resume(resultats) {
  const pannes = resultats.filter((r) => !r.ok).map((r) => r.nom);
  if (!resultats.length) return null;
  if (!pannes.length) return { texte: `Tout va bien (${resultats.length} services en ligne).`, court: "", pannes };
  const liste = pannes.length === 1 ? pannes[0] : pannes.slice(0, -1).join(", ") + " et " + pannes[pannes.length - 1];
  const verbe = pannes.length === 1 ? "ne répond pas" : "ne répondent pas";
  return { texte: `⚠️ ${liste} ${verbe}.`, court: `⚠️ ${liste} ${verbe}.`, pannes };
}

module.exports = { servicesParDefaut, services, resume };
