<script>
  import { onMount } from "svelte";
  import { errMsg } from "#lib/pb.js";
  import { financesApi, euros } from "#lib/finances.js";

  let s = $state({ revenus: "", credits: "", apport: "", taux: "3,4", duree: "25", assurance: "0,3", neuf: false, prix: "" });
  /** @type {any} */
  let res = $state(null);
  /** @type {any} */
  let r = $state(null);
  let erreur = $state("");

  const nombre = (v) => Number(String(v ?? "").replace(/\s/g, "").replace(",", ".")) || 0;
  const texte = (n) => (n ? String(n).replace(".", ",") : "");

  onMount(async () => {
    try {
      const [reg, resume] = await Promise.all([financesApi.reglagesSimulation(), financesApi.resume()]);
      r = resume;
      const g = reg.reglages;
      if (g) s = { revenus: texte(g.revenus), credits: texte(g.credits), apport: texte(g.apport), taux: texte(g.taux), duree: texte(g.duree), assurance: texte(g.assurance), neuf: !!g.neuf, prix: texte(g.prix) };
      else {
        // Pré-remplissage depuis les finances : revenus fixes, crédits en cours, épargne disponible.
        if (resume.capacite.revenus) s.revenus = texte(Math.round(resume.capacite.revenus));
        const credits = resume.echeances.filter((e) => e.actif && e.categorie === "credit" && e.montant < 0).reduce((t, e) => t - e.montant, 0);
        if (credits) s.credits = texte(Math.round(credits));
        if (resume.patrimoine.epargne) s.apport = texte(Math.round(resume.patrimoine.epargne));
      }
      if (nombre(s.revenus)) await calculer();
    } catch (e) {
      erreur = errMsg(e);
    }
  });

  async function calculer(ev) {
    ev?.preventDefault();
    erreur = "";
    try {
      const out = await financesApi.simulation({
        revenus: nombre(s.revenus), credits: nombre(s.credits), apport: nombre(s.apport), taux: nombre(s.taux),
        duree: nombre(s.duree), assurance: nombre(s.assurance), neuf: s.neuf, prix: nombre(s.prix),
      });
      res = out.resultat;
    } catch (e) {
      erreur = errMsg(e);
    }
  }
</script>

<svelte:head><title>Projet maison · TRACOL Life</title></svelte:head>

<p><a href="/finances">‹ Finances</a></p>
<h1>🏡 Projet maison</h1>

<form class="card" onsubmit={calculer}>
  <p class="muted petit">Estimation à taux fixe, avec la règle des banques : 35 % des revenus au plus pour tous les crédits. Les chiffres sont calculés, pas devinés ; à confirmer avec un courtier.</p>
  <div class="deux">
    <div><label for="m-rev">Revenus nets du foyer / mois</label><input id="m-rev" inputmode="decimal" bind:value={s.revenus} required /></div>
    <div><label for="m-cr">Crédits en cours / mois</label><input id="m-cr" inputmode="decimal" bind:value={s.credits} placeholder="0" /></div>
  </div>
  <div class="deux">
    <div><label for="m-ap">Apport</label><input id="m-ap" inputmode="decimal" bind:value={s.apport} placeholder="0" /></div>
    <div><label for="m-prix">Prix visé (facultatif)</label><input id="m-prix" inputmode="decimal" bind:value={s.prix} placeholder="ex. 280000" /></div>
  </div>
  <div class="trois">
    <div><label for="m-t">Taux %</label><input id="m-t" inputmode="decimal" bind:value={s.taux} /></div>
    <div><label for="m-d">Durée (ans)</label><select id="m-d" bind:value={s.duree}>{#each ["15", "20", "25"] as d (d)}<option value={d}>{d}</option>{/each}</select></div>
    <div><label for="m-a">Assurance %</label><input id="m-a" inputmode="decimal" bind:value={s.assurance} /></div>
  </div>
  <label><input type="checkbox" bind:checked={s.neuf} /> Logement neuf (frais de notaire réduits)</label>
  <button class="block" type="submit">Calculer</button>
</form>

{#if erreur}<p class="error" role="alert">{erreur}</p>{/if}

{#if res}
  <section class="card">
    <h2>Ce que tu peux emprunter</h2>
    <div class="grand"><span class="muted">Prix d'achat maximum</span><strong class="chiffre">{euros(res.prixMax)}</strong></div>
    <ul class="details">
      <li><span>Mensualité maximum</span><strong class="chiffre">{euros(res.mensualiteMax)}</strong></li>
      <li><span>Montant empruntable</span><strong class="chiffre">{euros(res.capitalMax)}</strong></li>
      <li><span>Frais de notaire (environ)</span><strong class="chiffre">{euros(res.fraisNotaireMax)}</strong></li>
      <li><span>Coût total du crédit</span><strong class="chiffre">{euros(res.coutCreditMax)}</strong></li>
    </ul>
  </section>
  {#if res.projet}
    <section class="card" class:alerte={!res.projet.faisable}>
      <h2>Pour une maison à {euros(res.projet.prix)}</h2>
      <p class={res.projet.faisable ? "ok" : "error"}>{res.projet.faisable ? "✔ Finançable avec ces réglages." : "✖ Au-delà de la règle des 35 % : il faut plus d'apport, une durée plus longue ou un prix plus bas."}</p>
      <ul class="details">
        <li><span>Frais de notaire</span><strong class="chiffre">{euros(res.projet.fraisNotaire)}</strong></li>
        <li><span>À emprunter</span><strong class="chiffre">{euros(res.projet.capital)}</strong></li>
        <li><span>Mensualité (assurance comprise)</span><strong class="chiffre">{euros(res.projet.mensualite)}</strong></li>
        {#if res.projet.endettement != null}<li><span>Taux d'endettement</span><strong class="chiffre">{String(res.projet.endettement).replace(".", ",")} %</strong></li>{/if}
        <li><span>Coût du crédit</span><strong class="chiffre">{euros(res.projet.coutCredit)}</strong></li>
      </ul>
    </section>
  {/if}
  {#if r && r.capacite.epargnePossible > 0}
    <p class="muted petit">À ton rythme actuel ({euros(r.capacite.epargnePossible)} d'épargne possible par mois), tu ajoutes {euros(r.capacite.epargnePossible * 12)} d'apport par an.</p>
  {/if}
  <a class="btn secondary block" href="/objectifs">Suivre l'achat dans mes objectifs ›</a>
{/if}

<style>
  .petit { font-size: 0.85rem; }
  .deux { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
  .trois { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 8px; }
  .deux > *, .trois > * { min-width: 0; }
  .grand { display: flex; flex-direction: column; margin-bottom: 8px; }
  .grand strong { font-size: 1.8rem; }
  .details { list-style: none; padding: 0; margin: 0; }
  .details li { display: flex; justify-content: space-between; gap: 8px; padding: 6px 0; border-top: 1px solid var(--line); }
  .alerte { border-color: var(--danger); }
  .chiffre { white-space: nowrap; }
  .btn.secondary { background: transparent; color: var(--text); border: 1px solid var(--line); }
</style>
