<script>
  // Lecteur de travail : ralentir sans changer la hauteur, boucler un passage (avec décompte et
  // montée progressive de la vitesse), sections du morceau, partition qui suit l'écoute.
  import { onMount, onDestroy } from "svelte";
  import { page } from "$app/state";
  import { pb, errMsg } from "#lib/pb.js";
  import { session } from "#lib/session.svelte.js";
  import { aujourdhui } from "#lib/jour.js";
  import Onde from "#lib/Onde.svelte";
  import Partition from "#lib/Partition.svelte";
  import ChercherPartition from "#lib/ChercherPartition.svelte";
  import {
    NOMS_SECTIONS, VITESSES, temps, duree as fmtDuree, sections as trier, fichier, onde, morceauxLocaux,
    vitesseEntraineur, decompte, deverrouillerSon,
  } from "#lib/musique.js";

  const id = page.url.searchParams.get("id") || "";

  /** @type {any} */ let morceau = $state(null);
  let erreur = $state("");
  let info = $state("");

  // --- Audio
  /** @type {HTMLAudioElement | null} */ let audio = null;
  let urlAudio = "";
  /** @type {number[]} */ let cretes = $state([]);
  let dureeAudio = $state(0);
  let position = $state(0);
  let joue = $state(false);
  let enDecompte = $state(false);
  let chargement = $state(true);

  // --- Réglages de travail (gardés par morceau sur l'appareil)
  let vitesse = $state(100);
  /** @type {{ a: number, b: number } | null} */ let boucle = $state(null);
  let boucleActive = $state(false);
  let avecDecompte = $state(false);
  let entraineur = $state({ actif: false, depart: 60, cible: 100, pas: 5, tous: 2 });
  let nbBoucles = $state(0);

  // --- Sections et partition
  /** @type {{ nom: string, debut: number, fin: number }[]} */ let sections = $state([]);
  let nommer = $state(false);
  let nomLibre = $state("");
  let gererSections = $state(false);
  /** @type {ArrayBuffer | null} */ let donneesPartition = $state(null);
  /** @type {any} */ let partition = $state(null);
  /** @type {{ index: number, nom: string, batterie: boolean }[]} */ let pistes = $state([]);
  let pisteAffichee = $state(-1);
  let tempoPartition = $state(0);
  let sansBatterie = $state(false);
  let metronome = $state(false);
  let echelle = $state(0.85);
  /** @type {{ barIndex: number, millisecondOffset: number }[]} */ let synchro = $state([]);
  let calage = $state(false);
  let mesureChoisie = $state(-1);

  // --- Séance
  let tempsJoue = $state(0); // secondes
  let vitesseMax = $state(0);
  /** @type {Record<number, number>} */ let parVitesse = {};
  /** @type {Set<string>} */ const travaillees = new Set();
  let seanceId = "";
  let derniereSauvegarde = 0;

  const mode = $derived(morceau?.audio ? "audio" : morceau?.partition ? "synthe" : null);
  const bpmEffectif = $derived(morceau?.bpm ? Math.round((morceau.bpm * vitesse) / 100) : 0);
  const sectionCourante = $derived(sections.find((s) => position >= s.debut && position < s.fin)?.nom || "");

  // ------------------------------------------------------------ Chargement

  onMount(async () => {
    try {
      morceau = await pb.collection("mus_morceaux").getOne(id);
    } catch (e) {
      morceau = morceauxLocaux().find((/** @type {any} */ m) => m.id === id) || null;
      if (!morceau) {
        erreur = errMsg(e);
        chargement = false;
        return;
      }
      info = "Hors ligne : version gardée sur l'appareil (les changements ne seront pas enregistrés).";
    }
    sections = trier(morceau.sections);
    synchro = Array.isArray(morceau.synchro) ? morceau.synchro : [];
    lireReglages();
    try {
      if (morceau.audio) await chargerAudio();
      if (morceau.partition) donneesPartition = await (await fichier(morceau, "partition"))?.arrayBuffer() || null;
    } catch (e) {
      erreur = errMsg(e);
    }
    chargement = false;
    document.addEventListener("visibilitychange", surVisibilite);
    window.addEventListener("keydown", clavier);
  });

  onDestroy(() => {
    if (typeof window === "undefined") return;
    sauverSeance();
    audio?.pause();
    if (urlAudio) URL.revokeObjectURL(urlAudio);
    document.removeEventListener("visibilitychange", surVisibilite);
    window.removeEventListener("keydown", clavier);
    cancelAnimationFrame(raf);
    if ("mediaSession" in navigator) navigator.mediaSession.metadata = null;
  });

  async function chargerAudio() {
    const blob = await fichier(morceau, "audio");
    if (!blob) return;
    urlAudio = URL.createObjectURL(blob);
    const a = new Audio();
    a.preload = "auto";
    /** @type {any} */ (a).preservesPitch = true;
    /** @type {any} */ (a).webkitPreservesPitch = true;
    a.src = urlAudio;
    a.addEventListener("loadedmetadata", () => (dureeAudio = a.duration));
    a.addEventListener("play", () => {
      joue = true;
      boucler();
    });
    a.addEventListener("pause", () => {
      joue = false;
      sauverSeance();
    });
    a.addEventListener("ended", () => (joue = false));
    a.addEventListener("seeked", () => {
      position = a.currentTime;
      partition?.suivre(position);
    });
    audio = a;
    appliquerVitesse();
    sessionMedia();
    cretes = await onde(`${morceau.id}-${morceau.audio}`, blob).catch(() => []);
    if (!dureeAudio && a.duration) dureeAudio = a.duration;
    if (!dureeAudio && cretes.length) dureeAudio = cretes.length / 25;
  }

  // ------------------------------------------------------------ Réglages gardés sur l'appareil

  const cleReglages = `tracol-musique-reglages-${id}`;
  function lireReglages() {
    try {
      const r = JSON.parse(localStorage.getItem(cleReglages) || "null");
      if (!r) return;
      vitesse = r.vitesse ?? 100;
      boucle = r.boucle ?? null;
      avecDecompte = !!r.avecDecompte;
      entraineur = { ...entraineur, ...r.entraineur, actif: false };
      if (r.echelle) echelle = r.echelle;
    } catch {}
  }
  $effect(() => {
    const r = { vitesse, boucle, avecDecompte, entraineur, echelle };
    try {
      localStorage.setItem(cleReglages, JSON.stringify(r));
    } catch {}
  });

  // ------------------------------------------------------------ Lecture

  let raf = 0;
  let dernierInstant = 0;
  function boucler() {
    cancelAnimationFrame(raf);
    dernierInstant = performance.now();
    const pas = () => {
      if (!audio || audio.paused) return;
      const maintenant = performance.now();
      const dt = Math.min(0.5, (maintenant - dernierInstant) / 1000);
      dernierInstant = maintenant;
      compter(dt);
      position = audio.currentTime;
      partition?.suivre(position);
      if (boucleActive && boucle && position >= boucle.b) finDeBoucle();
      raf = requestAnimationFrame(pas);
    };
    raf = requestAnimationFrame(pas);
  }

  /** Temps de jeu de la séance et vitesse max tenue (20 s de suite ou une boucle complète). */
  function compter(/** @type {number} */ dt) {
    tempsJoue += dt;
    parVitesse[vitesse] = (parVitesse[vitesse] || 0) + dt;
    if (parVitesse[vitesse] >= 20) vitesseMax = Math.max(vitesseMax, vitesse);
    if (sectionCourante && boucleActive) travaillees.add(sectionCourante);
    if (tempsJoue - derniereSauvegarde >= 30) sauverSeance();
  }

  async function finDeBoucle() {
    if (!audio || !boucle) return;
    nbBoucles += 1;
    vitesseMax = Math.max(vitesseMax, vitesse);
    if (entraineur.actif) {
      const v = vitesseEntraineur(entraineur, nbBoucles);
      if (v !== vitesse) {
        vitesse = v;
        appliquerVitesse();
      }
    }
    if (avecDecompte && morceau?.bpm) {
      audio.pause();
      audio.currentTime = boucle.a;
      await lancerDecompte();
      if (!enDecompte) audio.play();
    } else {
      audio.currentTime = boucle.a;
    }
  }

  async function lancerDecompte() {
    enDecompte = true;
    await decompte((morceau.bpm * vitesse) / 100, 4);
    enDecompte = false;
  }

  async function jouerPause() {
    deverrouillerSon();
    if (mode === "synthe") return partition?.jouerPause();
    if (!audio) return;
    if (enDecompte) {
      enDecompte = false;
      return;
    }
    if (!audio.paused) return audio.pause();
    if (boucleActive && boucle && (audio.currentTime < boucle.a - 0.05 || audio.currentTime >= boucle.b)) audio.currentTime = boucle.a;
    if (avecDecompte && morceau?.bpm) {
      await lancerDecompte();
      if (!audio.paused) return;
    }
    audio.play().catch((e) => (erreur = errMsg(e)));
  }

  function aller(/** @type {number} */ s) {
    if (mode === "synthe") return partition?.aller(s);
    if (!audio) return;
    audio.currentTime = Math.max(0, Math.min(dureeAudio || s, s));
    position = audio.currentTime;
    partition?.suivre(position);
  }
  const reculer = (/** @type {number} */ d) => aller(position - d);

  function appliquerVitesse() {
    if (mode === "synthe") partition?.vitesse(vitesse / 100);
    if (audio) audio.playbackRate = vitesse / 100;
  }
  function changerVitesse(/** @type {number} */ v) {
    vitesse = Math.max(40, Math.min(150, Math.round(v)));
    appliquerVitesse();
  }

  // ------------------------------------------------------------ Boucle et sections

  function definirBoucle(/** @type {number} */ a, /** @type {number} */ b) {
    boucle = { a: Math.max(0, a), b: Math.min(dureeAudio || b, b) };
    boucleActive = true;
    nbBoucles = 0;
    if (!audio?.paused) audio && (audio.currentTime = boucle.a);
    else aller(boucle.a);
  }
  function pointA() {
    const b = boucle?.b && boucle.b > position + 0.3 ? boucle.b : Math.min(dureeAudio, position + 8);
    boucle = { a: position, b };
    boucleActive = true;
    nbBoucles = 0;
  }
  function pointB() {
    const a = boucle && boucle.a < position - 0.3 ? boucle.a : Math.max(0, position - 8);
    boucle = { a, b: position };
    boucleActive = true;
    nbBoucles = 0;
    if (audio) audio.currentTime = a;
  }
  function ajuster(/** @type {"a"|"b"} */ cote, /** @type {number} */ d) {
    if (!boucle) return;
    const n = { ...boucle, [cote]: Math.max(0, Math.min(dureeAudio, boucle[cote] + d)) };
    if (n.b - n.a > 0.2) boucle = n;
  }
  function choisirSection(/** @type {{ nom: string, debut: number, fin: number }} */ s) {
    travaillees.add(s.nom);
    definirBoucle(s.debut, s.fin);
  }
  function memeBoucle(/** @type {{ debut: number, fin: number }} */ s) {
    return boucleActive && boucle && Math.abs(boucle.a - s.debut) < 0.05 && Math.abs(boucle.b - s.fin) < 0.05;
  }

  async function ajouterSection(/** @type {string} */ nom) {
    if (!boucle || !nom.trim()) return;
    // Nom unique : « Couplet », « Couplet 2 »…
    let n = nom.trim();
    const meme = sections.filter((s) => s.nom === n || s.nom.startsWith(n + " ")).length;
    if (meme) n = `${n} ${meme + 1}`;
    sections = trier([...sections, { nom: n, debut: round(boucle.a), fin: round(boucle.b) }]);
    nommer = false;
    nomLibre = "";
    await sauverMorceau({ sections });
  }
  const round = (/** @type {number} */ x) => Math.round(x * 100) / 100;
  async function supprimerSection(/** @type {number} */ i) {
    sections = sections.filter((_, k) => k !== i);
    await sauverMorceau({ sections });
  }
  async function renommerSection(/** @type {number} */ i, /** @type {string} */ nom) {
    if (!nom.trim()) return;
    sections[i] = { ...sections[i], nom: nom.trim() };
    await sauverMorceau({ sections });
  }
  async function boucleDansSection(/** @type {number} */ i) {
    if (!boucle) return;
    sections[i] = { ...sections[i], debut: round(boucle.a), fin: round(boucle.b) };
    sections = trier(sections);
    await sauverMorceau({ sections });
  }

  /** @param {Record<string, any>} champs */
  async function sauverMorceau(champs) {
    try {
      morceau = await pb.collection("mus_morceaux").update(id, champs);
    } catch (e) {
      erreur = errMsg(e);
    }
  }

  // ------------------------------------------------------------ Partition

  /** Commandes du lecteur pour alphaTab (mode audio). */
  const media = {
    duree: () => dureeAudio,
    aller: (/** @type {number} */ s) => {
      if (!calage) aller(s);
    },
    jouer: () => audio?.play(),
    pause: () => audio?.pause(),
    vitesse: () => {},
    volume: () => {},
  };

  function partitionPrete(/** @type {{ pistes: any[], tempo: number, mesures: number }} */ i) {
    pistes = i.pistes;
    tempoPartition = i.tempo;
    pisteAffichee = (i.pistes.find((p) => p.batterie) || i.pistes[0])?.index ?? -1;
    if (mode === "synthe") {
      partition?.vitesse(vitesse / 100);
      if (!dureeAudio) dureeAudio = 0;
    }
    if (!morceau.bpm && i.tempo) morceau.bpm = i.tempo; // pour le décompte
  }
  async function partitionAjoutee(/** @type {any} */ m) {
    morceau = m;
    try {
      donneesPartition = (await (await fichier(m, "partition"))?.arrayBuffer()) || null;
    } catch (e) {
      erreur = errMsg(e);
    }
  }
  function changerPiste(/** @type {number} */ index) {
    pisteAffichee = index;
    partition?.afficher([index]);
  }
  function basculerBatterie() {
    sansBatterie = !sansBatterie;
    for (const p of pistes) if (p.batterie) partition?.muet(p.index, sansBatterie);
  }
  function zoomPartition(/** @type {number} */ d) {
    echelle = Math.max(0.5, Math.min(1.6, Math.round((echelle + d) * 100) / 100));
    partition?.zoom(echelle);
  }

  async function caler() {
    if (mesureChoisie < 0) return;
    const ms = Math.round(position * 1000);
    synchro = [...synchro.filter((p) => p.barIndex !== mesureChoisie), { barIndex: mesureChoisie, millisecondOffset: ms }].sort((a, b) => a.barIndex - b.barIndex);
    await sauverMorceau({ synchro });
    info = `Mesure ${mesureChoisie + 1} calée à ${temps(position, true)}.`;
  }
  async function effacerCalage() {
    synchro = [];
    await sauverMorceau({ synchro });
  }

  // ------------------------------------------------------------ Séance

  async function sauverSeance() {
    if (!session.user || tempsJoue < 30) return;
    derniereSauvegarde = tempsJoue;
    const donnees = {
      owner: session.user.id,
      morceau: id,
      jour: aujourdhui(),
      duree: Math.round(tempsJoue),
      vitesse_max: vitesseMax,
      sections: [...travaillees],
    };
    try {
      if (seanceId) await pb.collection("mus_seances").update(seanceId, donnees);
      else seanceId = (await pb.collection("mus_seances").create(donnees)).id;
    } catch {
      derniereSauvegarde = tempsJoue - 25; // réessai plus tard (hors ligne)
    }
  }
  // Mode synthé : pas de boucle d'animation à nous, on compte chaque seconde de lecture.
  $effect(() => {
    if (mode !== "synthe" || !joue) return;
    const t = setInterval(() => compter(1), 1000);
    return () => clearInterval(t);
  });

  function surVisibilite() {
    if (document.visibilityState === "hidden") sauverSeance();
  }

  // ------------------------------------------------------------ Clavier, casque, écran verrouillé

  /** @param {KeyboardEvent} e */
  function clavier(e) {
    const cible = /** @type {HTMLElement} */ (e.target);
    if (cible?.closest?.("input, textarea, select")) return;
    const actions = /** @type {Record<string, () => void>} */ ({
      " ": jouerPause,
      ArrowLeft: () => reculer(e.shiftKey ? 10 : 2),
      ArrowRight: () => reculer(e.shiftKey ? -10 : -2),
      ArrowUp: () => changerVitesse(vitesse + 5),
      ArrowDown: () => changerVitesse(vitesse - 5),
      l: () => (boucleActive = !!boucle && !boucleActive),
      a: pointA,
      b: pointB,
      Home: () => aller(boucleActive && boucle ? boucle.a : 0),
      // Pédales Bluetooth de tourne-page : elles envoient souvent Page suivante / précédente.
      PageDown: jouerPause,
      PageUp: () => aller(boucleActive && boucle ? boucle.a : 0),
    });
    const f = actions[e.key];
    if (f) {
      e.preventDefault();
      f();
    }
  }

  function sessionMedia() {
    if (!("mediaSession" in navigator)) return;
    navigator.mediaSession.metadata = new MediaMetadata({ title: morceau.titre, artist: morceau.artiste || "", album: "TRACOL Life · Musique" });
    navigator.mediaSession.setActionHandler("play", () => jouerPause());
    navigator.mediaSession.setActionHandler("pause", () => audio?.pause());
    navigator.mediaSession.setActionHandler("seekbackward", () => reculer(5));
    navigator.mediaSession.setActionHandler("seekforward", () => reculer(-5));
    navigator.mediaSession.setActionHandler("previoustrack", () => aller(boucleActive && boucle ? boucle.a : 0));
  }
