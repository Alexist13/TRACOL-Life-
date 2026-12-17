<script>
  // Forme d'onde du morceau : sections en couleur, boucle A-B, tête de lecture.
  // Toucher = aller à cet endroit ; glisser = choisir une boucle. Zoom avec les boutons ou la molette.
  import { onMount } from "svelte";
  import { POINTS_PAR_SECONDE, temps as fmt } from "./musique.js";

  /**
   * @type {{
   *   cretes: number[], duree: number, position: number,
   *   sections?: { nom: string, debut: number, fin: number }[],
   *   boucle?: { a: number, b: number } | null,
   *   onaller?: (s: number) => void, onboucle?: (a: number, b: number) => void,
   * }}
   */
  let { cretes, duree, position, sections = [], boucle = null, onaller, onboucle } = $props();

  /** @type {HTMLCanvasElement} */ let canvas;
  let largeur = $state(600);
  const HAUTEUR = 96;
  let zoom = $state(1); // 1 = tout le morceau
  let debutVue = $state(0);
  /** @type {{ x0: number, t0: number, glisse: boolean } | null} */
  let geste = null;
  /** @type {{ a: number, b: number } | null} */
  let selection = $state(null);

  const fenetre = $derived(duree / zoom);
  // Suivi : la vue avance avec la lecture quand on est zoomé.
  $effect(() => {
    if (zoom > 1 && !geste && (position < debutVue || position > debutVue + fenetre * 0.9)) {
      debutVue = Math.max(0, Math.min(duree - fenetre, position - fenetre * 0.1));
    }
  });

  const xDe = (/** @type {number} */ t) => ((t - debutVue) / fenetre) * largeur;
  const tDe = (/** @type {number} */ x) => Math.max(0, Math.min(duree, debutVue + (x / largeur) * fenetre));

  const COULEURS = ["#3b82f6", "#f59e0b", "#10b981", "#ef4444", "#8b5cf6", "#ec4899", "#14b8a6", "#f97316"];

  function dessiner() {
    if (!canvas || !duree) return;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = largeur * dpr;
    canvas.height = HAUTEUR * dpr;
    const c = canvas.getContext("2d");
    if (!c) return;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, largeur, HAUTEUR);
    const style = getComputedStyle(canvas);
    const muted = style.getPropertyValue("--muted").trim() || "#888";
    const primary = style.getPropertyValue("--primary").trim() || "#3f9e2f";

    // Sections
    sections.forEach((s, i) => {
      const x1 = xDe(s.debut), x2 = xDe(s.fin);
      if (x2 < 0 || x1 > largeur) return;
      c.fillStyle = COULEURS[i % COULEURS.length] + "22";
      c.fillRect(x1, 0, x2 - x1, HAUTEUR);
      c.fillStyle = COULEURS[i % COULEURS.length];
      c.fillRect(x1, 0, Math.max(1, x2 - x1), 3);
      c.font = "600 11px system-ui, sans-serif";
      c.fillText(s.nom, Math.max(2, x1 + 3), 15);
    });

    // Boucle (ou sélection en cours)
    const b = selection || boucle;
    if (b) {
      c.fillStyle = primary + "33";
      c.fillRect(xDe(b.a), 0, xDe(b.b) - xDe(b.a), HAUTEUR);
      c.fillStyle = primary;
      c.fillRect(xDe(b.a) - 1, 0, 2, HAUTEUR);
      c.fillRect(xDe(b.b) - 1, 0, 2, HAUTEUR);
    }

    // Forme d'onde
    const milieu = HAUTEUR / 2 + 6;
    const amp = HAUTEUR / 2 - 10;
    for (let x = 0; x < largeur; x++) {
      const t1 = tDe(x), t2 = tDe(x + 1);
      const i1 = Math.floor(t1 * POINTS_PAR_SECONDE), i2 = Math.max(i1 + 1, Math.floor(t2 * POINTS_PAR_SECONDE));
      let v = 0;
      for (let i = i1; i < i2 && i < cretes.length; i++) v = Math.max(v, cretes[i]);
      const h = Math.max(1, v * amp);
      c.fillStyle = t1 <= position ? primary : muted;
      c.globalAlpha = t1 <= position ? 0.9 : 0.55;
      c.fillRect(x, milieu - h, 1, h * 2);
    }
    c.globalAlpha = 1;

    // Tête de lecture
    const xp = xDe(position);
    if (xp >= 0 && xp <= largeur) {
      c.fillStyle = style.getPropertyValue("--text").trim() || "#000";
      c.fillRect(xp - 1, 0, 2, HAUTEUR);
    }
  }

  $effect(() => {
    // Dépendances : tout ce qui change l'image
    void [cretes, duree, position, sections, boucle, selection, largeur, zoom, debutVue];
    dessiner();
  });

  onMount(() => {
    const ro = new ResizeObserver(() => (largeur = canvas.parentElement?.clientWidth || 600));
    ro.observe(/** @type {Element} */ (canvas.parentElement));
    return () => ro.disconnect();
  });

  /** @param {PointerEvent} e */
  function xLocal(e) {
    const r = canvas.getBoundingClientRect();
    return e.clientX - r.left;
  }
  /** @param {PointerEvent} e */
  function bas(e) {
    canvas.setPointerCapture(e.pointerId);
    geste = { x0: xLocal(e), t0: tDe(xLocal(e)), glisse: false };
  }
  /** @param {PointerEvent} e */
  function bouge(e) {
    if (!geste) return;
    const x = xLocal(e);
    if (!geste.glisse && Math.abs(x - geste.x0) < 8) return;
    geste.glisse = true;
    const t = tDe(x);
    selection = { a: Math.min(geste.t0, t), b: Math.max(geste.t0, t) };
  }
  function haut() {
    if (!geste) return;
    if (geste.glisse && selection && selection.b - selection.a > 0.3) onboucle?.(selection.a, selection.b);
    else if (!geste.glisse) onaller?.(geste.t0);
    geste = null;
    selection = null;
  }

  function zoomer(/** @type {number} */ facteur) {
    const centre = position;
    zoom = Math.max(1, Math.min(64, zoom * facteur));
    const f = duree / zoom;
    debutVue = Math.max(0, Math.min(duree - f, centre - f / 2));
  }
  /** @param {WheelEvent} e */
  function molette(e) {
    if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) {
      e.preventDefault();
      debutVue = Math.max(0, Math.min(duree - fenetre, debutVue + (e.deltaX / largeur) * fenetre));
    } else if (e.ctrlKey || e.metaKey) {
      e.preventDefault();
      zoomer(e.deltaY < 0 ? 1.25 : 0.8);
    }
  }
