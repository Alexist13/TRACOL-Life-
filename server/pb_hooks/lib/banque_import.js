// Lecture des relevés bancaires téléchargés depuis le site de la banque (rien ne passe par un
// tiers) : CSV (Boursorama, Fortuneo, Hello bank!, Revolut, N26, Wise, Sumeria, format générique)
// et OFX/QFX. Fonctions pures, testées par `npm test`.
//
// Chaque opération lue : { date: "AAAA-MM-JJ", libelle, montant (négatif = dépense), ext_id }.
// ext_id est stable d'un import à l'autre : réimporter un relevé qui recouvre le précédent
// n'ajoute pas de doublons.

/** Empreinte courte d'un texte (djb2, 2 passes) : suffisant pour reconnaître une opération. */
function empreinte(s) {
  let a = 5381, b = 52711;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    a = ((a << 5) + a + c) | 0;
    b = ((b << 5) + b + c * 7) | 0;
  }
  return (a >>> 0).toString(36) + (b >>> 0).toString(36);
}

/** « 1 234,56 », « -12.30 », « 12,30 € », « (12,30) » → nombre ; null si illisible. */
function montantDe(v) {
  if (v === undefined || v === null) return null;
  let s = String(v).trim().replace(/[\s  €]/g, "").replace(/EUR$/i, "");
  if (!s) return null;
  let neg = false;
  if (/^\(.*\)$/.test(s)) { neg = true; s = s.slice(1, -1); }
  if (s.endsWith("-")) { neg = true; s = s.slice(0, -1); }
  if (s.includes(",") && s.includes(".")) {
    // le dernier séparateur est la décimale
    s = s.lastIndexOf(",") > s.lastIndexOf(".") ? s.replace(/\./g, "").replace(",", ".") : s.replace(/,/g, "");
  } else if (s.includes(",")) s = s.replace(",", ".");
  if (!/^[+-]?\d+(\.\d+)?$/.test(s)) return null;
  const n = Number(s);
  return Math.round((neg ? -n : n) * 100) / 100;
}

