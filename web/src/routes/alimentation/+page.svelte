<script>
  import { page } from "$app/state";
  import { goto } from "$app/navigation";
  import { errMsg } from "#lib/pb.js";
  import { aujourdhui, decaler, libelleJour } from "#lib/jour.js";
  import { PORTIONS, repasApi, photoApi, boissonsApi, poidsApi, nomType, nomLieu, resume, fmt, variation } from "#lib/alimentation.js";
  import Compteur from "#lib/Compteur.svelte";
  import ConseilDuJour from "#lib/ConseilDuJour.svelte";
  import PhotosEnAttente from "#lib/PhotosEnAttente.svelte";
  import AValider from "#lib/AValider.svelte";
  import AvisIA from "#lib/AvisIA.svelte";
  import { objectifApi } from "#lib/objectif.js";
  import { onMount } from "svelte";

  const jour = $derived(page.url.searchParams.get("jour") || aujourdhui());

  /** @type {any} */
  let bilan = $state(null);
  /** @type {any[]} */
  let repas = $state([]);
  /** @type {Record<string, any>} */
  let boissons = $state({});
  let erreur = $state("");
  let charge = $state(false);
  /** @type {any} */
  let poids = $state(null);
  /** Repère calories (profil + poids) : null si le profil n'est pas rempli. @type {number|null} */
  let kcalVise = $state(null);
  onMount(() => {
    objectifApi.lire().then((r) => {
      const e = r.energie;
      kcalVise = e && !e.manque ? e.cible ?? e.entretien : null;
    }).catch(() => {});
  });

  async function charger(j) {
    erreur = "";
    try {
      const [b, r, d] = await Promise.all([repasApi.bilan(j), repasApi.duJour(j), boissonsApi.duJour(j)]);
      bilan = b;
      repas = r;
      boissons = Object.fromEntries(d.map((x) => [x.type, x]));
    } catch (e) {
      erreur = errMsg(e);
    } finally {
      charge = true;
    }
  }

  $effect(() => {
    charger(jour);
  });

  $effect(() => {
    poidsApi.resume(aujourdhui(), 30).then((r) => (poids = r)).catch(() => {});
  });

  async function boire(type, quantite) {
    try {
      boissons[type] = await boissonsApi.fixer(jour, type, quantite, boissons[type]);
      bilan = await repasApi.bilan(jour);
    } catch (e) {
      erreur = errMsg(e);
    }
  }

  const allerA = (j) => goto(j === aujourdhui() ? "/alimentation" : `/alimentation?jour=${j}`, { replaceState: true, keepFocus: true, noScroll: true });

  // Couleur d'une jauge : légumes et protéines doivent être atteints, le reste ne pas être dépassé.
  function etat(cle, fait, cible) {
    if (cle === "legumes" || cle === "proteines") return fait >= cible ? "bon" : "manque";
    return fait > cible ? "exces" : "bon";
  }
  const couleurScore = (s) => (s == null ? "neutre" : s >= 80 ? "bon" : s >= 55 ? "moyen" : "faible");
</script>

<svelte:head><title>Alimentation · TRACOL Life</title></svelte:head>

<div class="entete">
  <button class="secondary nav" aria-label="Jour précédent" onclick={() => allerA(decaler(jour, -1))}>‹</button>
  <h1>{libelleJour(jour)}</h1>
  <button class="secondary nav" aria-label="Jour suivant" disabled={jour >= aujourdhui()} onclick={() => allerA(decaler(jour, 1))}>›</button>
</div>

<AValider onvalide={() => charger(jour)} />

