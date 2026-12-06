<script>
  import { onMount } from "svelte";
  import { errMsg } from "#lib/pb.js";
  import { financesApi, euros, nomMois, decalerMois } from "#lib/finances.js";
  import CourbeProjection from "#lib/CourbeProjection.svelte";

  /** @type {any} */
  let r = $state(null);
  let mois = $state("");
  let erreur = $state("");

  async function charger() {
    erreur = "";
    try {
      r = await financesApi.resume(mois);
      mois = r.mois;
    } catch (e) {
      erreur = errMsg(e);
    }
  }
  onMount(charger);
  const changerMois = (n) => {
    mois = decalerMois(mois, n);
    charger();
  };
  const cat = (cle) => r?.categories.find((c) => c.cle === cle) || { nom: cle, emoji: "❓" };
  const actifs = $derived(r ? r.comptes.filter((c) => !c.archive) : []);
  const estMoisCourant = $derived(r && mois === r.auj.slice(0, 7));
</script>

<svelte:head><title>Finances · TRACOL Life</title></svelte:head>

<div class="titre">
  <h1>Finances</h1>
  {#if actifs.length}<a class="btn" href="/finances/import">⬆︎ Importer un relevé</a>{/if}
</div>

{#if erreur}<p class="error" role="alert">{erreur}</p>{/if}

{#if r && !actifs.length}
  <section class="card">
    <h2>Pour commencer</h2>
    <ol>
      <li><strong>Ajoute tes comptes</strong> (courant, livret, PEA, crédit…) avec leur solde d'aujourd'hui.</li>
      <li><strong>Télécharge un relevé</strong> (CSV ou OFX) sur le site ou l'appli de ta banque, puis importe-le ici. Rien ne passe par un service extérieur.</li>
      <li>Les dépenses sont <strong>classées automatiquement</strong> ; tu corriges d'un geste et l'appli s'en souvient.</li>
    </ol>
    <a class="btn block" href="/finances/comptes">Ajouter mes comptes</a>
  </section>
{:else if r}
  <section class="card soldes">
    <div class="grand">
      <span class="muted">Comptes courants</span>
      <strong class="chiffre" class:negatif={r.soldeCourants < 0}>{euros(r.soldeCourants)}</strong>
    </div>
    <div class="grand">
      <span class="muted">Patrimoine net</span>
      <strong class="chiffre" class:negatif={r.patrimoine.net < 0}>{euros(r.patrimoine.net)}</strong>
    </div>
    <ul class="comptes">
      {#each actifs as c (c.id)}
        <li><span>{c.nom}{#if c.commun} <span class="badge">commun</span>{/if}</span><span class="chiffre" class:negatif={c.type === "credit" || c.solde < 0}>{c.type === "credit" ? euros(-Math.abs(c.solde)) : euros(c.solde)}</span></li>
      {/each}
    </ul>
    <a href="/finances/comptes">Gérer mes comptes ›</a>
  </section>

  <section class="card">
    <div class="nav-mois">
      <button type="button" class="secondary nav" aria-label="Mois précédent" onclick={() => changerMois(-1)}>‹</button>
      <h2>{nomMois(mois)}</h2>
      <button type="button" class="secondary nav" aria-label="Mois suivant" disabled={estMoisCourant} onclick={() => changerMois(1)}>›</button>
    </div>
    <div class="quatre">
      <div><span class="muted">Reçu</span><strong class="chiffre positif">{euros(r.budget.revenus)}</strong></div>
      <div><span class="muted">Dépensé</span><strong class="chiffre">{euros(r.budget.depenses)}</strong></div>
      <div><span class="muted">Épargné</span><strong class="chiffre">{euros(r.budget.epargne)}</strong></div>
      <div><span class="muted">Reste</span><strong class="chiffre" class:negatif={r.budget.solde < 0}>{euros(r.budget.solde)}</strong></div>
    </div>
    {#if r.budget.totalBudget}
      <p class="reste">Reste à dépenser : <strong class:negatif={r.budget.resteADepenser < 0}>{euros(r.budget.resteADepenser)}</strong> sur {euros(r.budget.totalBudget)}{#if estMoisCourant} <span class="muted">· mois écoulé à {r.budget.avancement} %</span>{/if}</p>
    {/if}
    {#each r.budget.lignes.slice(0, 8) as l (l.cle)}
      <a class="ligne" href={`/finances/operations?mois=${mois}&categorie=${l.cle}`}>
        <span class="nom">{cat(l.cle).emoji} {cat(l.cle).nom}</span>
        <span class="val chiffre">{euros(l.depense)}{#if l.budget} <span class="muted">/ {euros(l.budget)}</span>{/if}</span>
        {#if l.budget}<span class="barre"><span class:depasse={l.depense > l.budget} style={`width: ${Math.min(100, l.pct)}%`}></span></span>{/if}
      </a>
    {:else}
      <p class="muted">Aucune opération ce mois-ci. <a href="/finances/import">Importe un relevé</a>.</p>
    {/each}
    <p class="liens">
      <a href={`/finances/operations?mois=${mois}`}>Toutes les opérations</a> ·
      <a href="/finances/budget">{r.budget.totalBudget ? "Modifier le budget" : "Fixer mon budget"}</a>
      {#if r.aClasser}· <a href="/finances/operations?categorie=divers">{r.aClasser} à classer</a>{/if}
    </p>
  </section>

  <section class="card">
    <h2>Les 12 prochains mois</h2>
    <CourbeProjection points={r.projection.points} depart={r.soldeCourants} />
    {#if r.projection.min.solde < 0}
      <p class="alerte">⚠️ Solde prévu sous zéro vers le {new Date(r.projection.min.date + "T12:00").toLocaleDateString("fr-FR", { day: "numeric", month: "long" })} ({euros(r.projection.min.solde)}).</p>
    {/if}
    <div class="quatre">
      <div><span class="muted">Revenus fixes</span><strong class="chiffre">{euros(r.capacite.revenus)}</strong></div>
      <div><span class="muted">Charges fixes</span><strong class="chiffre">{euros(r.capacite.charges)}</strong></div>
      <div><span class="muted">Courant / mois</span><strong class="chiffre">{euros(r.capacite.variables)}</strong></div>
      <div><span class="muted">Épargne possible</span><strong class="chiffre" class:negatif={r.capacite.epargnePossible < 0} class:positif={r.capacite.epargnePossible > 0}>{euros(r.capacite.epargnePossible)}</strong></div>
    </div>
    {#if r.provisoire}
      <p class="muted">Estimation provisoire d'après {r.recurrents.length} opérations qui reviennent chaque mois dans tes relevés. Vérifie-les en un geste pour une projection juste.</p>
    {:else if !r.echeances.length}
      <p class="muted">Ajoute tes revenus et charges fixes (salaire, loyer, crédits, abonnements) pour une projection juste.</p>
    {/if}
    <a href="/finances/projection">Projection et échéances ›</a>
  </section>

  {#if r.projection.prochaines.length}
    <section class="card">
      <h2>À venir (30 jours)</h2>
      {#each r.projection.prochaines.slice(0, 6) as e, i (i)}
        <div class="ligne simple"><span>{new Date(e.date + "T12:00").toLocaleDateString("fr-FR", { day: "numeric", month: "short" })} · {e.libelle}</span><span class="chiffre" class:positif={e.montant > 0}>{euros(e.montant, { signe: true })}</span></div>
      {/each}
    </section>
  {/if}

  <a class="card projet" href="/finances/maison">
    <span>🏡 <strong>Projet maison</strong><br /><span class="muted">Combien je peux emprunter, mensualités, frais de notaire</span></span>
    <span aria-hidden="true">›</span>
  </a>
{/if}

<style>
  .titre { display: flex; justify-content: space-between; align-items: center; gap: 8px; }
  .titre .btn { min-height: 40px; padding: 6px 14px; font-size: 0.9rem; }
  .soldes { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
  .grand { display: flex; flex-direction: column; }
  .grand strong { font-size: 1.5rem; }
  .comptes { grid-column: 1 / -1; list-style: none; padding: 0; margin: 4px 0; }
  .comptes li { display: flex; justify-content: space-between; gap: 8px; padding: 6px 0; border-top: 1px solid var(--line); }
  .soldes > a { grid-column: 1 / -1; }
  .negatif { color: var(--danger); }
  .positif { color: var(--primary-strong); }
  .nav-mois { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
  .nav-mois h2 { margin: 0; flex: 1; text-align: center; }
  .nav-mois h2::first-letter { text-transform: uppercase; }
  .nav { width: 40px; min-height: 40px; padding: 0; font-size: 1.3rem; }
  .quatre { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 6px; text-align: center; margin: 12px 0; }
  .quatre div { display: flex; flex-direction: column; min-width: 0; }
  .quatre span { font-size: 0.72rem; }
  .quatre strong { font-size: 0.95rem; }
  .reste { margin: 4px 0 10px; }
  .ligne { display: grid; grid-template-columns: 1fr auto; gap: 4px 8px; padding: 8px 0; border-top: 1px solid var(--line); color: inherit; text-decoration: none; }
  .ligne.simple { display: flex; justify-content: space-between; }
  .nom { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .val { white-space: nowrap; }
  .barre { grid-column: 1 / -1; height: 8px; border-radius: 4px; background: var(--line); overflow: hidden; }
  .barre span { display: block; height: 100%; background: var(--primary); border-radius: 4px; }
  .barre span.depasse { background: var(--danger); }
  .liens { margin: 10px 0 0; font-size: 0.9rem; }
  .alerte { color: var(--danger); font-weight: 600; }
  .badge { font-size: 0.7rem; background: var(--primary-soft); color: var(--primary-strong); border-radius: 8px; padding: 1px 6px; }
  .projet { display: flex; justify-content: space-between; align-items: center; color: inherit; text-decoration: none; }
  ol { padding-left: 20px; }
  ol li { margin: 6px 0; }
</style>
