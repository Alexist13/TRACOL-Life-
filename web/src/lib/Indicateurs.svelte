<script>
  // En-tête « tableau de bord » d'Aujourd'hui : score d'hier, objectif principal, poids, priorité.
  // Chaque chiffre vient d'un calcul du NAS ; une donnée absente laisse sa case en attente.
  import { onMount } from "svelte";
  import { pb } from "#lib/pb.js";
  import { aujourdhui, decaler } from "#lib/jour.js";
  import { repasApi, poidsApi, fmt } from "#lib/alimentation.js";
  import { objectifsApi } from "#lib/objectifs.js";

  let score = $state(null);
  let objectif = $state(null);
  let poids = $state(null);
  let priorites = $state([]);
  let nuit = $state(null); // { valeur (s), jour }
  let pas = $state(null);

  const auj = aujourdhui();
  const lundi = () => { const j = new Date().getDay(); return decaler(auj, -((j + 6) % 7)); };

  onMount(() => {
    repasApi.bilan(decaler(auj, -1)).then((b) => (score = b.score)).catch(() => {});
    objectifsApi.tous().then((l) => (objectif = l.find((g) => g.etat === "en_cours" && g.pct != null) || null)).catch(() => {});
    poidsApi.resume(auj, 30).then((p) => (poids = p)).catch(() => {});
    pb.send("/api/tracol/sante/dernieres", {}).then((d) => {
      const recent = (m) => (m && m.jour >= decaler(auj, -1) ? m : null);
      nuit = recent(d.sommeil_duree);
      pas = d.pas && d.pas.jour === decaler(auj, -1) ? d.pas : null;
    }).catch(() => {});
    pb.collection("reviews").getFirstListItem(pb.filter("semaine = {:s}", { s: lundi() })).then((r) => (priorites = r.priorites || [])).catch(() => {});
  });

  const duree = (s) => { const m = Math.round(s / 60); return `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, "0")}`; };
  const milliers = (n) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, " ");
  const C = 2 * Math.PI * 26;
  const arc = (pct) => `${(Math.max(0, Math.min(100, pct || 0)) / 100) * C} ${C}`;
</script>

<div class="grille">
  <a class="case" href="/alimentation/historique">
    <svg width="64" height="64" viewBox="0 0 64 64" role="img" aria-label={score == null ? "Pas de score hier" : `Score d'hier ${score} sur 100`}>
      <circle cx="32" cy="32" r="26" fill="none" stroke="var(--line)" stroke-width="7" />
      {#if score != null}<circle cx="32" cy="32" r="26" fill="none" stroke="var(--primary)" stroke-width="7" stroke-linecap="round" stroke-dasharray={arc(score)} transform="rotate(-90 32 32)" />{/if}
      <text x="32" y="37" text-anchor="middle" class="chiffre" fill="var(--text)" font-size="16" font-weight="600">{score ?? "–"}</text>
    </svg>
    <span>Score hier</span>
  </a>
  <a class="case" href={objectif ? `/objectifs/objectif?id=${objectif.id}` : "/objectifs"}>
    <svg width="64" height="64" viewBox="0 0 64 64" role="img" aria-label={objectif ? `${objectif.titre} ${objectif.pct} %` : "Aucun objectif"}>
      <circle cx="32" cy="32" r="26" fill="none" stroke="var(--line)" stroke-width="7" />
      {#if objectif}<circle cx="32" cy="32" r="26" fill="none" stroke="#5ab8f0" stroke-width="7" stroke-linecap="round" stroke-dasharray={arc(objectif.pct)} transform="rotate(-90 32 32)" />{/if}
      <text x="32" y="37" text-anchor="middle" class="chiffre" fill="var(--text)" font-size="15" font-weight="600">{objectif ? `${objectif.pct}%` : "–"}</text>
    </svg>
    <span class="tronque">{objectif ? objectif.titre : "Objectif"}</span>
  </a>
  <a class="case" href="/alimentation/poids">
    <strong class="chiffre gros">{poids?.tendance != null ? fmt(poids.tendance) : "–"}</strong>
    {#if poids?.variation7 != null}<span class="evo" class:baisse={poids.variation7 < 0}>{poids.variation7 > 0 ? "+" : "−"}{fmt(Math.abs(poids.variation7))} kg / 7 j</span>{/if}
    <span>Poids</span>
  </a>
</div>

{#if nuit || pas}
  <div class="grille deux">
    <a class="case ligne-case" href="/sante">
      <span aria-hidden="true">😴</span>
      <strong class="chiffre">{nuit ? duree(nuit.valeur) : "–"}</strong>
      <span>{nuit && nuit.jour !== auj ? "nuit d'avant" : "cette nuit"}</span>
    </a>
    <a class="case ligne-case" href="/sante">
      <span aria-hidden="true">👟</span>
      <strong class="chiffre">{pas ? milliers(pas.valeur) : "–"}</strong>
      <span>pas hier</span>
    </a>
  </div>
{/if}

{#if priorites.length}
  <a class="card priorite" href="/objectifs/revue">
    <i aria-hidden="true"></i>
    <span>
      <small>Priorités de la semaine</small>
      {#each priorites as p, i (i)}<span class="ligne">{p.titre}</span>{/each}
    </span>
  </a>
{/if}

<style>
  .grille { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px; margin-bottom: 14px; }
  .case { background: var(--card); border: 1px solid var(--line); border-radius: var(--radius); padding: 12px 6px; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 6px; color: var(--text); text-decoration: none; min-width: 0; }
  .case span { font-size: 0.75rem; color: var(--muted); text-align: center; }
  .deux { grid-template-columns: repeat(2, minmax(0, 1fr)); margin-top: -4px; }
  .ligne-case { flex-direction: row; gap: 8px; padding: 10px 8px; }
  .ligne-case strong { font-size: 1.1rem; font-weight: 600; }
  .tronque { max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .gros { font-size: 1.5rem; font-weight: 600; }
  .case .evo { color: var(--warn); font-size: 0.75rem; }
  .case .evo.baisse { color: var(--primary-strong); }
  .priorite { display: flex; gap: 12px; color: var(--text); text-decoration: none; }
  .priorite i { width: 6px; border-radius: 3px; background: var(--primary); flex: 0 0 auto; }
  .priorite small { display: block; font-size: 0.7rem; font-weight: 600; letter-spacing: 0.08em; text-transform: uppercase; color: var(--muted); }
  .priorite .ligne { display: block; font-weight: 600; }
</style>
