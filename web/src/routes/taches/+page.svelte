<script>
  import { onMount } from "svelte";
  import { errMsg } from "#lib/pb.js";
  import { aujourdhui, decaler, libelleJour } from "#lib/jour.js";
  import { tachesApi, projetsApi, raccourcis, COULEURS } from "#lib/taches.js";
  import LigneTache from "#lib/LigneTache.svelte";

  let taches = $state([]);
  let faites = $state([]);
  let projets = $state([]);
  let onglet = $state("aujourdhui");
  let filtreProjet = $state("");
  let erreur = $state("");
  let charge = $state(false);

  // Saisie rapide
  let titre = $state("");
  let echeance = $state(aujourdhui());
  let projet = $state("");
  let haute = $state(false);
  let envoi = $state(false);

  // Nouveau projet
  let nomProjet = $state("");

  const auj = aujourdhui();
  const chips = raccourcis();

  async function charger() {
    try {
      [taches, projets, faites] = await Promise.all([tachesApi.ouvertes(), projetsApi.tous(), tachesApi.faitesRecemment().then((r) => r.items)]);
      erreur = "";
    } catch (e) {
      erreur = errMsg(e);
    }
    charge = true;
  }
  onMount(charger);

  async function ajouter(ev) {
    ev.preventDefault();
    if (!titre.trim() || envoi) return;
    envoi = true;
    try {
      await tachesApi.creer({ titre: titre.trim(), echeance, projet: projet || filtreProjet || "", priorite: haute ? "haute" : "normale" });
      titre = "";
      haute = false;
      await charger();
    } catch (e) {
      erreur = errMsg(e);
    }
    envoi = false;
  }

  async function cocher(t) {
    try {
      await tachesApi.cocher(t, t.etat !== "fait");
      await charger();
    } catch (e) {
      erreur = errMsg(e);
    }
  }

  async function reporter(t) {
    try {
      await tachesApi.modifier(t.id, { echeance: decaler(auj, 1) });
      await charger();
    } catch (e) {
      erreur = errMsg(e);
    }
  }

  async function creerProjet(ev) {
    ev.preventDefault();
    if (!nomProjet.trim()) return;
    try {
      await projetsApi.creer(nomProjet.trim(), COULEURS[projets.length % COULEURS.length]);
      nomProjet = "";
      await charger();
    } catch (e) {
      erreur = errMsg(e);
    }
  }

  async function archiver(p) {
    if (!confirm(`Archiver le projet « ${p.nom} » ? Ses tâches restent dans la boîte de réception.`)) return;
    try {
      await projetsApi.modifier(p.id, { archive: true });
      if (filtreProjet === p.id) filtreProjet = "";
      await charger();
    } catch (e) {
      erreur = errMsg(e);
    }
  }

  const pourAujourdhui = $derived(taches.filter((t) => t.echeance && t.echeance <= auj));
  const aVenir = $derived.by(() => {
    const groupes = new Map();
    for (const t of taches.filter((t) => t.echeance > auj)) {
      if (!groupes.has(t.echeance)) groupes.set(t.echeance, []);
      groupes.get(t.echeance).push(t);
    }
    return [...groupes.entries()];
  });
  const sansDate = $derived(taches.filter((t) => !t.echeance));
  const boite = $derived(taches.filter((t) => !t.projet));
  const duProjet = $derived(filtreProjet ? taches.filter((t) => t.projet === filtreProjet) : []);
  const compte = (id) => taches.filter((t) => t.projet === id).length;
  const ONGLETS = [
    ["aujourdhui", "Aujourd'hui"],
    ["avenir", "À venir"],
    ["projets", "Projets"],
    ["boite", "Boîte de réception"],
  ];
</script>

<svelte:head><title>Tâches · TRACOL Life</title></svelte:head>

<h1>Tâches</h1>

