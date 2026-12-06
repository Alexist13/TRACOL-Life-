<script>
  // Solde projeté fin de mois (12 mois) : barres, en rouge sous zéro.
  import { euros, nomMois } from "#lib/finances.js";
  /** @type {{ points: { mois: string, solde: number }[], depart: number }} */
  let { points, depart } = $props();
  const L = 340, H = 140, M = 4;
  const vals = $derived([depart, ...points.map((p) => p.solde)]);
  const max = $derived(Math.max(0, ...vals));
  const min = $derived(Math.min(0, ...vals));
  const y = (v) => M + ((max - v) / (max - min || 1)) * (H - 2 * M);
  const w = $derived((L - 8) / points.length);
</script>

<svg viewBox={`0 0 ${L} ${H + 18}`} role="img" aria-label={`Solde prévu : ${points.map((p) => `${nomMois(p.mois)} ${euros(p.solde)}`).join(", ")}`}>
  <line x1="0" x2={L} y1={y(0)} y2={y(0)} stroke="var(--line)" stroke-width="1" />
  {#each points as p, i (p.mois)}
    <rect x={4 + i * w + 2} width={w - 4} y={Math.min(y(p.solde), y(0))} height={Math.max(1, Math.abs(y(p.solde) - y(0)))} rx="3" fill={p.solde < 0 ? "var(--danger)" : "var(--primary)"} opacity={i === 0 ? 1 : 0.85} />
    {#if i % 2 === 0}<text x={4 + i * w + w / 2} y={H + 14} text-anchor="middle" font-size="10" fill="var(--muted)">{nomMois(p.mois).slice(0, 4).replace(".", "")}</text>{/if}
  {/each}
</svg>

<style>
  svg { width: 100%; height: auto; display: block; }
</style>