/** « 05/12/2026 », « 2026-12-05 », « 05-12-2026 », « 2026-12-05 14:03:11 », « 20261205 » → AAAA-MM-JJ. */
function dateDe(v) {
  const s = String(v || "").trim();
  let m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2}|\d{4})\b/.exec(s);
  if (m) {
    const an = m[3].length === 2 ? "20" + m[3] : m[3];
    return `${an}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
  }
  m = /^(\d{4})(\d{2})(\d{2})/.exec(s);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  return null;
}

/** Découpe une ligne CSV (guillemets gérés). */
function cellules(ligne, sep) {
  const out = [];
  let cur = "", q = false;
  for (let i = 0; i < ligne.length; i++) {
    const c = ligne[i];
    if (q) {
      if (c === '"' && ligne[i + 1] === '"') { cur += '"'; i++; }
      else if (c === '"') q = false;
      else cur += c;
    } else if (c === '"') q = true;
    else if (c === sep) { out.push(cur.trim()); cur = ""; }
    else cur += c;
  }
  out.push(cur.trim());
  return out;
}

const ACCENTS = { à: "a", â: "a", ä: "a", é: "e", è: "e", ê: "e", ë: "e", î: "i", ï: "i", ô: "o", ö: "o", ù: "u", û: "u", ü: "u", ç: "c" };
const sansAccent = (s) => String(s).toLowerCase().replace(/[àâäéèêëîïôöùûüç]/g, (c) => ACCENTS[c]).trim();

/** Trouve l'index d'une colonne dont l'en-tête contient l'un des mots (par ordre de préférence). */
function colonne(entetes, mots, exclure = []) {
  for (const mot of mots) {
    const i = entetes.findIndex((h) => h.includes(mot) && !exclure.some((x) => h.includes(x)));
    if (i >= 0) return i;
  }
  return -1;
}

/** Nettoie un libellé bancaire (espaces multiples, préfixes « CARTE 05/12 », « PRLV SEPA »…). */
function nettoyerLibelle(s) {
  return String(s || "")
    .replace(/\s+/g, " ")
    .replace(/^(CARTE|CB|PAIEMENT PAR CARTE|PAIEMENT CB)\s*(X\d+\s*)?(\d{2}\/\d{2}(\/\d{2,4})?)?\s*/i, "")
    .replace(/^(PRLV SEPA|PRELEVEMENT SEPA|PRLV|VIR SEPA RECU|VIR SEPA|VIREMENT SEPA RECU|VIR INST|VIR)\s*(\/?\s*DE:?)?\s*/i, "")
    .trim()
    .slice(0, 200) || String(s || "").trim().slice(0, 200);
}

/** Lit un CSV. @returns {{ operations: any[], format: string } | { erreur: string }} */
function lireCsv(texte) {
  const lignes = String(texte).replace(/^﻿/, "").split(/\r?\n/).filter((l) => l.trim());
  if (lignes.length < 2) return { erreur: "Le fichier est vide ou ne contient pas d'opérations." };
  // En-tête : première ligne (parmi les 10 premières) qui contient une colonne de date.
  let iEntete = -1, sep = ";";
  for (let i = 0; i < Math.min(10, lignes.length); i++) {
    const l = sansAccent(lignes[i]);
    if (/date|started|completed/.test(l)) {
      sep = [";", ",", "\t"].sort((a, b) => lignes[i].split(b).length - lignes[i].split(a).length)[0];
      iEntete = i;
      break;
    }
  }
  if (iEntete < 0) return { erreur: "En-tête introuvable : le fichier doit avoir une ligne de titres (Date, Libellé, Montant…)." };
  const entetes = cellules(lignes[iEntete], sep).map(sansAccent);

  let format = "générique";
  if (entetes.includes("dateop") && entetes.includes("amount")) format = "Boursorama";
  else if (entetes.includes("started date") && entetes.includes("amount")) format = "Revolut";
  else if (entetes.some((h) => h.startsWith("amount (eur)")) || entetes.includes("payee")) format = "N26";
  else if (entetes.some((h) => h.includes("transferwise id") || h === "transferwise id")) format = "Wise";

  const iDate = colonne(entetes, ["dateop", "date operation", "date d'operation", "completed date", "started date", "date de l'operation", "date"], ["valeur", "value"]);
  const iLib = colonne(entetes, ["label", "libelle", "description", "payee", "beneficiaire", "intitule", "nature", "merchant", "detail"]);
  const iLib2 = colonne(entetes, ["payment reference", "comment", "reference", "note"]);
  const iMontant = colonne(entetes, ["amount (eur)", "amount", "montant"], ["fee", "frais", "original"]);
  const iDebit = colonne(entetes, ["debit"]);
  const iCredit = colonne(entetes, ["credit"]);
  const iFrais = colonne(entetes, ["fee", "frais"]);
  const iEtat = colonne(entetes, ["state", "etat", "statut"]);
  const iDevise = colonne(entetes, ["currency", "devise"]);
  if (iDate < 0 || (iMontant < 0 && iDebit < 0 && iCredit < 0)) {
    return { erreur: "Colonnes de date ou de montant introuvables. Exporte le relevé en CSV depuis le site de ta banque." };
  }

  const operations = [];
  const vus = {};
  let ignorees = 0;
  for (let i = iEntete + 1; i < lignes.length; i++) {
    const c = cellules(lignes[i], sep);
    if (c.length < 2) continue;
    const date = dateDe(c[iDate]);
    if (!date) { ignorees++; continue; }
    if (iEtat >= 0 && /revert|declined|failed|annul|refus|pending/i.test(c[iEtat] || "")) { ignorees++; continue; }
    if (iDevise >= 0 && c[iDevise] && !/^eur$/i.test(c[iDevise])) { ignorees++; continue; }
    let montant;
    if (iMontant >= 0 && c[iMontant] !== undefined && c[iMontant] !== "") montant = montantDe(c[iMontant]);
    else {
      const d = montantDe(c[iDebit]), cr = montantDe(c[iCredit]);
      montant = cr ? Math.abs(cr) : d ? -Math.abs(d) : null;
    }
    if (montant === null || montant === 0) { ignorees++; continue; }
    const frais = iFrais >= 0 ? montantDe(c[iFrais]) : null;
    if (frais) montant = Math.round((montant - Math.abs(frais)) * 100) / 100;
    const brut = [iLib >= 0 ? c[iLib] : "", iLib2 >= 0 ? c[iLib2] : ""].filter(Boolean).join(" · ");
    const cle = `${date}|${montant}|${sansAccent(brut)}`;
    vus[cle] = (vus[cle] || 0) + 1; // deux opérations identiques le même jour restent distinctes
    operations.push({ date, libelle: nettoyerLibelle(brut) || "Opération", brut: brut.slice(0, 300), montant, ext_id: "c" + empreinte(cle + "#" + vus[cle]) });
  }
  if (!operations.length) return { erreur: "Aucune opération lisible dans ce fichier." };
  return { operations, format, ignorees };
}

/** Lit un OFX/QFX (SGML ou XML). */
function lireOfx(texte) {
  const blocs = String(texte).split(/<STMTTRN>/i).slice(1);
  const val = (b, tag) => {
    const m = new RegExp(`<${tag}>([^<\\r\\n]*)`, "i").exec(b);
    return m ? m[1].trim() : "";
  };
  const operations = [];
  for (const b of blocs) {
    const date = dateDe(val(b, "DTPOSTED"));
    const montant = montantDe(val(b, "TRNAMT"));
    if (!date || montant === null || montant === 0) continue;
    const brut = [val(b, "NAME"), val(b, "MEMO")].filter(Boolean).join(" · ");
    const fitid = val(b, "FITID");
    operations.push({ date, libelle: nettoyerLibelle(brut) || "Opération", brut: brut.slice(0, 300), montant, ext_id: "o" + empreinte(fitid || `${date}|${montant}|${brut}`) });
  }
  if (!operations.length) return { erreur: "Aucune opération lisible dans ce fichier OFX." };
  const mSolde = /<LEDGERBAL>[\s\S]*?<BALAMT>([^<\r\n]*)/i.exec(texte);
  const solde = mSolde ? montantDe(mSolde[1]) : null;
  return { operations, format: "OFX", solde };
}

/** Point d'entrée : détecte le format. */
function lire(texte) {
  const t = String(texte || "");
  if (t.length > 8 * 1024 * 1024) return { erreur: "Fichier trop gros (8 Mo au plus)." };
  if (/<OFX>|OFXHEADER/i.test(t)) return lireOfx(t);
  return lireCsv(t);
}

/**
 * Aperçu avant import : nouvelles opérations et doublons.
 * @param {any[]} operations
 * @param {string[]} dejaLa  ext_id déjà enregistrés sur ce compte
 */
function apercu(operations, dejaLa) {
  const deja = new Set(dejaLa);
  const nouvelles = operations.filter((o) => !deja.has(o.ext_id));
  const dates = operations.map((o) => o.date).sort();
  const somme = (l, f) => Math.round(l.filter(f).reduce((s, o) => s + o.montant, 0) * 100) / 100;
  return {
    total: operations.length,
    nouvelles: nouvelles.length,
    doublons: operations.length - nouvelles.length,
    de: dates[0],
    a: dates[dates.length - 1],
    entrees: somme(nouvelles, (o) => o.montant > 0),
    sorties: somme(nouvelles, (o) => o.montant < 0),
    exemples: nouvelles.slice(0, 5),
  };
}

module.exports = { lire, lireCsv, lireOfx, apercu, montantDe, dateDe, nettoyerLibelle, empreinte };
