<script>
  // Graphique du poids : points des pesées et courbe de tendance (SVG, sans bibliothèque).
  /** @type {{ serie: { jour: string, poids: number, tendance: number }[], jours: number, aujourdhui: string }} */
  let { serie, jours, aujourdhui } = $props();

  const L = 340, H = 180, G = 34, D = 8, HAUT = 10, BAS = 22;
  const num = (j) => { const [a, m, d] = j.split("-").map(Number); return Date.UTC(a, m - 1, d) / 86400000; };

  const geo = $derived.by(() => {
    const fin = num(aujourdhui), debut = fin - jours;
    const vals = serie.flatMap((p) => [p.poids, p.tendance]);
    let min = Math.min(...vals), max = Math.max(...vals);
    if (max - min < 2) { const c = (max + min) / 2; min = c - 1; max = c + 1; }
    min = Math.floor(min * 2) / 2; max = Math.ceil(max * 2) / 2;
    const x = (j) => G + ((num(j) - debut) / (fin - debut)) * (L - G - D);
    const y = (v) => HAUT + (1 - (v - min) / (max - min)) * (H - HAUT - BAS);
    const pas = max - min > 6 ? 2 : max - min > 3 ? 1 : 0.5;
    const graduations = [];
    for (let v = min; v <= max + 1e-9; v += pas) graduations.push(Math.round(v * 10) / 10);
    return { x, y, graduations, ligne: serie.map((p) => `${x(p.jour)},${y(p.tendance)}`).join(" ") };
  });
  const fmt = (v) => String(v).replace(".", ",");
</script>

{#if serie.length}
  <svg viewBox={`0 0 ${L} ${H}`} role="img" aria-label={`Poids sur ${jours} jours : tendance de ${fmt(serie[0].tendance)} à ${fmt(serie[serie.length - 1].tendance)} kg`}>
    {#each geo.graduations as g (g)}
      <line class="grille" x1={G} x2={L - D} y1={geo.y(g)} y2={geo.y(g)} />
      <text class="axe" x={G - 4} y={geo.y(g) + 4} text-anchor="end">{fmt(g)}</text>
    {/each}
    <text class="axe" x={G} y={H - 4}>il y a {jours} j</text>
    <text class="axe" x={L - D} y={H - 4} text-anchor="end">aujourd'hui</text>
    {#each serie as p (p.jour)}
      <circle class="point" cx={geo.x(p.jour)} cy={geo.y(p.poids)} r="3" />
    {/each}
    {#if serie.length > 1}<polyline class="tendance" points={geo.ligne} />{/if}
  </svg>
{/if}

<style>
  svg { width: 100%; height: auto; display: block; }
  .grille { stroke: var(--line); stroke-width: 1; }
  .axe { fill: var(--muted); font-size: 10px; }
  .point { fill: var(--muted); opacity: 0.6; }
  .tendance { fill: none; stroke: var(--primary); stroke-width: 2.5; stroke-linejoin: round; stroke-linecap: round; }
</style>
