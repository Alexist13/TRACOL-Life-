<script>
  import { api, errMsg } from "./lib/pb.js";
  import { DOMAINS, num, plural } from "./lib/format.js";

  let { dash, onupdate, oncelebrate } = $props();

  function buildAnswers(fromToday) {
    const a = {};
    for (const h of dash.habits) {
      const e = fromToday ? h.entry : null;
      a[h.id] = { done: e ? e.done : false, value: e && e.value ? String(e.value).replace(".", ",") : "" };
    }
    return a;
  }

  let answers = $state(buildAnswers(true));
  let editing = $state(false);
  let catchUp = $state(false); // rattraper hier
  let saving = $state(false);
  let error = $state("");

  const yesterday = $derived(dash.history[dash.history.length - 2]);
  const canCatchUp = $derived(yesterday && yesterday.status !== "done");
  const showForm = $derived(!dash.streak.todayDone || editing || catchUp);
  const xpPct = $derived(Math.round(((dash.xp.total - dash.xp.floor) / (dash.xp.next - dash.xp.floor)) * 100));
  const doneToday = $derived(dash.habits.filter((h) => h.entry && h.entry.done).length);

  function resetAnswers(fromToday) {
    answers = buildAnswers(fromToday);
  }

  // Nouvelles données du serveur → on repart des réponses enregistrées.
  $effect.pre(() => {
    answers = buildAnswers(true);
  });

  function startCatchUp() {
    catchUp = true;
    editing = false;
    resetAnswers(false);
  }

  function cancel() {
    editing = false;
    catchUp = false;
    resetAnswers(true);
  }

  async function submit() {
    saving = true;
    error = "";
    const levelBefore = dash.xp.level;
    const wasDone = catchUp ? yesterday.status === "done" : dash.streak.todayDone;
    try {
      const list = dash.habits.map((h) =>
        h.kind === "number" ? { habit: h.id, value: answers[h.id].value } : { habit: h.id, done: answers[h.id].done }
      );
      const res = await api.checkin(list, catchUp ? yesterday.day : undefined);
      oncelebrate({
        gained: res.gained,
        streak: res.streak.current,
        levelUp: res.xp.level > levelBefore ? res.xp.level : null,
        first: !wasDone,
      });
      editing = false;
      catchUp = false;
      onupdate(res);
    } catch (e) {
      error = errMsg(e);
    } finally {
      saving = false;
    }
  }

  const STATUS_LABEL = { done: "validé", freeze: "joker utilisé", missed: "manqué", pending: "aujourd'hui", none: "" };
</script>

<section class="hero card">
  <div class="flame" class:off={!dash.streak.todayDone}>
    <span class="emoji">🔥</span>
    <span class="count">{dash.streak.current}</span>
  </div>
  <div class="hero-text">
    <h1>{plural(dash.streak.current, "jour")} de suite</h1>
    <p class="muted">
      Record : {plural(dash.streak.best, "jour")} ·
      <span title="Jokers : un jour manqué ne casse pas la série">❄️ {dash.streak.freezesLeft}/{dash.streak.freezesPerWeek} cette semaine</span>
    </p>
    <div class="level">
      <span class="chip">Niv. {dash.xp.level}</span>
      <div class="progress xp" style="flex:1"><div style="width:{xpPct}%"></div></div>
      <span class="muted">{dash.xp.total} XP</span>
    </div>
  </div>
</section>

