<script>
  import { errMsg } from "#lib/pb.js";
  import { aujourdhui, decaler, versJour } from "#lib/jour.js";
  import { PORTIONS, historiqueApi, fmt } from "#lib/alimentation.js";
  import Courbe from "#lib/Courbe.svelte";

  const auj = aujourdhui();
  let mode = $state("semaine");
  let fin = $state(auj); // dernier jour de la période affichée
  let d = $state(null);
  let erreur = $state("");
  let message = $state("");

  /** Période : 7 jours glissants, ou mois calendaire contenant `fin`. */
  const periode = $derived.by(() => {
    if (mode === "semaine") return { de: decaler(fin, -6), a: fin };
    const [y, m] = fin.split("-").map(Number);
    const dernier = versJour(new Date(y, m, 0));
    return { de: `${fin.slice(0, 7)}-01`, a: dernier > auj ? auj : dernier };
  });
  const titre = $derived.by(() => {
    if (mode === "mois") {
      const [y, m] = fin.split("-").map(Number);
      return new Date(y, m - 1, 1).toLocaleDateString("fr-FR", { month: "long", year: "numeric" });
    }
    return fin === auj ? "7 derniers jours" : `Du ${court(periode.de)} au ${court(periode.a)}`;
  });
  const court = (j) => { const [a, m, x] = j.split("-").map(Number); return new Date(a, m - 1, x).toLocaleDateString("fr-FR", { day: "numeric", month: "short" }); };

  $effect(() => {
    const { de, a } = periode;
    erreur = "";
    historiqueApi.lire(de, a).then((r) => (d = r)).catch((e) => (erreur = errMsg(e)));
  });

  function decalerPeriode(sens) {
    if (mode === "semaine") fin = decaler(fin, 7 * sens);
    else {
      const [y, m] = fin.split("-").map(Number);
      fin = versJour(new Date(y, m - 1 + sens + 1, 0)); // dernier jour du mois voisin
    }
    if (fin > auj) fin = auj;
  }

  function changerMode(m) {
    mode = m;
    fin = auj;
  }

  async function appliquer() {
    if (!d?.suggestion) return;
    try {
      await historiqueApi.reglages(d.suggestion.cibles);
      message = "Nouvelles cibles appliquées. On regarde le résultat dans 2 semaines.";
      d = await historiqueApi.lire(periode.de, periode.a);
    } catch (e) {
      erreur = errMsg(e);
    }
  }

  const serie = $derived(d ? d.jours.filter((j) => j.score != null).map((j) => ({ jour: j.jour, valeur: j.score })) : []);
  const nbJours = $derived(d ? d.jours.length : 7);
</script>

<svelte:head><title>Historique · TRACOL Life</title></svelte:head>

<p><a href="/alimentation">← Alimentation</a></p>
<h1>Comment j'ai mangé</h1>

<div class="onglets" role="tablist">
  <button type="button" role="tab" aria-selected={mode === "semaine"} class:actif={mode === "semaine"} onclick={() => changerMode("semaine")}>Semaine</button>
  <button type="button" role="tab" aria-selected={mode === "mois"} class:actif={mode === "mois"} onclick={() => changerMode("mois")}>Mois</button>
</div>

<div class="nav">
  <button type="button" class="secondary" onclick={() => decalerPeriode(-1)} aria-label="Période précédente">‹</button>
  <strong>{titre}</strong>
  <button type="button" class="secondary" onclick={() => decalerPeriode(1)} disabled={fin >= auj} aria-label="Période suivante">›</button>
</div>

{#if erreur}<p class="error">{erreur}</p>{/if}
{#if message}<p class="ok">{message}</p>{/if}

{#if d}
  <div class="grille">
    <section class="card">
      <h2>En bref</h2>
      <p>{d.resume.phrase}</p>
      {#if d.resume.kcalMoyen}<p class="muted">Environ {d.resume.kcalMoyen} kcal par jour noté (estimation).</p>{/if}
      {#if serie.length}
        <Courbe {serie} jours={nbJours} aujourdhui={periode.a} barres fmt={(v) => `${Math.round(v)}`} />
        <p class="muted petit">Score d'équilibre par jour, et moyenne sur 7 jours.</p>
      {/if}
    </section>

    <section class="card">
      <h2>Portions moyennes par jour</h2>
      {#if d.resume.joursSaisis}
        {#each PORTIONS as p}
          {@const v = d.resume.portions[p.cle]}
          {@const c = d.reglages.cibles[p.cle]}
          <div class="portion">
            <span>{p.emoji} {p.nom}</span>
            <span class:bas={p.cle === "legumes" || p.cle === "proteines" ? v < c : false} class:haut={p.cle !== "legumes" && p.cle !== "proteines" ? v > c : false}>{fmt(v)} / {fmt(c)}</span>
          </div>
        {/each}
      {:else}
        <p class="muted">Rien à moyenner.</p>
      {/if}
    </section>

    <section class="card">
      <h2>Ce qui revient</h2>
      {#if d.resume.ecarts.length}
        <ul>{#each d.resume.ecarts as e}<li>{e.texte}</li>{/each}</ul>
      {:else if d.resume.joursSaisis >= 3}
        <p>Aucun écart récurrent. 👍</p>
      {:else}
        <p class="muted">Il faut au moins 3 jours notés pour repérer des habitudes.</p>
      {/if}
    </section>

    {#if d.suggestion}
      <section class="card suggestion">
        <h2>Suggestion</h2>
        <p>{d.suggestion.texte}</p>
        <p class="muted">Rien n'est changé sans ton accord.</p>
        <button type="button" onclick={appliquer}>Appliquer ces cibles</button>
      </section>
    {/if}
  </div>
  <p class="liens"><a href="/alimentation/journal">📷 Voir tous mes repas et leurs photos</a> · <a href="/plus#portions">Régler mes cibles et kcal par portion</a></p>
{:else if !erreur}
  <p class="muted">Chargement…</p>
{/if}

<style>
  .onglets { display: flex; gap: 4px; margin: 8px 0; }
  .onglets button { background: transparent; color: inherit; border: 1px solid var(--line); border-radius: 18px; min-height: 36px; padding: 4px 14px; }
  .onglets button.actif { background: var(--primary); color: var(--on-primary); border-color: var(--primary); }
  .nav { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin: 8px 0 12px; }
  .nav strong { display: inline-block; }
  .nav strong::first-letter { text-transform: uppercase; }
  .nav button { min-width: 44px; }
  .portion { display: flex; justify-content: space-between; padding: 4px 0; border-bottom: 1px solid var(--line); }
  .bas, .haut { color: var(--warn); font-weight: 600; }
  .suggestion { border-color: var(--primary); }
  .petit { font-size: 0.8rem; }
  h2 { font-size: 1rem; margin: 0 0 6px; }
  ul { margin: 0; padding-left: 18px; }
  @media (min-width: 900px) {
    .grille { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
    .grille :global(.card) { margin: 0; }
  }
</style>
