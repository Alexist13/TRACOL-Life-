<script>
  import { onMount } from "svelte";
  import { errMsg } from "#lib/pb.js";
  import { objectifApi } from "#lib/objectif.js";

  /** @type {{ compact?: boolean }} */
  let { compact = false } = $props();

  /** @type {any} */
  let c = $state(null);
  let erreur = $state("");
  let message = $state("");
  let enCours = $state(false);

  const ICONES = { bien: "✅", attention: "⚠️", idee: "💡" };

  async function charger() {
    try {
      c = await objectifApi.conseil();
    } catch (e) {
      erreur = errMsg(e);
    }
  }
  onMount(charger);

  async function appliquer() {
    enCours = true;
    erreur = message = "";
    try {
      await objectifApi.ajuster();
      message = "Cibles de portions mises à jour. Prochain point dans 2 semaines.";
      await charger();
    } catch (e) {
      erreur = errMsg(e);
    } finally {
      enCours = false;
    }
  }
</script>

<section class="card conseil">
  <h2>Conseil du jour</h2>
  {#if c}
    <p class="prochain">{c.prochain.texte}</p>
    {#if c.points.length}
      <ul>
        {#each c.points as p, i (i)}
          <li><span aria-hidden="true">{ICONES[p.ton]}</span> <span>{p.texte}</span></li>
        {/each}
      </ul>
    {/if}
    {#if c.ajustement}
      <button type="button" class="block" onclick={appliquer} disabled={enCours}>
        Appliquer : 1 {c.ajustement.type === "gras" ? "pouce de gras" : "main de féculents"} {c.ajustement.sens < 0 ? "de moins" : "de plus"} par jour
      </button>
    {/if}
    {#if !c.objectif && !compact}
      <p class="muted petit">Fixe un <a href="/objectifs">objectif de poids</a> pour des conseils adaptés à ton rythme.</p>
    {/if}
    <p class="muted petit">Calculé sur ton NAS à partir de tes repas, de ta faim et de ta balance.</p>
  {:else if !erreur}
    <p class="muted">…</p>
  {/if}
  {#if message}<p class="ok" role="status">{message}</p>{/if}
  {#if erreur}<p class="error" role="alert">{erreur}</p>{/if}
</section>

<style>
  .conseil h2 { margin-top: 0; }
  .prochain { font-weight: 600; margin: 0 0 8px; }
  ul { list-style: none; padding: 0; margin: 0 0 8px; }
  li { display: flex; gap: 8px; padding: 6px 0; border-top: 1px solid var(--line); }
  li:first-child { border-top: 0; }
  .petit { font-size: 0.8rem; margin: 8px 0 0; }
</style>
