<script>
  import { onMount } from "svelte";
  import { page } from "$app/state";
  import { goto } from "$app/navigation";
  import { errMsg } from "#lib/pb.js";
  import { aujourdhui, libelleJour, typeSelonHeure } from "#lib/jour.js";
  import { PORTIONS, TYPES_REPAS, LIEUX, repasApi, platsApi, photoApi, reduirePhoto, fmt } from "#lib/alimentation.js";
  import Compteur from "#lib/Compteur.svelte";

  const id = page.url.searchParams.get("id");

  let jour = $state(page.url.searchParams.get("jour") || aujourdhui());
  let type = $state(typeSelonHeure(new Date().getHours()));
  let lieu = $state("maison");
  /** @type {Record<string, number>} */
  let portions = $state({ proteines: 0, legumes: 0, feculents: 0, gras: 0, plaisir: 0 });
  let faim = $state(0);
  let energie = $state(0);
  let note = $state("");
  /** Description du repas : écrite, ou proposée d'après la photo ; c'est elle qui sert à estimer. */
  let description = $state("");
  let descEstimee = $state(""); // description au moment de la dernière estimation
  /** @type {{ kcal: Record<string, number>, coef: number } | null} */
  let calories = $state(null);
  /** Plats ajoutés à ce repas (avec leur quantité), pour pouvoir les retirer. @type {{ plat: any, mult: number, nouveau: boolean }[]} */
  let ajouts = $state([]);
  /** @type {any[]} */
  let plats = $state([]);
  let mult = $state(1);
  let tousLesPlats = $state(false);
  let ressenti = $state(false);
  let aide = $state(false);
  let nomPlat = $state("");
  let erreur = $state("");
  let enCours = $state(false);
  let pret = $state(!id);

  // Photo de l'assiette : l'IA du PC propose, tu valides.
  /** @type {File | null} */
  let photo = $state(null);
  let apercu = $state("");
  /** @type {any} */
  let analyse = $state(null);
  /** @type {"" | "attente" | "proposee" | "validee" | "echec"} */
  let analyseEtat = $state("");
  let analyseEnCours = $state(false);
  let iaMessage = $state("");
  let photoB64 = "";
  let choixClaude = $state(false); // PC éteint : proposer Claude (en ligne) ?
  /** @type {any} */
  let ia = $state(null);
  const CONFIANCE = { faible: "à vérifier de près", moyenne: "plutôt fiable", bonne: "fiable" };

  /** @param {Event} ev */
  async function choisirPhoto(ev) {
    const f = /** @type {HTMLInputElement} */ (ev.currentTarget).files?.[0];
    if (!f) return;
    erreur = iaMessage = "";
    analyseEnCours = true;
    try {
      const r = await reduirePhoto(f);
      photo = r.fichier;
      apercu = r.apercu;
      photoB64 = r.base64;
      recevoir(await photoApi.analyser(r.base64));
    } catch (e) {
      erreur = errMsg(e);
    } finally {
      analyseEnCours = false;
    }
  }

  /** @param {any} rep */
  function recevoir(rep) {
    choixClaude = false;
    if (rep.proposition) {
      analyse = rep.proposition;
      analyseEtat = "proposee";
      iaMessage = "";
      for (const p of PORTIONS) portions[p.cle] = rep.proposition.portions[p.cle] || 0;
      // Photo : la description proposée remplace la précédente (sauf si tu l'as modifiée depuis).
      if (rep.proposition.description && rep.proposition.depuis !== "description" && (!description.trim() || description === descEstimee)) description = rep.proposition.description;
      descEstimee = description;
    } else {
      analyseEtat = "attente";
      iaMessage = rep.message;
      choixClaude = !!rep.choix;
    }
  }

  /** Estime les portions (et donc les calories) à partir de la description. */
  async function estimer(moteur = "auto") {
    erreur = iaMessage = "";
    analyseEnCours = true;
    try {
      recevoir(await photoApi.estimer(description.trim(), moteur));
    } catch (e) {
      erreur = errMsg(e);
    } finally {
      analyseEnCours = false;
    }
  }

  /** PC éteint : tout de suite avec Claude (en ligne : la description, ou la photo s'il n'y en a pas). */
  async function avecClaude() {
    if (description.trim().length >= 3) return estimer("claude");
    erreur = "";
    analyseEnCours = true;
    try {
      recevoir(id && !photoB64 ? await photoApi.analyserRepas(id, "claude") : await photoApi.analyser(photoB64, "claude"));
    } catch (e) {
      erreur = errMsg(e);
    } finally {
      analyseEnCours = false;
    }
  }

  onMount(async () => {
    try {
      plats = await platsApi.tous();
      photoApi.etat().then((x) => (ia = x)).catch(() => {});
      repasApi.bilan(jour).then((b) => b.kcalParPortion && (calories = { kcal: b.kcalParPortion, coef: b.coefGrasExterieur || 1.25 })).catch(() => {});
      if (id) {
        const r = await repasApi.lire(id);
        jour = r.jour;
        type = r.type;
        lieu = r.lieu;
        for (const p of PORTIONS) portions[p.cle] = r[p.cle] || 0;
        faim = r.faim || 0;
        energie = r.energie || 0;
        note = r.note || "";
        description = r.description || r.analyse?.description || r.analyse?.plats || "";
        descEstimee = description;
        ajouts = (r.expand?.plats || []).map((plat) => ({ plat, mult: 1, nouveau: false }));
        ressenti = faim > 0 || energie > 0;
        apercu = photoApi.url(r);
        analyseEtat = r.analyse_etat || "";
        analyse = r.analyse || null;
        // Portions proposées après coup (le PC était éteint) : on les pré-remplit, à valider.
        if (analyseEtat === "proposee" && analyse?.portions && PORTIONS.every((p) => !portions[p.cle])) {
          for (const p of PORTIONS) portions[p.cle] = analyse.portions[p.cle] || 0;
        }
        if (analyseEtat === "attente") iaMessage = "En attente d'estimation : elle sera faite dès que le PC (Ollama) sera allumé.";
        if (analyseEtat === "echec") iaMessage = "L'IA n'a pas pu estimer ce repas : corrige la description et réessaie, ou note les portions toi-même.";
      }
    } catch (e) {
      erreur = errMsg(e);
    } finally {
      pret = true;
    }
  });

  const visibles = $derived(tousLesPlats ? plats : plats.slice(0, 6));
  const vide = $derived(PORTIONS.every((p) => !portions[p.cle]));
  const descModifiee = $derived(description.trim().length >= 3 && description.trim() !== descEstimee.trim());
  const kcalRepas = $derived(
    calories ? Math.round(PORTIONS.reduce((t, p) => t + (portions[p.cle] || 0) * (calories.kcal[p.cle] || 0) * (p.cle === "gras" && (lieu === "restaurant" || lieu === "cantine") ? calories.coef : 1), 0)) : null,
  );

  function ajouterPlat(plat) {
    for (const p of PORTIONS) portions[p.cle] = Math.round((portions[p.cle] + (plat[p.cle] || 0) * mult) * 10) / 10;
    ajouts.push({ plat, mult, nouveau: true });
    mult = 1;
  }

  function retirerPlat(i) {
    const { plat, mult: m } = ajouts[i];
    for (const p of PORTIONS) portions[p.cle] = Math.max(0, Math.round((portions[p.cle] - (plat[p.cle] || 0) * m) * 10) / 10);
    ajouts.splice(i, 1);
  }

  /** @param {SubmitEvent} ev */
  async function enregistrer(ev) {
    ev.preventDefault();
    erreur = "";
    enCours = true;
    const data = {
      jour, type, lieu, ...portions, faim, energie, note: note.trim(), description: description.trim(),
      plats: [...new Set(ajouts.map((a) => a.plat.id))],
      source: apercu ? "photo" : ajouts.length ? "plat" : "manuel",
    };
    if (photo) data.photo = photo;
    if (analyseEtat) {
      // Enregistrer des portions proposées = les valider (même corrigées).
      data.analyse_etat = analyseEtat === "proposee" || (analyseEtat === "attente" && !vide) ? "validee" : analyseEtat;
      if (analyse) data.analyse = analyse;
    } else if (vide && description.trim().length >= 3) {
      data.analyse_etat = "attente"; // description seule, PC éteint : estimée plus tard
    }
    try {
      if (id) await repasApi.modifier(id, data);
      else await repasApi.creer(data);
      await Promise.all(ajouts.filter((a) => a.nouveau).map((a) => platsApi.utilise(a.plat)));
      if (nomPlat.trim()) await platsApi.creer({ nom: nomPlat.trim(), ...portions, utilisations: 1, derniere_utilisation: new Date().toISOString() });
      retour();
    } catch (e) {
      erreur = errMsg(e);
      enCours = false;
    }
  }

  async function supprimer() {
    if (!id || !confirm("Supprimer ce repas ?")) return;
    try {
      await repasApi.supprimer(id);
      retour();
    } catch (e) {
      erreur = errMsg(e);
    }
  }

  const retour = () => goto(jour === aujourdhui() ? "/alimentation" : `/alimentation?jour=${jour}`, { replaceState: true });
