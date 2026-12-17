<script>
  // Icônes de la barre de navigation (traits simples, couleur héritée).
  /** @type {{ nom: "aujourdhui"|"alimentation"|"objectifs"|"taches"|"finances"|"musique"|"plus" }} */
  let { nom } = $props();
</script>

<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
  {#if nom === "aujourdhui"}
    <circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
  {:else if nom === "alimentation"}
    <path d="M7 2v8a2 2 0 0 0 4 0V2M9 10v12M17 22V2c-2.5 1-4 3.5-4 7v4h4" />
  {:else if nom === "objectifs"}
    <circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="5" /><circle cx="12" cy="12" r="1" />
  {:else if nom === "taches"}
    <path d="M9 11l3 3 8-8" /><path d="M20 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" />
  {:else if nom === "finances"}
    <rect x="2" y="6" width="20" height="14" rx="3" /><path d="M2 10h20M16 15h2" /><path d="M6 6V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v1" />
  {:else if nom === "musique"}
    <ellipse cx="12" cy="7" rx="8" ry="3" /><path d="M4 7v6c0 1.7 3.6 3 8 3s8-1.3 8-3V7" /><path d="M7 16l-2 6M17 16l2 6M20 3l-6 5" />
  {:else}
    <circle cx="5" cy="12" r="1.5" /><circle cx="12" cy="12" r="1.5" /><circle cx="19" cy="12" r="1.5" />
  {/if}
</svg>