<form class="card saisie" onsubmit={ajouter}>
  <input bind:value={titre} placeholder="Nouvelle tâche…" aria-label="Nouvelle tâche" maxlength="300" />
  <div class="chips">
    {#each chips as c}
      <button type="button" class="chip" class:actif={echeance === c.jour} onclick={() => (echeance = c.jour)}>{c.nom}</button>
    {/each}
    <button type="button" class="chip" class:actif={!echeance} onclick={() => (echeance = "")}>Sans date</button>
    <input type="date" bind:value={echeance} aria-label="Échéance" />
  </div>
  <div class="ligne">
    <select bind:value={projet} aria-label="Projet">
      <option value="">{filtreProjet ? "Projet affiché" : "Boîte de réception"}</option>
      {#each projets as p}<option value={p.id}>{p.nom}</option>{/each}
    </select>
    <label class="haute"><input type="checkbox" bind:checked={haute} /> Prioritaire</label>
    <button type="submit" disabled={!titre.trim() || envoi}>Ajouter</button>
  </div>
</form>

{#if erreur}<p class="error">{erreur}</p>{/if}

<div class="onglets" role="tablist">
  {#each ONGLETS as [cle, nom]}
    <button type="button" role="tab" aria-selected={onglet === cle} class:actif={onglet === cle} onclick={() => (onglet = cle)}>{nom}</button>
  {/each}
</div>

{#if !charge}
  <p class="muted">Chargement…</p>
{:else if onglet === "aujourdhui"}
  <section class="card">
    {#if pourAujourdhui.length === 0}
      <p class="muted">Rien pour aujourd'hui. 🎉</p>
    {:else}
      {#each pourAujourdhui as t (t.id)}
        <div class="avec-action">
          <LigneTache {t} oncocher={cocher} />
          <button type="button" class="secondary petit" onclick={() => reporter(t)} title="Reporter à demain">→ demain</button>
        </div>
      {/each}
    {/if}
  </section>
  {#if faites.length}
    <details class="card">
      <summary>Faites ces 7 derniers jours ({faites.length})</summary>
      {#each faites as t (t.id)}<LigneTache {t} oncocher={cocher} />{/each}
    </details>
  {/if}
{:else if onglet === "avenir"}
  {#each aVenir as [jour, liste] (jour)}
    <section class="card">
      <h2>{libelleJour(jour)}</h2>
      {#each liste as t (t.id)}<LigneTache {t} oncocher={cocher} />{/each}
    </section>
  {:else}
    <p class="muted">Aucune tâche datée à venir.</p>
  {/each}
  {#if sansDate.length}
    <section class="card">
      <h2>Sans date</h2>
      {#each sansDate as t (t.id)}<LigneTache {t} oncocher={cocher} />{/each}
    </section>
  {/if}
{:else if onglet === "projets"}
  <section class="card">
    {#each projets as p (p.id)}
      <div class="projet" class:choisi={filtreProjet === p.id}>
        <button type="button" class="nom" onclick={() => (filtreProjet = filtreProjet === p.id ? "" : p.id)}>
          <i style:background={p.couleur || "var(--muted)"}></i>{p.nom} <span class="muted">{compte(p.id)}</span>
        </button>
        <button type="button" class="secondary petit" onclick={() => archiver(p)}>Archiver</button>
      </div>
    {:else}
      <p class="muted">Aucun projet pour l'instant.</p>
    {/each}
    <form class="ligne" onsubmit={creerProjet}>
      <input bind:value={nomProjet} placeholder="Nouveau projet" aria-label="Nom du nouveau projet" maxlength="80" />
      <button type="submit" class="secondary" disabled={!nomProjet.trim()}>Créer</button>
    </form>
  </section>
  {#if filtreProjet}
    <section class="card">
      <h2>{projets.find((p) => p.id === filtreProjet)?.nom}</h2>
      {#each duProjet as t (t.id)}<LigneTache {t} oncocher={cocher} montrerProjet={false} />{:else}<p class="muted">Aucune tâche ouverte.</p>{/each}
    </section>
  {/if}
{:else}
  <section class="card">
    {#each boite as t (t.id)}<LigneTache {t} oncocher={cocher} />{:else}<p class="muted">Boîte de réception vide.</p>{/each}
  </section>
{/if}

<p class="liens"><a href="/taches/import">Importer mes tâches ClickUp</a></p>

<style>
  .saisie { display: flex; flex-direction: column; gap: 10px; }
  .chips { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; }
  .chip { min-height: 32px; padding: 4px 10px; border-radius: 16px; background: transparent; color: inherit; border: 1px solid var(--line); font-size: 0.85rem; }
  .chip.actif { background: var(--primary-soft); border-color: var(--primary); }
  .chips input[type="date"] { width: auto; min-height: 32px; }
  .ligne { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }
  .ligne select, .ligne input:not([type="checkbox"]) { flex: 1; min-width: 140px; }
  .haute { display: flex; align-items: center; gap: 6px; font-size: 0.9rem; }
  .onglets { display: flex; gap: 4px; overflow-x: auto; margin: 12px 0; }
  .onglets button { flex: 0 0 auto; background: transparent; color: inherit; border: 1px solid var(--line); border-radius: 18px; min-height: 36px; padding: 4px 12px; }
  .onglets button.actif { background: var(--primary); color: var(--on-primary); border-color: var(--primary); }
  .avec-action { display: flex; align-items: center; gap: 8px; }
  .avec-action :global(.tache) { flex: 1; min-width: 0; }
  .petit { min-height: 30px; padding: 2px 10px; font-size: 0.8rem; }
  h2 { font-size: 1rem; margin: 0 0 4px; text-transform: capitalize; }
  .projet { display: flex; align-items: center; gap: 8px; padding: 6px 0; border-bottom: 1px solid var(--line); }
  .projet .nom { flex: 1; text-align: left; background: transparent; color: inherit; border: 0; display: flex; gap: 8px; align-items: center; }
  .projet.choisi .nom { font-weight: 600; }
  .projet i { width: 10px; height: 10px; border-radius: 50%; display: inline-block; }
  details summary { cursor: pointer; }
  @media (min-width: 900px) {
    .saisie { flex-direction: row; flex-wrap: wrap; }
    .saisie > input { flex: 1 1 100%; }
  }
</style>
