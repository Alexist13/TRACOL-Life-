<script>
  import { onMount } from "svelte";
  import { goto } from "$app/navigation";
  import { page } from "$app/state";
  import { pb, errMsg } from "#lib/pb.js";
  import { objectifsApi, HORIZONS, TYPES } from "#lib/objectifs.js";
  import { tachesApi } from "#lib/taches.js";
  import LigneTache from "#lib/LigneTache.svelte";

  const vide = { titre: "", note: "", horizon: "court", type: "etapes", depart: 0, cible: 0, actuel: 0, unite: "", echeance: "", parent: "", etat: "en_cours" };
  let g = $state({ ...vide });
  let id = $state("");
  let autres = $state([]);
  let etapes = $state([]);
  let nouvelleEtape = $state("");
  let erreur = $state("");
  let charge = $state(false);
  let envoi = $state(false);

  async function chargerEtapes() {
    etapes = await pb.collection("tasks").getFullList({ filter: pb.filter("objectif = {:id}", { id }), sort: "etat,echeance,created" });
  }

  onMount(async () => {
    try {
      id = page.url.searchParams.get("id") || "";
      const tous = await pb.collection("goals").getFullList({ sort: "titre" });
      autres = tous.filter((x) => x.id !== id);
      if (id) {
        g = await objectifsApi.lire(id);
        await chargerEtapes();
      } else if (page.url.searchParams.get("parent")) g.parent = page.url.searchParams.get("parent");
    } catch (e) {
      erreur = errMsg(e);
    }
    charge = true;
  });

  async function enregistrer(ev) {
    ev.preventDefault();
    if (!g.titre.trim()) return;
    envoi = true;
    const data = {
      titre: g.titre.trim(),
      note: g.note,
      horizon: g.horizon,
      type: g.type,
      depart: Number(g.depart) || 0,
      cible: Number(g.cible) || 0,
      actuel: id ? Number(g.actuel) || 0 : Number(g.depart) || 0,
      unite: g.unite,
      echeance: g.echeance || "",
      parent: g.parent || "",
      etat: g.etat,
    };
    try {
      if (id) {
        await objectifsApi.modifier(id, data);
        goto("/objectifs");
      } else {
        const r = await objectifsApi.creer(data);
        // Un objectif par étapes : on reste sur la fiche pour ajouter les étapes.
        if (g.type === "etapes") goto(`/objectifs/objectif?id=${r.id}`, { replaceState: true }).then(() => location.reload());
        else goto("/objectifs");
      }
    } catch (e) {
      erreur = errMsg(e);
    }
    envoi = false;
  }

  async function ajouterEtape(ev) {
    ev.preventDefault();
    if (!nouvelleEtape.trim()) return;
    try {
      await tachesApi.creer({ titre: nouvelleEtape.trim(), objectif: id, echeance: "" });
      nouvelleEtape = "";
      await chargerEtapes();
    } catch (e) {
      erreur = errMsg(e);
    }
  }

  async function cocher(t) {
    try {
      await tachesApi.cocher(t, t.etat !== "fait");
      await chargerEtapes();
    } catch (e) {
      erreur = errMsg(e);
    }
  }

  async function supprimer() {
    if (!confirm("Supprimer cet objectif ? Ses étapes restent dans tes tâches.")) return;
    try {
      await objectifsApi.supprimer(id);
      goto("/objectifs");
    } catch (e) {
      erreur = errMsg(e);
    }
  }
</script>

<svelte:head><title>Objectif · TRACOL Life</title></svelte:head>

