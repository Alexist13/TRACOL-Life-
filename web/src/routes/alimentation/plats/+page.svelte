<script>
  import { onMount } from "svelte";
  import { errMsg } from "#lib/pb.js";
  import { PORTIONS, PLATS_EXEMPLES, platsApi, resume } from "#lib/alimentation.js";
  import Compteur from "#lib/Compteur.svelte";

  /** @type {any[]} */
  let plats = $state([]);
  let charge = $state(false);
  let erreur = $state("");
  /** Plat en cours de modification (ou nouveau, sans id). @type {any} */
  let edition = $state(null);

  async function charger() {
    try {
      plats = await platsApi.tous();
    } catch (e) {
      erreur = errMsg(e);
    } finally {
      charge = true;
    }
  }
  onMount(charger);

  const nouveau = () => (edition = { nom: "", proteines: 0, legumes: 0, feculents: 0, gras: 0, plaisir: 0, favori: false });
  const modifier = (p) => (edition = { ...p });

  /** @param {SubmitEvent} ev */
  async function enregistrer(ev) {
    ev.preventDefault();
    erreur = "";
    const data = { nom: edition.nom.trim(), favori: edition.favori };
    for (const p of PORTIONS) data[p.cle] = edition[p.cle];
    try {
      if (edition.id) await platsApi.modifier(edition.id, data);
      else await platsApi.creer(data);
      edition = null;
      await charger();
    } catch (e) {
      erreur = errMsg(e);
    }
  }

  async function basculerFavori(p) {
    try {
      await platsApi.modifier(p.id, { favori: !p.favori });
      await charger();
    } catch (e) {
      erreur = errMsg(e);
    }
  }

  async function supprimer() {
    if (!edition?.id || !confirm(`Supprimer « ${edition.nom} » ? Les repas déjà notés ne changent pas.`)) return;
    try {
      await platsApi.supprimer(edition.id);
      edition = null;
      await charger();
    } catch (e) {
      erreur = errMsg(e);
    }
  }

  async function ajouterExemples() {
    try {
      for (const p of PLATS_EXEMPLES) await platsApi.creer(p);
      await charger();
    } catch (e) {
      erreur = errMsg(e);
    }
  }
</script>

<svelte:head><title>Mes plats · TRACOL Life</title></svelte:head>

<p><a href="/alimentation">‹ Alimentation</a></p>
<h1>Mes plats</h1>
<p class="muted">Décris un plat une fois en portions, puis ajoute-le à un repas en un geste. ★ = en tête de liste.</p>

{#if erreur}<p class="error" role="alert">{erreur}</p>{/if}

{#if edition}
  <form class="card" onsubmit={enregistrer}>
    <h2>{edition.id ? "Modifier le plat" : "Nouveau plat"}</h2>
    <label for="nom">Nom</label>
    <input id="nom" bind:value={edition.nom} required maxlength="80" placeholder="ex. Bún riêu (bol moyen)" />
    {#each PORTIONS as p (p.cle)}
      <div class="portion">
        <span><strong>{p.emoji} {p.nom}</strong> <span class="muted petit">{p.repere}</span></span>
        <Compteur libelle={p.nom} pas={0.5} valeur={edition[p.cle]} onchange={(v) => (edition[p.cle] = v)} />
      </div>
    {/each}
    <label class="case"><input type="checkbox" bind:checked={edition.favori} /> Favori</label>
    <div class="actions">
      <button type="submit">Enregistrer</button>
      <button type="button" class="secondary" onclick={() => (edition = null)}>Annuler</button>
    </div>
    {#if edition.id}<button type="button" class="danger block" onclick={supprimer}>Supprimer ce plat</button>{/if}
  </form>
{:else}
  <button class="block" onclick={nouveau}>＋ Nouveau plat</button>
{/if}

<section class="liste">
  {#each plats as p (p.id)}
    <div class="card plat">
      <button class="etoile" aria-label={p.favori ? `Retirer ${p.nom} des favoris` : `Mettre ${p.nom} en favori`} aria-pressed={p.favori} onclick={() => basculerFavori(p)}>{p.favori ? "★" : "☆"}</button>
      <button class="corps" onclick={() => modifier(p)}>
        <strong>{p.nom}</strong>
        <span class="muted">{resume(p)}{p.utilisations ? ` · ${p.utilisations}×` : ""}</span>
      </button>
    </div>
  {:else}
    {#if charge}
      <div class="card">
        <p>Aucun plat pour l'instant.</p>
        <p class="muted">Je peux ajouter quelques plats courants (phở, bún chả, cơm tấm, gỏi cuốn, pâtes…) avec des portions approximatives, à ajuster ensuite.</p>
        <button class="secondary block" onclick={ajouterExemples}>Ajouter les plats d'exemple</button>
      </div>
    {/if}
  {/each}
</section>

<style>
  .portion { display: flex; justify-content: space-between; align-items: center; gap: 8px; padding: 6px 0; }
  .petit { font-size: 0.8rem; }
  .case { display: flex; align-items: center; gap: 8px; font-weight: 600; }
  .case input { width: 22px; min-height: 22px; }
  .actions { display: flex; gap: 8px; margin: 14px 0 10px; }
  .actions button { flex: 1; }
  .liste { margin-top: 16px; }
  .plat { display: flex; align-items: center; gap: 4px; padding: 6px; margin-bottom: 8px; }
  .etoile { background: none; color: var(--warn); font-size: 1.4rem; width: 44px; padding: 0; }
  .corps { flex: 1; background: none; color: var(--text); flex-direction: column; align-items: flex-start; gap: 2px; text-align: left; font-weight: 400; padding: 6px 8px; }
</style>
