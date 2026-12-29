// SPDX-License-Identifier: GPL-3.0-only
// La prise au clavier MIDI : ce que le REC du FM-1 ferait
// des mêmes notes (firmware KARMA 3.1.6, seq.c : midi_route, rec_target, step_add, rec_note, rec_hold,
// rec_release). Fonctions pures, sans DOM ni minuterie : le temps est donné, en impulsions depuis START.
// essais/sequenceur.mjs (partie « prise-firmware ») les compare au vrai firmware.
import { caseDuPas, instant, pasLePlusProche, tourDuPas } from './sequenceur-temps.js';

const BATTERIE = 3;
const QUATRE = () => [0, 0, 0, 0];

// La force d'une note d'après sa vélocité (drums.c, vel_lvl) : 1 ghost, 2 doux, 0 normal, 3 fort.
export const niveauDe = (v) => (v < 56 ? 1 : v < 88 ? 2 : v < 116 ? 0 : 3);

/* ---------------------------------------------------------------- quelle piste joue une note */

// `canaux` : les globaux 33, 34, 35 (synthés) et 24 (batterie), 1..16, 0 = coupé. `route` : IN (14), 0 notes,
// 1 horloge seule, 2 + n : le canal n joue la piste choisie. `autre` : OTHER (36), 0 la piste choisie, 1 rien.
// Le canal (0..15) seul, sans mémoire : pédale et contrôleurs.
export function pisteDuCanal(canal, { route, canaux, autre, choisie }) {
  if (route === 1) return null;
  if (route >= 2 && canal === route - 2) return choisie;
  if (canaux[BATTERIE] === canal + 1) return BATTERIE;
  const synthe = [0, 1, 2].find((t) => canaux[t] === canal + 1);
  if (synthe !== undefined) return synthe;
  return autre ? null : choisie;
}

// La piste d'une note ; `memoire` (Map) garde où chaque note est partie : son relâchement va au même endroit.
export function pisteDeNote(memoire, { canal, note, on }, reglages) {
  const cle = `${canal}:${note}`;
  const { route, canaux, choisie, autre } = reglages;
  if (route === 1) return null;
  const propre = route >= 2 && canal === route - 2 ? null : pisteDuCanal(canal, { route: 0, canaux, autre: 1, choisie });
  if (propre !== null) return propre;
  if (!on) {
    const partie = memoire.get(cle);
    memoire.delete(cle);
    return partie ?? pisteDuCanal(canal, reglages);
  }
  const piste = route >= 2 && canal === route - 2 ? choisie : autre ? null : choisie;
  if (piste !== null) memoire.set(cle, piste);
  return piste;
}

/* ---------------------------------------------------------------- le corps d'un pas */

export const corps = (p) => ({
  notes: [...p.notes], temps: p.temps, accent: p.accent, glisse: p.glisse, velocite: p.velocite,
  niveaux: [...p.niveaux], repetitions: [...p.repetitions],
});
const neuf = () => ({ notes: [], temps: 'silence', accent: false, glisse: false, velocite: 0, niveaux: QUATRE(), repetitions: QUATRE() });
export const liaison = () => ({ ...neuf(), temps: 'liaison' });

// step_add : en ajout. Polyphonique, un pas qui a des notes en reçoit une de plus (quatre au plus, puis la dernière
// est remplacée) ; toute autre voix, ou un pas sans note : pas neuf.
export function ajouterNote(pas, note, velocite, poly) {
  const s = pas.temps === 'note' && pas.notes.length && poly ? corps(pas) : neuf();
  let k = s.notes.indexOf(note);
  if (k < 0) {
    k = Math.min(s.notes.length, 3);
    s.notes[k] = note;
  }
  s.niveaux[k] = niveauDe(velocite);
  s.repetitions[k] = 0;
  s.temps = 'note';
  s.velocite = Math.max(s.velocite, velocite);
  return s;
}

/* ---------------------------------------------------------------- la grille */

// La machine choisit le pas et juge les tenues sur la grille seule (swing compris, décalages des pas non).
const sansDecalages = (g) => ({ ...g, decalages: [] });
export const pasChoisi = (g, p) => pasLePlusProche(sansDecalages(g), p);
export const milieu = (g, k) => (instant(sansDecalages(g), k) + instant(sansDecalages(g), k + 1)) / 2;

/* ---------------------------------------------------------------- la prise */

