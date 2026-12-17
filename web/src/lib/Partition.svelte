<script>
  // Partition Guitar Pro (.gp, .gp5, .gpx…) affichée par alphaTab.
  //  - avec un enregistrement (mode « audio ») : la partition suit l'audio, qui reste le maître ;
  //    le curseur avance grâce à updatePosition, un clic sur une mesure fait sauter l'audio.
  //  - sans enregistrement (mode « synthé ») : alphaTab joue la partition lui-même (vitesse,
  //    boucle, métronome, décompte, sons des pistes coupables).
  import { onMount } from "svelte";

  /**
   * @type {{
   *   donnees: ArrayBuffer,
   *   mode: "audio" | "synthe",
   *   media?: { duree: () => number, aller: (s: number) => void, jouer: () => void, pause: () => void, vitesse: (v: number) => void, volume: (v: number) => void } | null,
   *   synchro?: { barIndex: number, millisecondOffset: number }[],
   *   onmesure?: (index: number) => void,
   *   onpret?: (infos: { pistes: { index: number, nom: string, batterie: boolean }[], tempo: number, mesures: number }) => void,
   *   onposition?: (s: number, fin: number) => void,
   *   onetat?: (joue: boolean) => void,
   *   onerreur?: (m: string) => void,
   * }}
   */
  let { donnees, mode, media = null, synchro = [], onmesure, onpret, onposition, onetat, onerreur } = $props();

  /** @type {HTMLDivElement} */ let zone;
  /** @type {HTMLDivElement} */ let defile;
  /** @type {any} */ let api = $state(null);
  /** @type {any} */ let at = null;
  let chargement = $state(true);

  onMount(() => {
    let detruit = false;
    (async () => {
      try {
        at = await import("@coderline/alphatab");
        if (detruit) return;
        api = new at.AlphaTabApi(zone, {
          core: { logLevel: at.LogLevel.Warning, fontDirectory: "/alphatab/" },
          display: { layoutMode: at.LayoutMode.Page, scale: 0.85, staveProfile: at.StaveProfile.Default },
          player: {
            playerMode: mode === "audio" ? at.PlayerMode.EnabledExternalMedia : at.PlayerMode.EnabledSynthesizer,
            soundFont: "/alphatab/sonivox.sf2",
            enableCursor: true,
            enableAnimatedBeatCursor: true,
            enableUserInteraction: true,
            scrollElement: defile,
            scrollOffsetY: -40,
          },
        });
        api.scoreLoaded.on((/** @type {any} */ score) => {
          const pistes = score.tracks.map((/** @type {any} */ t) => ({ index: t.index, nom: t.name || `Piste ${t.index + 1}`, batterie: t.staves.some((/** @type {any} */ s) => s.isPercussion) }));
          // Par défaut on affiche la batterie.
          const batterie = score.tracks.find((/** @type {any} */ t) => t.staves.some((/** @type {any} */ s) => s.isPercussion));
          if (batterie && api.tracks[0] !== batterie) api.renderTracks([batterie]);
          appliquerSynchro(score);
          onpret?.({ pistes, tempo: score.tempo, mesures: score.masterBars.length });
        });
        api.renderStarted.on(() => (chargement = true));
        api.renderFinished.on(() => (chargement = false));
        api.beatMouseDown.on((/** @type {any} */ beat) => onmesure?.(beat.voice.bar.index));
        api.playerPositionChanged.on((/** @type {any} */ e) => {
          if (mode === "synthe") onposition?.(e.currentTime / 1000, e.endTime / 1000);
        });
        api.playerStateChanged.on((/** @type {any} */ e) => {
          if (mode === "synthe") onetat?.(e.state === at.synth.PlayerState.Playing);
        });
        api.playerReady.on(() => brancherMedia());
        api.error.on((/** @type {any} */ e) => onerreur?.(`Partition illisible : ${e?.message || e}`));
        api.load(new Uint8Array(donnees));
      } catch (e) {
        onerreur?.(`Partition illisible : ${/** @type {any} */ (e)?.message || e}`);
        chargement = false;
      }
    })();
    return () => {
      detruit = true;
      api?.destroy();
      api = null;
    };
  });

  /** Mode audio : alphaTab délègue la lecture à l'enregistrement. */
  function brancherMedia() {
    if (mode !== "audio" || !api?.player?.output || !media) return;
    const m = media;
    api.player.output.handler = {
      get backingTrackDuration() {
        return m.duree() * 1000;
      },
      get playbackRate() {
        return 1;
      },
      set playbackRate(v) {},
      get masterVolume() {
        return 1;
      },
      set masterVolume(v) {},
      seekTo: (/** @type {number} */ ms) => m.aller(ms / 1000),
      play: () => {},
      pause: () => {},
    };
  }

  /** @param {any} score */
  function appliquerSynchro(score) {
    if (mode !== "audio" || !score) return;
    const points = (synchro || [])
      .filter((p) => p && p.barIndex >= 0 && p.barIndex < score.masterBars.length)
      .sort((a, b) => a.barIndex - b.barIndex)
      .map((p) => ({ barIndex: p.barIndex, barPosition: 0, barOccurence: 0, millisecondOffset: p.millisecondOffset }));
    score.applyFlatSyncPoints(points.length ? points : [{ barIndex: 0, barPosition: 0, barOccurence: 0, millisecondOffset: 0 }]);
    api?.updateSyncPoints();
  }

  // Calage modifié : recalcul sans recharger.
  $effect(() => {
    const s = JSON.stringify(synchro || []);
    if (api?.score && s) appliquerSynchro(api.score);
  });

  /** Mode audio : position de l'enregistrement (secondes), appelée en continu pendant la lecture. */
  export function suivre(/** @type {number} */ s) {
    api?.player?.output?.updatePosition?.(s * 1000);
  }

  // --- Commandes du mode synthé ---
  export const jouerPause = () => api?.playPause();
  export const stop = () => api?.stop();
  export const vitesse = (/** @type {number} */ v) => api && (api.playbackSpeed = v);
  export const metronome = (/** @type {number} */ v) => api && (api.metronomeVolume = v);
  export const decompte = (/** @type {number} */ v) => api && (api.countInVolume = v);
  export const boucle = (/** @type {boolean} */ b) => api && (api.isLooping = b);
  export const effacerSelection = () => api && (api.playbackRange = null);
  export const aller = (/** @type {number} */ s) => api && (api.timePosition = s * 1000);
  /** Coupe ou remet le son d'une piste (ex. la batterie pour jouer par-dessus). */
  export function muet(/** @type {number} */ index, /** @type {boolean} */ coupe) {
    const t = api?.score?.tracks[index];
    if (t) api.changeTrackMute([t], coupe);
  }
  /** Affiche d'autres pistes. */
  export function afficher(/** @type {number[]} */ indices) {
    const ts = indices.map((i) => api?.score?.tracks[i]).filter(Boolean);
    if (ts.length) api.renderTracks(ts);
  }
  /** Change la taille d'affichage. */
  export function zoom(/** @type {number} */ z) {
    if (!api) return;
    api.settings.display.scale = z;
    api.updateSettings();
    api.render();
  }
</script>

<div class="partition" bind:this={defile}>
  {#if chargement}<p class="muted attente">Mise en page de la partition…</p>{/if}
  <div bind:this={zone}></div>
</div>

<style>
  .partition {
    position: relative;
    max-height: 70vh;
    overflow: auto;
    background: #fff;
    color: #000;
    border-radius: 12px;
    border: 1px solid var(--line);
    -webkit-overflow-scrolling: touch;
  }
  .attente { position: absolute; top: 8px; left: 12px; margin: 0; color: #666; z-index: 2; }
  /* Curseurs d'alphaTab */
  .partition :global(.at-cursor-bar) { background: rgba(255, 242, 0, 0.25); }
  .partition :global(.at-selection div) { background: rgba(64, 120, 255, 0.15); }
  .partition :global(.at-cursor-beat) { background: rgba(64, 120, 255, 0.75); width: 3px; }
  .partition :global(.at-highlight *) { fill: #0078ff; stroke: #0078ff; }
</style>