</script>

<svelte:head><title>{id ? "Modifier le repas" : "Nouveau repas"} · TRACOL Life</title></svelte:head>

<div class="entete">
  <button class="secondary" type="button" onclick={retour}>Annuler</button>
  <h1>{id ? "Modifier" : "Nouveau repas"}</h1>
  <span></span>
</div>
<p class="muted jour">{libelleJour(jour)}</p>

{#if pret}
<form onsubmit={enregistrer}>
  <section class="card photo">
    {#if apercu}<img src={apercu} alt="Photo du repas" />{/if}
    <label class="btn secondary prendre" class:charge={analyseEnCours}>
      {analyseEnCours ? "Analyse de l'assiette… (jusqu'à 1 min)" : apercu ? "📷 Changer la photo" : "📷 Prendre l'assiette en photo"}
      <input type="file" accept="image/*" onchange={choisirPhoto} disabled={analyseEnCours} hidden />
    </label>
    <label for="description" class="etiquette-desc">Description du repas</label>
    <textarea id="description" rows="3" maxlength="1000" bind:value={description} placeholder="ex. Un grand bol de bún bò avec beaucoup d'herbes, et un nem"></textarea>
    <p class="muted petit">{apercu ? "Proposée d'après la photo : corrige-la si besoin (quantités, sauce, cuisson…)." : "Pas de photo ? Décris ce que tu as mangé, avec les quantités si tu peux."}</p>
    <button type="button" class="block estimer" onclick={() => estimer()} disabled={analyseEnCours || description.trim().length < 3 || (!descModifiee && analyseEtat === "proposee")}>
      {analyseEnCours ? "Estimation…" : "✨ Estimer les portions et les calories"}
    </button>
    {#if descModifiee && analyseEtat === "proposee"}<p class="muted petit">Description modifiée : réestime pour mettre à jour les portions.</p>{/if}
    {#if analyseEtat === "proposee" && analyse}
      <p class="ia">{analyse.moteur === "claude" ? "☁️ Claude" : "🖥️ PC"} · portions estimées d'après {analyse.depuis === "description" ? "la description" : "la photo"} ({CONFIANCE[analyse.confiance] || "à vérifier"}). Vérifie et corrige ci-dessous, puis enregistre.</p>
    {:else if analyseEtat === "validee" && analyse}
      <p class="muted petit">{analyse.moteur === "claude" ? "☁️ Estimé par Claude" : "🖥️ Estimé par l'IA du PC"}, validé par toi.</p>
    {/if}
    {#if iaMessage}<p class="muted petit">{iaMessage}</p>{/if}
    {#if analyseEtat === "attente" && (choixClaude || (id && ia?.claude?.configure))}
      <button type="button" class="block secondary claude" onclick={avecClaude} disabled={analyseEnCours}>☁️ Estimer maintenant avec Claude (en ligne)</button>
      <p class="muted petit">{description.trim().length >= 3 ? "La description" : "La photo"} sera envoyée à Anthropic. Sinon, enregistre : le repas attendra le PC.</p>
    {/if}
    {#if !apercu && !description}<p class="muted petit">{ia?.preference === "claude" && ia?.claude?.configure ? "Estimé par Claude (en ligne)." : "Estimé par l'IA de ton PC si Ollama est allumé : rien ne quitte la maison."}</p>{/if}
  </section>

  <div class="choix" role="radiogroup" aria-label="Type de repas">
    {#each TYPES_REPAS as t (t.cle)}
      <button type="button" role="radio" aria-checked={type === t.cle} class:actif={type === t.cle} onclick={() => (type = t.cle)}>{t.nom}</button>
    {/each}
  </div>
  <div class="choix" role="radiogroup" aria-label="Lieu">
    {#each LIEUX as l (l.cle)}
      <button type="button" role="radio" aria-checked={lieu === l.cle} class:actif={lieu === l.cle} onclick={() => (lieu = l.cle)}>{l.nom}</button>
    {/each}
  </div>
  {#if lieu !== "maison"}<p class="muted petit">Au {lieu}, le gras est compté 25 % de plus (sauces, cuisson).</p>{/if}

  {#if plats.length}
    <section class="card">
      <div class="titre">
        <h2>Mes plats</h2>
        <div class="mult" role="radiogroup" aria-label="Quantité du plat">
          {#each [0.5, 1, 1.5, 2] as m (m)}
            <button type="button" role="radio" aria-checked={mult === m} class:actif={mult === m} onclick={() => (mult = m)}>×{fmt(m)}</button>
          {/each}
        </div>
      </div>
      <div class="plats">
        {#each visibles as plat (plat.id)}
          <button type="button" class="secondary plat" onclick={() => ajouterPlat(plat)}>{plat.favori ? "★ " : ""}{plat.nom}</button>
        {/each}
      </div>
      {#if plats.length > 6}
        <button type="button" class="lien" onclick={() => (tousLesPlats = !tousLesPlats)}>{tousLesPlats ? "Moins" : `Tous les plats (${plats.length})`}</button>
      {/if}
      {#if ajouts.length}
        <div class="ajoutes">
          {#each ajouts as a, i (i)}
            <span class="tag">{a.plat.nom}{a.mult !== 1 ? ` ×${fmt(a.mult)}` : ""}<button type="button" aria-label={`Retirer ${a.plat.nom}`} onclick={() => retirerPlat(i)}>✕</button></span>
          {/each}
        </div>
      {/if}
    </section>
  {/if}

  <section class="card">
    <div class="titre">
      <h2>Portions</h2>
      <button type="button" class="lien" onclick={() => (aide = !aide)} aria-expanded={aide}>{aide ? "Masquer l'aide" : "C'est quoi une portion ?"}</button>
    </div>
    {#if kcalRepas !== null && !vide}<p class="kcal">≈ {kcalRepas} kcal pour ce repas</p>{/if}
    {#each PORTIONS as p (p.cle)}
      <div class="portion">
        <div>
          <strong>{p.emoji} {p.nom}</strong>
          <span class="muted petit">{p.repere}</span>
          {#if aide}<span class="muted petit exemples">{p.exemples}</span>{/if}
        </div>
        <Compteur libelle={p.nom} pas={0.5} valeur={portions[p.cle]} onchange={(v) => (portions[p.cle] = v)} />
      </div>
    {/each}
  </section>

  <section class="card">
    <button type="button" class="lien" onclick={() => (ressenti = !ressenti)} aria-expanded={ressenti}>{ressenti ? "▾" : "▸"} Faim, énergie, note</button>
    {#if ressenti}
      <p class="etiquette">Faim avant le repas</p>
      <div class="echelle" role="radiogroup" aria-label="Faim">
        {#each [1, 2, 3, 4, 5] as v (v)}
          <button type="button" role="radio" aria-checked={faim === v} class:actif={faim === v} onclick={() => (faim = faim === v ? 0 : v)}>{v}</button>
        {/each}
      </div>
      <p class="muted petit">1 = pas faim · 5 = affamé</p>
      <p class="etiquette">Énergie après le repas</p>
      <div class="echelle" role="radiogroup" aria-label="Énergie">
        {#each [1, 2, 3, 4, 5] as v (v)}
          <button type="button" role="radio" aria-checked={energie === v} class:actif={energie === v} onclick={() => (energie = energie === v ? 0 : v)}>{v}</button>
        {/each}
      </div>
      <p class="muted petit">1 = lourd, fatigué · 5 = en forme</p>
      <label for="note">Note</label>
      <input id="note" bind:value={note} maxlength="500" placeholder="facultatif" />
    {/if}
  </section>

  {#if !id}
    <label for="nomplat">Enregistrer aussi comme plat <span class="muted">(facultatif)</span></label>
    <input id="nomplat" bind:value={nomPlat} maxlength="80" placeholder="ex. Phở gà de maman" />
  {/if}

  {#if erreur}<p class="error" role="alert">{erreur}</p>{/if}
  <button class="block enregistrer" type="submit" disabled={enCours || analyseEnCours || (vide && analyseEtat !== "attente" && description.trim().length < 3)}>{enCours ? "Enregistrement…" : "Enregistrer"}</button>
  {#if id}<button class="danger block" type="button" onclick={supprimer}>Supprimer ce repas</button>{/if}
</form>
{/if}

<style>
  .entete { display: grid; grid-template-columns: auto 1fr auto; align-items: center; gap: 8px; }
  .entete h1 { margin: 0; text-align: center; font-size: 1.25rem; }
  .entete span { width: 86px; }
  .jour { text-align: center; margin: 4px 0 14px; }
  .jour::first-letter { text-transform: uppercase; }

  .choix, .mult, .echelle { display: flex; gap: 6px; margin-bottom: 10px; }
  .choix button, .mult button, .echelle button {
    flex: 1; padding: 8px 4px; background: var(--card); color: var(--text); border: 1px solid var(--line); font-weight: 600;
  }
  .choix button.actif, .mult button.actif, .echelle button.actif { background: var(--primary); color: var(--on-primary); border-color: var(--primary); }
  .mult { margin: 0; gap: 4px; }
  .mult button { min-height: 36px; padding: 4px 8px; flex: 0 0 auto; font-size: 0.85rem; }

  .titre { display: flex; justify-content: space-between; align-items: center; gap: 8px; margin-bottom: 8px; }
  .titre h2 { margin: 0; }
  .plats { display: flex; flex-wrap: wrap; gap: 6px; }
  .plat { min-height: 40px; padding: 6px 12px; font-weight: 600; }
  .lien { background: none; color: var(--primary-strong); padding: 6px 0; min-height: 36px; font-weight: 600; }
  .ajoutes { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 10px; }
  .tag { display: inline-flex; align-items: center; gap: 4px; background: var(--primary-soft); color: var(--primary-strong); border-radius: 10px; padding: 2px 4px 2px 10px; font-weight: 600; font-size: 0.9rem; }
  .tag button { background: none; color: inherit; min-height: 32px; padding: 0 8px; }

  .portion { display: flex; justify-content: space-between; align-items: center; gap: 8px; padding: 8px 0; border-top: 1px solid var(--line); }
  .portion:first-of-type { border-top: 0; }
  .portion div { display: flex; flex-direction: column; min-width: 0; }
  .petit { font-size: 0.8rem; }
  .exemples { font-style: italic; }
  .etiquette { font-weight: 600; margin: 12px 0 6px; }
  .photo img { width: 100%; max-height: 260px; object-fit: cover; border-radius: 10px; margin-bottom: 8px; }
  .prendre { width: 100%; }
  .claude { margin-top: 8px; }
  .etiquette-desc { display: block; font-weight: 600; margin: 12px 0 6px; }
  textarea { width: 100%; box-sizing: border-box; font: inherit; resize: vertical; }
  .estimer { margin-top: 8px; }
  .kcal { font-weight: 700; color: var(--primary-strong); margin: 0 0 6px; }
  .prendre.charge { opacity: 0.7; }
  .ia { background: var(--primary-soft); color: var(--primary-strong); border-radius: 10px; padding: 8px 10px; margin: 8px 0 0; font-weight: 600; }
  .enregistrer { margin: 16px 0 10px; min-height: 52px; font-size: 1.05rem; }
</style>