</script>

<div class="onde">
  <canvas
    bind:this={canvas}
    style:width="{largeur}px"
    style:height="{HAUTEUR}px"
    onpointerdown={bas}
    onpointermove={bouge}
    onpointerup={haut}
    onpointercancel={() => ((geste = null), (selection = null))}
    onwheel={molette}
    aria-label="Forme d'onde : toucher pour aller à un endroit, glisser pour choisir une boucle"
  ></canvas>
</div>
<div class="barre">
  <span class="muted">{fmt(debutVue)}</span>
  <div class="zoom">
    <button type="button" class="secondary" onclick={() => zoomer(0.5)} disabled={zoom <= 1} aria-label="Dézoomer">−</button>
    <span class="muted">{zoom > 1 ? `×${Math.round(zoom)}` : "Tout"}</span>
    <button type="button" class="secondary" onclick={() => zoomer(2)} aria-label="Zoomer">+</button>
  </div>
  <span class="muted">{fmt(debutVue + fenetre)}</span>
</div>

<style>
  .onde { width: 100%; overflow: hidden; border-radius: 10px; background: var(--bg); }
  canvas { display: block; touch-action: none; cursor: crosshair; }
  .barre { display: flex; justify-content: space-between; align-items: center; margin-top: 4px; font-variant-numeric: tabular-nums; }
  .zoom { display: flex; align-items: center; gap: 8px; }
  .zoom button { min-height: 32px; padding: 2px 12px; }
</style>
