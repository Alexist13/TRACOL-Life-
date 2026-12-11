<script>
  // « Aujourd'hui tu manges à la maison ou en déplacement ? » + idées de repas si déplacement.
  // Le dimanche soir et le lundi : lien vers le bilan repas de la semaine.
  import { onMount } from "svelte";
  import { errMsg } from "#lib/pb.js";
  import { deplacementsApi } from "#lib/alimentation.js";

  /** @type {any} */
  let d = $state(null);
  let graine = $state(0);
  let erreur = $state("");
  let envoi = $state(false);
  const maintenant = new Date();
  const j = maintenant.getDay();
  const montrerBilan = (j === 0 && maintenant.getHours() >= 18) || j === 1;
  const auj = `${maintenant.getFullYear()}-${String(maintenant.getMonth() + 1).padStart(2, "0")}-${String(maintenant.getDate()).padStart(2, "0")}`;

  async function charger() {
    try {
      d = await deplacementsApi.lire(graine || undefined);
    } catch (e) {
      erreur = errMsg(e);
    }
  }
  onMount(charger);

  async function choisir(v) {
    envoi = true;
    erreur = "";
    try {
      await deplacementsApi.enregistrer({ [auj]: v });
      await charger();
    } catch (e) {
      erreur = errMsg(e);
    } finally {
      envoi = false;
    }
  }
  function autres() {
    graine = (graine || Math.floor(Date.now() / 86400000)) + 1;
    charger();
  }
</script>

{#if montrerBilan}
  <a class="card bilan" href="/alimentation/semaine">
    <span class="ico">📊</span>
    <span><strong>Ton bilan repas de la semaine est prêt</strong><br /><small class="muted">Ce qui va, ce qui coince, et des idées pour la suite.</small></span>
    <span class="fl">›</span>
  </a>
{/if}

{#if d}
  {#if !d.aujourdhui}
    <section class="card">
      <p class="q"><strong>Aujourd'hui tu manges…</strong></p>
      <div class="choix">
        <button type="button" class="secondary" disabled={envoi} onclick={() => choisir("maison")}>🏠 à la maison</button>
        <button type="button" class="secondary" disabled={envoi} onclick={() => choisir("deplacement")}>🧳 en déplacement</button>
      </div>
    </section>
  {:else if d.aujourdhui === "deplacement"}
    <section class="card">
      <div class="tete">
        <h2>🧳 En déplacement aujourd'hui</h2>
        <button type="button" class="lien" disabled={envoi} onclick={() => choisir(null)}>Changer</button>
      </div>
      {#if d.idees}
        <p class="muted petit">Des idées faciles à trouver ou à emporter, choisies selon tes derniers jours.</p>
        {#each d.idees as m (m.moment)}
          <h3>{m.nom}</h3>
          <ul>{#each m.idees as i, k (k)}<li><span class="lieu">{i.lieu}</span>{i.texte}</li>{/each}</ul>
        {/each}
        <button type="button" class="secondary block" onclick={autres}>🔄 Autres idées</button>
      {/if}
    </section>
  {/if}
{/if}
{#if erreur}<p class="error">{erreur}</p>{/if}

<style>
  .bilan { display: flex; align-items: center; gap: 12px; text-decoration: none; color: var(--text); background: var(--primary-soft); }
  .bilan .ico { font-size: 1.8rem; }
  .bilan .fl { margin-left: auto; font-size: 1.4rem; color: var(--muted); }
  .q { margin: 0 0 8px; }
  .choix { display: flex; gap: 8px; }
  .choix button { flex: 1; }
  .tete { display: flex; justify-content: space-between; align-items: baseline; gap: 8px; }
  .tete h2 { margin: 0; font-size: 1.05rem; }
  .lien { background: none; border: none; color: var(--primary-strong); padding: 0; min-height: 0; font-size: 0.85rem; }
  h3 { margin: 12px 0 4px; font-size: 0.9rem; }
  ul { list-style: none; margin: 0 0 6px; padding: 0; }
  li { padding: 5px 0; border-top: 1px solid var(--line); font-size: 0.9rem; }
  .lieu { display: inline-block; font-size: 0.7rem; font-weight: 700; background: var(--primary-soft); color: var(--primary-strong); border-radius: 6px; padding: 1px 6px; margin-right: 6px; }
  .petit { font-size: 0.8rem; margin: 6px 0 0; }
</style>
