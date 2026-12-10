// Nombre de repas « à valider » (portions proposées par l'IA), pour la pastille de l'onglet Repas.
import { pb } from "./pb.js";

export const aValider = $state({ n: 0 });

export async function rafraichirAValider() {
  try {
    if (!pb.authStore.isValid) return;
    const r = await pb.collection("meals").getList(1, 1, { filter: "analyse_etat = 'proposee'", fields: "id", skipTotal: false });
    aValider.n = r.totalItems;
  } catch {
    /* la pastille reste telle quelle */
  }
}
