<script>
  // Réglage des cibles du jour et des kcal par portion (Plus, et lien depuis l'historique).
  import { onMount } from "svelte";
  import { errMsg } from "#lib/pb.js";
  import { PORTIONS, historiqueApi } from "#lib/alimentation.js";
  import { aujourdhui } from "#lib/jour.js";

  let cibles = $state(null);
  let kcal = $state(null);
  let message = $state("");
  let erreur = $state("");
  let enCours = $state(false);

  onMount(async () => {
    try {
      const a = aujourdhui();
      const r = (await historiqueApi.lire(a, a)).reglages;
      cibles = r.cibles;
      kcal = r.kcal;
    } catch (e) {
      erreur = errMsg(e);
    }
  });

  async function enregistrer(ev) {
    ev.preventDefault();
    message = erreur = "";
    enCours = true;
    try {
      const r = await historiqueApi.reglages(cibles, kcal);
      cibles = r.cibles;
      kcal = r.kcal;
      message = "Cibles enregistrées.";
    } catch (e) {
      erreur = errMsg(e);
    }
    enCours = false;
  }

  async function defaut() {
    if (!confirm("Revenir aux cibles et kcal par défaut ?")) return;
    try {
      const r = await historiqueApi.defaut();
      cibles = r.cibles;
      kcal = r.kcal;
      message = "Valeurs par défaut rétablies.";
    } catch (e) {
      erreur = errMsg(e);
    }
  }
</script>

<section class="card" id="portions">
  <h2>Cibles de portions</h2>
  <p class="muted">Portions visées par jour, et énergie moyenne d'une portion (sert à l'estimation des kcal).</p>
  {#if cibles}
    <form onsubmit={enregistrer}>
      <div class="grille">
        <span></span><span class="muted">par jour</span><span class="muted">kcal / portion</span>
        {#each PORTIONS as p}
          <span>{p.emoji} {p.nom}</span>
          <input type="number" min="0" max="20" step="0.5" bind:value={cibles[p.cle]} aria-label={`Cible ${p.nom}`} />
          <input type="number" min="0" max="1000" step="5" bind:value={kcal[p.cle]} aria-label={`Kcal par portion de ${p.nom}`} />
        {/each}
      </div>
      <div class="actions">
        <button type="button" class="secondary" onclick={defaut}>Valeurs par défaut</button>
        <button type="submit" disabled={enCours}>Enregistrer</button>
      </div>
    </form>
  {/if}
  {#if message}<p class="ok">{message}</p>{/if}
  {#if erreur}<p class="error">{erreur}</p>{/if}
</section>

<style>
  .grille { display: grid; grid-template-columns: 1fr 80px 90px; gap: 6px 8px; align-items: center; }
  .grille .muted { font-size: 0.75rem; }
  .actions { display: flex; justify-content: space-between; gap: 8px; margin-top: 12px; }
</style>
