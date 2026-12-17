// Musique (batterie) : morceaux, fichiers (audio, partition) gardés sur l'appareil pour jouer
// hors ligne, forme d'onde, décompte et petits calculs du lecteur.
import { pb } from "./pb.js";

export const NOMS_SECTIONS = ["Intro", "Couplet", "Pré-refrain", "Refrain", "Pont", "Solo", "Break", "Fill", "Outro"];
export const VITESSES = [50, 60, 70, 80, 90, 100];
export const EXT_PARTITION = ".gp,.gp3,.gp4,.gp5,.gpx,.gp7,.gp8,.musicxml,.xml,.mxl,.cap";
export const EXT_AUDIO = "audio/*,.mp3,.m4a,.aac,.wav,.flac,.ogg";

/** 83,4 s → « 1:23 » (ou « 1:23.4 » avec dixièmes). */
export function temps(s, dixiemes = false) {
  if (!Number.isFinite(s) || s < 0) s = 0;
  const m = Math.floor(s / 60);
  const r = s - m * 60;
  const sec = dixiemes ? r.toFixed(1).padStart(4, "0") : String(Math.floor(r)).padStart(2, "0");
  return `${m}:${sec}`;
}

/** Durée de travail en clair : « 45 min », « 1 h 05 ». */
export function duree(minutes) {
  if (minutes < 60) return `${minutes} min`;
  return `${Math.floor(minutes / 60)} h ${String(minutes % 60).padStart(2, "0")}`;
}

/** Sections triées et nettoyées. @param {any} s */
export function sections(s) {
  return (Array.isArray(s) ? s : [])
    .filter((x) => x && Number.isFinite(x.debut) && Number.isFinite(x.fin) && x.fin > x.debut)
    .sort((a, b) => a.debut - b.debut);
}

/**
 * Entraîneur de vitesse : après chaque boucle comptée, la vitesse monte d'un palier jusqu'à la cible.
 * @param {{ depart: number, cible: number, pas: number, tous: number }} e  en %, « tous » = nb de boucles par palier
 * @param {number} boucles  boucles terminées depuis le départ
 */
export function vitesseEntraineur(e, boucles) {
  const paliers = Math.floor(boucles / Math.max(1, e.tous));
  return Math.min(e.cible, e.depart + paliers * e.pas);
}

/** Tempo tapé : moyenne des derniers intervalles (ms) → BPM arrondi. @param {number[]} instants */
export function tempoTape(instants) {
  const t = instants.slice(-8);
  if (t.length < 3) return null;
  const ecarts = t.slice(1).map((x, i) => x - t[i]).filter((d) => d > 150 && d < 2000);
  if (ecarts.length < 2) return null;
  return Math.round(60000 / (ecarts.reduce((a, b) => a + b, 0) / ecarts.length));
}

// ------------------------------------------------------------------ Fichiers et hors ligne

const CACHE = "tracol-musique";

/**
 * Contenu d'un fichier du morceau : depuis l'appareil s'il y est déjà, sinon téléchargé puis gardé.
 * La clé ne dépend que du nom du fichier (unique), pas du jeton d'accès.
 * @param {any} morceau @param {"audio"|"partition"} champ
 * @returns {Promise<Blob | null>}
 */
export async function fichier(morceau, champ) {
  const nom = morceau?.[champ];
  if (!nom) return null;
  const cle = `/musique/${morceau.id}/${nom}`;
  const cache = typeof caches !== "undefined" ? await caches.open(CACHE).catch(() => null) : null;
  const deja = await cache?.match(cle);
  if (deja) return deja.blob();
  const token = await pb.files.getToken();
  const rep = await fetch(pb.files.getURL(morceau, nom, { token }));
  if (!rep.ok) throw new Error(`Téléchargement impossible (${rep.status})`);
  const blob = await rep.blob();
  await cache?.put(cle, new Response(blob, { headers: { "Content-Type": blob.type || "application/octet-stream" } })).catch(() => {});
  return blob;
}

