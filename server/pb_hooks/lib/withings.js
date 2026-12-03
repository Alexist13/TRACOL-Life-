// Withings : construction des requêtes et lecture des réponses. Fonctions pures, sans PocketBase
// ni réseau, testées par `npm test`. Les appels HTTP et l'enregistrement sont dans withings_sync.js.

const AUTORISATION = "https://account.withings.com/oauth2_user/authorize2";
const API = "https://wbsapi.withings.net";
const SCOPES = "user.info,user.metrics,user.activity";

// Types de mesures Withings (meastype) → clé de l'appli, libellé, unité.
const MESURES = {
  1: { cle: "poids", nom: "Poids", unite: "kg" },
  5: { cle: "masse_maigre", nom: "Masse maigre", unite: "kg" },
  6: { cle: "masse_grasse_pct", nom: "Masse grasse", unite: "%" },
  8: { cle: "masse_grasse", nom: "Masse grasse", unite: "kg" },
  76: { cle: "muscle", nom: "Masse musculaire", unite: "kg" },
  77: { cle: "eau", nom: "Eau", unite: "kg" },
  88: { cle: "os", nom: "Masse osseuse", unite: "kg" },
  170: { cle: "graisse_viscerale", nom: "Graisse viscérale", unite: "" },
  11: { cle: "pouls", nom: "Fréquence cardiaque", unite: "bpm" },
  91: { cle: "vop", nom: "Vitesse de l'onde de pouls", unite: "m/s" },
  155: { cle: "age_vasculaire", nom: "Âge vasculaire", unite: "ans" },
  10: { cle: "tension_sys", nom: "Tension systolique", unite: "mmHg" },
  9: { cle: "tension_dia", nom: "Tension diastolique", unite: "mmHg" },
  54: { cle: "spo2", nom: "SpO2", unite: "%" },
  71: { cle: "temperature", nom: "Température", unite: "°C" },
};
const MEASTYPES = Object.keys(MESURES).join(",");

// Champs d'activité et de sommeil (API v2) → clé de l'appli.
const ACTIVITE = {
  steps: { cle: "pas", nom: "Pas", unite: "" },
  distance: { cle: "distance", nom: "Distance", unite: "m" },
  calories: { cle: "calories_actives", nom: "Calories actives", unite: "kcal" },
  totalcalories: { cle: "calories_totales", nom: "Calories totales", unite: "kcal" },
  hr_average: { cle: "pouls_moyen", nom: "Fréquence cardiaque moyenne", unite: "bpm" },
};
const SOMMEIL = {
  total_sleep_time: { cle: "sommeil_duree", nom: "Durée de sommeil", unite: "s" },
  sleep_score: { cle: "sommeil_score", nom: "Score de sommeil", unite: "" },
  deepsleepduration: { cle: "sommeil_profond", nom: "Sommeil profond", unite: "s" },
  remsleepduration: { cle: "sommeil_paradoxal", nom: "Sommeil paradoxal", unite: "s" },
  wakeupcount: { cle: "sommeil_reveils", nom: "Réveils", unite: "" },
  hr_average: { cle: "sommeil_pouls", nom: "Pouls pendant le sommeil", unite: "bpm" },
};

/** Encode un objet en application/x-www-form-urlencoded. */
function formulaire(obj) {
  return Object.keys(obj)
    .filter((k) => obj[k] !== undefined && obj[k] !== null && obj[k] !== "")
    .map((k) => `${encodeURIComponent(k)}=${encodeURIComponent(String(obj[k]))}`)
    .join("&");
}

function urlAutorisation({ clientId, redirectUri, state }) {
  return `${AUTORISATION}?${formulaire({ response_type: "code", client_id: clientId, scope: SCOPES, redirect_uri: redirectUri, state })}`;
}

/** Corps de la demande de jeton (premier accès avec `code`, ou renouvellement avec `refreshToken`). */
function corpsJeton({ clientId, clientSecret, code, redirectUri, refreshToken }) {
  return formulaire(
    refreshToken
      ? { action: "requesttoken", grant_type: "refresh_token", client_id: clientId, client_secret: clientSecret, refresh_token: refreshToken }
      : { action: "requesttoken", grant_type: "authorization_code", client_id: clientId, client_secret: clientSecret, code, redirect_uri: redirectUri },
  );
}