{#if showForm}
  <section class="card">
    <h2>{catchUp ? "Rattraper hier" : editing ? "Modifier ma journée" : "Ma journée"}</h2>
    <p class="muted">Réponds honnêtement : valider compte pour la série, même si tout n'est pas fait.</p>

    <div class="habits">
      {#each dash.habits as h (h.id)}
        {#if h.kind === "check"}
          <button
            type="button"
            class="habit check"
            class:done={answers[h.id]?.done}
            onclick={() => (answers[h.id].done = !answers[h.id].done)}
          >
            <span class="icon">{DOMAINS[h.domain]?.icon}</span>
            <span class="title">{h.title}</span>
            <span class="xp">+{h.xp}</span>
            <span class="box">{answers[h.id]?.done ? "✓" : ""}</span>
          </button>
        {:else}
          <div class="habit number" class:done={answers[h.id]?.value}>
            <span class="icon">{DOMAINS[h.domain]?.icon}</span>
            <label class="title" for={"h-" + h.id}>{h.title}</label>
            <span class="xp">+{h.xp}</span>
            <span class="input">
              <input
                id={"h-" + h.id}
                type="text"
                inputmode="decimal"
                placeholder={h.last ? num(h.last) : "—"}
                bind:value={answers[h.id].value}
              />
              {#if h.unit}<span class="unit">{h.unit}</span>{/if}
            </span>
          </div>
        {/if}
      {/each}
    </div>

    {#if dash.habits.length === 0}
      <p class="muted">Aucune habitude active : ajoute-en dans Réglages.</p>
    {/if}
    {#if error}<p class="error">{error}</p>{/if}

    <button class="btn" onclick={submit} disabled={saving}>
      {saving ? "Enregistrement…" : catchUp ? "Valider hier" : editing ? "Enregistrer" : "Valider ma journée"}
    </button>
    {#if editing || catchUp}
      <button class="link" onclick={cancel}>Annuler</button>
    {/if}
  </section>
{:else}
  <section class="card done-card">
    <div class="big">✅</div>
    <h2>Journée validée !</h2>
    <p class="muted">{doneToday}/{dash.habits.length} habitudes faites aujourd'hui. Reviens demain pour garder la flamme.</p>
    <button class="btn secondary" onclick={() => (editing = true)}>Modifier ma journée</button>
  </section>
{/if}

{#if canCatchUp && !catchUp}
  <button class="link" onclick={startCatchUp}>J'ai oublié de valider hier</button>
{/if}

<section class="card">
  <h2>4 dernières semaines</h2>
  <div class="calendar">
    {#each dash.history as d (d.day)}
      <div class="day {d.status}" title="{d.day} {STATUS_LABEL[d.status]}">
        {d.status === "done" ? "🔥" : d.status === "freeze" ? "❄️" : Number(d.day.slice(8))}
      </div>
    {/each}
  </div>
  <p class="muted legend">🔥 validé · ❄️ joker · gris : manqué</p>
</section>

{#if dash.household.length}
  <section class="card">
    <h2>Le foyer</h2>
    {#each dash.household as p}
      <div class="row person">
        <strong>{p.name}</strong>
        <span class="chip flame-chip">🔥 {p.streak}</span>
        <span class="muted" style="text-align:right">{p.todayDone ? "✓ validé aujourd'hui" : "pas encore aujourd'hui"}</span>
      </div>
    {/each}
  </section>
{/if}

<style>
  .hero {
    display: flex;
    gap: 16px;
    align-items: center;
  }
  .flame {
    position: relative;
    width: 84px;
    height: 84px;
    flex: none;
    display: grid;
    place-items: center;
    border-radius: 24px;
    background: var(--flame-soft);
  }
  .flame .emoji {
    font-size: 3.2rem;
  }
  .flame .count {
    position: absolute;
    bottom: -6px;
    right: -6px;
    min-width: 34px;
    padding: 2px 8px;
    border-radius: 999px;
    background: var(--flame);
    color: #fff;
    font-weight: 900;
    text-align: center;
  }
  .flame.off .emoji {
    filter: grayscale(0.8);
    opacity: 0.55;
  }
  .hero-text {
    flex: 1;
    min-width: 0;
  }
  .hero-text h1 {
    font-size: 1.4rem;
  }
  .level {
    display: flex;
    gap: 8px;
    align-items: center;
    margin-top: 8px;
  }

  .habits {
    display: flex;
    flex-direction: column;
    gap: 10px;
    margin: 12px 0 16px;
  }
  .habit {
    display: flex;
    align-items: center;
    gap: 10px;
    width: 100%;
    min-height: 60px;
    padding: 10px 12px;
    border: 2px solid var(--line);
    border-radius: 14px;
    background: var(--card);
    color: var(--text);
    text-align: left;
    box-shadow: 0 3px 0 var(--line);
  }
  .habit.done {
    border-color: var(--primary);
    background: var(--primary-soft);
    box-shadow: 0 3px 0 var(--primary);
  }
  .habit .icon {
    font-size: 1.4rem;
  }
  .habit .title {
    flex: 1;
    font-weight: 700;
    margin: 0;
    font-size: 1rem;
  }
  .habit .xp {
    color: var(--xp);
    font-weight: 800;
    font-size: 0.85rem;
  }
  .habit .box {
    width: 30px;
    height: 30px;
    display: grid;
    place-items: center;
    border: 2px solid var(--line);
    border-radius: 9px;
    font-weight: 900;
    color: #fff;
  }
  .habit.done .box {
    background: var(--primary);
    border-color: var(--primary);
  }
  .habit .input {
    display: flex;
    align-items: center;
    gap: 4px;
    width: 110px;
  }
  .habit .input input {
    min-height: 40px;
    padding: 6px 8px;
    text-align: right;
  }
  .unit {
    color: var(--muted);
    font-size: 0.9rem;
  }

  .done-card {
    text-align: center;
  }
  .done-card .big {
    font-size: 3rem;
  }

  .calendar {
    display: grid;
    grid-template-columns: repeat(7, 1fr);
    gap: 6px;
  }
  .day {
    aspect-ratio: 1;
    display: grid;
    place-items: center;
    border-radius: 10px;
    font-size: 0.8rem;
    font-weight: 700;
    color: var(--muted);
    background: var(--bg);
  }
  .day.done {
    background: var(--flame-soft);
    font-size: 1rem;
  }
  .day.freeze {
    background: var(--freeze-soft);
    font-size: 1rem;
  }
  .day.missed {
    background: var(--missed);
  }
  .day.pending {
    border: 2px dashed var(--flame);
    color: var(--text);
  }
  .legend {
    margin: 10px 0 0;
  }

  .person {
    padding: 8px 0;
    border-bottom: 1px solid var(--line);
  }
  .person:last-child {
    border-bottom: none;
  }
  .flame-chip {
    flex: none;
    background: var(--flame-soft);
  }
</style>
