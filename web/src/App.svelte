<script>
  import { onMount } from "svelte";
  import { pb, api, errMsg } from "./lib/pb.js";
  import Login from "./Login.svelte";
  import Today from "./Today.svelte";
  import Goals from "./Goals.svelte";
  import Settings from "./Settings.svelte";
  import Celebrate from "./Celebrate.svelte";

  let authed = $state(pb.authStore.isValid);
  let tab = $state("today");
  let dash = $state(null);
  let error = $state("");
  let party = $state(null);

  pb.authStore.onChange(() => {
    authed = pb.authStore.isValid;
    if (!authed) dash = null;
  });

  async function reload() {
    try {
      dash = await api.dashboard();
      error = "";
    } catch (e) {
      if (e && (e.status === 401 || e.status === 403)) pb.authStore.clear();
      else error = errMsg(e);
    }
  }

  $effect(() => {
    if (authed) reload();
  });

  onMount(() => {
    // Prolonge la session à chaque ouverture (sinon reconnexion tous les 7 jours).
    if (pb.authStore.isValid) pb.collection("users").authRefresh().catch(() => {});
    // Retour sur l'appli (elle reste ouverte en arrière-plan) : la date a pu changer.
    const onVisible = () => document.visibilityState === "visible" && authed && reload();
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  });
</script>

{#if !authed}
  <Login />
{:else}
  <main>
    {#if error}
      <div class="card error">{error} <button class="link" onclick={reload}>Réessayer</button></div>
    {/if}
    {#if !dash}
      {#if !error}<p class="muted">Chargement…</p>{/if}
    {:else if tab === "today"}
      <Today {dash} onupdate={(d) => (dash = d)} oncelebrate={(p) => (party = p)} />
    {:else if tab === "goals"}
      <Goals {dash} onchange={reload} />
    {:else}
      <Settings {dash} onchange={reload} />
    {/if}
  </main>

  <nav class="tabs">
    <button class:active={tab === "today"} onclick={() => (tab = "today")}><span>🔥</span>Aujourd'hui</button>
    <button class:active={tab === "goals"} onclick={() => (tab = "goals")}><span>🎯</span>Objectifs</button>
    <button class:active={tab === "settings"} onclick={() => (tab = "settings")}><span>⚙️</span>Réglages</button>
  </nav>

  {#if party}
    <Celebrate {...party} onclose={() => (party = null)} />
  {/if}
{/if}