</script>

<svelte:head><title>{morceau?.titre || "Morceau"} · TRACOL Life</title></svelte:head>

<div class="entete">
  <a href="/musique">‹ Musique</a>
  {#if morceau}<a href={`/musique/morceau/modifier?id=${id}`}>Modifier</a>{/if}
</div>

{#if morceau}
  <h1>{morceau.titre}</h1>
  <p class="muted sous">
    {morceau.artiste || ""}{#if morceau.bpm}{morceau.artiste ? " · " : ""}{morceau.bpm} BPM{#if vitesse !== 100}{" → "}<strong>{bpmEffectif} BPM</strong>{/if}{/if}
  </p>
{/if}

{#if erreur}<p class="error" role="alert">{erreur}</p>{/if}
{#if info}<p class="ok" role="status">{info}</p>{/if}
{#if chargement}<p class="muted">Chargement du morceau…</p>{/if}

{#if morceau && !chargement}
  <div class="grille" class:avec-partition={!!donneesPartition}>
    <div class="commandes">
      {#if mode === "audio"}
        <section class="card">
          {#if cretes.length}
            <Onde {cretes} duree={dureeAudio} {position} {sections} boucle={boucleActive ? boucle : null} onaller={aller} onboucle={definirBoucle} />
          {:else}
            <input type="range" min="0" max={dureeAudio || 1} step="0.1" value={position} oninput={(e) => aller(Number(e.currentTarget.value))} aria-label="Position" />
          {/if}
          <div class="temps">
            <span class="chiffre">{temps(position, true)}</span>
            {#if sectionCourante}<span class="section-courante">{sectionCourante}</span>{/if}
            <span class="chiffre muted">{temps(dureeAudio)}</span>
          </div>
        </section>
      {/if}

      <!-- Transport : reste à portée de main en bas de l'écran -->
      <div class="transport card">
        {#if mode === "audio"}
          <button type="button" class="secondary rond" onclick={() => aller(boucleActive && boucle ? boucle.a : 0)} aria-label="Revenir au début">⏮</button>
          <button type="button" class="secondary rond" onclick={() => reculer(5)} aria-label="Reculer de 5 secondes">−5 s</button>
        {/if}
        <button type="button" class="jouer" onclick={jouerPause} aria-label={joue || enDecompte ? "Pause" : "Lecture"}>
          {enDecompte ? "1·2·3·4" : joue ? "❚❚" : "▶"}
        </button>
        {#if mode === "audio"}
          <button type="button" class="secondary rond" onclick={() => reculer(-5)} aria-label="Avancer de 5 secondes">+5 s</button>
          <button type="button" class="rond" class:secondary={!boucleActive} onclick={() => (boucleActive = !!boucle && !boucleActive)} disabled={!boucle} aria-pressed={boucleActive} aria-label="Boucle">⟲</button>
        {:else if mode === "synthe"}
          <button type="button" class="secondary rond" onclick={() => partition?.stop()} aria-label="Arrêter">■</button>
        {/if}
      </div>

      <section class="card">
        <div class="ligne-titre">
          <h2>Vitesse <span class="chiffre">{vitesse} %</span></h2>
          {#if morceau.bpm}<span class="muted chiffre">{bpmEffectif} BPM</span>{/if}
        </div>
        <div class="vitesse">
          <button type="button" class="secondary" onclick={() => changerVitesse(vitesse - 5)} aria-label="Moins vite">−</button>
          <input type="range" min="40" max="150" step="1" value={vitesse} oninput={(e) => changerVitesse(Number(e.currentTarget.value))} aria-label="Vitesse en pourcentage" />
          <button type="button" class="secondary" onclick={() => changerVitesse(vitesse + 5)} aria-label="Plus vite">+</button>
        </div>
        <div class="puces">
          {#each VITESSES as v (v)}
            <button type="button" class="puce" class:actif={vitesse === v} onclick={() => changerVitesse(v)}>{v} %</button>
          {/each}
        </div>
        {#if mode === "audio"}
          <p class="muted petit">La hauteur ne change pas : seul le tempo ralentit ou accélère.</p>
        {/if}
      </section>

      {#if mode === "audio"}
        <section class="card">
          <div class="ligne-titre">
            <h2>Boucle</h2>
            {#if boucle}
              <label class="interrupteur"><input type="checkbox" bind:checked={boucleActive} /> active</label>
            {/if}
          </div>
          {#if boucle}
            <div class="ab">
              <div>
                <span class="muted">A</span>
                <button type="button" class="secondary mini" onclick={() => ajuster("a", -0.1)} aria-label="A plus tôt">−</button>
                <strong class="chiffre">{temps(boucle.a, true)}</strong>
                <button type="button" class="secondary mini" onclick={() => ajuster("a", 0.1)} aria-label="A plus tard">+</button>
              </div>
              <div>
                <span class="muted">B</span>
                <button type="button" class="secondary mini" onclick={() => ajuster("b", -0.1)} aria-label="B plus tôt">−</button>
                <strong class="chiffre">{temps(boucle.b, true)}</strong>
                <button type="button" class="secondary mini" onclick={() => ajuster("b", 0.1)} aria-label="B plus tard">+</button>
              </div>
            </div>
            {#if nbBoucles}<p class="muted petit">{nbBoucles} passage{nbBoucles > 1 ? "s" : ""}</p>{/if}
          {:else}
            <p class="muted petit">Glisse sur la forme d'onde, ou appuie sur « A ici » puis « B ici » pendant l'écoute.</p>
          {/if}
          <div class="actions">
            <button type="button" class="secondary" onclick={pointA}>A ici</button>
            <button type="button" class="secondary" onclick={pointB}>B ici</button>
            {#if boucle}
              <button type="button" class="secondary" onclick={() => (nommer = !nommer)}>＋ Section</button>
              <button type="button" class="secondary" onclick={() => ((boucle = null), (boucleActive = false))}>Effacer</button>
            {/if}
          </div>
          {#if nommer && boucle}
            <div class="puces nommer">
              {#each NOMS_SECTIONS as n (n)}
                <button type="button" class="puce" onclick={() => ajouterSection(n)}>{n}</button>
              {/each}
            </div>
            <form class="libre" onsubmit={(e) => (e.preventDefault(), ajouterSection(nomLibre))}>
              <input bind:value={nomLibre} placeholder="Autre nom…" maxlength="40" />
              <button disabled={!nomLibre.trim()}>OK</button>
            </form>
          {/if}

          <label class="interrupteur"><input type="checkbox" bind:checked={avecDecompte} disabled={!morceau.bpm} /> Décompte de 4 temps avant chaque passage</label>
          {#if !morceau.bpm}<p class="muted petit">Indique le tempo du morceau (Modifier → Taper) pour le décompte.</p>{/if}

          <label class="interrupteur"><input type="checkbox" bind:checked={entraineur.actif} onchange={() => { nbBoucles = 0; if (entraineur.actif) changerVitesse(entraineur.depart); }} /> Monter la vitesse petit à petit</label>
          {#if entraineur.actif}
            <div class="entraineur">
              <label>De <input type="number" inputmode="numeric" min="40" max="150" bind:value={entraineur.depart} /> %</label>
              <label>à <input type="number" inputmode="numeric" min="40" max="150" bind:value={entraineur.cible} /> %</label>
              <label>+<input type="number" inputmode="numeric" min="1" max="20" bind:value={entraineur.pas} /> %</label>
              <label>tous les <input type="number" inputmode="numeric" min="1" max="20" bind:value={entraineur.tous} /> passages</label>
            </div>
          {/if}
        </section>

        <section class="card">
          <div class="ligne-titre">
            <h2>Sections</h2>
            {#if sections.length}<button type="button" class="lien" onclick={() => (gererSections = !gererSections)}>{gererSections ? "Terminé" : "Gérer"}</button>{/if}
          </div>
          {#if !sections.length}
            <p class="muted petit">Découpe le morceau (intro, couplet, refrain…) : fais une boucle, puis « ＋ Section ». Un toucher sur une section la fait tourner en boucle.</p>
          {:else if gererSections}
            <ul class="gestion">
              {#each sections as s, i (s.nom + s.debut)}
                <li>
                  <input value={s.nom} onchange={(e) => renommerSection(i, e.currentTarget.value)} aria-label="Nom de la section" maxlength="40" />
                  <span class="muted chiffre">{temps(s.debut, true)} → {temps(s.fin, true)}</span>
                  <button type="button" class="secondary mini" onclick={() => boucleDansSection(i)} disabled={!boucle} title="Remplacer par la boucle actuelle">⟲</button>
                  <button type="button" class="danger mini" onclick={() => supprimerSection(i)} aria-label={`Supprimer ${s.nom}`}>✕</button>
                </li>
              {/each}
            </ul>
            <p class="muted petit">⟲ : la section prend les bornes de la boucle actuelle.</p>
          {:else}
            <div class="puces">
              {#each sections as s (s.nom + s.debut)}
                <button type="button" class="puce" class:actif={memeBoucle(s)} class:ici={sectionCourante === s.nom} onclick={() => choisirSection(s)}>
                  {s.nom} <span class="muted">{temps(s.fin - s.debut)}</span>
                </button>
              {/each}
            </div>
          {/if}
        </section>
      {/if}

      {#if mode === "synthe"}
        <section class="card">
          <h2>Lecture de la partition</h2>
          <p class="muted petit">Pas d'enregistrement : la partition est jouée par l'appli. Glisse sur des mesures pour choisir le passage à boucler.</p>
          <label class="interrupteur"><input type="checkbox" onchange={(e) => partition?.boucle(e.currentTarget.checked)} /> Boucler la sélection</label>
          <label class="interrupteur"><input type="checkbox" bind:checked={metronome} onchange={() => partition?.metronome(metronome ? 1 : 0)} /> Métronome</label>
          <label class="interrupteur"><input type="checkbox" onchange={(e) => partition?.decompte(e.currentTarget.checked ? 1 : 0)} /> Décompte avant de jouer</label>
          {#if pistes.some((p) => p.batterie) && pistes.some((p) => !p.batterie)}
            <label class="interrupteur"><input type="checkbox" checked={sansBatterie} onchange={basculerBatterie} /> Couper la batterie (jouer par-dessus)</label>
          {/if}
          <button type="button" class="secondary" onclick={() => partition?.effacerSelection()}>Effacer la sélection</button>
        </section>
      {/if}

      <section class="card seance">
        <h2>Séance</h2>
        <p class="chiffre">{fmtDuree(Math.floor(tempsJoue / 60))} de jeu{#if vitesseMax}{` · jusqu'à ${vitesseMax} %`}{/if}</p>
        {#if morceau.vitesse_cible}
          <div class="objectif" aria-label="Objectif de vitesse">
            <span style:width="{Math.min(100, (vitesseMax / morceau.vitesse_cible) * 100)}%"></span>
          </div>
          <p class="muted petit">Objectif : {morceau.vitesse_cible} %. Une vitesse compte après une boucle complète ou 20 s de jeu.</p>
        {/if}
        {#if morceau.notes}<p class="notes">{morceau.notes}</p>{/if}
      </section>

      {#if mode === "audio" && !morceau.partition && !info}
        <ChercherPartition {morceau} onajoutee={partitionAjoutee} />
      {/if}
    </div>

    {#if donneesPartition}
      <div class="colonne-partition">
        <section class="card">
          <div class="ligne-titre">
            <h2>Partition</h2>
            <div class="zoom">
              <button type="button" class="secondary mini" onclick={() => zoomPartition(-0.1)} aria-label="Plus petit">A−</button>
              <button type="button" class="secondary mini" onclick={() => zoomPartition(0.1)} aria-label="Plus grand">A+</button>
            </div>
          </div>
          {#if pistes.length > 1}
            <select value={pisteAffichee} onchange={(e) => changerPiste(Number(e.currentTarget.value))} aria-label="Piste affichée">
              {#each pistes as p (p.index)}<option value={p.index}>{p.nom}{p.batterie ? " (batterie)" : ""}</option>{/each}
            </select>
          {/if}
          {#if mode === "audio" && calage}
            <div class="calage">
              <p class="petit">
                1. Touche une mesure dans la partition{mesureChoisie >= 0 ? ` (mesure ${mesureChoisie + 1} choisie)` : ""}.<br />
                2. Lance l'écoute et appuie au moment où cette mesure commence dans l'enregistrement.<br />
                Un repère au début et un vers la fin suffisent si le tempo est régulier ; ajoute-en là où ça décroche.
              </p>
              <button type="button" class="block" onclick={caler} disabled={mesureChoisie < 0}>
                {mesureChoisie >= 0 ? `La mesure ${mesureChoisie + 1} commence maintenant` : "Choisis une mesure"}
              </button>
              {#if synchro.length}
                <p class="muted petit">
                  Repères : {synchro.map((p) => `mesure ${p.barIndex + 1} à ${temps(p.millisecondOffset / 1000, true)}`).join(" · ")}
                  — <button type="button" class="lien" onclick={effacerCalage}>tout effacer</button>
                </p>
              {/if}
            </div>
          {/if}
          <div class="partition-zone">
            <Partition
              bind:this={partition}
              donnees={donneesPartition}
              mode={mode === "audio" ? "audio" : "synthe"}
              {media}
              {synchro}
              onpret={partitionPrete}
              onmesure={(i) => (mesureChoisie = i)}
              onposition={(s, fin) => ((position = s), (dureeAudio = fin))}
              onetat={(j) => { joue = j; if (!j) sauverSeance(); }}
              onerreur={(m) => (erreur = m)}
            />
          </div>
          {#if mode === "audio"}
            <p class="muted petit">
              {#if !calage}
                La partition suit l'enregistrement{synchro.length ? "" : " en partant de la première mesure au début de l'audio"}.
                Toucher une mesure y fait sauter l'écoute.
              {/if}
              <button type="button" class="lien" onclick={() => (calage = !calage)}>{calage ? "Terminer le calage" : "Caler la partition sur l'enregistrement"}</button>
            </p>
          {/if}
        </section>
      </div>
    {/if}
  </div>
  <p class="muted petit raccourcis">Clavier : Espace lecture · ← → reculer / avancer · ↑ ↓ vitesse · A / B bornes · L boucle. Les pédales Bluetooth de tourne-page marchent aussi.</p>
{/if}

<style>
  .entete { display: flex; justify-content: space-between; margin-bottom: 8px; }
  .sous { margin: -4px 0 12px; }
  h2 { margin: 0; }
  .ligne-titre { display: flex; justify-content: space-between; align-items: center; gap: 8px; margin-bottom: 10px; }
  .temps { display: flex; justify-content: space-between; align-items: center; margin-top: 6px; font-size: 1.1rem; }
  .section-courante { font-weight: 700; color: var(--primary-strong); }
  .petit { font-size: 0.8rem; margin: 8px 0 0; }

  .transport {
    position: sticky;
    bottom: calc(var(--nav-h) + env(safe-area-inset-bottom) + 8px);
    z-index: 5;
    display: flex;
    justify-content: center;
    align-items: center;
    gap: 10px;
    padding: 10px;
    box-shadow: 0 6px 24px rgba(0, 0, 0, 0.12);
  }
  .rond { min-width: 52px; padding: 8px 10px; white-space: nowrap; }
  @media (max-width: 420px) {
    .transport { gap: 6px; padding: 8px; }
    .rond { min-width: 44px; padding: 8px 6px; font-size: 0.85rem; }
    .jouer { min-width: 80px; }
  }
  .jouer { min-width: 96px; min-height: 60px; font-size: 1.4rem; border-radius: 30px; }

  .vitesse { display: flex; align-items: center; gap: 10px; }
  .vitesse input { flex: 1; padding: 0; min-height: 36px; border: 0; background: transparent; accent-color: var(--primary); }
  .vitesse button { min-width: 48px; padding: 6px; font-size: 1.2rem; }
  .puces { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 10px; }
  .puce { min-height: 38px; padding: 6px 12px; background: var(--bg); color: var(--text); border: 1px solid var(--line); font-weight: 600; }
  .puce.actif { background: var(--primary); color: var(--on-primary); border-color: var(--primary); }
  .puce.actif .muted { color: inherit; opacity: 0.8; }
  .puce.ici:not(.actif) { border-color: var(--primary); }

  .ab { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
  .ab div { display: flex; align-items: center; gap: 6px; }
  .mini { min-height: 34px; min-width: 34px; padding: 4px 8px; }
  .actions { display: flex; flex-wrap: wrap; gap: 6px; margin: 10px 0 4px; }
  .actions button { min-height: 40px; padding: 8px 12px; }
  .nommer { margin-top: 4px; }
  .libre { display: flex; gap: 6px; margin-top: 8px; }
  .interrupteur { font-weight: 500; margin: 12px 0 0; }
  .entraineur { display: flex; flex-wrap: wrap; gap: 4px 12px; margin-top: 8px; }
  .entraineur label { display: flex; align-items: center; gap: 4px; font-weight: 500; margin: 0; }
  .entraineur input { width: 64px; min-height: 36px; padding: 4px 6px; }

  .gestion { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 6px; }
  .gestion li { display: flex; align-items: center; gap: 6px; }
  .gestion input { flex: 1; min-height: 36px; padding: 4px 8px; }
  .gestion .chiffre { font-size: 0.8rem; white-space: nowrap; }
  .lien { background: none; color: var(--primary-strong); padding: 0; min-height: 0; font-weight: 600; text-decoration: underline; }

  .seance p { margin: 0; }
  .objectif { height: 8px; background: var(--bg); border-radius: 4px; overflow: hidden; margin-top: 8px; }
  .objectif span { display: block; height: 100%; background: var(--primary); }
  .notes { white-space: pre-wrap; margin-top: 10px !important; font-size: 0.9rem; }

  .zoom { display: flex; gap: 6px; }
  .colonne-partition select { margin-bottom: 10px; }
  .calage { background: var(--primary-soft); border-radius: 12px; padding: 10px 12px; margin-bottom: 10px; }
  .calage p { margin: 0 0 8px; }
  .raccourcis { display: none; }

  /* PC et iPad paysage : commandes à gauche, partition à droite */
  @media (min-width: 1100px) {
    .grille.avec-partition { display: grid; grid-template-columns: minmax(340px, 400px) 1fr; gap: 16px; align-items: start; }
    .colonne-partition { position: sticky; top: 16px; }
    .colonne-partition :global(.partition) { max-height: calc(100vh - 140px); }
    .raccourcis { display: block; }
  }
  @media (min-width: 900px) {
    .transport { bottom: 12px; }
    .raccourcis { display: block; }
  }
</style>
