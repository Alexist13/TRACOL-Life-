<script>
  import { onMount } from "svelte";
  import { pb, errMsg } from "#lib/pb.js";
  import { aujourdhui } from "#lib/jour.js";
  import { tachesApi } from "#lib/taches.js";
  import LigneTache from "#lib/LigneTache.svelte";
  import CarteObjectif from "#lib/CarteObjectif.svelte";

  const auj = aujourdhui();
  const ETAPES = ["Alimentation et poids", "Tâches", "Objectifs", "Priorités"];
  let d = $state(null);
  let etape = $state(0);
  let priorites = $state([{ titre: "" }, { titre: "" }, { titre: "" }]);
  let notes = $state("");
  let erreur = $state("");
  let enregistree = $state(false);
  let enCours = $state(false);
  let historique = $state([]);

  async function charger() {
    d = await pb.send(`/api/tracol/revue?aujourdhui=${auj}`, { method: "GET" });
    if (d.revue && !enregistree) {
      priorites = [...d.revue.priorites, { titre: "" }, { titre: "" }, { titre: "" }].slice(0, 3);
      notes = d.revue.notes;
    }
  }

  onMount(async () => {
    try {
      await charger();
      historique = (await pb.collection("reviews").getList(1, 12, { sort: "-semaine" })).items;
    } catch (e) {
      erreur = errMsg(e);
    }
  });

  const fr = (x) => String(Math.round(x * 10) / 10).replace(".", ",");
  const dateCourte = (j) => { const [a, m, x] = j.split("-").map(Number); return new Date(a, m - 1, x).toLocaleDateString("fr-FR", { day: "numeric", month: "long" }); };

  async function cocher(t) {
    try {
      await tachesApi.cocher(t, t.etat !== "fait");
      await charger();
    } catch (e) {
      erreur = errMsg(e);
    }
  }

  async function toutReporter() {
    try {
      for (const t of d.taches.enRetard) await tachesApi.modifier(t.id, { echeance: d.semaine });
      await charger();
    } catch (e) {
      erreur = errMsg(e);
    }
  }

  // Suggestions de priorités : tâches en retard, prochaines actions des objectifs, tâches prioritaires à venir.
  const suggestions = $derived.by(() => {
    if (!d) return [];
    const s = [];
    for (const g of d.objectifs) if (g.prochaine) {
      const t = g.taches?.find((x) => x.titre === g.prochaine && x.etat !== "fait");
      s.push({ titre: g.prochaine, tache: t?.id || "", objectif: g.id, source: g.titre });
    }
    for (const t of d.taches.enRetard) s.push({ titre: t.titre, tache: t.id, objectif: t.objectif || "", source: "en retard" });
    for (const t of d.taches.aVenir.filter((x) => x.priorite === "haute")) s.push({ titre: t.titre, tache: t.id, objectif: t.objectif || "", source: "prioritaire" });
    const vus = new Set();
    return s.filter((x) => !vus.has(x.titre) && vus.add(x.titre)).slice(0, 8);
  });
  const dejaChoisie = (x) => priorites.some((p) => p.titre === x.titre);

  function choisir(x) {
    const i = priorites.findIndex((p) => !p.titre.trim());
    if (i < 0) return;
    priorites[i] = { titre: x.titre, tache: x.tache, objectif: x.objectif };
  }

  async function enregistrer() {
    erreur = "";
    enCours = true;
    try {
      await pb.send("/api/tracol/revue", { method: "POST", body: { aujourdhui: auj, priorites: priorites.filter((p) => p.titre.trim()), notes } });
      enregistree = true;
      historique = (await pb.collection("reviews").getList(1, 12, { sort: "-semaine" })).items;
    } catch (e) {
      erreur = errMsg(e);
    }
    enCours = false;
  }
</script>

<svelte:head><title>Revue de la semaine · TRACOL Life</title></svelte:head>

<p><a href="/objectifs">← Objectifs</a></p>
<h1>Revue de la semaine</h1>