/** Erreur lisible à partir d'une réponse Withings ({ status, error, body }). */
function verifier(rep, quoi) {
  if (!rep || typeof rep !== "object") throw new Error(`Withings (${quoi}) : réponse illisible`);
  if (rep.status !== 0) {
    const detail = rep.error ? ` – ${rep.error}` : "";
    const err = new Error(`Withings (${quoi}) : erreur ${rep.status}${detail}`);
    err.status = rep.status;
    throw err;
  }
  return rep.body || {};
}

/** Jetons à enregistrer, depuis la réponse de requesttoken. `maintenant` en secondes. */
function lireJeton(rep, maintenant) {
  const b = verifier(rep, "jeton");
  if (!b.access_token || !b.refresh_token) throw new Error("Withings (jeton) : jeton absent de la réponse");
  return {
    access_token: b.access_token,
    refresh_token: b.refresh_token,
    expire: maintenant + Number(b.expires_in || 10800) - 300, // marge de 5 min
    userid: String(b.userid || ""),
  };
}

/** Jour local AAAA-MM-JJ d'un horodatage Unix, pour un fuseau donné en minutes (Paris : +60 / +120). */
function jourLocal(ts, decalageMinutes) {
  return new Date((ts + decalageMinutes * 60) * 1000).toISOString().slice(0, 10);
}

/** Décalage de Paris en minutes à un instant donné (heure d'été : dernier dimanche de mars → d'octobre, 1 h UTC). */
function decalageParis(ts) {
  const d = new Date(ts * 1000);
  const an = d.getUTCFullYear();
  const dernierDimanche = (mois) => {
    const fin = new Date(Date.UTC(an, mois + 1, 0, 1));
    return Date.UTC(an, mois, fin.getUTCDate() - fin.getUTCDay(), 1) / 1000;
  };
  return ts >= dernierDimanche(2) && ts < dernierDimanche(9) ? 120 : 60;
}

/**
 * Mesures de la balance (getmeas) → lignes à enregistrer.
 * Chaque mesure a un identifiant externe stable (`w<grpid>-<type>`) pour éviter les doublons.
 * @returns {{ ext_id: string, cle: string, valeur: number, ts: number, jour: string }[]}
 */
function lireMesures(rep) {
  const b = verifier(rep, "mesures");
  const out = [];
  for (const g of b.measuregrps || []) {
    if (g.category !== undefined && g.category !== 1) continue; // 2 = objectifs, pas des mesures
    for (const m of g.measures || []) {
      const def = MESURES[m.type];
      if (!def) continue;
      const valeur = Math.round(m.value * Math.pow(10, m.unit) * 1000) / 1000;
      out.push({ ext_id: `w${g.grpid}-${m.type}`, cle: def.cle, valeur, ts: g.date, jour: jourLocal(g.date, decalageParis(g.date)) });
    }
  }
  return { lignes: out, suite: b.more ? b.offset : null };
}

/** Activité par jour (getactivity) → lignes. */
function lireActivite(rep) {
  const b = verifier(rep, "activité");
  const out = [];
  for (const a of b.activities || []) {
    if (!a.date) continue;
    for (const [champ, def] of Object.entries(ACTIVITE)) {
      const v = Number(a[champ]);
      if (!Number.isFinite(v) || v <= 0) continue;
      out.push({ ext_id: `a${a.date}-${def.cle}`, cle: def.cle, valeur: Math.round(v * 10) / 10, ts: null, jour: a.date });
    }
  }
  return { lignes: out, suite: b.more ? b.offset : null };
}

/** Nuits (sleep getsummary) → lignes, rattachées au jour du réveil. */
function lireSommeil(rep) {
  const b = verifier(rep, "sommeil");
  const out = [];
  for (const s of b.series || []) {
    const jour = s.date || (s.enddate ? jourLocal(s.enddate, decalageParis(s.enddate)) : null);
    if (!jour) continue;
    for (const [champ, def] of Object.entries(SOMMEIL)) {
      const v = Number((s.data || {})[champ]);
      if (!Number.isFinite(v) || v < 0) continue;
      out.push({ ext_id: `s${s.id || jour}-${def.cle}`, cle: def.cle, valeur: v, ts: s.enddate || null, jour });
    }
  }
  return { lignes: out, suite: b.more ? b.offset : null };
}

module.exports = {
  API,
  SCOPES,
  MESURES,
  MEASTYPES,
  ACTIVITE,
  SOMMEIL,
  formulaire,
  urlAutorisation,
  corpsJeton,
  verifier,
  lireJeton,
  lireMesures,
  lireActivite,
  lireSommeil,
  jourLocal,
  decalageParis,
};
