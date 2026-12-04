<script>
  import { onMount } from "svelte";
  import { goto } from "$app/navigation";
  import { page } from "$app/state";
  import { pb, errMsg } from "#lib/pb.js";
  import { tachesApi, projetsApi, raccourcis, PRIORITES, RECURRENCES } from "#lib/taches.js";

  let t = $state(null);
  let projets = $state([]);
  let objectifs = $state([]);
  let erreur = $state("");
  let ok = $state("");
  let envoi = $state(false);
  const chips = raccourcis();

  onMount(async () => {
    try {
      const id = page.url.searchParams.get("id");
      [t, projets, objectifs] = await Promise.all([tachesApi.lire(id), projetsApi.tous(), pb.collection("goals").getFullList({ filter: "etat = 'en_cours'", sort: "titre" })]);
    } catch (e) {
      erreur = errMsg(e);
    }
  });

  async function enregistrer(ev) {
    ev.preventDefault();
    if (!t.titre.trim()) return;
    envoi = true;
    try {
      await tachesApi.modifier(t.id, {
        titre: t.titre.trim(),
        note: t.note,
        echeance: t.echeance || "",
        projet: t.projet || "",
        objectif: t.objectif || "",
        priorite: t.priorite,
        recurrence: t.recurrence || "",
      });
      goto("/taches");
    } catch (e) {
      erreur = errMsg(e);
    }
    envoi = false;
  }

  async function basculer() {
    try {
      t = await tachesApi.cocher(t, t.etat !== "fait");
      ok = t.etat === "fait" ? (t.recurrence ? "Faite. La prochaine est créée." : "Faite.") : "Rouverte.";
    } catch (e) {
      erreur = errMsg(e);
    }
  }

  async function supprimer() {
    if (!confirm("Supprimer cette tâche ?")) return;
    try {
      await tachesApi.supprimer(t.id);
      goto("/taches");
    } catch (e) {
      erreur = errMsg(e);
    }
  }
</script>

<svelte:head><title>Tâche · TRACOL Life</title></svelte:head>

<p><a href="/taches">← Tâches</a></p>
{#if erreur}<p class="error">{erreur}</p>{/if}
{#if ok}<p class="ok">{ok}</p>{/if}

{#if t}
  <form class="card" onsubmit={enregistrer}>
    <label>Titre <input bind:value={t.titre} maxlength="300" required /></label>
    <label>Note <textarea bind:value={t.note} rows="4" maxlength="5000"></textarea></label>
    <div class="champ">
      <span>Échéance</span>
      <div class="chips">
        {#each chips as c}
          <button type="button" class="chip" class:actif={t.echeance === c.jour} onclick={() => (t.echeance = c.jour)}>{c.nom}</button>
        {/each}
        <button type="button" class="chip" class:actif={!t.echeance} onclick={() => (t.echeance = "")}>Sans date</button>
        <input type="date" bind:value={t.echeance} aria-label="Échéance" />
      </div>
    </div>
    <label>Projet
      <select bind:value={t.projet}>
        <option value="">Boîte de réception</option>
        {#each projets as p}<option value={p.id}>{p.nom}</option>{/each}
      </select>
    </label>
    {#if objectifs.length || t.objectif}
      <label>Étape de l'objectif
        <select bind:value={t.objectif}>
          <option value="">— aucun</option>
          {#each objectifs as o}<option value={o.id}>{o.titre}</option>{/each}
        </select>
      </label>
    {/if}
    <label>Priorité
      <select bind:value={t.priorite}>
        {#each PRIORITES as p}<option value={p.cle}>{p.emoji} {p.nom}</option>{/each}
      </select>
    </label>
    <label>Répéter
      <select bind:value={t.recurrence}>
        {#each RECURRENCES as r}<option value={r.cle}>{r.nom}</option>{/each}
      </select>
    </label>
    {#if t.recurrence}<p class="muted">Quand tu la coches, la suivante est créée automatiquement.</p>{/if}
    <button type="submit" class="block" disabled={envoi}>Enregistrer</button>
  </form>
  <div class="actions">
    <button type="button" class="secondary" onclick={basculer}>{t.etat === "fait" ? "Rouvrir" : "Marquer comme faite"}</button>
    <button type="button" class="danger" onclick={supprimer}>Supprimer</button>
  </div>
  {#if t.source === "clickup"}<p class="muted">Importée de ClickUp.</p>{/if}
{:else if !erreur}
  <p class="muted">Chargement…</p>
{/if}

<style>
  form { display: flex; flex-direction: column; gap: 12px; }
  label { display: flex; flex-direction: column; gap: 4px; }
  .champ { display: flex; flex-direction: column; gap: 4px; }
  .chips { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; }
  .chip { min-height: 32px; padding: 4px 10px; border-radius: 16px; background: transparent; color: inherit; border: 1px solid var(--line); font-size: 0.85rem; }
  .chip.actif { background: var(--primary-soft); border-color: var(--primary); }
  .chips input[type="date"] { width: auto; min-height: 32px; }
  .actions { display: flex; gap: 8px; justify-content: space-between; margin-top: 12px; }
</style>
