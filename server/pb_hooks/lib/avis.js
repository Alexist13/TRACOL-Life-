// Avis de l'IA sur l'alimentation de la semaine : le NAS calcule tous les chiffres, l'IA (PC ou
// Claude) les commente et propose des conseils. Chaque nombre cité par l'IA est vérifié contre les
// faits ; un nombre inventé est signalé. Fonctions pures, testées par `npm test`.

const LIBELLES = { proteines: "protéines (paumes)", legumes: "légumes (poings)", feculents: "féculents/fruits (mains)", gras: "matières grasses (pouces)", plaisir: "plaisir (unités)" };
const fr = (x) => String(Math.round(x * 10) / 10).replace(".", ",");

const CONSIGNE = `Tu es un coach en nutrition bienveillant et concret. Tu parles à Alexis, en français, en le tutoyant.
Il note ses repas avec la méthode de la main (portions) ; sa cuisine est familiale, française et vietnamienne.
On te donne des FAITS calculés par son application. Règles :
- Utilise uniquement les chiffres présents dans les faits ; n'invente aucun chiffre (ni calories, ni poids, ni pourcentage).
- Commence par un avis général de 2 ou 3 phrases (ce qui va bien, ce qui coince).
- Puis donne 3 conseils au plus, concrets et faciles (un plat, un geste, un échange), adaptés à sa cuisine, en puces commençant par « - ».
- Les calories sont des estimations : ne les présente jamais comme exactes.
- Pas de diagnostic médical, pas de régime extrême, pas de jugement.
- 150 mots au plus.`;

/**
 * Faits de la semaine, en texte, et liste des nombres autorisés.
 * @param {{ semaine: any, cibles: Record<string, number>, poids: any, objectif: any, energie: any }} d
 */
function faits(d) {
  const l = [];
  const s = d.semaine || {};
  l.push(`Période : les 7 derniers jours ; repas notés ${s.joursSaisis || 0} jour(s) sur 7.`);
  if (s.joursSaisis) {
    if (s.scoreMoyen != null) l.push(`Score d'équilibre moyen : ${s.scoreMoyen}/100.`);
    if (s.kcalMoyen != null) l.push(`Calories estimées : environ ${s.kcalMoyen} kcal par jour noté.`);
    for (const [t, nom] of Object.entries(LIBELLES)) {
      const v = s.portions && s.portions[t];
      if (v != null && d.cibles && d.cibles[t] != null) l.push(`Portions de ${nom} : ${fr(v)} par jour en moyenne, cible ${fr(d.cibles[t])}.`);
    }
    if (s.alcool) l.push(`Alcool : ${fr(s.alcool)} verre(s) sur la semaine.`);
    if (s.repasExterieur) l.push(`Repas au restaurant ou à la cantine : ${s.repasExterieur}.`);
    for (const e of s.ecarts || []) l.push(`Écart : ${e.texte}`);
  }
  const p = d.poids || {};
  if (p.dernier) l.push(`Dernière pesée : ${fr(p.dernier.poids)} kg.`);
  if (p.tendance != null) l.push(`Poids tendance (moyenne lissée) : ${fr(p.tendance)} kg${p.variation7 != null ? ` ; évolution sur 7 jours : ${p.variation7 > 0 ? "+" : ""}${fr(p.variation7)} kg` : ""}.`);
  const o = d.objectif;
  if (o && o.cible) l.push(`Objectif : ${fr(o.cible)} kg, au rythme de ${fr(o.kgSemaine)} kg par semaine${o.reste != null ? ` ; il reste ${fr(o.reste)} kg` : ""}.`);
  const en = d.energie;
  if (en && !en.manque) {
    l.push(`Besoin estimé pour garder son poids : environ ${en.entretien} kcal par jour.`);
    if (en.cible != null) l.push(`Repère pour son objectif : environ ${en.cible} kcal par jour.`);
  }
  const texte = l.join("\n");
  return { texte, nombres: nombresDe(texte) };
}

/** Nombres d'un texte, normalisés (« 2 200 » → 2200, « 0,5 » → 0.5). */
function nombresDe(texte) {
  const out = [];
  const re = /\d{1,3}(?:[  ]\d{3})+(?:[.,]\d+)?|\d+(?:[.,]\d+)?/g;
  let m;
  while ((m = re.exec(String(texte)))) out.push(Number(m[0].replace(/[  ]/g, "").replace(",", ".")));
  return out;
}

/**
 * Nombres cités par l'IA absents des faits (on tolère les petites quantités de conseils : ≤ 10).
 * @returns {number[]}
 */
function nonVerifies(reponse, autorises) {
  const ok = new Set(autorises.map((x) => Math.round(x * 10) / 10));
  return [...new Set(nombresDe(reponse))].filter((x) => x > 10 && !ok.has(Math.round(x * 10) / 10));
}

function requeteOllama(modele, texteFaits) {
  return {
    model: modele,
    stream: false,
    think: "low",
    keep_alive: "5m",
    options: { temperature: 0.3, num_ctx: 8192 },
    messages: [
      { role: "system", content: CONSIGNE },
      { role: "user", content: `Faits de la semaine :\n${texteFaits}\n\nDonne ton avis et tes conseils.` },
    ],
  };
}

function requeteClaude(modele, texteFaits) {
  return {
    model: modele,
    max_tokens: 1500,
    system: CONSIGNE,
    output_config: { effort: "low" },
    fallbacks: "default",
    messages: [{ role: "user", content: `Faits de la semaine :\n${texteFaits}\n\nDonne ton avis et tes conseils.` }],
  };
}

/** Nettoie la réponse (pas de Markdown lourd, longueur bornée). */
function nettoyer(t) {
  return String(t || "")
    .replace(/\*\*(.+?)\*\*/g, "$1")
    .replace(/^#+\s*/gm, "")
    .replace(/^\s*[*•]\s+/gm, "- ")
    .trim()
    .slice(0, 2000);
}

module.exports = { CONSIGNE, faits, nombresDe, nonVerifies, requeteOllama, requeteClaude, nettoyer };
