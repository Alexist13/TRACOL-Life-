<script>
  // Petit indicateur de l'IA locale (Ollama sur le PC), avec un bouton pour la lancer à distance.
  import { onMount } from "svelte";
  import { errMsg } from "#lib/pb.js";
  import { iaLocaleApi } from "#lib/alimentation.js";

  /** @type {{ detail?: boolean }} detail : affiche l'explication sous la pastille */
  let { detail = false } = $props();

  /** @type {null | { etat: string, lanceur: boolean }} */
  let ia = $state(null);
  let lancement = $state(false);
  let message = $state("");
  let reussi = $state(false);

  const TEXTES = {
    pret: { court: "IA locale prête", aide: "Ollama répond sur le PC." },
    arrete: { court: "IA locale arrêtée", aide: "Le PC est allumé mais Ollama ne tourne pas." },
    injoignable: { court: "IA locale indisponible", aide: "PC éteint ou en veille (ou lanceur pas installé sur le PC)." },
    desactive: { court: "IA locale désactivée", aide: "OLLAMA_URL vaut « aucun » sur le NAS." },
  };

  async function verifier() {
    try {
      ia = await iaLocaleApi.etat();
    } catch {
      /* l'indicateur reste tel quel */
    }
  }

  onMount(() => {
    verifier();
    const t = setInterval(() => document.visibilityState === "visible" && !lancement && verifier(), 60000);
    const vu = () => document.visibilityState === "visible" && verifier();
    document.addEventListener("visibilitychange", vu);
    return () => {
      clearInterval(t);
      document.removeEventListener("visibilitychange", vu);
    };
  });

  async function lancer() {
    lancement = true;
    message = "";
    try {
      const r = await iaLocaleApi.lancer();
      reussi = r.ok;
      message = r.ok ? "✅ OK, " + r.message.charAt(0).toLowerCase() + r.message.slice(1) : r.message;
    } catch (e) {
      reussi = false;
      message = errMsg(e);
    } finally {
      lancement = false;
      await verifier();
    }
  }

  const t = $derived(ia ? TEXTES[ia.etat] || TEXTES.injoignable : null);
  const peutLancer = $derived(ia && ia.lanceur && ia.etat !== "pret" && ia.etat !== "desactive");
</script>

{#if ia && t}
  <div class="etat-ia">
    <div class="ligne">
      <span class="pastille {ia.etat}" title={t.aide} role="status">
        <span class="point" aria-hidden="true"></span>{lancement ? "Lancement d'Ollama…" : t.court}
      </span>
      {#if peutLancer}
        <button type="button" class="secondary lancer" onclick={lancer} disabled={lancement}>{lancement ? "…" : "Lancer"}</button>
      {/if}
    </div>
    {#if detail && !message}<p class="muted petit">{t.aide}</p>{/if}
    {#if message}<p class={reussi ? "ok petit" : "muted petit"} role="status">{message}</p>{/if}
  </div>
{/if}

<style>
  .etat-ia { margin: 0 0 12px; }
  .ligne { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
  .pastille { display: inline-flex; align-items: center; gap: 6px; font-size: 0.78rem; font-weight: 600; padding: 4px 10px; border-radius: 999px; background: var(--card); border: 1px solid var(--line); color: var(--muted); }
  .point { width: 8px; height: 8px; border-radius: 50%; background: var(--muted); }
  .pret .point { background: #34c759; }
  .arrete .point { background: #ff9f0a; }
  .injoignable .point { background: #8e8e93; }
  .lancer { font-size: 0.78rem; padding: 4px 12px; min-height: 0; }
  .petit { font-size: 0.8rem; margin: 6px 0 0; }
</style>
