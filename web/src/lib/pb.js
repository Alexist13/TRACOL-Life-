import PocketBase from "pocketbase";

export const pb = new PocketBase(window.location.origin);
pb.autoCancellation(false);

export const api = {
  dashboard: () => pb.send("/api/tracol/dashboard", { method: "GET" }),
  checkin: (answers, day) => pb.send("/api/tracol/checkin", { method: "POST", body: { answers, day } }),
  notifyTest: () => pb.send("/api/tracol/notify-test", { method: "POST" }),
};

export function errMsg(e) {
  if (e && e.response && e.response.message) return e.response.message;
  if (e && e.status === 0) return "Serveur injoignable (es-tu connecté au réseau de la maison ou à Tailscale ?)";
  return (e && e.message) || "Erreur inconnue";
}
