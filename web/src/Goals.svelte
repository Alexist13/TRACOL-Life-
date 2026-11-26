<script>
  import { pb, errMsg } from "./lib/pb.js";
  import { DOMAINS, num, shortDate } from "./lib/format.js";

  let { dash, onchange } = $props();

  const commun = $derived(dash.goals.filter((g) => g.scope === "commun"));
  const perso = $derived(dash.goals.filter((g) => g.scope === "perso"));
  const numberHabits = $derived(dash.habits.filter((h) => h.kind === "number"));
  const maxDomainXp = $derived(Math.max(1, ...Object.values(dash.xp.byDomain)));

  let showForm = $state(false);
  let error = $state("");
  let busy = $state(false);
  let updates = $state({});

  const empty = () => ({
    title: "",
    scope: "perso",
    domain: "sante",
    unit: "",
    start_value: "",
    target_value: "",
    current_value: "",
    habit: "",
    deadline: "",
  });
  let form = $state(empty());

  const toNum = (v) => (v === "" || v === null ? null : Number(String(v).replace(",", ".")));

  async function create(e) {
    e.preventDefault();
    busy = true;
    error = "";
    try {
      await pb.collection("goals").create({
        owner: dash.user.id,
        title: form.title.trim(),
        scope: form.scope,
        domain: form.domain,
        unit: form.unit.trim(),
        start_value: toNum(form.start_value),
        target_value: toNum(form.target_value),
        current_value: toNum(form.current_value === "" ? form.start_value : form.current_value),
        habit: form.habit || null,
        deadline: form.deadline ? form.deadline + " 12:00:00.000Z" : "",
      });
      form = empty();
      showForm = false;
      onchange();
    } catch (err) {
      error = errMsg(err);
    } finally {
      busy = false;
    }
  }

  async function updateValue(g) {
    const v = toNum(updates[g.id]);
    if (v === null || isNaN(v)) return;
    try {
      await pb.collection("goals").update(g.id, { current_value: v });
      updates[g.id] = "";
      onchange();
    } catch (err) {
      error = errMsg(err);
    }
  }

  async function archive(g) {
    if (!confirm(`Archiver « ${g.title} » ?`)) return;
    try {
      await pb.collection("goals").update(g.id, { archived: true });
      onchange();
    } catch (err) {
      error = errMsg(err);
    }
  }

  function onHabitPick() {
    const h = numberHabits.find((x) => x.id === form.habit);
    if (h) {
      form.unit = h.unit;
      form.domain = h.domain;
      if (form.start_value === "" && h.last) form.start_value = String(h.last).replace(".", ",");
    }
  }
</script>

