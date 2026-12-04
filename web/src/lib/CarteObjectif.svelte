<script>
  import CarteObjectif from "./CarteObjectif.svelte";
  import { nomHorizon } from "#lib/objectifs.js";
  import { libelleEcheance } from "#lib/taches.js";

  /** @type {{ g: any, profondeur?: number, avecEnfants?: boolean }} */
  let { g, profondeur = 0, avecEnfants = true } = $props();
</script>

<a class="objectif" class:fini={g.etat !== "en_cours"} href={`/objectifs/objectif?id=${g.id}`} style:margin-left={`${profondeur * 18}px`}>
  <div class="haut">
    <strong>{g.titre}</strong>
    <span class="muted">{nomHorizon(g.horizon)}{g.echeance ? ` · ${libelleEcheance(g.echeance)}` : ""}</span>
  </div>
  {#if g.pct != null}
    <div class="barre" role="progressbar" aria-valuenow={g.pct} aria-valuemin="0" aria-valuemax="100"><i style:width={`${g.pct}%`}></i></div>
  {/if}
  <div class="bas">
    <span>{g.pct != null ? `${g.pct} % · ` : ""}{g.etat === "abandonne" ? "Abandonné" : g.texte}</span>
    {#if g.prochaine}<span class="prochaine">→ {g.prochaine}</span>{/if}
  </div>
</a>
{#if avecEnfants}
  {#each g.enfants || [] as e (e.id)}<CarteObjectif g={e} profondeur={profondeur + 1} />{/each}
{/if}

<style>
  .objectif { display: block; padding: 10px 12px; margin-bottom: 8px; border: 1px solid var(--line); border-radius: 12px; background: var(--card); color: inherit; text-decoration: none; }
  .fini { opacity: 0.6; }
  .haut { display: flex; justify-content: space-between; gap: 8px; flex-wrap: wrap; }
  .haut .muted { font-size: 0.8rem; }
  .barre { height: 8px; border-radius: 4px; background: var(--line); margin: 8px 0 4px; overflow: hidden; }
  .barre i { display: block; height: 100%; background: var(--primary); }
  .bas { display: flex; flex-direction: column; gap: 2px; font-size: 0.85rem; }
  .prochaine { color: var(--primary-strong); font-weight: 600; }
</style>
