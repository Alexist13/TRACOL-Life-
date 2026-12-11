<script>
  // Bilan des repas de la semaine, en mini présentation (une diapo par idée, on glisse).
  import { onMount } from "svelte";
  import { page } from "$app/state";
  import { errMsg } from "#lib/pb.js";
  import { PORTIONS, photoApi, semaineApi, deplacementsApi, nomType, fmt } from "#lib/alimentation.js";

  /** @type {any} */
  let s = $state(null);
  let erreur = $state("");
  let lundi = $state(page.url.searchParams.get("lundi") || "");
  let diapo = $state(0);
  /** @type {HTMLElement | undefined} */
  let piste = $state();
  let avisEnCours = $state("");
  let avisErreur = $state("");
  /** @type {any} */
  let ia = $state(null);

  const TITRES = ["Ta semaine", "Tes portions", "Tes repas", "Le point", "Pour mieux faire", "La semaine prochaine"];

  async function charger() {
    erreur = "";
    try {
      s = await semaineApi.lire(lundi);
      lundi = s.lundi;
    } catch (e) {
      erreur = errMsg(e);
    }
  }
  onMount(() => {
    charger();
    photoApi.etat().then((x) => (ia = x)).catch(() => {});
  });

  const decaler = (j, n) => {
    const d = new Date(j + "T12:00");
    d.setDate(d.getDate() + n);
    return d.toISOString().slice(0, 10);
  };
  function changerSemaine(n) {
    lundi = decaler(lundi, 7 * n);
    s = null;
    allerA(0);
    charger();
  }

  const date = (j, opts = { day: "numeric", month: "long" }) => new Date(j + "T12:00").toLocaleDateString("fr-FR", opts);
  const jourCourt = (j) => new Date(j + "T12:00").toLocaleDateString("fr-FR", { weekday: "short" }).replace(".", "");
  const jourLong = (j) => new Date(j + "T12:00").toLocaleDateString("fr-FR", { weekday: "long" });

  function allerA(i) {
    diapo = Math.max(0, Math.min(TITRES.length - 1, i));
    piste?.scrollTo({ left: diapo * piste.clientWidth, behavior: "smooth" });
  }
  function surDefilement() {
    if (piste) diapo = Math.round(piste.scrollLeft / piste.clientWidth);
  }

  async function demanderAvis(moteur) {
    if (moteur === "claude" && !confirm("Envoyer à Claude (en ligne) les chiffres de ta semaine ? Les photos et les descriptions de tes repas ne partent pas.")) return;
    avisEnCours = moteur;
    avisErreur = "";
    try {
      const r = await semaineApi.avis(lundi, moteur);
      if (r.indisponible) avisErreur = r.message;
      else s.avis = r;
    } catch (e) {
      avisErreur = errMsg(e);
    } finally {
      avisEnCours = "";
    }
  }

  async function basculerDeplacement(j) {
    j.deplacement = !j.deplacement;
    try {
      await deplacementsApi.enregistrer({ [j.jour]: j.deplacement ? "deplacement" : "maison" });
    } catch (e) {
      j.deplacement = !j.deplacement;
      erreur = errMsg(e);
    }
  }

  /** Texte de l'IA → titres et puces. */
  function blocs(texte) {
    const out = [];
    for (const l of String(texte || "").split("\n").map((x) => x.trim()).filter(Boolean)) {
      if (l.startsWith("- ")) {
        if (!out.length || out[out.length - 1].type !== "liste") out.push({ type: "liste", items: [] });
        out[out.length - 1].items.push(l.slice(2));
      } else if (l.length < 40 && !/[.!?]$/.test(l)) out.push({ type: "titre", texte: l.replace(/:$/, "") });
      else out.push({ type: "texte", texte: l });
    }
    return out;
  }

  const couleur = (st) => (st === "ok" ? "var(--primary)" : st === "proche" ? "#ff9f0a" : st === "inconnu" ? "var(--line)" : "var(--danger)");
  const emoji = (t) => PORTIONS.find((p) => p.cle === t)?.emoji || "";
  const maxScore = 100;
  const nbDeplacements = $derived(s ? s.suivante.jours.filter((j) => j.deplacement).length : 0);