/** Les fichiers de ce morceau sont-ils sur l'appareil ? */
export async function surAppareil(morceau) {
  if (typeof caches === "undefined") return false;
  const cache = await caches.open(CACHE);
  for (const champ of ["audio", "partition"]) {
    if (morceau[champ] && !(await cache.match(`/musique/${morceau.id}/${morceau[champ]}`))) return false;
  }
  return true;
}

/** Retire de l'appareil les fichiers d'un morceau (ou d'anciennes versions). */
export async function oublier(id) {
  if (typeof caches === "undefined") return;
  const cache = await caches.open(CACHE);
  for (const req of await cache.keys()) if (new URL(req.url).pathname.startsWith(`/musique/${id}/`)) await cache.delete(req);
  localStorage.removeItem(`tracol-onde-${id}`);
}

// Morceaux gardés en local pour ouvrir la bibliothèque sans réseau (en salle de répétition).
const CLE_LISTE = "tracol-musique-morceaux";
export function morceauxLocaux() {
  try {
    return JSON.parse(localStorage.getItem(CLE_LISTE) || "[]");
  } catch {
    return [];
  }
}
export function garderMorceaux(liste) {
  try {
    localStorage.setItem(CLE_LISTE, JSON.stringify(liste));
  } catch {}
}

// ------------------------------------------------------------------ Forme d'onde

export const POINTS_PAR_SECONDE = 25;

/**
 * Crêtes du signal (0 à 1), POINTS_PAR_SECONDE par seconde. Gardées sur l'appareil.
 * @param {string} cle  identifiant du morceau + fichier
 * @param {Blob} blob
 * @returns {Promise<number[]>}
 */
export async function onde(cle, blob) {
  const k = `tracol-onde-${cle}`;
  try {
    const deja = localStorage.getItem(k);
    if (deja) return deja.split(",").map(Number);
  } catch {}
  // Décodage à basse fréquence : moins de mémoire (iPhone), suffisant pour une forme d'onde.
  const ctx = new OfflineAudioContext(1, 1, 22050);
  const buf = await ctx.decodeAudioData(await blob.arrayBuffer());
  const n = Math.max(1, Math.ceil(buf.duration * POINTS_PAR_SECONDE));
  const pas = buf.length / n;
  const canaux = Array.from({ length: buf.numberOfChannels }, (_, i) => buf.getChannelData(i));
  const cretes = new Array(n).fill(0);
  for (let i = 0; i < n; i++) {
    let max = 0;
    const debut = Math.floor(i * pas), fin = Math.min(buf.length, Math.floor((i + 1) * pas));
    for (const c of canaux) for (let j = debut; j < fin; j += 2) { const v = Math.abs(c[j]); if (v > max) max = v; }
    cretes[i] = max;
  }
  const top = Math.max(...cretes, 0.01);
  const res = cretes.map((v) => Math.round((v / top) * 100) / 100);
  try {
    localStorage.setItem(k, res.join(","));
  } catch {}
  return res;
}

// ------------------------------------------------------------------ Décompte (clics)

/** @type {AudioContext | null} */
let ctxClic = null;

/**
 * Joue `n` clics au tempo donné (le premier accentué) ; résout quand le dernier temps est écoulé.
 * @param {number} bpm @param {number} n @param {number} volume 0 à 1
 */
export function decompte(bpm, n = 4, volume = 0.8) {
  ctxClic ||= new AudioContext();
  const ctx = ctxClic;
  if (ctx.state === "suspended") ctx.resume();
  const t = 60 / bpm;
  const debut = ctx.currentTime + 0.05;
  for (let i = 0; i < n; i++) {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.frequency.value = i === 0 ? 1600 : 1000;
    g.gain.setValueAtTime(volume, debut + i * t);
    g.gain.exponentialRampToValueAtTime(0.001, debut + i * t + 0.06);
    o.connect(g).connect(ctx.destination);
    o.start(debut + i * t);
    o.stop(debut + i * t + 0.08);
  }
  return new Promise((r) => setTimeout(r, (0.05 + n * t) * 1000));
}

/** À appeler dans un geste de l'utilisateur (iPhone : sinon le son reste bloqué). */
export function deverrouillerSon() {
  ctxClic ||= new AudioContext();
  if (ctxClic.state === "suspended") ctxClic.resume();
}
