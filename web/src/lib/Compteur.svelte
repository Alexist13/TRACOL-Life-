<script>
  // Boutons − / + avec une valeur au milieu (pas réglable, 0 minimum).
  /** @type {{ valeur: number, pas?: number, max?: number, libelle: string, onchange: (v: number) => void }} */
  let { valeur, pas = 1, max = 30, libelle, onchange } = $props();
  const fmt = (x) => String(Math.round(x * 10) / 10).replace(".", ",");
  const changer = (d) => onchange(Math.max(0, Math.min(max, Math.round((valeur + d) * 10) / 10)));
</script>

<div class="compteur" role="group" aria-label={libelle}>
  <button type="button" class="secondary" aria-label={`Retirer ${fmt(pas)} ${libelle}`} disabled={valeur <= 0} onclick={() => changer(-pas)}>−</button>
  <output aria-live="polite">{fmt(valeur)}</output>
  <button type="button" aria-label={`Ajouter ${fmt(pas)} ${libelle}`} disabled={valeur >= max} onclick={() => changer(pas)}>+</button>
</div>

<style>
  .compteur { display: inline-flex; align-items: center; gap: 6px; }
  button { width: 44px; padding: 0; font-size: 1.4rem; line-height: 1; }
  output { min-width: 2.6ch; text-align: center; font-weight: 800; font-size: 1.15rem; font-variant-numeric: tabular-nums; }
</style>
