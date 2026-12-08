const test = require("node:test");
const assert = require("node:assert/strict");
const V = require("../pb_hooks/lib/vision.js");

test("base64 : identique à l'encodage de Node", () => {
  for (const s of ["", "a", "ab", "abc", "abcd", "Phở gà 🍜", "\u0000ÿ\u0080"]) {
    const octets = [...Buffer.from(s, "utf8")];
    assert.equal(V.base64(octets), Buffer.from(s, "utf8").toString("base64"));
  }
  const alea = Array.from({ length: 1000 }, (_, i) => (i * 37 + 11) % 256);
  assert.equal(V.base64(alea), Buffer.from(alea).toString("base64"));
});

test("réponse de l'IA : portions bornées et arrondies au demi", () => {
  const r = V.lireReponse('{"plats":"Bún bò","proteines":1.2,"legumes":"1,5","feculents":2.8,"gras":-1,"plaisir":20,"confiance":"bonne"}');
  assert.deepEqual(r, { description: "Bún bò", plats: "Bún bò", confiance: "bonne", portions: { proteines: 1, legumes: 1.5, feculents: 3, gras: 0, plaisir: 8 } });
});

test("réponse de l'IA entourée de texte : le JSON est retrouvé", () => {
  const r = V.lireReponse('Voici : {"plats":"riz","proteines":0,"legumes":0,"feculents":1,"gras":0,"plaisir":0,"confiance":"x"} merci');
  assert.equal(r.portions.feculents, 1);
  assert.equal(r.confiance, "faible");
});

test("réponse illisible ou vide : erreur claire", () => {
  assert.throws(() => V.lireReponse("pas du json"), /illisible/);
  assert.throws(() => V.lireReponse('{"plats":"?","proteines":0,"legumes":0,"feculents":0,"gras":0,"plaisir":0}'), /aucun aliment/);
});

test("requête Ollama : image jointe, sortie structurée, mémoire libérée vite", () => {
  const q = V.requete("qwen2.5vl:7b", "AAAA");
  assert.equal(q.model, "qwen2.5vl:7b");
  assert.equal(q.stream, false);
  assert.deepEqual(q.messages[1].images, ["AAAA"]);
  assert.equal(q.format, V.SCHEMA);
  assert.equal(q.keep_alive, "2m");
});

test("texte de notification", () => {
  assert.equal(
    V.texteProposition({ plats: "Phở gà", portions: { proteines: 1, legumes: 2, feculents: 1.5, gras: 0, plaisir: 0 } }),
    "Phở gà → 1 paume, 2 poings, 1,5 main. Touche pour vérifier et valider.",
  );
});

test("requête Claude : image en base64, JSON imposé, effort bas, repli automatique", () => {
  const q = V.requeteClaude("claude-opus-5-5", "AAAA");
  assert.equal(q.model, "claude-opus-5-5");
  assert.equal(q.messages[0].content[0].source.data, "AAAA");
  assert.equal(q.messages[0].content[0].source.media_type, "image/jpeg");
  assert.equal(q.output_config.format.type, "json_schema");
  assert.equal(q.output_config.format.schema.additionalProperties, false);
  assert.equal(q.output_config.effort, "low");
  assert.equal(q.fallbacks, "default");
  assert.equal(q.temperature, undefined); // refusé par la version 2026-10-21 de l'API
});

test("réponse Claude : texte JSON, refus et réponse coupée", () => {
  const ok = { stop_reason: "end_turn", content: [{ type: "fallback" }, { type: "text", text: '{"plats":"phở"}' }] };
  assert.equal(V.texteClaude(ok), '{"plats":"phở"}');
  assert.throws(() => V.texteClaude({ stop_reason: "refusal", content: [] }), /refusé/);
  assert.throws(() => V.texteClaude({ stop_reason: "max_tokens", content: [] }), /incomplète/);
});

test("description : lue depuis la réponse de la photo, nettoyée", () => {
  const r = V.lireReponse('{"description":"  Bol de  phở au bœuf :\\n 150 g de nouilles ","proteines":1,"legumes":1,"feculents":1.5,"gras":0,"plaisir":0,"confiance":"moyenne"}');
  assert.equal(r.description, "Bol de phở au bœuf : 150 g de nouilles");
});

test("estimation depuis une description : requêtes Ollama et Claude sans image, portions seulement", () => {
  const q = V.requeteTexte("qwen2.5vl:7b", "2 œufs au plat et une tartine beurrée");
  assert.equal(q.model, "qwen2.5vl:7b");
  assert.equal(q.messages[1].content, "Repas : 2 œufs au plat et une tartine beurrée");
  assert.equal(q.messages[1].images, undefined);
  assert.ok(!("description" in q.format.properties));
  const c = V.requeteClaudeTexte("claude-opus-5-5", "salade");
  assert.equal(c.output_config.format.schema.additionalProperties, false);
  assert.equal(typeof c.messages[0].content, "string");
  const r = V.lireReponse('{"proteines":2,"legumes":0,"feculents":1,"gras":1,"plaisir":0,"confiance":"bonne"}');
  assert.equal(r.description, "");
  assert.deepEqual(r.portions, { proteines: 2, legumes: 0, feculents: 1, gras: 1, plaisir: 0 });
});