{#if erreur}<p class="error" role="alert">{erreur}</p>{/if}

{#if bilan}
  <section class="card resumejour">
    <div class={`score ${couleurScore(bilan.score)}`}>
      <strong>{bilan.score ?? "–"}</strong>
      <span>score</span>
    </div>
    <div class="infos">
      <p class="kcal"><strong>≈ {bilan.kcal}</strong> kcal estimées{#if kcalVise} <span class="muted">/ ~{kcalVise}</span>{/if}</p>
      {#each bilan.ecarts as e (e.texte)}
        <p class="muted">{e.texte}</p>
      {:else}
        <p class="muted">Tout est dans les cibles 👍</p>
      {/each}
    </div>
  </section>

  <section class="card">
    {#each PORTIONS as p (p.cle)}
      {@const fait = bilan.portions[p.cle]}
      {@const cible = bilan.cibles[p.cle]}
      <div class="jauge">
        <span class="nom">{p.emoji} {p.nom}</span>
        <span class="val">{fmt(fait)} / {fmt(cible)}</span>
        <div class="barre"><div class={`rempli ${etat(p.cle, fait, cible)}`} style:width={`${Math.min(100, cible > 0 ? (fait / cible) * 100 : fait > 0 ? 100 : 0)}%`}></div></div>
      </div>
    {/each}
  </section>
{/if}

<a class="btn ajouter" href={`/alimentation/repas?jour=${jour}`}>＋ Ajouter un repas</a>

<PhotosEnAttente onfini={() => charger(jour)} />

{#if jour === aujourdhui()}
  {#key bilan}<ConseilDuJour compact />{/key}
{/if}

<section>
  <h2>Repas</h2>
  {#each repas as r (r.id)}
    <a class="card repas" href={`/alimentation/repas?id=${r.id}`}>
      {#if r.photo}<img class="mini" src={photoApi.miniature(r)} alt="" loading="lazy" width="56" height="56" />{/if}
      <div class="corps">
        <strong>{nomType(r.type)}</strong>
        {#if r.lieu !== "maison"}<span class="badge">{nomLieu(r.lieu)}</span>{/if}
        {#if r.analyse_etat === "proposee"}<span class="badge alerte">à valider</span>{:else if r.analyse_etat === "attente"}<span class="badge">analyse en attente</span>{/if}
        {#if r.expand?.plats?.length}<p class="muted">{r.expand.plats.map((d) => d.nom).join(", ")}</p>{/if}
      </div>
      <span class="portions">{resume(r)}</span>
    </a>
  {:else}
    {#if charge}<p class="muted">Aucun repas noté pour ce jour.</p>{/if}
  {/each}
</section>

<section class="card boissons">
  <div class="ligne">
    <span>🍷 Alcool <span class="muted">(verres)</span></span>
    <Compteur libelle="verre d'alcool" valeur={boissons.alcool?.quantite ?? 0} onchange={(v) => boire("alcool", v)} />
  </div>
  <div class="ligne">
    <span>☕ Café <span class="muted">(tasses)</span></span>
    <Compteur libelle="tasse de café" valeur={boissons.cafe?.quantite ?? 0} onchange={(v) => boire("cafe", v)} />
  </div>
</section>

<AvisIA />

<a class="card poids" href="/alimentation/poids">
  <span>⚖️ <strong>Poids</strong></span>
  {#if poids?.dernier}
    <span><strong>{fmt(poids.dernier.poids)} kg</strong>{#if poids.tendance != null} <span class="muted">· tendance {fmt(poids.tendance)}</span>{/if}</span>
  {:else}
    <span class="muted">Noter mon poids ›</span>
  {/if}
</a>

<p class="liens"><a href="/alimentation/semaine">📊 Bilan de la semaine</a> · <a href="/alimentation/journal">📷 Journal des repas (photos)</a> · <a href="/alimentation/historique">Comment j'ai mangé (semaine, mois)</a> · <a href="/alimentation/plats">Mes plats enregistrés</a></p>

<style>
  .entete { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 12px; }
  .entete h1 { margin: 0; text-align: center; flex: 1; font-size: 1.35rem; }
  .entete h1::first-letter { text-transform: uppercase; }
  .nav { width: 44px; padding: 0; font-size: 1.5rem; }

  .resumejour { display: flex; align-items: center; gap: 16px; }
  .score {
    flex: 0 0 auto; width: 84px; height: 84px; border-radius: 50%;
    display: flex; flex-direction: column; align-items: center; justify-content: center;
    border: 6px solid var(--line);
  }
  .score strong { font-size: 1.7rem; line-height: 1; }
  .score span { font-size: 0.75rem; color: var(--muted); }
  .score.bon { border-color: var(--primary); }
  .score.moyen { border-color: var(--warn); }
  .score.faible { border-color: var(--danger); }
  .infos p { margin: 2px 0; }
  .kcal strong { font-size: 1.15rem; }

  .jauge { display: grid; grid-template-columns: 1fr auto; gap: 4px 8px; margin: 10px 0; }
  .jauge:first-child { margin-top: 0; }
  .jauge:last-child { margin-bottom: 0; }
  .nom { font-weight: 600; }
  .val { font-variant-numeric: tabular-nums; color: var(--muted); }
  .barre { grid-column: 1 / -1; height: 10px; border-radius: 5px; background: var(--line); overflow: hidden; }
  .rempli { height: 100%; border-radius: 5px; transition: width 0.3s; }
  .rempli.bon { background: var(--primary); }
  .rempli.manque { background: var(--warn); }
  .rempli.exces { background: var(--danger); }

  .ajouter { width: 100%; margin: 4px 0 20px; font-size: 1.05rem; min-height: 52px; }

  .repas { display: flex; justify-content: space-between; align-items: center; gap: 12px; color: inherit; text-decoration: none; margin-bottom: 10px; }
  .repas p { margin: 2px 0 0; }
  .repas .corps { flex: 1; min-width: 0; }
  .mini { width: 56px; height: 56px; border-radius: 8px; object-fit: cover; flex: 0 0 auto; }
  .portions { white-space: nowrap; font-variant-numeric: tabular-nums; }
  .badge.alerte { background: var(--danger); color: #fff; }
  .badge { font-size: 0.75rem; background: var(--primary-soft); color: var(--primary-strong); border-radius: 8px; padding: 2px 6px; margin-left: 6px; }

  .boissons { margin-top: 20px; }
  .ligne { display: flex; justify-content: space-between; align-items: center; gap: 8px; }
  .ligne + .ligne { margin-top: 10px; }
  .poids { display: flex; justify-content: space-between; align-items: center; gap: 8px; color: inherit; text-decoration: none; }
  .liens { text-align: center; }
</style>
