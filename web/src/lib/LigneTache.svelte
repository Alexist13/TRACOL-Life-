<script>
  import { libelleEcheance } from "#lib/taches.js";
  import { aujourdhui } from "#lib/jour.js";

  /** @type {{ t: any, oncocher: (t: any) => void, montrerProjet?: boolean }} */
  let { t, oncocher, montrerProjet = true } = $props();
  const auj = aujourdhui();
</script>

<div class="tache" class:faite={t.etat === "fait"}>
  <button type="button" class="case" role="checkbox" aria-checked={t.etat === "fait"} aria-label={`Cocher ${t.titre}`} onclick={() => oncocher(t)}>
    {t.etat === "fait" ? "✓" : ""}
  </button>
  <a href={`/taches/tache?id=${t.id}`}>
    <span class="titre">{t.priorite === "haute" ? "🔴 " : ""}{t.titre}{t.recurrence ? " 🔁" : ""}</span>
    <span class="meta">
      {#if t.echeance}<span class:retard={t.etat !== "fait" && t.echeance < auj}>{libelleEcheance(t.echeance)}</span>{/if}
      {#if montrerProjet && t.expand?.projet}<span class="projet"><i style:background={t.expand.projet.couleur || "var(--muted)"}></i>{t.expand.projet.nom}</span>{/if}
    </span>
  </a>
</div>

<style>
  :global(.card) > .tache:first-child, :global(.avec-action:first-child) .tache { border-top: 0; }
  .tache { display: flex; align-items: center; gap: 10px; padding: 8px 0; border-top: 1px solid var(--line); }
  .case { flex: 0 0 auto; width: 28px; height: 28px; min-height: 28px; padding: 0; border-radius: 50%; background: transparent; border: 2px solid var(--muted); color: var(--on-primary); font-size: 0.9rem; }
  .faite .case { background: var(--primary); border-color: var(--primary); }
  a { flex: 1; min-width: 0; display: flex; flex-direction: column; color: inherit; text-decoration: none; }
  .titre { overflow-wrap: anywhere; }
  .faite .titre { text-decoration: line-through; opacity: 0.6; }
  .meta { display: flex; gap: 10px; font-size: 0.8rem; color: var(--muted); }
  .retard { color: var(--danger); font-weight: 600; }
  .projet { display: inline-flex; align-items: center; gap: 4px; }
  .projet i { width: 8px; height: 8px; border-radius: 50%; display: inline-block; }
</style>
