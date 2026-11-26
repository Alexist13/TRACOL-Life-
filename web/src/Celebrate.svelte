<script>
  import { onMount } from "svelte";
  import { plural } from "./lib/format.js";

  let { gained = 0, streak = 0, levelUp = null, first = true, onclose } = $props();

  onMount(() => {
    const t = setTimeout(onclose, levelUp ? 3500 : 2500);
    return () => clearTimeout(t);
  });
</script>

<button class="overlay" onclick={onclose} aria-label="Fermer">
  <div class="box">
    <div class="big">{levelUp ? "🏆" : first ? "🔥" : "✅"}</div>
    {#if levelUp}
      <h1>Niveau {levelUp} !</h1>
    {/if}
    {#if first}
      <h2>Journée validée</h2>
    {:else}
      <h2>Journée mise à jour</h2>
    {/if}
    {#if gained !== 0}
      <p class="xp">{gained > 0 ? "+" : ""}{gained} XP</p>
    {/if}
    <p class="streak">Série : {plural(streak, "jour")}</p>
  </div>
</button>

<style>
  .overlay {
    position: fixed;
    inset: 0;
    z-index: 50;
    display: flex;
    align-items: center;
    justify-content: center;
    border: none;
    background: color-mix(in srgb, var(--bg) 88%, transparent);
    color: var(--text);
    animation: fade 0.2s ease;
  }
  .box {
    text-align: center;
    animation: pop 0.45s cubic-bezier(0.2, 1.6, 0.4, 1);
  }
  .big {
    font-size: 6rem;
  }
  .xp {
    font-size: 2rem;
    font-weight: 900;
    color: var(--xp);
    margin: 8px 0;
  }
  .streak {
    font-weight: 800;
    color: var(--flame);
    font-size: 1.2rem;
  }
  @keyframes pop {
    from {
      transform: scale(0.4);
      opacity: 0;
    }
    to {
      transform: scale(1);
      opacity: 1;
    }
  }
  @keyframes fade {
    from {
      opacity: 0;
    }
  }
</style>
