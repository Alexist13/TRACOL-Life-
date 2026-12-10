<script>
  // Repas dont l'IA a proposé les portions (photo ou description) : à valider d'un geste, ou à corriger.
  import { onMount } from "svelte";
  import { pb, errMsg } from "#lib/pb.js";
  import { PORTIONS, photoApi, nomType, resume } from "#lib/alimentation.js";
  import { libelleJour } from "#lib/jour.js";
  import { rafraichirAValider } from "#lib/aValider.svelte.js";

  /** @type {{ onvalide?: () => void }} */
  let { onvalide } = $props();

  /** @type {any[]} */
  let liste = $state([]);
  let erreur = $state("");
  /** @type {Record<string, boolean>} */
  let enCours = $state({});

  async function charger() {
    try {
      liste = await pb.collection("meals").getFullList({ filter: "analyse_etat = 'proposee'", sort: "-jour,-created" });
    } catch (e) {
      erreur = errMsg(e);
    }
  }
  onMount(charger);

  const vide = (r) => PORTIONS.every((p) => !Number(r[p.cle]));
  /** Portions à valider : celles du repas si tu les as déjà notées, sinon celles proposées par l'IA. */
  const proposees = (r) => (vide(r) && r.analyse?.portions ? r.analyse.portions : r);

  async function valider(r) {
    enCours[r.id] = true;
    erreur = "";
    try {
      const data = { analyse_etat: "validee" };
      if (vide(r) && r.analyse?.portions) for (const p of PORTIONS) data[p.cle] = r.analyse.portions[p.cle] || 0;
      if (!r.description && r.analyse?.description) data.description = r.analyse.description;
      await pb.collection("meals").update(r.id, data);
      liste = liste.filter((x) => x.id !== r.id);
      rafraichirAValider();
      onvalide?.();
    } catch (e) {
      erreur = errMsg(e);
    } finally {
      enCours[r.id] = false;
    }
  }

  async function toutValider() {
    for (const r of [...liste]) await valider(r);
  }
</script>

{#if liste.length}
  <section class="card a-valider">
    <div class="titre">
      <h2>✅ {liste.length} repas à valider</h2>
      {#if liste.length > 1}<button type="button" class="secondary petit" onclick={toutValider}>Tout valider</button>{/if}
    </div>
    <p class="muted petit">Portions proposées par l'IA. Valide si c'est juste, sinon corrige.</p>
    <ul>
      {#each liste as r (r.id)}
        <li>
          {#if r.photo}<img src={photoApi.miniature(r)} alt="" width="56" height="56" loading="lazy" />{:else}<span class="sans" aria-hidden="true">🍽️</span>{/if}
          <div class="texte">
            <strong>{nomType(r.type)} · {libelleJour(r.jour).toLowerCase()}</strong>
            {#if r.description || r.analyse?.description || r.analyse?.plats}<span class="desc muted">{r.description || r.analyse?.description || r.analyse?.plats}</span>{/if}
            <span>{resume(proposees(r))}</span>
            <div class="boutons">
              <button type="button" onclick={() => valider(r)} disabled={enCours[r.id]}>✔ Valider</button>
              <a class="btn secondary" href={`/alimentation/repas?id=${r.id}`}>Corriger</a>
            </div>
          </div>
        </li>
      {/each}
    </ul>
    {#if erreur}<p class="error" role="alert">{erreur}</p>{/if}
  </section>
{/if}

<style>
  .a-valider { border-color: var(--primary); }
  .titre { display: flex; justify-content: space-between; align-items: center; gap: 8px; }
  .titre h2 { margin: 0; }
  .petit { font-size: 0.8rem; }
  .titre .petit { min-height: 0; padding: 6px 10px; }
  ul { list-style: none; padding: 0; margin: 8px 0 0; }
  li { display: flex; gap: 10px; padding: 10px 0; border-top: 1px solid var(--line); }
  img, .sans { width: 56px; height: 56px; border-radius: 10px; object-fit: cover; flex-shrink: 0; }
  .sans { display: grid; place-items: center; background: var(--primary-soft); font-size: 1.5rem; }
  .texte { display: flex; flex-direction: column; gap: 3px; min-width: 0; flex: 1; }
  .desc { font-size: 0.85rem; display: -webkit-box; -webkit-line-clamp: 2; line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
  .boutons { display: flex; gap: 8px; margin-top: 4px; }
  .boutons > * { flex: 1; min-height: 40px; padding: 6px 10px; }
  .boutons .btn.secondary { background: transparent; color: var(--text); border: 1px solid var(--line); }
</style>
