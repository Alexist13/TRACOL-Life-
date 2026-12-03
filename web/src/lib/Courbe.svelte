<script>
  // Graphique générique d'une mesure santé : points (ou barres) par jour + moyenne glissante sur 7 jours.
  /** @type {{ serie: { jour: string, valeur: number }[], jours: number, aujourdhui: string, barres?: boolean, fmt: (v: number) => string }} */
  let { serie, jours, aujourdhui, barres = false, fmt } = $props();

  const L = 340, H = 150, G = 40, D = 8, HAUT = 10, BAS = 20;
  const num = (j) => { const [a, m, d] = j.split("-").map(Number); return Date.UTC(a, m - 1, d) / 86400000; };

  const geo = $derived.by(() => {
    const fin = num(aujourdhui), debut = fin - jours;
    const vals = serie.map((p) => p.valeur);
    let min = barres ? 0 : Math.min(...vals), max = Math.max(...vals);
    if (max - min < 1e-9) { min = barres ? 0 : min - 1; max = max + 1; }
    const marge = barres ? 0 : (max - min) * 0.1;
    min -= marge; max += marge;
    const x = (j) => G + ((num(j) - debut) / (fin - debut)) * (L - G - D);
    const y = (v) => HAUT + (1 - (v - min) / (max - min)) * (H - HAUT - BAS);
    // Moyenne glissante 7 jours (sur les jours mesurés des 7 derniers jours).
    const moy = serie.map((p) => {
      const n = num(p.jour);
      const f = serie.filter((q) => num(q.jour) > n - 7 && num(q.jour) <= n);
      return { jour: p.jour, v: f.reduce((s, q) => s + q.valeur, 0) / f.length };
    });
    const largeur = Math.max(1.5, ((L - G - D) / jours) * 0.7);
    return {
      x, y, largeur, bas: y(Math.max(min, 0)),
      graduations: barres ? [0, max / 2, max] : [min + (max - min) * 0.1, (min + max) / 2, max - (max - min) * 0.1],
      ligne: moy.map((p) => `${x(p.jour)},${y(p.v)}`).join(" "),
    };
  });
</script>

{#if serie.length}
  <svg viewBox={`0 0 ${L} ${H}`} role="img" aria-label={`${serie.length} mesures sur ${jours} jours`}>
    {#each geo.graduations as g, i (i)}
      <line class="grille" x1={G} x2={L - D} y1={geo.y(g)} y2={geo.y(g)} />
      <text class="axe" x={G - 4} y={geo.y(g) + 4} text-anchor="end">{fmt(g)}</text>
    {/each}
    <text class="axe" x={G} y={H - 4}>il y a {jours} j</text>
    <text class="axe" x={L - D} y={H - 4} text-anchor="end">aujourd'hui</text>
    {#each serie as p (p.jour)}
      {#if barres}
        <rect class="barre" x={geo.x(p.jour) - geo.largeur / 2} y={geo.y(p.valeur)} width={geo.largeur} height={Math.max(0, geo.bas - geo.y(p.valeur))} rx="1" />
      {:else}
        <circle class="point" cx={geo.x(p.jour)} cy={geo.y(p.valeur)} r="2.5" />
      {/if}
    {/each}
    {#if serie.length > 1}<polyline class="tendance" points={geo.ligne} />{/if}
  </svg>
{/if}

<style>
  svg { width: 100%; height: auto; display: block; }
  .grille { stroke: var(--line); stroke-width: 1; }
  .axe { fill: var(--muted); font-size: 10px; }
  .point { fill: var(--muted); opacity: 0.6; }
  .barre { fill: var(--primary); opacity: 0.35; }
  .tendance { fill: none; stroke: var(--primary); stroke-width: 2.5; stroke-linejoin: round; stroke-linecap: round; }
</style>
