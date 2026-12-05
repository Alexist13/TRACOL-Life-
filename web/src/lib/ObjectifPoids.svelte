<script>
  import { onMount } from "svelte";
  import { errMsg } from "#lib/pb.js";
  import { aujourdhui, decaler } from "#lib/jour.js";
  import { poidsApi } from "#lib/alimentation.js";
  import { objectifApi, RYTHMES, dateLongue, kg } from "#lib/objectif.js";

  /** @type {any} */
  let o = $state(null);
  /** @type {any} */
  let ajustement = $state(null);
  /** @type {number|null} */
  let actuel = $state(null);
  /** @type {any} */
  let derniere = $state(null);
  /** @type {any} */
  let energie = $state(null);
  let charge = $state(false);
  let edition = $state(false);
  let cible = $state(0);
  let rythme = $state("normal");
  let erreur = $state("");
  let message = $state("");
  let enCours = $state(false);

  async function charger() {
    erreur = "";
    try {
      const [r, p] = await Promise.all([objectifApi.lire(), poidsApi.resume(aujourdhui(), 30)]);
      o = r.objectif;
      ajustement = r.ajustement;
      energie = r.energie;
      actuel = p.tendance ?? p.dernier?.poids ?? null;
      derniere = p.dernier;
      if (o) {
        cible = o.cible;
        rythme = o.rythme;
      } else if (actuel) cible = Math.round(actuel - 5);
    } catch (e) {
      erreur = errMsg(e);
    } finally {
      charge = true;
    }
  }
  onMount(charger);

  // Aperçu pendant la saisie : date d'arrivée au rythme choisi.
  const apercu = $derived.by(() => {
    const kgSem = RYTHMES.find((r) => r.cle === rythme)?.kg || 0.5;
    const depart = o?.actuel ?? actuel;
    if (!depart || !(cible > 0) || cible >= depart) return null;
    const semaines = (depart - cible) / kgSem;
    return { semaines: Math.ceil(semaines), date: decaler(aujourdhui(), Math.ceil(semaines * 7)), alerte: cible < depart * 0.8 };
  });

  async function action(fn, ok) {
    enCours = true;
    erreur = message = "";
    try {
      await fn();
      message = ok;
      edition = false;
      await charger();
    } catch (e) {
      erreur = errMsg(e);
    } finally {
      enCours = false;
    }
  }
  /** @param {SubmitEvent} ev */
  const enregistrer = (ev) => {
    ev.preventDefault();
    action(() => objectifApi.fixer(Number(cible), rythme), "Objectif enregistré.");
  };

  const STATUTS = {
    debut: "C'est parti ! Le rythme sera jugé après 2 semaines.",
    en_cours: "Tu es dans le rythme prévu.",
    avance: "Tu es en avance sur le rythme prévu.",
    retard: "Tu es un peu en retard sur le rythme prévu.",
    atteint: "Objectif atteint, bravo !",
    sans_mesure: "Pas de pesée récente : monte sur la balance pour suivre ta progression.",
  };
</script>

