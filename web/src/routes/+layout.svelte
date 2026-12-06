<script>
  import "@fontsource-variable/inter";
  import "@fontsource/space-grotesk/latin-600.css";
  import "@fontsource/space-grotesk/latin-700.css";
  import "../app.css";
  import { goto } from "$app/navigation";
  import { page } from "$app/state";
  import { onMount } from "svelte";
  import { session, rafraichirSession } from "#lib/session.svelte.js";
  import Icone from "#lib/Icone.svelte";
  import { appliquer, locale, suivreSysteme } from "#lib/apparence.js";

  /** @type {{ children: import('svelte').Snippet }} */
  let { children } = $props();

  const onglets = [
    { href: "/aujourdhui", nom: "aujourdhui", label: "Aujourd'hui" },
    { href: "/alimentation", nom: "alimentation", label: "Alimentation", court: "Repas" },
    { href: "/objectifs", nom: "objectifs", label: "Objectifs" },
    { href: "/taches", nom: "taches", label: "Tâches" },
    { href: "/finances", nom: "finances", label: "Finances" },
    { href: "/plus", nom: "plus", label: "Plus" },
  ];

  const publique = $derived(page.url.pathname.startsWith("/connexion"));

  onMount(() => {
    appliquer(locale());
    suivreSysteme();
    rafraichirSession();
  });

  // L'apparence enregistrée dans le profil l'emporte (même apparence sur tous les appareils).
  $effect(() => {
    if (session.user?.apparence) appliquer(session.user.apparence);
  });

  // Garde : sans session, on part sur l'écran de connexion (et inversement).
  $effect(() => {
    if (!session.user && !publique) goto("/connexion", { replaceState: true });
    else if (session.user && publique) goto("/aujourdhui", { replaceState: true });
  });

  /** @param {string} href */
  const actif = (href) => page.url.pathname === href || page.url.pathname.startsWith(href + "/");
</script>

{#if publique}
  {@render children()}
{:else if session.user}
  <div class="shell">
    <nav aria-label="Navigation principale">
      <div class="marque">TRACOL <span>Life</span></div>
      {#each onglets as o (o.href)}
        <a href={o.href} class:actif={actif(o.href)} aria-current={actif(o.href) ? "page" : undefined}>
          <Icone nom={o.nom} />
          <span class="long">{o.label}</span><span class="court">{o.court || o.label}</span>
        </a>
      {/each}
    </nav>
    <main>
      {@render children()}
    </main>
  </div>
{/if}

<style>
  main {
    max-width: 640px;
    margin: 0 auto;
    padding: calc(16px + env(safe-area-inset-top)) 16px calc(var(--nav-h) + 24px + env(safe-area-inset-bottom));
  }

  /* Téléphone : barre d'onglets en bas */
  nav {
    position: fixed;
    inset: auto 0 0 0;
    z-index: 10;
    display: flex;
    justify-content: space-around;
    height: calc(var(--nav-h) + env(safe-area-inset-bottom));
    padding: 0 4px env(safe-area-inset-bottom);
    background: color-mix(in srgb, var(--card) 92%, transparent);
    backdrop-filter: blur(12px);
    -webkit-backdrop-filter: blur(12px);
    border-top: 1px solid var(--line);
  }
  .marque { display: none; }
  nav a {
    flex: 1;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 2px;
    min-width: 0;
    color: var(--muted);
    text-decoration: none;
    font-size: 0.7rem;
    font-weight: 600;
  }
  nav a.actif { color: var(--primary-strong); }
  nav .long { display: none; }
  nav span { max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

  /* iPad paysage et PC : barre latérale */
  @media (min-width: 900px) {
    .shell { display: grid; grid-template-columns: 220px 1fr; min-height: 100vh; }
    nav {
      position: sticky;
      top: 0;
      height: 100vh;
      flex-direction: column;
      justify-content: flex-start;
      gap: 4px;
      padding: 24px 12px;
      border-top: 0;
      border-right: 1px solid var(--line);
    }
    .marque { display: block; font-weight: 800; font-size: 1.2rem; padding: 0 12px 16px; }
    .marque span { color: var(--primary); }
    nav a {
      flex: 0 0 auto;
      flex-direction: row;
      justify-content: flex-start;
      gap: 12px;
      padding: 10px 12px;
      border-radius: 12px;
      font-size: 1rem;
    }
    nav a.actif { background: var(--primary-soft); }
    nav .long { display: inline; }
    nav .court { display: none; }
    main { max-width: 760px; padding: 32px 24px; }
  }
</style>
