<script>
  import { pb, errMsg } from "#lib/pb.js";

  let fichier = $state(null);
  let a = $state(null);
  let coches = $state({});
  let erreur = $state("");
  let resultat = $state(null);
  let enCours = $state(false);

  async function choisirFichier(ev) {
    erreur = "";
    a = resultat = null;
    const f = ev.currentTarget.files?.[0];
    if (!f) return;
    try {
      fichier = await f.text();
      a = await pb.send("/api/tracol/import/clickup", { method: "POST", body: { fichier } });
      coches = {};
      for (const g of a.parProjet) for (const t of g.taches) coches[t.id] = t.proposee && !t.doublon;
    } catch (e) {
      erreur = errMsg(e);
    }
  }

  const nb = $derived(Object.values(coches).filter(Boolean).length);
  const nbProjets = $derived(a ? a.parProjet.filter((g) => g.nouveau && g.taches.some((t) => coches[t.id])).length : 0);
  const PRIO = { haute: "🔴 ", normale: "", basse: "🔵 " };

  function basculerGroupe(g, v) {
    for (const t of g.taches) if (!t.doublon) coches[t.id] = v;
  }

  async function importer() {
    if (!confirm(`Importer ${nb} tâche${nb > 1 ? "s" : ""} ?`)) return;
    enCours = true;
    erreur = "";
    try {
      resultat = await pb.send("/api/tracol/import/clickup", { method: "POST", body: { fichier, choix: Object.keys(coches).filter((k) => coches[k]) } });
      a = null;
    } catch (e) {
      erreur = errMsg(e);
    }
    enCours = false;
  }
</script>

<svelte:head><title>Import ClickUp · TRACOL Life</title></svelte:head>

<p><a href="/taches">← Tâches</a></p>
<h1>Import ClickUp</h1>

{#if resultat}
  <section class="card">
    <p class="ok">{resultat.crees} tâche{resultat.crees > 1 ? "s" : ""} importée{resultat.crees > 1 ? "s" : ""}, {resultat.projetsCrees} projet{resultat.projetsCrees > 1 ? "s" : ""} créé{resultat.projetsCrees > 1 ? "s" : ""}.</p>
    <a class="btn block" href="/taches">Voir mes tâches</a>
  </section>
{:else}
  <section class="card">
    <p>Choisis le fichier d'import préparé par Claude (<code>clickup-import.json</code>). Rien n'est importé avant ta validation.</p>
    <input type="file" accept="application/json,.json" onchange={choisirFichier} aria-label="Fichier d'import" />
    <p class="muted petit">Tu peux relancer l'import : les tâches déjà importées sont ignorées.</p>
  </section>
{/if}

{#if erreur}<p class="error">{erreur}</p>{/if}

{#if a}
  <p>
    {a.total} tâches ouvertes dans le fichier{a.doublons ? `, dont ${a.doublons} déjà importée${a.doublons > 1 ? "s" : ""}` : ""}.
    Décoche ce que tu ne veux pas reprendre.
  </p>
  {#each a.parProjet as g (g.nom)}
    <section class="card">
      <div class="entete">
        <h2>{g.nom || "Sans projet (boîte de réception)"}{#if g.nouveau}<span class="badge">nouveau projet</span>{/if}</h2>
        <span class="tout">
          <button type="button" class="lien" onclick={() => basculerGroupe(g, true)}>tout</button> ·
          <button type="button" class="lien" onclick={() => basculerGroupe(g, false)}>rien</button>
        </span>
      </div>
      {#each g.taches as t (t.id)}
        <label class="tache" class:doublon={t.doublon}>
          <input type="checkbox" bind:checked={coches[t.id]} disabled={t.doublon} />
          <span>
            {PRIO[t.priorite]}{t.titre}
            {#if t.doublon}<span class="muted petit"> · déjà importée</span>{/if}
            {#if !t.proposee && t.raison}<span class="raison">Claude propose de ne pas la reprendre : {t.raison}</span>{/if}
          </span>
        </label>
      {/each}
    </section>
  {/each}
  <div class="barre">
    <button type="button" class="block" disabled={!nb || enCours} onclick={importer}>
      Importer {nb} tâche{nb > 1 ? "s" : ""}{nbProjets ? ` et créer ${nbProjets} projet${nbProjets > 1 ? "s" : ""}` : ""}
    </button>
  </div>
{/if}

<style>
  .entete { display: flex; justify-content: space-between; align-items: baseline; gap: 8px; }
  h2 { font-size: 1rem; margin: 0 0 6px; }
  .badge { margin-left: 8px; font-size: 0.7rem; font-weight: 600; padding: 2px 6px; border-radius: 8px; background: var(--primary-soft); color: var(--primary-strong); vertical-align: middle; }
  .tout { font-size: 0.8rem; white-space: nowrap; }
  .lien { background: none; border: 0; padding: 0; min-height: 0; color: var(--primary-strong); text-decoration: underline; font-size: 0.8rem; }
  .tache { display: flex; gap: 10px; align-items: flex-start; padding: 6px 0; border-top: 1px solid var(--line); font-weight: normal; }
  .tache input { margin-top: 3px; width: 20px; height: 20px; flex: 0 0 auto; }
  .doublon { opacity: 0.5; }
  .raison { display: block; font-size: 0.8rem; color: var(--warn); }
  .petit { font-size: 0.8rem; }
  .barre { position: sticky; bottom: 76px; padding: 8px 0; }
</style>
