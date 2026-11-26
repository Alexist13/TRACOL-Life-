export const DOMAINS = {
  sante: { label: "Santé", icon: "❤️" },
  sport: { label: "Sport", icon: "💪" },
  finance: { label: "Finance", icon: "💶" },
  projets: { label: "Projets", icon: "🚀" },
  perso: { label: "Perso", icon: "🌱" },
};

export function num(n, unit) {
  if (n === null || n === undefined || n === "" || isNaN(n)) return "—";
  const s = Number(n).toLocaleString("fr-FR", { maximumFractionDigits: 1 });
  return unit ? `${s} ${unit}` : s;
}

export function plural(n, word) {
  return `${n} ${word}${Math.abs(n) > 1 ? "s" : ""}`;
}

export function shortDate(iso) {
  if (!iso) return "";
  const [y, m, d] = iso.slice(0, 10).split("-");
  return `${d}/${m}/${y}`;
}