// `grille(piste)` : la grille de sequenceur-temps.js ; `poly(piste)` : la voix de la piste est Polyphonique.
// Les notes attendent leur pas, les tenues le milieu des pas suivants : `prochaine()` dit à quel instant écrire,
// `suivante(p, lire)` rend l'écriture due à l'instant p. `lire(piste, i)` : le pas tel qu'il est au moment d'écrire.
export function creerPrise({ grille, poly }) {
  let file = [];                                   // notes et frappes en attente de leur pas
  let tenues = [];                                 // {piste, k0, suivant, notes, fin}
  let courantes = [null, null, null, null];        // la tenue que les notes de chaque piste prolongent
  const pedales = [false, false, false, false];
  const attente = [0, 1, 2, 3].map(() => new Set());  // notes relâchées sous la pédale

  function lacher(piste, note, p) {
    const t = courantes[piste];
    const i = t ? t.notes.indexOf(note) : -1;
    if (i < 0) return;
    t.notes.splice(i, 1);
    if (!t.notes.length) t.fin = Math.min(t.fin, p);   // un accord tient jusqu'à sa dernière note
  }

  function appuyer(piste, note, velocite, p) {
    if (attente[piste].delete(note)) lacher(piste, note, p);
    const k = pasChoisi(grille(piste), p);
    file.push({ piste, k, note, velocite });
    let t = courantes[piste];
    if (!t || !t.notes.length || t.k0 !== k) {
      if (t) t.fin = Math.min(t.fin, p);           // une note sur un autre pas arrête la tenue d'avant
      t = { piste, k0: k, suivant: k + 1, notes: [], fin: Infinity };
      tenues.push(t);
      courantes[piste] = t;
    }
    if (!t.notes.includes(note) && t.notes.length < 4) t.notes.push(note);
  }

  function frapper(v, niveau, p) {
    file.push({ piste: BATTERIE, k: pasChoisi(grille(BATTERIE), p), v, niveau });
  }

  // La première écriture à venir : {du, note} ou {du, tenue}.
  function prochaine() {
    tenues = tenues.filter((t) => {
      const g = grille(t.piste);
      return t.suivant - t.k0 < g.longueur && t.fin > milieu(g, t.suivant);
    });
    let e = null;
    for (const n of file) {
      const du = instant(grille(n.piste), n.k);
      if (!e || du < e.du) e = { du, note: n };
    }
    for (const t of tenues) {
      const g = grille(t.piste);
      const du = Math.max(milieu(g, t.suivant), instant(g, t.suivant));
      if (!e || du < e.du) e = { du, tenue: t };
    }
    return e;
  }

  // -> {piste, k, i, tour, corps, v?} ou null. `corps` : le pas à écrire (la voie `v` pour la batterie).
  function suivante(p, lire) {
    for (let e = prochaine(); e && e.du <= p; e = prochaine()) {
      if (e.note) {
        const { piste, k, note, velocite, v, niveau } = e.note;
        file = file.filter((x) => x !== e.note);
        const g = grille(piste);
        const i = caseDuPas(g, k);
        const la = lire(piste, i);
        if (!la) continue;
        const sortie = { piste, k, i, tour: tourDuPas(g, k) };
        if (v === undefined) return { ...sortie, corps: ajouterNote(la, note, velocite, poly(piste)) };
        if (la.voies[v].actif) continue;           // en ajout : un son déjà posé reste tel quel
        return { ...sortie, v, corps: { actif: true, niveau, repetitions: 0 } };
      }
      const t = e.tenue;
      const g = grille(t.piste);
      const k = t.suivant;
      const i = caseDuPas(g, k);
      const la = lire(t.piste, i);
      if (!la || (la.temps === 'note' && la.notes.length)) {   // jamais par-dessus un pas qui a des notes
        tenues = tenues.filter((x) => x !== t);
        continue;
      }
      t.suivant++;
      // la tenue appartient au tour où la note a commencé
      return { piste: t.piste, k, i, tour: tourDuPas(g, t.k0), corps: liaison() };
    }
    return null;
  }

  return {
    appuyer,
    frapper,
    prochaine,
    suivante,
    relacher(piste, note, p) {
      if (pedales[piste]) attente[piste].add(note);
      else lacher(piste, note, p);
    },
    pedale(piste, enfoncee, p) {
      pedales[piste] = enfoncee;
      if (enfoncee) return;
      for (const note of attente[piste]) lacher(piste, note, p);
      attente[piste].clear();
    },
    // Plus aucune liaison après l'instant p (-Infinity : plus aucune). Les notes en attente restent à écrire.
    arreter(p, piste) {
      for (const t of tenues) if (piste === undefined || t.piste === piste) t.fin = Math.min(t.fin, p);
      courantes = courantes.map((t, n) => (piste === undefined || n === piste ? null : t));
    },
    // ⌘Z pendant une tenue.
    couper() {
      tenues = [];
      courantes = [null, null, null, null];
    },
    // Rien ne sera plus écrit (débranché).
    oublier() {
      file = [];
      this.couper();
      attente.forEach((a) => a.clear());
      pedales.fill(false);
    },
    get enCours() { return file.length + tenues.length; },
  };
}
