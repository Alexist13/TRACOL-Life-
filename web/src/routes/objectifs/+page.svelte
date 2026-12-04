<script>
  import { onMount } from "svelte";
  import { goto } from "$app/navigation";
  import { errMsg } from "#lib/pb.js";
  import ObjectifPoids from "#lib/ObjectifPoids.svelte";
  import CarteObjectif from "#lib/CarteObjectif.svelte";
  import { objectifsApi, arbre, HORIZONS } from "#lib/objectifs.js";

  let liste = $state([]);
  let filtre = $state("tous");
  let voirFinis = $state(false);
  let erreur = $state("");
  let charge = $state(false);

  onMount(async () => {
    try {
      liste = await objectifsApi.tous();
    } catch (e) {
      erreur = errMsg(e);
    }
    charge = true;
  });

  const visibles = $derived(liste.filter((g) => voirFinis || g.etat === "en_cours"));
  const racines = $derived(arbre(visibles));
  const parHorizon = $derived(visibles.filter((g) => g.horizon === filtre));
  const finis = $derived(liste.filter((g) => g.etat !== "en_cours").length);
</script>

<svelte:head><title>Objectifs · TRACOL Life</title></svelte:head>

<div class="titre">
  <h1>Objectifs</h1>
  <button type="button" onclick={() => goto("/objectifs/objectif")}>+ Nouvel objectif</button>
</div>

{#if erreur}<p class="error">{erreur}</p>{/if}

<a class="card revue" href="/objectifs/revue">
  <strong>🎯 Revue de la semaine</strong>
  <span class="muted">15 minutes pour faire le point et choisir tes 3 priorités.</span>
</a>

<div class="onglets" role="tablist">
  <button type="button" role="tab" aria-selected={filtre === "tous"} class:actif={filtre === "tous"} onclick={() => (filtre = "tous")}>Tous</button>
  {#each HORIZONS as h}
    <button type="button" role="tab" aria-selected={filtre === h.cle} class:actif={filtre === h.cle} onclick={() => (filtre = h.cle)}>{h.nom}</button>
  {/each}
</div>

{#if !charge}
  <p class="muted">Chargement…</p>
{:else if !liste.length}
  <div class="card">
    <p>Aucun objectif pour l'instant.</p>
    <p class="muted">Commence par un objectif long terme (par exemple « Acheter une maison »), puis découpe-le en objectifs plus courts. Les étapes deviennent des tâches.</p>
  </div>
{:else if filtre === "tous"}
  {#each racines as g (g.id)}<CarteObjectif {g} />{/each}
{:else}
  {#each parHorizon as g (g.id)}<CarteObjectif {g} avecEnfants={false} />{:else}<p class="muted">Aucun objectif à cet horizon.</p>{/each}
{/if}
{#if finis}
  <label class="finis"><input type="checkbox" bind:checked={voirFinis} /> Voir les objectifs atteints ou abandonnés ({finis})</label>
{/if}

<h2>Poids</h2>
<ObjectifPoids />

<style>
  .titre { display: flex; justify-content: space-between; align-items: center; gap: 8px; flex-wrap: wrap; }
  .onglets { display: flex; gap: 4px; overflow-x: auto; margin: 12px 0; }
  .onglets button { flex: 0 0 auto; background: transparent; color: inherit; border: 1px solid var(--line); border-radius: 18px; min-height: 36px; padding: 4px 12px; }
  .onglets button.actif { background: var(--primary); color: var(--on-primary); border-color: var(--primary); }
  .finis { display: flex; gap: 6px; align-items: center; font-size: 0.9rem; margin: 8px 0 16px; }
  h2 { font-size: 1.1rem; margin-top: 20px; }
  .revue { display: flex; flex-direction: column; gap: 2px; color: inherit; text-decoration: none; margin-top: 8px; }
</style>