<section class="card">
  <h2>⚖️ Perte de poids</h2>

  {#if !charge}
    <p class="muted">…</p>
  {:else if o && !edition}
    <div class="chiffres">
      <div><span class="muted">Départ</span><strong>{kg(o.depart)}</strong></div>
      <div><span class="muted">Dernière pesée</span><strong>{derniere ? kg(derniere.poids) : "–"}</strong>{#if o.actuel != null}<span class="muted">tendance {kg(o.actuel)}</span>{/if}</div>
      <div><span class="muted">Cible</span><strong>{kg(o.cible)}</strong></div>
    </div>
    {#if o.pct != null}
      <div class="barre" role="progressbar" aria-valuenow={o.pct} aria-valuemin="0" aria-valuemax="100" aria-label="Progression">
        <span style={`width: ${o.pct}%`}></span>
      </div>
      <p class="resume"><strong>{o.pct} %</strong> · {o.perdu > 0 ? `${kg(o.perdu)} perdus` : o.perdu < 0 ? `${kg(-o.perdu)} pris depuis le départ` : "même poids qu'au départ"} · encore {kg(o.reste)}</p>
      <p class="muted petit">La progression suit la <strong>tendance</strong> (moyenne lissée des pesées) : une pesée seule varie de ±1 kg selon l'eau et le sel.</p>
    {/if}
    <p class={`statut ${o.statut}`}>{STATUTS[o.statut]}</p>
    {#if o.dateEstimee && o.statut !== "atteint"}
      <p class="muted">
        Arrivée estimée : <strong>{dateLongue(o.dateEstimee)}</strong> au rythme {RYTHMES.find((r) => r.cle === o.rythme)?.nom.toLowerCase()} ({String(o.kgSemaine).replace(".", ",")} kg/sem.).
        {#if o.vitesse != null}Rythme réel sur 30 jours : {o.vitesse > 0 ? `${String(o.vitesse).replace(".", ",")} kg/sem` : "pas de perte"}.{/if}
        {#if o.attendu != null && o.statut !== "debut"}Poids prévu aujourd'hui : {kg(o.attendu)}.{/if}
      </p>
    {/if}
    <div class="energie">
      {#if energie && !energie.manque}
        <p>🔥 <strong>{energie.phrase}</strong></p>
        {#if energie.limite}<p class="muted petit">Plancher de sécurité atteint : la perte sera un peu plus lente que prévu.</p>{/if}
        <p class="muted petit">Estimation d'après ta taille, ton âge, ton activité et ta tendance de poids (±10 %). <a href="/plus#corps">Modifier mon profil</a></p>
      {:else}
        <p class="muted">🔥 Pour connaître tes besoins en calories, renseigne ta {energie?.manque?.join(", ") || "taille, ton âge, ton sexe et ton activité"} dans <a href="/plus#corps">Plus → Profil</a>.</p>
      {/if}
    </div>
    {#if ajustement}
      <div class="ajustement">
        <p>{ajustement.texte}</p>
        <button type="button" class="block" disabled={enCours} onclick={() => action(objectifApi.ajuster, "Cibles de portions mises à jour. Prochain point dans 2 semaines.")}>Appliquer à mes cibles</button>
      </div>
    {/if}
    <div class="boutons">
      <button type="button" class="secondary" onclick={() => (edition = true)}>Modifier</button>
      <button type="button" class="secondary" disabled={enCours} onclick={() => confirm("Repartir de ton poids d'aujourd'hui (nouvelle date de départ) ?") && action(objectifApi.recommencer, "Nouveau départ enregistré.")}>Repartir d'aujourd'hui</button>
      <button type="button" class="secondary danger" disabled={enCours} onclick={() => confirm("Supprimer l'objectif ?") && action(objectifApi.supprimer, "Objectif supprimé.")}>Supprimer</button>
    </div>
  {:else if !actuel && !o}
    <p class="muted">Note d'abord ton poids du jour dans <a href="/alimentation/poids">Alimentation → Poids</a> (ou connecte Withings) : il sert de point de départ.</p>
  {:else}
    <form onsubmit={enregistrer}>
      <p class="muted">Poids actuel (tendance) : <strong>{kg(o?.actuel ?? actuel)}</strong></p>
      <label for="cible">Poids cible (kg)</label>
      <input id="cible" type="number" inputmode="decimal" step="0.5" min="30" max="250" bind:value={cible} required />
      <p class="etiquette">Rythme</p>
      <div class="rythmes" role="radiogroup" aria-label="Rythme">
        {#each RYTHMES as r (r.cle)}
          <button type="button" role="radio" aria-checked={rythme === r.cle} class:actif={rythme === r.cle} onclick={() => (rythme = r.cle)}>
            <strong>{r.nom}</strong><span>{r.detail}</span>
          </button>
        {/each}
      </div>
      {#if apercu}
        <p class="muted">Arrivée vers le <strong>{dateLongue(apercu.date)}</strong> (environ {apercu.semaines} semaines).</p>
        {#if apercu.alerte}<p class="error">Plus de 20 % de ton poids : vise une première étape plus proche, puis une suivante.</p>{/if}
      {/if}
      <button class="block" disabled={enCours || !apercu}>Enregistrer l'objectif</button>
      {#if o}<button type="button" class="block secondary" onclick={() => (edition = false)}>Annuler</button>{/if}
    </form>
  {/if}

  {#if message}<p class="ok" role="status">{message}</p>{/if}
  {#if erreur}<p class="error" role="alert">{erreur}</p>{/if}
</section>

<style>
  h2 { margin-top: 0; }
  .chiffres { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; text-align: center; margin-bottom: 10px; }
  .chiffres div { display: flex; flex-direction: column; }
  .chiffres span { font-size: 0.8rem; }
  .barre { height: 12px; border-radius: 6px; background: var(--primary-soft); overflow: hidden; }
  .barre span { display: block; height: 100%; background: var(--primary); border-radius: 6px; }
  .resume { margin: 6px 0; }
  .petit { font-size: 0.8rem; margin: 2px 0 8px; }
  .energie { border-top: 1px solid var(--line); margin-top: 10px; padding-top: 8px; }
  .energie p { margin: 4px 0; }
  .statut { font-weight: 600; margin: 8px 0 4px; }
  .statut.retard { color: var(--warn); }
  .statut.avance, .statut.atteint { color: var(--primary-strong); }
  .ajustement { border: 1px solid var(--warn); border-radius: 12px; padding: 10px 12px; margin: 10px 0; }
  .ajustement p { margin: 0 0 8px; }
  .boutons { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 12px; }
  .boutons button { flex: 1; min-width: 30%; font-size: 0.85rem; padding: 6px; }
  .danger { color: var(--danger); }
  .etiquette { font-weight: 600; margin: 12px 0 6px; }
  .rythmes { display: grid; gap: 6px; margin-bottom: 8px; }
  .rythmes button { display: flex; flex-direction: column; align-items: flex-start; text-align: left; background: var(--card); color: var(--text); border: 1px solid var(--line); }
  .rythmes button span { font-size: 0.8rem; font-weight: 400; color: var(--muted); }
  .rythmes button.actif { border: 2px solid var(--primary); }
  form .block { margin-top: 8px; }
</style>
