<script>
  // Journal des repas : tous les repas passés, avec leurs photos, du plus récent au plus ancien.
  import { onMount } from "svelte";
  import { errMsg } from "#lib/pb.js";
  import { libelleJour } from "#lib/jour.js";
  import { repasApi, photoApi, nomType, nomLieu, resume } from "#lib/alimentation.js";

  /** @type {any[]} */
  let repas = $state([]);
  let page = $state(0);
  let fin = $state(false);
  let avecPhoto = $state(false);
  let charge = $state(false);
  let enCours = $state(false);
  let erreur = $state("");
  /** Photos illisibles (fichier abîmé) : remplacées par l'assiette. @type {Record<string, boolean>} */
  let illisibles = $state({});

  const jours = $derived.by(() => {
    /** @type {{ jour: string, repas: any[] }[]} */
    const out = [];
    for (const r of repas) {
      const dernier = out[out.length - 1];
      if (dernier && dernier.jour === r.jour) dernier.repas.push(r);
      else out.push({ jour: r.jour, repas: [r] });
    }
    return out;
  });

  async function suite() {
    if (enCours || fin) return;
    enCours = true;
    erreur = "";
    try {
      const res = await repasApi.journal(page + 1, avecPhoto);
      repas = [...repas, ...res.items];
      page = res.page;
      fin = res.page >= res.totalPages;
    } catch (e) {
      erreur = errMsg(e);
    } finally {
      enCours = false;
      charge = true;
    }
  }

  function filtre(photo) {
    if (photo === avecPhoto) return;
    avecPhoto = photo;
    repas = [];
    page = 0;
    fin = false;
    charge = false;
    suite();
  }

  onMount(suite);
</script>

<svelte:head><title>Journal des repas · TRACOL Life</title></svelte:head>

<p><a href="/alimentation">‹ Alimentation</a></p>
<h1>Journal des repas</h1>

<div class="onglets" role="radiogroup" aria-label="Filtre">
  <button type="button" role="radio" aria-checked={!avecPhoto} class:actif={!avecPhoto} onclick={() => filtre(false)}>Tous</button>
  <button type="button" role="radio" aria-checked={avecPhoto} class:actif={avecPhoto} onclick={() => filtre(true)}>📷 Avec photo</button>
</div>

{#if erreur}<p class="error" role="alert">{erreur}</p>{/if}

{#each jours as j (j.jour)}
  <section>
    <h2><a href={`/alimentation?jour=${j.jour}`}>{libelleJour(j.jour)}</a></h2>
    {#each j.repas as r (r.id)}
      <a class="card repas" href={`/alimentation/repas?id=${r.id}`}>
        {#if r.photo && !illisibles[r.id]}
          <img onerror={() => (illisibles[r.id] = true)} src={photoApi.miniature(r)} alt={`Photo du ${nomType(r.type).toLowerCase()}`} loading="lazy" width="72" height="72" />
        {:else}
          <span class="sans-photo" aria-hidden="true">🍽️</span>
        {/if}
        <span class="texte">
          <strong>{nomType(r.type)}</strong>{#if r.lieu && r.lieu !== "maison"}<span class="muted"> · {nomLieu(r.lieu)}</span>{/if}
          {#if r.description}<span class="plats muted">{r.description}</span>{:else if r.expand?.plats?.length}<span class="plats muted">{r.expand.plats.map((d) => d.nom).join(", ")}</span>{/if}
          <span class="portions">{resume(r)}</span>
          {#if r.analyse_etat === "proposee"}<span class="badge">à valider</span>{:else if r.analyse_etat === "attente"}<span class="badge">analyse en attente</span>{/if}
        </span>
      </a>
    {/each}
  </section>
{:else}
  {#if charge}<p class="muted">{avecPhoto ? "Aucun repas avec photo pour l'instant." : "Aucun repas noté pour l'instant."}</p>{/if}
{/each}

{#if !fin && charge}
  <button type="button" class="secondary block plus" onclick={suite} disabled={enCours}>{enCours ? "Chargement…" : "Voir les repas plus anciens"}</button>
{/if}

<style>
  h1 { margin-bottom: 8px; }
  h2 { font-size: 1rem; margin: 18px 0 8px; }
  h2 a { color: inherit; text-decoration: none; }
  h2 a::first-letter { text-transform: uppercase; }
  .onglets { display: flex; flex-wrap: wrap; gap: 6px; margin: 8px 0; }
  .onglets button { background: transparent; color: inherit; border: 1px solid var(--line); border-radius: 18px; min-height: 36px; padding: 4px 14px; }
  .onglets button.actif { background: var(--primary); color: var(--on-primary); border-color: var(--primary); }
  .repas { display: flex; gap: 12px; align-items: center; color: inherit; text-decoration: none; margin-bottom: 8px; padding: 10px; }
  .repas img, .sans-photo { width: 72px; height: 72px; border-radius: 10px; flex: 0 0 auto; object-fit: cover; }
  .sans-photo { display: flex; align-items: center; justify-content: center; background: var(--bg); border: 1px solid var(--line); font-size: 1.6rem; }
  .texte { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
  .plats { font-size: 0.85rem; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .portions { font-variant-numeric: tabular-nums; }
  .badge { align-self: flex-start; font-size: 0.75rem; background: var(--danger); color: #fff; border-radius: 8px; padding: 2px 6px; }
  .plus { width: 100%; margin-top: 12px; }
</style>
