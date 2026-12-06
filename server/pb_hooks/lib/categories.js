// Catégories des opérations bancaires et classement automatique par mots-clés du libellé.
// Les règles de l'utilisateur (« toujours ranger X dans Y ») passent avant les règles intégrées.
// Fonctions pures, testées par `npm test`.

const CATEGORIES = [
  // groupe : revenus | essentiel | vie | loisirs | epargne | autre
  { cle: "salaire", nom: "Salaire", emoji: "💼", groupe: "revenus" },
  { cle: "aides", nom: "Aides et remboursements", emoji: "🧾", groupe: "revenus" },
  { cle: "autres_revenus", nom: "Autres revenus", emoji: "💶", groupe: "revenus" },
  { cle: "logement", nom: "Logement (loyer, charges)", emoji: "🏠", groupe: "essentiel" },
  { cle: "energie", nom: "Énergie et eau", emoji: "💡", groupe: "essentiel" },
  { cle: "courses", nom: "Courses", emoji: "🛒", groupe: "essentiel" },
  { cle: "transport", nom: "Transport et voiture", emoji: "🚗", groupe: "essentiel" },
  { cle: "sante", nom: "Santé", emoji: "🩺", groupe: "essentiel" },
  { cle: "assurances", nom: "Assurances", emoji: "🛡️", groupe: "essentiel" },
  { cle: "telecom", nom: "Téléphone et internet", emoji: "📱", groupe: "essentiel" },
  { cle: "impots", nom: "Impôts et taxes", emoji: "🏛️", groupe: "essentiel" },
  { cle: "enfants", nom: "Enfants et école", emoji: "🎒", groupe: "essentiel" },
  { cle: "credit", nom: "Remboursement de crédit", emoji: "🏦", groupe: "essentiel" },
  { cle: "restaurants", nom: "Restaurants et livraisons", emoji: "🍜", groupe: "vie" },
  { cle: "shopping", nom: "Shopping", emoji: "🛍️", groupe: "vie" },
  { cle: "maison", nom: "Maison et bricolage", emoji: "🛠️", groupe: "vie" },
  { cle: "abonnements", nom: "Abonnements", emoji: "📺", groupe: "loisirs" },
  { cle: "loisirs", nom: "Loisirs et sorties", emoji: "🎟️", groupe: "loisirs" },
  { cle: "voyages", nom: "Voyages", emoji: "✈️", groupe: "loisirs" },
  { cle: "cadeaux", nom: "Cadeaux et dons", emoji: "🎁", groupe: "loisirs" },
  { cle: "especes", nom: "Retraits d'espèces", emoji: "💵", groupe: "autre" },
  { cle: "frais_bancaires", nom: "Frais bancaires", emoji: "🧮", groupe: "autre" },
  { cle: "epargne", nom: "Épargne et placements", emoji: "🐷", groupe: "epargne" },
  { cle: "transfert", nom: "Virement entre mes comptes", emoji: "🔁", groupe: "autre" },
  { cle: "divers", nom: "À classer", emoji: "❓", groupe: "autre" },
];
const PAR_CLE = Object.fromEntries(CATEGORIES.map((c) => [c.cle, c]));