{#if erreur}<p class="error">{erreur}</p>{/if}

{#if !d}
  {#if !erreur}<p class="muted">Chargement…</p>{/if}
{:else if enregistree}
  <section class="card">
    <h2>C'est fait ✅</h2>
    <p>Tes priorités pour la semaine du {dateCourte(d.semaine)} :</p>
    <ol>{#each priorites.filter((p) => p.titre.trim()) as p}<li>{p.titre}</li>{/each}</ol>
    <p class="muted">Elles apparaîtront chaque matin dans ton bilan.</p>
    <a class="btn block" href="/aujourdhui">Retour à Aujourd'hui</a>
  </section>
{:else}
  <p class="muted">Semaine du {dateCourte(d.periode.de)} au {dateCourte(d.periode.a)}, pour préparer celle du {dateCourte(d.semaine)}.{d.revue ? " Revue déjà faite : tu peux la modifier." : ""}</p>

  <ol class="etapes">
    {#each ETAPES as nom, i}
      <li><button type="button" class:actif={etape === i} class:passee={etape > i} onclick={() => (etape = i)}>{i + 1}. {nom}</button></li>
    {/each}
  </ol>

  {#if etape === 0}
    <section class="card">
      <h2>Alimentation</h2>
      <p>{d.alimentation.phrase}</p>
      {#if d.alimentation.ecarts.length}
        <ul>{#each d.alimentation.ecarts as e}<li>{e.texte}</li>{/each}</ul>
      {/if}
      {#if d.suggestion}<p class="note">💡 {d.suggestion.texte} <a href="/alimentation/historique">Voir l'historique</a></p>{/if}
      <h2>Poids</h2>
      {#if d.poids.tendance != null}
        <p>Tendance : {fr(d.poids.tendance)} kg{d.poids.variation7 != null ? ` (${d.poids.variation7 > 0 ? "+" : "−"}${fr(Math.abs(d.poids.variation7))} kg en 7 jours)` : ""}.</p>
      {:else}
        <p class="muted">Pas de pesée récente.</p>
      {/if}
    </section>
  {:else if etape === 1}
    <section class="card">
      <h2>Faites ({d.taches.faites.length})</h2>
      {#each d.taches.faites as t (t.id)}<LigneTache {t} oncocher={cocher} montrerProjet={false} />{:else}<p class="muted">Aucune tâche cochée cette semaine.</p>{/each}
    </section>
    <section class="card">
      <h2>En retard ({d.taches.enRetard.length})</h2>
      {#each d.taches.enRetard as t (t.id)}<LigneTache {t} oncocher={cocher} montrerProjet={false} />{:else}<p>Rien en retard. 👏</p>{/each}
      {#if d.taches.enRetard.length}
        <button type="button" class="secondary" onclick={toutReporter}>Tout reporter à lundi</button>
        <p class="muted">Ou ouvre une tâche pour la supprimer si elle n'a plus de sens.</p>
      {/if}
    </section>
    {#if d.taches.aVenir.length}
      <section class="card">
        <h2>Déjà prévu la semaine prochaine ({d.taches.aVenir.length})</h2>
        {#each d.taches.aVenir as t (t.id)}<LigneTache {t} oncocher={cocher} montrerProjet={false} />{/each}
      </section>
    {/if}
  {:else if etape === 2}
    {#each d.objectifs as g (g.id)}<CarteObjectif {g} avecEnfants={false} />{:else}
      <section class="card"><p class="muted">Aucun objectif en cours. <a href="/objectifs/objectif">En créer un</a></p></section>
    {/each}
  {:else}
    <section class="card">
      <h2>Tes 3 priorités</h2>
      <p class="muted">Ce qui compte vraiment cette semaine. Trois au plus.</p>
      {#each priorites as p, i}
        <input class="prio" bind:value={p.titre} oninput={() => { p.tache = ""; p.objectif = ""; }} placeholder={`Priorité ${i + 1}`} maxlength="200" aria-label={`Priorité ${i + 1}`} />
      {/each}
      {#if suggestions.length}
        <p class="muted petit">Idées :</p>
        <div class="chips">
          {#each suggestions as x}
            <button type="button" class="chip" disabled={dejaChoisie(x)} onclick={() => choisir(x)}>{x.titre} <span class="muted">· {x.source}</span></button>
          {/each}
        </div>
      {/if}
      <label>Notes <textarea bind:value={notes} rows="3" maxlength="5000" placeholder="Ce qui a marché, ce qui a coincé…"></textarea></label>
      <button type="button" class="block" disabled={enCours || !priorites.some((p) => p.titre.trim())} onclick={enregistrer}>Valider ma revue</button>
    </section>
  {/if}

  <div class="nav">
    <button type="button" class="secondary" disabled={etape === 0} onclick={() => etape--}>Précédent</button>
    {#if etape < 3}<button type="button" onclick={() => etape++}>Suivant</button>{/if}
  </div>
{/if}

{#if historique.length}
  <details class="card">
    <summary>Revues précédentes ({historique.length})</summary>
    {#each historique as r (r.id)}
      <div class="ancienne">
        <strong>Semaine du {dateCourte(r.semaine)}</strong>
        <ol>{#each r.priorites || [] as p}<li>{p.titre}</li>{/each}</ol>
        {#if r.resume?.alimentation}<p class="muted petit">{r.resume.alimentation} {r.resume.faites} tâches faites, {r.resume.enRetard} en retard.</p>{/if}
        {#if r.notes}<p class="petit">{r.notes}</p>{/if}
      </div>
    {/each}
  </details>
{/if}

<style>
  .etapes { display: flex; gap: 4px; list-style: none; padding: 0; margin: 12px 0; overflow-x: auto; }
  .etapes button { flex: 0 0 auto; white-space: nowrap; background: transparent; color: inherit; border: 1px solid var(--line); border-radius: 18px; min-height: 34px; padding: 4px 10px; font-size: 0.85rem; }
  .etapes button.passee { border-color: var(--primary); }
  .etapes button.actif { background: var(--primary); color: var(--on-primary); border-color: var(--primary); }
  h2 { font-size: 1rem; margin: 0 0 6px; }
  .card h2:not(:first-child) { margin-top: 12px; }
  ul, ol { margin: 4px 0; padding-left: 20px; }
  .note { background: var(--primary-soft); padding: 8px; border-radius: 8px; }
  .prio { margin-bottom: 8px; }
  .chips { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 12px; }
  .chip { min-height: 32px; padding: 4px 10px; border-radius: 16px; background: transparent; color: inherit; border: 1px solid var(--line); font-size: 0.85rem; text-align: left; }
  .chip:disabled { opacity: 0.4; }
  label { display: flex; flex-direction: column; gap: 4px; margin: 8px 0 12px; }
  .nav { display: flex; justify-content: space-between; gap: 8px; margin: 12px 0; }
  .petit { font-size: 0.85rem; }
  .ancienne { padding: 8px 0; border-top: 1px solid var(--line); }
</style>
