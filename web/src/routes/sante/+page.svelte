<script>
  import { onMount } from "svelte";
  import { errMsg } from "#lib/pb.js";
  import { aujourdhui, decaler } from "#lib/jour.js";
  import { GROUPES, chargerSante, stats } from "#lib/sante.js";
  import Courbe from "#lib/Courbe.svelte";

  const auj = aujourdhui();
  let jours = $state(30);
  /** @type {Record<string, { jour: string, valeur: number }[]> | null} */
  let series = $state(null);
  let erreur = $state("");

  async function charger() {
    erreur = "";
    try {
      series = await chargerSante(decaler(auj, -jours));
    } catch (e) {
      erreur = errMsg(e);
    }
  }
  onMount(charger);

  /** Mesures ayant des données, par groupe, avec valeurs converties dans l'unité affichée. */
  const groupes = $derived(
    !series
      ? []
      : GROUPES.map((g) => ({
          titre: g.titre,
          mesures: g.mesures
            .filter((m) => series?.[m.cle]?.length)
            .map((m) => {
              const serie = series[m.cle].map((p) => ({ jour: p.jour, valeur: m.conv ? m.conv(p.valeur) : p.valeur }));
              return { ...m, serie, s: stats(serie) };
            }),
        })).filter((g) => g.mesures.length),
  );

  const avecUnite = (m, v) => `${m.fmt(v)}${m.unite ? " " + m.unite : ""}`;
  const libJour = (j) => (j === auj ? "aujourd'hui" : j === decaler(auj, -1) ? "hier" : new Date(j + "T12:00").toLocaleDateString("fr-FR", { day: "numeric", month: "short" }));
  /** Texte et couleur de l'évolution : vert si elle va dans le bon sens. */
  function evolution(m) {
    const e = m.s.evolution;
    if (e == null) return null;
    const seuil = Math.max(Math.abs(m.s.moyenne) * 0.004, 1e-9);
    if (Math.abs(e) < seuil) return { texte: "stable", classe: "" };
    const signe = e > 0 ? "+" : "−";
    return { texte: `${signe}${avecUnite(m, Math.abs(e))}`, classe: m.sens === 0 ? "" : Math.sign(e) === m.sens ? "bien" : "moins" };
  }
</script>

<svelte:head><title>Santé · TRACOL Life</title></svelte:head>

<p><a href="/alimentation/poids">‹ Poids</a></p>
<h1>Santé</h1>

<div class="periodes" role="radiogroup" aria-label="Période">
  {#each [30, 90, 365] as n (n)}
    <button type="button" role="radio" aria-checked={jours === n} class:actif={jours === n} onclick={() => ((jours = n), charger())}>{n === 365 ? "1 an" : `${n} j`}</button>
  {/each}
</div>

{#if erreur}<p class="error" role="alert">{erreur}</p>{/if}

{#if series && !groupes.length}
  <p class="muted">Aucune mesure sur cette période. Connecte Withings dans <a href="/plus">Plus → Withings</a>, ou élargis la période.</p>
{/if}

{#each groupes as g (g.titre)}
  <h2 class="groupe">{g.titre}</h2>
  {#each g.mesures as m (m.cle + m.unite)}
    {@const evo = evolution(m)}
    <section class="card">
      <div class="entete">
        <h3>{m.nom}{m.unite === "%" ? " (%)" : ""}</h3>
        <span class="muted">{libJour(m.s.dernier.jour)}</span>
      </div>
      <div class="chiffres">
        <strong class="grand">{avecUnite(m, m.s.dernier.valeur)}</strong>
        {#if evo}<span class="evo {evo.classe}">{evo.texte} sur la période</span>{/if}
      </div>
      <Courbe serie={m.serie} {jours} aujourdhui={auj} barres={!!m.barres} fmt={m.fmt} />
      <p class="muted petit">
        Moyenne {avecUnite(m, m.s.moyenne)} · min {avecUnite(m, m.s.min)} · max {avecUnite(m, m.s.max)} · {m.serie.length} jour{m.serie.length > 1 ? "s" : ""} mesuré{m.serie.length > 1 ? "s" : ""}
      </p>
    </section>
  {/each}
{/each}

{#if groupes.length}
  <p class="muted petit">Ligne : moyenne sur 7 jours. Évolution : 7 derniers jours mesurés comparés aux 7 premiers de la période.</p>
{/if}

<style>
  .periodes { display: flex; gap: 6px; margin-bottom: 8px; }
  .periodes button { flex: 1; min-height: 36px; padding: 4px; background: var(--card); color: var(--text); border: 1px solid var(--line); }
  .periodes button.actif { background: var(--primary); color: var(--on-primary); border-color: var(--primary); }
  .groupe { margin: 20px 0 8px; font-size: 1.1rem; }
  .entete { display: flex; justify-content: space-between; align-items: baseline; gap: 8px; }
  .entete h3 { margin: 0; font-size: 1rem; }
  .chiffres { display: flex; align-items: baseline; gap: 10px; flex-wrap: wrap; margin: 4px 0 8px; }
  .grand { font-size: 1.5rem; }
  .evo { font-size: 0.85rem; color: var(--muted); }
  .evo.bien { color: var(--primary-strong); }
  .evo.moins { color: var(--warn); }
  .petit { font-size: 0.8rem; margin: 6px 0 0; }
</style>
