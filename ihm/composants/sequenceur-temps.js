// SPDX-License-Identifier: GPL-3.0-only
// Où en est la batterie, à partir de l'horloge envoyée par le Mac (firmware KARMA 3.1.6, seq.c : trk_grid,
// grid_swing, micro_units, play_idx). Fonctions pures, sans DOM : essais/sequenceur.mjs les compare pas à pas au
// jumeau (le vrai firmware, à qui l'on envoie START et les impulsions 0xF8).
//
// Temps compté en impulsions depuis START (24 par temps) : l'impulsion 0 est le premier temps.

const PAR_TEMPS = 24;
const DIVISEURS = [1, 2, 4, 8, 3, 6];       // DIV 0..5 : 1/4 1/8 1/16 1/32 8T 16T (pas par temps)
const TEMPS_PAR_PAS = [2, 4, 8];            // DIV 6..8 : 1/2, une mesure, deux mesures

// Les réglages de la piste qui placent les pas. `decalages` : le micro-décalage de chaque pas (1/64 de pas).
export function grille({ longueur = 16, division = 2, swing = 0, swingGeneral = 0, enjambee = 1, decalages = [] } = {}) {
  const div = ((division % 9) + 9) % 9;
  const u = div < 6 ? PAR_TEMPS / DIVISEURS[div] : PAR_TEMPS * TEMPS_PAR_PAS[div - 6];
  // le swing ne joue que sur les grilles binaires à l'intérieur d'un temps : ni triolets ni temps entiers
  const s = div < 4 ? (Math.max(0, Math.min(100, swing + swingGeneral)) * u) / 200 : 0;
  return { longueur: Math.max(1, longueur), u, s, enjambee: enjambee || 1, decalages };
}

const debut = (g, k) => k * g.u + (k % 2 ? g.s : 0);
const duree = (g, k) => g.u + (k % 2 ? -g.s : g.s);

// L'instant (impulsions) où le pas absolu k sonne : sa place sur la grille, plus son décalage.
function brut(g, k) {
  const m = g.decalages[((k % g.longueur) + g.longueur) % g.longueur] ?? 0;
  if (!m || k <= 0) return debut(g, k) + (m > 0 ? (duree(g, k) / 64) * m : 0);
  return debut(g, k) + (duree(g, m > 0 ? k : k - 1) / 64) * m;
}
// Les pas partent dans l'ordre : un décalage qui en croise un autre ne le fait pas passer devant.
export const instant = (g, k) => (k <= 0 ? Math.max(0, brut(g, 0)) : Math.max(brut(g, k), brut(g, k - 1)));

// Le pas absolu en cours à l'instant p (-1 avant le premier).
export function pasEnCours(g, p) {
  let k = Math.max(0, Math.floor(p / g.u) + 2);
  while (k >= 0 && instant(g, k) > p) k--;
  return k;
}

// Le pas absolu dont le son tombe le plus près de p (une frappe).
export function pasLePlusProche(g, p) {
  const k = Math.max(0, pasEnCours(g, p));
  return Math.abs(instant(g, k + 1) - p) < Math.abs(p - instant(g, k)) ? k + 1 : k;
}

// Sa case dans la boucle (lecture à l'endroit), et le tour de boucle auquel il appartient.
export const caseDuPas = (g, k) => (k * g.enjambee) % g.longueur;
export const tourDuPas = (g, k) => Math.floor(k / g.longueur);

/* Un bloc de chanson ou de chaîne commence sur une barre, et la machine le dit juste après (USB) : `noires`, depuis START,
   à l'arrivée de son message. -> la noire de cette barre, ou null si l'on en est trop loin pour que ce soit un bloc. */
export function debutDeBloc(noires) {
  const barre = Math.floor((noires + 0.5) / 4) * 4;
  return noires - barre <= 1 ? Math.max(0, barre) : null;
}

// L'heure d'une impulsion, l'impulsion d'une heure, d'après le dernier événement `horloge` du pont.
export const impulsionA = (h, ms) => h.compte + ((ms - h.heure) * h.bpm * PAR_TEMPS) / 60000;
export const heureDe = (h, p) => h.heure + ((p - h.compte) * 60000) / (h.bpm * PAR_TEMPS);
