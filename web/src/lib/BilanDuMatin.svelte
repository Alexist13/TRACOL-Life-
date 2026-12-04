<script>
  import { onMount } from "svelte";
  import { pb, errMsg } from "#lib/pb.js";
  import { aujourdhui } from "#lib/jour.js";
  import { envoyerPosition } from "#lib/position.js";

  /** @type {any} */
  let b = $state(null);
  let erreur = $state("");
  let enCours = $state(false);

  const HORIZONS = [
    { cle: "aujourdhui", nom: "Aujourd'hui" },
    { cle: "court", nom: "Cette semaine" },
    { cle: "long", nom: "Objectifs" },
  ];
  // Repliées par défaut : seulement les sections longues de court et long terme.
  const ouverte = (s) => s.horizon === "aujourdhui" || s.lignes.length <= 2;

  async function charger(recalculer = false) {
    enCours = true;
    erreur = "";
    try {
      const heure = new Date().getHours();
      b = recalculer
        ? await pb.send("/api/tracol/bilan", { method: "POST", body: { aujourdhui: aujourdhui(), heure } })
        : await pb.send(`/api/tracol/bilan?aujourdhui=${aujourdhui()}&heure=${heure}`, { method: "GET" });
    } catch (e) {
      erreur = errMsg(e);
    } finally {
      enCours = false;
    }
  }
  onMount(async () => {
    await charger();
    // Météo « là où tu es » : si la position a changé depuis le dernier bilan, on le refait.
    if (await envoyerPosition()) await charger(true);
  });

  const heureDe = (d) => (d ? new Date(d.replace(" ", "T")).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" }) : "");
</script>

<section class="card bilan">
  <h2>☀️ Bilan du matin</h2>
  {#if b}
    {#each HORIZONS as h (h.cle)}
      <!-- Le conseil du jour est affiché à part, en direct (il suit l'heure et les repas notés). -->
      {@const sections = b.sections.filter((s) => s.horizon === h.cle && s.cle !== "conseil")}
      {#if sections.length}
        <p class="horizon muted">{h.nom}</p>
        {#each sections as s (s.cle)}
          <details open={ouverte(s)}>
            <summary>{s.titre}</summary>
            {#if s.etat === "indisponible"}
              <p class="muted">Indisponible pour l'instant.</p>
            {:else}
              {#each s.lignes as l, i (i)}<p class:muted={s.etat === "vide"}>{l}</p>{/each}
            {/if}
          </details>
        {/each}
      {/if}
    {/each}
    <p class="muted petit">
      Calculé sur ton NAS à {heureDe(b.calcule)}{b.envoye ? ` · notification envoyée à ${heureDe(b.envoye)}` : ""}.
    </p>
    <button type="button" class="block secondary" onclick={() => charger(true)} disabled={enCours}>{enCours ? "Calcul…" : "Refaire mon bilan"}</button>
  {:else if !erreur}
    <p class="muted">…</p>
  {/if}
  {#if erreur}<p class="error" role="alert">{erreur}</p>{/if}
</section>

<nav class="raccourcis" aria-label="Raccourcis">
  <a class="card" href="/alimentation/repas">🍽️<span>Un repas</span></a>
  <a class="card" href="/alimentation/poids">⚖️<span>Mon poids</span></a>
  <a class="card" href="/taches">✅<span>Une tâche</span></a>
</nav>

<style>
  .bilan h2 { margin-top: 0; }
  .horizon { text-transform: uppercase; font-size: 0.75rem; letter-spacing: 0.05em; margin: 12px 0 4px; }
  details { border-top: 1px solid var(--line); padding: 6px 0; }
  summary { font-weight: 600; cursor: pointer; padding: 2px 0; }
  details p { margin: 4px 0; }
  .petit { font-size: 0.8rem; margin: 10px 0 8px; }
  .raccourcis { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; margin-bottom: 16px; }
  .raccourcis a { display: flex; flex-direction: column; align-items: center; gap: 4px; text-decoration: none; color: inherit; font-size: 1.4rem; padding: 12px 4px; margin: 0; }
  .raccourcis span { font-size: 0.85rem; }
</style>