</script>

<svelte:head><title>Bilan de la semaine · TRACOL Life</title></svelte:head>

<p class="haut"><a href="/alimentation">‹ Alimentation</a></p>
<div class="nav-semaine">
  <button type="button" class="secondary nav" aria-label="Semaine précédente" onclick={() => changerSemaine(-1)} disabled={!lundi}>‹</button>
  <div class="centre">
    <h1>Bilan repas</h1>
    {#if s}<p class="muted">du {date(s.lundi)} au {date(s.dimanche)}</p>{/if}
  </div>
  <button type="button" class="secondary nav" aria-label="Semaine suivante" onclick={() => changerSemaine(1)} disabled={!s || s.lundi >= s.derniere}>›</button>
</div>

{#if erreur}<p class="error" role="alert">{erreur}</p>{/if}

{#if s}
  <div class="points" role="tablist" aria-label="Diapos">
    {#each TITRES as t, i (t)}
      <button type="button" role="tab" aria-selected={diapo === i} aria-label={t} class:actif={diapo === i} onclick={() => allerA(i)}></button>
    {/each}
  </div>

  <div class="piste" bind:this={piste} onscroll={surDefilement}>
    <!-- 1. Ta semaine -->
    <section class="diapo card">
      <h2>{TITRES[0]}</h2>
      {#if s.chiffres.joursSaisis}
        <div class="score">
          <strong>{s.chiffres.scoreMoyen ?? "–"}</strong><span>/100</span>
          {#if s.chiffres.scorePrecedent != null && s.chiffres.scoreMoyen != null}
            {@const d = s.chiffres.scoreMoyen - s.chiffres.scorePrecedent}
            <em class:hausse={d > 0} class:baisse={d < 0}>{d > 0 ? "▲ +" : d < 0 ? "▼ " : "= "}{d !== 0 ? d : ""} vs semaine d'avant</em>
          {/if}
        </div>
        <p class="muted centre-txt">score d'équilibre moyen</p>
        <div class="barres" aria-label="Score par jour">
          {#each s.jours as j (j.jour)}
            <div class="col" title={`${jourLong(j.jour)} : ${j.score ?? "rien de noté"}`}>
              <div class="b" style:height={`${j.score ? (j.score / maxScore) * 100 : 3}%`} class:vide={!j.nbRepas} class:top={s.meilleur && s.meilleur.jour === j.jour}></div>
              <span>{jourCourt(j.jour)}</span>
            </div>
          {/each}
        </div>
        <div class="grille">
          <div><strong>{s.chiffres.joursSaisis}/7</strong><span>jours notés</span></div>
          <div><strong>{s.chiffres.nbRepas}</strong><span>repas</span></div>
          <div><strong>≈ {s.chiffres.kcalMoyen ?? "–"}</strong><span>kcal / jour{s.chiffres.repere ? ` (repère ${s.chiffres.repere})` : ""}</span></div>
          <div><strong>{s.chiffres.variationPoids == null ? "–" : `${s.chiffres.variationPoids > 0 ? "+" : ""}${fmt(s.chiffres.variationPoids)} kg`}</strong><span>poids sur 7 j</span></div>
        </div>
      {:else}
        <p class="vide-txt">Aucun repas noté cette semaine.</p>
      {/if}
    </section>

    <!-- 2. Portions -->
    <section class="diapo card">
      <h2>{TITRES[1]}</h2>
      <p class="muted petit">Moyenne par jour noté, comparée à ta cible.</p>
      {#each s.portions as p (p.type)}
        {@const max = Math.max(p.cible || 1, p.moyenne || 0) * 1.15}
        <div class="portion">
          <div class="ligne"><span>{emoji(p.type)} {p.nom}</span><span class="chiffre">{fmt(p.moyenne ?? 0)} / {fmt(p.cible ?? 0)}</span></div>
          <div class="jauge">
            <i style:width={`${((p.moyenne || 0) / max) * 100}%`} style:background={couleur(p.statut)}></i>
            {#if p.cible}<b style:left={`${(p.cible / max) * 100}%`} title="cible"></b>{/if}
          </div>
        </div>
      {/each}
      <p class="muted petit legende"><span class="pt" style:background="var(--primary)"></span>bien <span class="pt" style:background="#ff9f0a"></span>presque <span class="pt" style:background="var(--danger)"></span>à corriger · le trait = ta cible</p>
    </section>

    <!-- 3. Repas -->
    <section class="diapo card">
      <h2>{TITRES[2]}</h2>
      {#if s.marquants.length}
        <div class="mosaique">
          {#each s.marquants as r (r.id)}
            <a href={`/alimentation/repas?id=${r.id}`} class="tuile">
              {#if r.photo}<img src={photoApi.miniature({ ...r, collectionName: "meals" })} alt="" loading="lazy" />{:else}<span class="txt">{r.description}</span>{/if}
              <small>{jourCourt(r.jour)} · {nomType(r.type).toLowerCase()}</small>
            </a>
          {/each}
        </div>
      {:else}
        <p class="muted">Pas de photo ni de description cette semaine.</p>
      {/if}
      {#if s.meilleur}<p>🏆 Meilleur jour : <strong>{jourLong(s.meilleur.jour)}</strong> ({s.meilleur.score}/100)</p>{/if}
      {#if s.moinsBon}<p>🔻 Jour le plus difficile : <strong>{jourLong(s.moinsBon.jour)}</strong> ({s.moinsBon.score}/100)</p>{/if}
    </section>

    <!-- 4. Le point -->
    <section class="diapo card">
      <h2>{TITRES[3]}</h2>
      <h3 class="vert">👍 Ce qui va</h3>
      {#if s.vaBien.length}<ul>{#each s.vaBien as t, i (i)}<li>{t}</li>{/each}</ul>{:else}<p class="muted">Rien à signaler cette fois.</p>{/if}
      <h3 class="rouge">👎 Ce qui coince</h3>
      {#if s.coince.length}<ul>{#each s.coince as t, i (i)}<li>{t}</li>{/each}</ul>{:else}<p class="muted">Rien qui coince : bravo !</p>{/if}
    </section>

    <!-- 5. Pour mieux faire -->
    <section class="diapo card">
      <h2>{TITRES[4]}</h2>
      {#if s.pistes.length}
        <ol class="pistes">{#each s.pistes as t, i (i)}<li>{t}</li>{/each}</ol>
      {:else}
        <p class="muted">Continue comme ça.</p>
      {/if}
      <div class="avis">
        <h3>🤖 L'avis du coach</h3>
        {#if s.avis}
          {#each blocs(s.avis.texte) as b, i (i)}
            {#if b.type === "titre"}<h4>{b.texte}</h4>{:else if b.type === "liste"}<ul>{#each b.items as it, k (k)}<li>{it}</li>{/each}</ul>{:else}<p>{b.texte}</p>{/if}
          {/each}
          {#if s.avis.nonVerifies?.length}<p class="error petit">⚠️ Chiffres non vérifiés dans cet avis : {s.avis.nonVerifies.join(", ")}. Ne t'y fie pas.</p>{/if}
          <p class="muted petit">{s.avis.moteur === "claude" ? "☁️ Claude" : "🖥️ PC"} · les chiffres viennent de l'appli, l'IA les commente.</p>
        {:else}
          <p class="muted petit">Un commentaire personnalisé, avec des idées adaptées à ta cuisine.</p>
        {/if}
        <div class="boutons">
          {#if ia?.pc?.configure}<button type="button" class="secondary" onclick={() => demanderAvis("pc")} disabled={!!avisEnCours}>{avisEnCours === "pc" ? "Le PC réfléchit…" : s.avis ? "🖥️ Nouvel avis du PC" : "🖥️ Avis du PC"}</button>{/if}
          {#if ia?.claude?.configure}<button type="button" class="secondary" onclick={() => demanderAvis("claude")} disabled={!!avisEnCours}>{avisEnCours === "claude" ? "Claude réfléchit…" : "☁️ Avis de Claude"}</button>{/if}
        </div>
        {#if avisErreur}<p class="error petit">{avisErreur}</p>{/if}
      </div>
    </section>

    <!-- 6. Semaine prochaine -->
    <section class="diapo card">
      <h2>{TITRES[5]}</h2>
      <p><strong>Es-tu en déplacement ?</strong> Touche les jours concernés.</p>
      <div class="jours">
        {#each s.suivante.jours as j (j.jour)}
          <button type="button" class:actif={j.deplacement} aria-pressed={j.deplacement} onclick={() => basculerDeplacement(j)}>
            <span>{jourCourt(j.jour)}</span><small>{date(j.jour, { day: "numeric" })}</small>{#if j.deplacement}<i>🧳</i>{/if}
          </button>
        {/each}
      </div>
      <h3>{nbDeplacements ? `🧳 Idées pour tes ${nbDeplacements} jour${nbDeplacements > 1 ? "s" : ""} sur la route` : "🧳 Si tu manges dehors"}</h3>
      <p class="muted petit">Choisies pour corriger ta semaine{s.manques.length ? ` (plus de ${s.manques.map((m) => PORTIONS.find((p) => p.cle === m)?.nom.toLowerCase()).join(" et ")})` : ""}.</p>
      {#each s.idees as m (m.moment)}
        <h4>{m.nom}</h4>
        <ul class="idees">{#each m.idees as i, k (k)}<li><span class="lieu">{i.lieu}</span>{i.texte}</li>{/each}</ul>
      {/each}
      <p class="muted petit">Le matin d'un jour de déplacement, ton bilan du matin te proposera une idée pour le midi.</p>
    </section>
  </div>

  <div class="fleches">
    <button type="button" class="secondary" onclick={() => allerA(diapo - 1)} disabled={diapo === 0}>‹ Précédent</button>
    <span class="muted">{diapo + 1} / {TITRES.length}</span>
    <button type="button" onclick={() => allerA(diapo + 1)} disabled={diapo === TITRES.length - 1}>Suivant ›</button>
  </div>
{:else if !erreur}
  <p class="muted">Préparation du bilan…</p>
{/if}

<style>
  .haut { margin: 0 0 6px; }
  .nav-semaine { display: grid; grid-template-columns: auto 1fr auto; align-items: center; gap: 8px; }
  .nav-semaine .centre { text-align: center; }
  .nav-semaine h1 { margin: 0; font-size: 1.3rem; }
  .nav-semaine p { margin: 2px 0 0; }
  .nav { min-width: 44px; padding: 6px 12px; }
  .points { display: flex; justify-content: center; gap: 8px; margin: 12px 0; }
  .points button { width: 9px; height: 9px; min-height: 0; padding: 0; border-radius: 50%; background: var(--line); border: none; }
  .points button.actif { background: var(--primary); width: 22px; border-radius: 5px; }
  .piste { display: flex; align-items: flex-start; overflow-x: auto; scroll-snap-type: x mandatory; gap: 0; scrollbar-width: none; -webkit-overflow-scrolling: touch; }
  .piste::-webkit-scrollbar { display: none; }
  .diapo { flex: 0 0 100%; box-sizing: border-box; scroll-snap-align: start; min-height: 420px; margin: 0; overflow-wrap: anywhere; }
  .diapo h2 { margin-top: 0; }
  .diapo h3 { margin: 14px 0 6px; font-size: 1rem; }
  .diapo h4 { margin: 10px 0 4px; font-size: 0.9rem; }
  .diapo ul, .diapo ol { margin: 0; padding-left: 20px; }
  .diapo li { margin: 4px 0; }
  .petit { font-size: 0.8rem; }
  .score { text-align: center; margin-top: 8px; }
  .score strong { font-size: 3.4rem; line-height: 1; }
  .score span { font-size: 1.2rem; color: var(--muted); }
  .score em { display: block; font-style: normal; font-size: 0.85rem; margin-top: 4px; color: var(--muted); }
  .score em.hausse { color: var(--primary-strong); }
  .score em.baisse { color: var(--danger); }
  .centre-txt { text-align: center; margin: 2px 0 12px; }
  .barres { display: flex; align-items: flex-end; gap: 6px; height: 110px; margin: 8px 0 16px; }
  .col { flex: 1; height: 100%; display: flex; flex-direction: column; justify-content: flex-end; align-items: center; gap: 4px; }
  .col .b { width: 100%; border-radius: 6px 6px 2px 2px; background: var(--primary); opacity: 0.8; }
  .col .b.top { opacity: 1; box-shadow: 0 0 0 2px var(--primary-strong); }
  .col .b.vide { background: var(--line); }
  .col span { font-size: 0.7rem; color: var(--muted); }
  .grille { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
  .grille div { display: flex; flex-direction: column; background: var(--primary-soft); border-radius: 12px; padding: 10px; }
  .grille strong { font-size: 1.2rem; }
  .grille span { font-size: 0.75rem; color: var(--muted); }
  .vide-txt { text-align: center; margin-top: 60px; }
  .portion { margin: 12px 0; }
  .ligne { display: flex; justify-content: space-between; font-weight: 600; margin-bottom: 4px; }
  .jauge { position: relative; height: 12px; background: var(--line); border-radius: 6px; }
  .jauge i { position: absolute; inset: 0 auto 0 0; border-radius: 6px; }
  .jauge b { position: absolute; top: -4px; bottom: -4px; width: 2px; background: var(--text); }
  .legende { display: flex; align-items: center; gap: 4px; flex-wrap: wrap; margin-top: 14px; }
  .pt { display: inline-block; width: 9px; height: 9px; border-radius: 50%; margin-left: 6px; }
  .mosaique { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; margin-bottom: 12px; }
  .tuile { position: relative; aspect-ratio: 1; border-radius: 10px; overflow: hidden; background: var(--primary-soft); text-decoration: none; color: var(--text); display: block; }
  .tuile img { width: 100%; height: 100%; object-fit: cover; }
  .tuile .txt { display: block; padding: 6px; font-size: 0.72rem; line-height: 1.25; overflow: hidden; max-height: 72%; }
  .tuile small { position: absolute; left: 0; right: 0; bottom: 0; padding: 2px 6px; font-size: 0.65rem; background: rgba(0, 0, 0, 0.55); color: #fff; }
  .vert { color: var(--primary-strong); }
  .rouge { color: var(--danger); }
  .pistes li { margin: 8px 0; }
  .avis { margin-top: 16px; padding-top: 10px; border-top: 1px solid var(--line); }
  .avis h3 { margin-top: 0; }
  .boutons { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 8px; }
  .boutons button { flex: 1; min-width: 140px; }
  .jours { display: grid; grid-template-columns: repeat(7, 1fr); gap: 4px; margin: 8px 0 6px; }
  .jours button { position: relative; display: flex; flex-direction: column; align-items: center; padding: 6px 0; min-height: 54px; background: var(--card); color: var(--text); border: 1px solid var(--line); font-weight: 600; font-size: 0.8rem; }
  .jours button small { font-weight: 400; color: var(--muted); }
  .jours button.actif { background: var(--primary); color: var(--on-primary); border-color: var(--primary); }
  .jours button.actif small { color: inherit; }
  .jours i { position: absolute; top: -8px; right: -2px; font-style: normal; font-size: 0.9rem; }
  .idees { list-style: none; padding: 0 !important; }
  .idees li { padding: 6px 0; border-top: 1px solid var(--line); font-size: 0.9rem; }
  .lieu { display: inline-block; font-size: 0.7rem; font-weight: 700; background: var(--primary-soft); color: var(--primary-strong); border-radius: 6px; padding: 1px 6px; margin-right: 6px; }
  .fleches { display: flex; justify-content: space-between; align-items: center; gap: 8px; margin: 12px 0; }
  .fleches button { flex: 0 0 auto; }
</style>
