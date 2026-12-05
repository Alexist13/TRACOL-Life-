<script>
  import { onMount } from "svelte";
  import { errMsg } from "#lib/pb.js";
  import { aujourdhui, libelleJour } from "#lib/jour.js";
  import { poidsApi, santeApi, variation, fmt } from "#lib/alimentation.js";
  import CourbePoids from "#lib/CourbePoids.svelte";

  const auj = aujourdhui();
  let jours = $state(30);
  /** @type {any} */
  let res = $state(null);
  let saisie = $state(80);
  let erreur = $state("");
  let message = $state("");
  let enCours = $state(false);
  /** @type {Record<string, any>} */
  let sante = $state({});

  // Ordre d'affichage des mesures de santé (seules celles reçues s'affichent).
  const ORDRE = ["masse_grasse_pct", "masse_grasse", "muscle", "eau", "os", "graisse_viscerale", "pouls", "vop", "tension_sys", "tension_dia", "spo2", "pas", "sommeil_duree", "sommeil_score"];
  const lignesSante = $derived(ORDRE.filter((c) => sante[c]).map((c) => sante[c]));
  const valeur = (m, v) => (m.unite === "s" ? `${Math.floor(v / 3600)} h ${String(Math.round((v % 3600) / 60)).padStart(2, "0")}` : `${fmt(v)}${m.unite ? " " + m.unite : ""}`);
  const ecart = (m) => {
    if (!m.avant || m.unite === "s") return "";
    const d = Math.round((m.valeur - m.avant.valeur) * 10) / 10;
    return Math.abs(d) < 0.05 ? "stable sur 1 mois" : `${d > 0 ? "+" : "−"}${fmt(Math.abs(d))} sur 1 mois`;
  };

  async function charger() {
    try {
      res = await poidsApi.resume(auj, jours);
      if (res.dernier) saisie = res.dernier.poids;
    } catch (e) {
      erreur = errMsg(e);
    }
  }
  onMount(() => {
    charger();
    santeApi.dernieres().then((r) => (sante = r)).catch(() => {});
  });

  const ajuster = (d) => (saisie = Math.round((saisie + d) * 10) / 10);

  async function noter() {
    erreur = message = "";
    enCours = true;
    try {
      await poidsApi.noter(auj, saisie);
      message = `${fmt(saisie)} kg noté pour aujourd'hui.`;
      await charger();
    } catch (e) {
      erreur = errMsg(e);
    } finally {
      enCours = false;
    }
  }

  async function periode(n) {
    jours = n;
    await charger();
  }
</script>

<svelte:head><title>Poids · TRACOL Life</title></svelte:head>

<p><a href="/alimentation">‹ Alimentation</a></p>
<h1>Poids</h1>

<section class="card saisie">
  <div class="reglage">
    <button type="button" class="secondary" aria-label="Retirer 0,1 kg" onclick={() => ajuster(-0.1)}>−</button>
    <label class="valeur"><input type="number" inputmode="decimal" step="0.1" min="20" max="300" bind:value={saisie} aria-label="Poids en kg" /> kg</label>
    <button type="button" class="secondary" aria-label="Ajouter 0,1 kg" onclick={() => ajuster(0.1)}>+</button>
  </div>
  <button class="block" onclick={noter} disabled={enCours || !(saisie >= 20 && saisie <= 300)}>Noter mon poids du jour</button>
  {#if message}<p class="ok" role="status">{message}</p>{/if}
  {#if erreur}<p class="error" role="alert">{erreur}</p>{/if}
</section>

{#if res?.tendance != null || res?.dernier}
  <section class="card">
    <div class="chiffres">
      <div><span class="muted">Pesée</span><strong>{res.dernier ? `${fmt(res.dernier.poids)} kg` : "–"}</strong>{#if res.dernier && res.dernier.jour !== auj}<span class="muted petit">{libelleJour(res.dernier.jour)}</span>{/if}</div>
      <div><span class="muted">Tendance</span><strong>{res.tendance != null ? `${fmt(res.tendance)} kg` : "–"}</strong><span class="muted petit">{variation(res.variation7)} / 7 j</span></div>
      <div><span class="muted">Par semaine</span><strong>{variation(res.rythme)}</strong></div>
    </div>
    <div class="periodes" role="radiogroup" aria-label="Période">
      {#each [30, 90, 365] as n (n)}
        <button type="button" role="radio" aria-checked={jours === n} class:actif={jours === n} onclick={() => periode(n)}>{n === 365 ? "1 an" : `${n} j`}</button>
      {/each}
    </div>
    <CourbePoids serie={res.serie} {jours} aujourdhui={auj} />
    <p class="muted petit">Points : pesées. Ligne : moyenne sur 7 jours. Le poids d'un jour varie avec l'eau et le sel ; seule la tendance compte.</p>
  </section>
{:else if res}
  <p class="muted">Pas encore de pesée. Le mieux : tous les matins, au réveil, avant de manger.</p>
{/if}

{#if lignesSante.length}
  <section class="card">
    <h2>Composition et santé</h2>
    {#each lignesSante as m (m.cle)}
      <div class="mesure">
        <span>{m.nom}</span>
        <span class="droite"><strong>{valeur(m, m.valeur)}</strong>{#if ecart(m)}<span class="muted petit"> · {ecart(m)}</span>{/if}</span>
      </div>
    {/each}
    <p class="muted petit">Dernières valeurs reçues de Withings.</p>
    <a class="voir" href="/sante">Voir tous les graphiques santé ›</a>
  </section>
{:else}
  <p class="muted petit">Masse grasse, muscle, pouls… : connecte Withings dans <a href="/plus">Plus → Withings</a>.</p>
{/if}

<style>
  .reglage { display: flex; align-items: center; justify-content: center; gap: 10px; margin-bottom: 12px; }
  .reglage button { width: 52px; font-size: 1.5rem; padding: 0; }
  .valeur { display: flex; align-items: center; gap: 6px; margin: 0; font-size: 1.2rem; }
  .valeur input { width: 6.5ch; text-align: center; font-size: 1.8rem; font-weight: 800; padding: 4px; }
  .chiffres { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; text-align: center; margin-bottom: 12px; }
  .chiffres div { display: flex; flex-direction: column; }
  .chiffres strong { font-size: 1.05rem; }
  .chiffres .petit { margin: 0; }
  .periodes { display: flex; gap: 6px; margin-bottom: 8px; }
  .periodes button { flex: 1; min-height: 36px; padding: 4px; background: var(--card); color: var(--text); border: 1px solid var(--line); }
  .periodes button.actif { background: var(--primary); color: var(--on-primary); border-color: var(--primary); }
  .petit { font-size: 0.8rem; margin: 8px 0 0; }
  .mesure { display: flex; justify-content: space-between; gap: 8px; padding: 8px 0; border-top: 1px solid var(--line); }
  .mesure:first-of-type { border-top: 0; }
  .droite { text-align: right; }
  .voir { display: block; margin-top: 10px; font-weight: 600; }
  .droite .petit { margin: 0; }
</style>
