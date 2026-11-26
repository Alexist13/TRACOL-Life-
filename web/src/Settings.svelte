<script>
  import { onMount, untrack } from "svelte";
  import { pb, api, errMsg } from "./lib/pb.js";
  import { DOMAINS } from "./lib/format.js";

  let { dash, onchange } = $props();

  // Valeurs de départ du formulaire (on ne les écrase pas à chaque rechargement).
  let name = $state(untrack(() => dash.user.name));
  let topic = $state(untrack(() => dash.user.ntfyTopic));
  let hour = $state(untrack(() => dash.user.reminderHour));
  let habits = $state([]);
  let msg = $state("");
  let error = $state("");
  let newHabit = $state({ title: "", domain: "sport", kind: "check", unit: "", xp: 10 });

  const build = __BUILD_ID__;

  async function loadHabits() {
    habits = await pb.collection("habits").getFullList({ sort: "sort,created" });
  }
  onMount(() => {
    loadHabits().catch((e) => (error = errMsg(e)));
  });

  function flash(text) {
    msg = text;
    error = "";
    setTimeout(() => (msg = ""), 2500);
  }

  async function saveProfile() {
    try {
      await pb.collection("users").update(dash.user.id, { name: name.trim(), ntfy_topic: topic.trim(), reminder_hour: Number(hour) });
      flash("Enregistré ✓");
      onchange();
    } catch (e) {
      error = errMsg(e);
    }
  }

  function randomTopic() {
    const bytes = crypto.getRandomValues(new Uint8Array(12));
    topic = "tracol-" + Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  }

  async function testNotif() {
    try {
      await saveProfile();
      await api.notifyTest();
      flash("Notification envoyée : regarde ton téléphone 📱");
    } catch (e) {
      error = errMsg(e);
    }
  }

  async function toggle(h) {
    try {
      await pb.collection("habits").update(h.id, { active: !h.active });
      await loadHabits();
      onchange();
    } catch (e) {
      error = errMsg(e);
    }
  }

  async function remove(h) {
    if (!confirm(`Supprimer « ${h.title} » et tout son historique ? (Pour faire une pause, désactive-la plutôt.)`)) return;
    try {
      await pb.collection("habits").delete(h.id);
      await loadHabits();
      onchange();
    } catch (e) {
      error = errMsg(e);
    }
  }

  async function addHabit(e) {
    e.preventDefault();
    try {
      await pb.collection("habits").create({
        ...newHabit,
        title: newHabit.title.trim(),
        unit: newHabit.kind === "number" ? newHabit.unit.trim() : "",
        xp: Number(newHabit.xp),
        owner: dash.user.id,
        active: true,
        sort: habits.length,
      });
      newHabit = { title: "", domain: "sport", kind: "check", unit: "", xp: 10 };
      await loadHabits();
      onchange();
    } catch (err) {
      error = errMsg(err);
    }
  }

  function logout() {
    pb.authStore.clear();
  }
</script>

<h1 style="margin:8px 0 14px">Réglages</h1>
{#if msg}<p class="chip" style="margin-bottom:12px">{msg}</p>{/if}
{#if error}<p class="error">{error}</p>{/if}

<section class="card">
  <h2>Profil et rappels</h2>
  <label for="s-name">Prénom</label>
  <input id="s-name" bind:value={name} />

  <label for="s-topic">Sujet ntfy (notifications)</label>
  <div class="row">
    <input id="s-topic" bind:value={topic} placeholder="tracol-…" autocomplete="off" />
    <button class="btn small secondary" style="flex:none" onclick={randomTopic}>Générer</button>
  </div>
  <p class="muted">
    Le sujet joue le rôle de mot de passe : garde-le long et secret. Abonne-toi au même sujet dans l'appli ntfy de ton
    téléphone.
  </p>

  <label for="s-hour">Heure du rappel</label>
  <select id="s-hour" bind:value={hour}>
    {#each Array.from({ length: 17 }, (_, i) => i + 6) as h}<option value={h}>{h} h (relance à {h + 1 === 24 ? "aucune" : h + 1 + " h"})</option>{/each}
  </select>

  <div class="row" style="margin-top:16px">
    <button class="btn secondary" onclick={testNotif} disabled={!topic}>Tester</button>
    <button class="btn" onclick={saveProfile}>Enregistrer</button>
  </div>
</section>

<section class="card">
  <h2>Mes habitudes</h2>
  <p class="muted">Petites et faisables même un mauvais jour : c'est la régularité qui compte.</p>
  {#each habits as h (h.id)}
    <div class="habit-row" class:inactive={!h.active}>
      <span>{DOMAINS[h.domain]?.icon}</span>
      <span class="t">{h.title}{h.unit ? ` (${h.unit})` : ""} <span class="muted">+{h.xp} XP</span></span>
      <button class="link" onclick={() => toggle(h)}>{h.active ? "Pause" : "Activer"}</button>
      <button class="link danger" onclick={() => remove(h)} aria-label="Supprimer">✕</button>
    </div>
  {/each}

  <form onsubmit={addHabit} class="add">
    <label for="n-title">Nouvelle habitude</label>
    <input id="n-title" bind:value={newHabit.title} placeholder="Ex. 10 min de lecture" required />
    <div class="grid2">
      <div>
        <label for="n-domain">Domaine</label>
        <select id="n-domain" bind:value={newHabit.domain}>
          {#each Object.entries(DOMAINS) as [k, d]}<option value={k}>{d.icon} {d.label}</option>{/each}
        </select>
      </div>
      <div>
        <label for="n-kind">Type</label>
        <select id="n-kind" bind:value={newHabit.kind}>
          <option value="check">Case à cocher</option>
          <option value="number">Nombre (poids, km…)</option>
        </select>
      </div>
      {#if newHabit.kind === "number"}
        <div>
          <label for="n-unit">Unité</label>
          <input id="n-unit" bind:value={newHabit.unit} placeholder="kg, km…" />
        </div>
      {/if}
      <div>
        <label for="n-xp">XP</label>
        <select id="n-xp" bind:value={newHabit.xp}>
          {#each [5, 10, 15, 20, 30] as x}<option value={x}>{x}</option>{/each}
        </select>
      </div>
    </div>
    <div style="margin-top:14px"><button class="btn secondary">＋ Ajouter</button></div>
  </form>
</section>

<section class="card">
  <button class="btn secondary" onclick={logout}>Se déconnecter</button>
  <p class="muted" style="text-align:center;margin:12px 0 0">Version {build}</p>
</section>

<style>
  .habit-row {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 6px 0;
    border-bottom: 1px solid var(--line);
  }
  .habit-row .t {
    flex: 1;
    font-weight: 600;
  }
  .habit-row.inactive .t {
    opacity: 0.5;
  }
  .add {
    margin-top: 8px;
  }
</style>