// Mots-clés (en minuscules, sans accents) → catégorie. Le premier qui correspond gagne.
const REGLES = [
  ["salaire", ["salaire", "paie ", "remuneration", "net a payer"]],
  ["credit", ["echeance pret", "ech pret", "remboursement pret", "credit immo", "cofidis", "cetelem", "sofinco", "oney", "floa", "pret perso"]],
  ["aides", ["caf ", "c.a.f", "cpam", "ameli", "remboursement", "rembt", "dgfip rembt", "pole emploi", "france travail", "mutuelle rbt"]],
  ["impots", ["dgfip", "impot", "tresor public", "taxe fonciere", "taxe habitation", "amende", "antai"]],
  ["epargne", ["livret", "assurance vie", "assurance-vie", "pea ", "epargne", "versement programme", "trade republic", "boursobank pea", "yomoni", "linxea"]],
  ["logement", ["loyer", "foncia", "nexity", "syndic", "charges copro", "agence immo", "citya", "orpi gestion"]],
  ["energie", ["edf", "engie", "totalenergies electricite", "total energies", "ekwateur", "eau ", "veolia", "suez", "saur", "gaz "]],
  ["telecom", ["free mobile", "free telecom", "freebox", "orange", "sosh", "sfr", "red by sfr", "bouygues", "b&you", "prixtel"]],
  ["assurances", ["assurance", "maif", "macif", "matmut", "gmf", "axa", "allianz", "groupama", "mma ", "april", "alan ", "harmonie", "mgen", "luko"]],
  ["sante", ["pharmacie", "pharma", "doctolib", "medecin", "dentiste", "opticien", "laboratoire", "kine", "hopital", "clinique", "dr "]],
  ["abonnements", ["netflix", "spotify", "deezer", "disney", "canal+", "prime video", "amazon prime", "apple.com", "icloud", "google storage", "youtube", "chatgpt", "openai", "anthropic", "claude.ai", "dazn", "molotov", "playstation", "xbox", "nintendo"]],
  ["restaurants", ["uber eats", "ubereats", "deliveroo", "just eat", "mcdonald", "burger king", "kfc", "starbucks", "restaurant", "brasserie", "pizz", "sushi", "pho ", "bistro", "cafe ", "boulangerie", "paul ", "o'tacos", "subway"]],
  ["courses", ["carrefour", "leclerc", "auchan", "lidl", "aldi", "intermarche", "super u", "hyper u", "systeme u", "monoprix", "franprix", "casino", "picard", "grand frais", "biocoop", "naturalia", "netto", "spar", "tang freres", "paris store", "asia market", "marche"]],
  ["transport", ["sncf", "ouigo", "ratp", "tcl ", "rtm ", "uber", "bolt", "heetch", "blablacar", "total ", "esso", "shell", "bp ", "avia", "intermarche carbu", "station", "peage", "vinci autoroute", "sanef", "aprr", "asf ", "parking", "indigo", "effia", "norauto", "feu vert", "midas", "speedy", "controle technique"]],
  ["enfants", ["ecole", "cantine", "creche", "nounou", "pajemploi", "periscolaire", "college", "lycee", "jouet", "king jouet", "la grande recre", "vertbaudet", "okaidi", "cyrillus"]],
  ["maison", ["ikea", "leroy merlin", "castorama", "brico", "conforama", "but ", "maisons du monde", "darty", "boulanger", "action ", "gifi", "la foir'fouille"]],
  ["shopping", ["amazon", "amzn", "fnac", "cdiscount", "zalando", "decathlon", "kiabi", "h&m", "zara", "uniqlo", "primark", "sephora", "aliexpress", "temu", "shein", "vinted", "leboncoin", "apple store"]],
  ["voyages", ["airbnb", "booking", "hotel", "air france", "vietnam airlines", "easyjet", "ryanair", "transavia", "expedia", "opodo", "hertz", "europcar", "sixt"]],
  ["loisirs", ["cinema", "pathe", "ugc", "gaumont", "fnac spectacles", "ticketmaster", "musee", "parc", "piscine", "salle de sport", "basic fit", "fitness", "steam", "epic games"]],
  ["especes", ["retrait", "dab ", "atm ", "withdrawal", "cash"]],
  ["frais_bancaires", ["frais", "cotisation carte", "commission", "agios", "fee "]],
  ["cadeaux", ["cadeau", "don ", "leetchi", "lydia cagnotte", "unicef", "croix rouge", "restos du coeur"]],
];

const ACCENTS = { à: "a", â: "a", ä: "a", é: "e", è: "e", ê: "e", ë: "e", î: "i", ï: "i", ô: "o", ö: "o", ù: "u", û: "u", ü: "u", ç: "c" };
const normaliser = (s) => " " + String(s || "").toLowerCase().replace(/[àâäéèêëîïôöùûüç]/g, (c) => ACCENTS[c]).replace(/\s+/g, " ").trim() + " ";

/**
 * Catégorie d'une opération.
 * @param {{ libelle: string, brut?: string, montant: number }} op
 * @param {{ motif: string, categorie: string }[]} reglesPerso  règles de l'utilisateur
 */
function categoriser(op, reglesPerso = []) {
  const t = normaliser(`${op.libelle} ${op.brut || ""}`);
  for (const r of reglesPerso) {
    const m = normaliser(r.motif).trim();
    if (m && t.includes(m) && PAR_CLE[r.categorie]) return r.categorie;
  }
  if (/ vir(ement)? (interne|vers|de|depuis) (mon|ma|livret|compte)/.test(t) || /virement interne/.test(t)) return "transfert";
  for (const [cle, mots] of REGLES) {
    if (mots.some((m) => t.includes(m.endsWith(" ") ? " " + m : m))) {
      // Une rentrée d'argent n'est pas une dépense de cette catégorie (sauf remboursement)
      if (op.montant > 0 && PAR_CLE[cle].groupe !== "revenus" && cle !== "epargne" && cle !== "transfert") return "aides";
      return cle;
    }
  }
  return op.montant > 0 ? "autres_revenus" : "divers";
}

/** Motif proposé pour une règle « toujours » : le début significatif du libellé. */
function motifDe(libelle) {
  return normaliser(libelle).trim().replace(/\d{2}\/\d{2}(\/\d{2,4})?/g, "").replace(/\b\d{4,}\b/g, "").replace(/\s+/g, " ").trim().split(" ").slice(0, 3).join(" ").slice(0, 40);
}

module.exports = { CATEGORIES, PAR_CLE, categoriser, motifDe, normaliser };
