<script>
  import { onMount } from "svelte";
  import { pb, errMsg } from "#lib/pb.js";
  import { session } from "#lib/session.svelte.js";
  import { aujourdhui, libelleJour } from "#lib/jour.js";
  import { duree, morceauxLocaux, garderMorceaux, surAppareil } from "#lib/musique.js";

  /** @type {any[]} */
  let morceaux = $state(morceauxLocaux());
  /** @type {any} */
  let bilan = $state(null);
  /** @type {Record<string, boolean>} */
  let locaux = $state({});
  let erreur = $state("");
  let horsLigne = $state(false);
  let voirArchives = $state(false);

  async function charger() {
    erreur = "";
    try {
      const [liste, b] = await Promise.all([
        pb.collection("mus_morceaux").getFullList({ sort: "-updated", filter: `owner = "${session.user?.id}"` }),
        pb.send("/api/tracol/musique/bilan", { method: "GET", query: { aujourdhui: aujourdhui() } }),
      ]);
      morceaux = liste;
      bilan = b;
      horsLigne = false;
      garderMorceaux(liste);
    } catch (e) {
      if (/** @type {any} */ (e)?.status === 0 && morceaux.length) horsLigne = true;
      else erreur = errMsg(e);
    }
    for (const m of morceaux) locaux[m.id] = await surAppareil(m);
  }
  onMount(charger);

  const visibles = $derived(morceaux.filter((m) => !!m.archive === voirArchives));
  const nbArchives = $derived(morceaux.filter((m) => m.archive).length);
  const maxJour = $derived(Math.max(15, ...(bilan?.sept_jours || []).map((/** @type {any} */ j) => j.minutes)));
  const initiale = (/** @type {string} */ j) => new Date(j + "T12:00").toLocaleDateString("fr-FR", { weekday: "narrow" });
</script>

<svelte:head><title>Musique · TRACOL Life</title></svelte:head>

<div class="titre">
  <h1>Musique</h1>
  <div class="boutons">
    <a class="btn secondaire" href="/musique/youtube">YouTube</a>
    <a class="btn" href="/musique/morceau/modifier">+ Morceau</a>
  </div>
</div>

{#if erreur}<p class="error" role="alert">{erreur}</p>{/if}
{#if horsLigne}<p class="muted">Hors ligne : les morceaux gardés sur cet appareil restent jouables.</p>{/if}

{#if bilan}
  <section class="card bilan">
    <div class="chiffres">
      <div><strong class="chiffre">{duree(bilan.semaine_minutes)}</strong><span class="muted">cette semaine</span></div>
      <div><strong class="chiffre">{bilan.jours_semaine}</strong><span class="muted">jour{bilan.jours_semaine > 1 ? "s" : ""} joué{bilan.jours_semaine > 1 ? "s" : ""}</span></div>
      <div><strong class="chiffre">{bilan.serie}</strong><span class="muted">jour{bilan.serie > 1 ? "s" : ""} d'affilée</span></div>
    </div>
    <div class="jours" aria-label="Minutes jouées les 7 derniers jours">
      {#each bilan.sept_jours as j (j.jour)}
        <div class="jour" title={`${libelleJour(j.jour)} : ${j.minutes} min`}>
          <div class="barre"><span style:height="{(j.minutes / maxJour) * 100}%" class:vide={!j.minutes}></span></div>
          <span class="muted">{initiale(j.jour)}</span>
        </div>
      {/each}
    </div>
    {#if bilan.semaine_prec_minutes}
      <p class="muted petit">Semaine dernière : {duree(bilan.semaine_prec_minutes)} · depuis le début : {duree(bilan.total_minutes)}</p>
    {/if}
  </section>
{/if}

{#if !morceaux.length && !erreur}
  <section class="card">
    <h2>Premier morceau</h2>
    <p class="muted">
      Ajoute l'enregistrement du morceau (MP3, M4A…) et, si tu l'as, sa partition Guitar Pro (.gp, .gp5…) : tu pourras le
      ralentir sans changer la hauteur, boucler un passage, découper le morceau en sections et suivre la partition de batterie
      pendant l'écoute.
    </p>
    <div class="boutons">
      <a class="btn" href="/musique/youtube">Depuis YouTube</a>
      <a class="btn secondaire" href="/musique/morceau/modifier">Depuis un fichier</a>
    </div>
  </section>
{/if}

<ul class="liste">
  {#each visibles as m (m.id)}
    {@const st = bilan?.morceaux?.[m.id]}
    <li>
      <a class="card morceau" href={`/musique/morceau?id=${m.id}`}>
        <div class="ligne">
          <strong>{m.titre}</strong>
          {#if m.vitesse_cible && st?.vitesse_max}
            <span class="vitesse" class:atteinte={st.vitesse_max >= m.vitesse_cible}>{st.vitesse_max} % / {m.vitesse_cible} %</span>
          {:else if st?.vitesse_max}
            <span class="vitesse">{st.vitesse_max} %</span>
          {/if}
        </div>
        <div class="muted">
          {[m.artiste, m.bpm ? `${m.bpm} BPM` : "", m.audio ? "" : "partition seule", m.audio && m.partition ? "partition" : "", locaux[m.id] ? "sur l'appareil" : ""].filter(Boolean).join(" · ") || "—"}
        </div>
        {#if st}
          <div class="muted petit">{duree(Math.round(st.duree / 60))} de travail · dernière fois {libelleJour(st.dernier).toLowerCase()}</div>
        {/if}
      </a>
    </li>
  {/each}
</ul>

{#if nbArchives}
  <button type="button" class="secondary" onclick={() => (voirArchives = !voirArchives)}>
    {voirArchives ? "Morceaux en cours" : `Morceaux archivés (${nbArchives})`}
  </button>
{/if}

<style>
  .titre { display: flex; justify-content: space-between; align-items: center; gap: 12px; margin-bottom: 8px; }
  .titre h1 { margin: 0; }
  .boutons { display: flex; gap: 8px; flex-wrap: wrap; }
  .btn.secondaire { background: transparent; color: var(--text); border: 1px solid var(--line); }
  .chiffres { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; }
  .chiffres div { display: flex; flex-direction: column; }
  .chiffres strong { font-size: 1.4rem; }
  .jours { display: flex; gap: 6px; margin-top: 14px; height: 70px; }
  .jour { flex: 1; display: flex; flex-direction: column; align-items: center; gap: 4px; }
  .jour .barre { flex: 1; width: 100%; max-width: 28px; display: flex; align-items: flex-end; background: var(--bg); border-radius: 6px; overflow: hidden; }
  .jour .barre span { display: block; width: 100%; min-height: 3px; background: var(--primary); border-radius: 6px; }
  .jour .barre span.vide { background: transparent; }
  .liste { list-style: none; margin: 0; padding: 0; }
  .morceau { display: block; color: inherit; text-decoration: none; }
  .ligne { display: flex; justify-content: space-between; gap: 8px; align-items: baseline; }
  .vitesse { font-size: 0.85rem; font-weight: 700; color: var(--muted); white-space: nowrap; }
  .vitesse.atteinte { color: var(--primary-strong); }
  .petit { font-size: 0.8rem; margin: 6px 0 0; }
</style>