{#snippet goalCard(g)}
  <div class="goal">
    <div class="goal-head">
      <span class="icon">{DOMAINS[g.domain]?.icon}</span>
      <strong class="title">{g.title}</strong>
      <span class="pct">{Math.round(g.progress * 100)} %</span>
    </div>
    <div class="progress"><div style="width:{Math.round(g.progress * 100)}%"></div></div>
    <p class="muted">
      {num(g.current, g.unit)} → objectif {num(g.target, g.unit)}
      {#if g.deadline}· avant le {shortDate(g.deadline)}{/if}
      {#if g.scope === "commun"}· créé par {g.mine ? "toi" : g.ownerName}{/if}
    </p>
    {#if g.habit}
      <p class="muted">Mis à jour automatiquement par tes saisies.</p>
    {:else}
      <div class="row">
        <input type="text" inputmode="decimal" placeholder="Nouvelle valeur" bind:value={updates[g.id]} />
        <button class="btn small" onclick={() => updateValue(g)}>OK</button>
      </div>
    {/if}
    {#if g.mine}
      <button class="link danger" onclick={() => archive(g)}>Archiver</button>
    {/if}
  </div>
{/snippet}

<h1 style="margin:8px 0 14px">Objectifs</h1>
{#if error}<p class="error">{error}</p>{/if}

<section class="card">
  <h2>👫 Communs</h2>
  {#each commun as g (g.id)}{@render goalCard(g)}{:else}<p class="muted">Aucun objectif commun pour l'instant.</p>{/each}
</section>

<section class="card">
  <h2>🙋 Les miens</h2>
  {#each perso as g (g.id)}{@render goalCard(g)}{:else}<p class="muted">Aucun objectif personnel pour l'instant.</p>{/each}
</section>

{#if showForm}
  <form class="card" onsubmit={create}>
    <h2>Nouvel objectif</h2>
    <label for="g-title">Intitulé</label>
    <input id="g-title" bind:value={form.title} placeholder="Ex. Atteindre 80 kg, Épargne voyage…" required />

    <div class="grid2">
      <div>
        <label for="g-scope">Pour qui</label>
        <select id="g-scope" bind:value={form.scope}>
          <option value="perso">Moi</option>
          <option value="commun">Le foyer</option>
        </select>
      </div>
      <div>
        <label for="g-domain">Domaine</label>
        <select id="g-domain" bind:value={form.domain}>
          {#each Object.entries(DOMAINS) as [k, d]}<option value={k}>{d.icon} {d.label}</option>{/each}
        </select>
      </div>
    </div>

    {#if numberHabits.length}
      <label for="g-habit">Suivi automatique (facultatif)</label>
      <select id="g-habit" bind:value={form.habit} onchange={onHabitPick}>
        <option value="">Non, je mets à jour à la main</option>
        {#each numberHabits as h}<option value={h.id}>Depuis « {h.title} »</option>{/each}
      </select>
    {/if}

    <div class="grid2">
      <div>
        <label for="g-start">Départ</label>
        <input id="g-start" inputmode="decimal" bind:value={form.start_value} required />
      </div>
      <div>
        <label for="g-target">Cible</label>
        <input id="g-target" inputmode="decimal" bind:value={form.target_value} required />
      </div>
      <div>
        <label for="g-unit">Unité</label>
        <input id="g-unit" bind:value={form.unit} placeholder="kg, €, km…" />
      </div>
      <div>
        <label for="g-deadline">Échéance</label>
        <input id="g-deadline" type="date" bind:value={form.deadline} />
      </div>
    </div>
    {#if !form.habit}
      <label for="g-current">Valeur actuelle (si différente du départ)</label>
      <input id="g-current" inputmode="decimal" bind:value={form.current_value} />
    {/if}

    <div class="row" style="margin-top:16px">
      <button type="button" class="btn secondary" onclick={() => (showForm = false)}>Annuler</button>
      <button class="btn" disabled={busy}>Créer</button>
    </div>
  </form>
{:else}
  <button class="btn" onclick={() => (showForm = true)}>＋ Nouvel objectif</button>
{/if}

<section class="card" style="margin-top:14px">
  <h2>XP par domaine</h2>
  {#each Object.entries(DOMAINS) as [k, d]}
    <div class="domain">
      <span>{d.icon} {d.label}</span>
      <div class="progress xp"><div style="width:{((dash.xp.byDomain[k] || 0) / maxDomainXp) * 100}%"></div></div>
      <span class="muted">{dash.xp.byDomain[k] || 0}</span>
    </div>
  {/each}
</section>

<style>
  .goal {
    padding: 12px 0;
    border-bottom: 1px solid var(--line);
  }
  .goal:last-child {
    border-bottom: none;
    padding-bottom: 0;
  }
  .goal-head {
    display: flex;
    align-items: center;
    gap: 8px;
    margin-bottom: 8px;
  }
  .goal-head .title {
    flex: 1;
  }
  .goal-head .pct {
    font-weight: 800;
    color: var(--primary);
  }
  .goal p {
    margin: 6px 0;
  }
  .domain {
    display: grid;
    grid-template-columns: 110px 1fr 48px;
    gap: 10px;
    align-items: center;
    padding: 5px 0;
  }
  .domain .muted {
    text-align: right;
  }
</style>
