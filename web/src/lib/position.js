// Position du téléphone pour la météo « là où tu es » (seulement si activée dans Plus).
import { pb } from "#lib/pb.js";

/** Lit la position (5 s au plus) et l'envoie au NAS. → true si elle a changé (bilan à refaire). */
export async function envoyerPosition() {
  if (!pb.authStore.record?.meteo_ici || !("geolocation" in navigator)) return false;
  const pos = await new Promise((ok) =>
    navigator.geolocation.getCurrentPosition(ok, () => ok(null), { enableHighAccuracy: false, timeout: 5000, maximumAge: 30 * 60 * 1000 }),
  );
  if (!pos) return false;
  try {
    const r = await pb.send("/api/tracol/position", { method: "POST", body: { lat: pos.coords.latitude, lon: pos.coords.longitude } });
    return !!r.change;
  } catch {
    return false;
  }
}

/** Demande l'autorisation au téléphone (à l'activation du réglage). → true si accordée. */
export function demanderPosition() {
  if (!("geolocation" in navigator)) return Promise.resolve(false);
  return new Promise((ok) => navigator.geolocation.getCurrentPosition(() => ok(true), () => ok(false), { timeout: 15000 }));
}
