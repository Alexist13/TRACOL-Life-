import { pb } from "./pb.js";

// État de connexion partagé par toute l'appli (réactif grâce à $state).
export const session = $state({ user: pb.authStore.isValid ? pb.authStore.record : null });

pb.authStore.onChange((_token, record) => {
  session.user = pb.authStore.isValid ? record : null;
});

/** Rafraîchit le jeton au démarrage ; déconnecte si le compte n'existe plus. */
export async function rafraichirSession() {
  if (!pb.authStore.isValid) return;
  try {
    await pb.collection("users").authRefresh();
  } catch (e) {
    if (e?.status === 401 || e?.status === 403 || e?.status === 404) pb.authStore.clear();
  }
}

export function prenom() {
  return session.user?.prenom || session.user?.email?.split("@")[0] || "";
}