<p><a href="/objectifs">← Objectifs</a></p>
{#if erreur}<p class="error">{erreur}</p>{/if}

{#if charge}
  <form class="card" onsubmit={enregistrer}>
    <label>Objectif <input bind:value={g.titre} maxlength="200" placeholder="Ex. : courir un semi-marathon" required /></label>
    <fieldset>
      <legend>Horizon</legend>
      {#each HORIZONS as h}
        <label class="choix"><input type="radio" bind:group={g.horizon} value={h.cle} /> <span>{h.nom}<small class="muted">{h.aide}</small></span></label>
      {/each}
    </fieldset>
    <fieldset>
      <legend>Comment on mesure</legend>
      {#each TYPES as t}
        <label class="choix"><input type="radio" bind:group={g.type} value={t.cle} /> <span>{t.nom}<small class="muted">{t.aide}</small></span></label>
      {/each}
    </fieldset>
    {#if g.type === "chiffre"}
      <div class="nombres">
        <label>Départ <input type="number" step="any" bind:value={g.depart} /></label>
        <label>Cible <input type="number" step="any" bind:value={g.cible} /></label>
        {#if id}<label>Aujourd'hui <input type="number" step="any" bind:value={g.actuel} /></label>{/if}
        <label>Unité <input bind:value={g.unite} maxlength="20" placeholder="€, km…" /></label>
      </div>
    {:else if g.type === "poids"}
      <p class="muted">L'avancement vient de ton objectif de poids (page Objectifs, en bas) et de la tendance de la balance.</p>
    {/if}
    <label>Échéance <input type="date" bind:value={g.echeance} /></label>
    <label>Fait partie de
      <select bind:value={g.parent}>
        <option value="">— (objectif principal)</option>
        {#each autres as a}<option value={a.id}>{a.titre}</option>{/each}
      </select>
    </label>
    <label>Note <textarea bind:value={g.note} rows="3" maxlength="5000" placeholder="Pourquoi c'est important pour toi"></textarea></label>
    {#if id}
      <label>État
        <select bind:value={g.etat}>
          <option value="en_cours">En cours</option>
          <option value="atteint">Atteint</option>
          <option value="abandonne">Abandonné</option>
        </select>
      </label>
    {/if}
    <button type="submit" class="block" disabled={envoi}>{id ? "Enregistrer" : "Créer l'objectif"}</button>
  </form>

  {#if id}
    {#if g.type === "etapes" || etapes.length}
      <section class="card">
        <h2>Étapes</h2>
        <p class="muted">Chaque étape est une tâche : elle apparaît aussi dans Tâches et dans le bilan du matin si elle a une date.</p>
        {#each etapes as t (t.id)}<LigneTache {t} oncocher={cocher} montrerProjet={false} />{/each}
        <form class="ligne" onsubmit={ajouterEtape}>
          <input bind:value={nouvelleEtape} placeholder="Nouvelle étape" aria-label="Nouvelle étape" maxlength="200" />
          <button type="submit" class="secondary" disabled={!nouvelleEtape.trim()}>Ajouter</button>
        </form>
      </section>
    {/if}
    <div class="actions">
      <a class="btn secondary" href={`/objectifs/objectif?parent=${id}`} data-sveltekit-reload>+ Sous-objectif</a>
      <button type="button" class="danger" onclick={supprimer}>Supprimer</button>
    </div>
  {/if}
{:else if !erreur}
  <p class="muted">Chargement…</p>
{/if}

<style>
  form.card { display: flex; flex-direction: column; gap: 12px; }
  label { display: flex; flex-direction: column; gap: 4px; }
  fieldset { border: 1px solid var(--line); border-radius: 10px; padding: 8px 12px; display: flex; flex-direction: column; gap: 6px; }
  .choix { display: flex; flex-direction: row; align-items: center; gap: 12px; padding: 6px 0; }
  .choix > span { display: flex; flex-direction: column; min-width: 0; }
  .choix small { font-size: 0.8rem; font-weight: normal; }
  .nombres { display: grid; grid-template-columns: repeat(auto-fit, minmax(110px, 1fr)); gap: 8px; }
  .ligne { display: flex; gap: 8px; margin-top: 8px; }
  .ligne input { flex: 1; }
  h2 { font-size: 1rem; margin: 0 0 4px; }
  .actions { display: flex; gap: 8px; justify-content: space-between; margin-top: 12px; }
</style>
