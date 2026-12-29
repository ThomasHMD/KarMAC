// SPDX-License-Identifier: GPL-3.0-only
// Quelle touche du FM-1 donne cette note ? La machine envoie la note qui sonne, jamais la touche enfoncée : Calage,
// Accord, Transpose et OCT sont déjà passés dessus (firmware KARMA 3.1.6, seq.c kb_pitch, drums.c lane_of_key).
// On refait le calcul pour les 27 touches et on garde celles qui donnent la note. Fonctions pures, sans DOM ;
// essais/tout.mjs les compare au vrai firmware.

export const NB_TOUCHES = 27;
export const BASE = 53;                                  // touche 0 = fa 3
const DEGRE = [0, -1, 1, -1, 2, 3, -1, 4, -1, 5, -1, 6];  // rang de la blanche depuis do
const borne = (n) => Math.max(0, Math.min(127, n));

// La note de la touche k (0..26), ou null si elle est muette. `pas` : la gamme en demi-tons depuis la tonique.
export function noteDeTouche(k, octave, { racine = 0, pas, calage = 0, accord = 0, transposition = 0 }) {
  let n = BASE + k;
  if (calage === 1 && !accord) {                          // à la gamme : arrondi vers le bas
    n += 12 * octave + transposition;
    for (let i = 0; i < 12 && !pas.includes((n - racine + 120) % 12); i++) n--;
    return borne(n);
  }
  if (calage === 2 || accord) {                           // les blanches parcourent la gamme, les noires se taisent
    const gamme = accord && pas.length === 12 ? [0, 2, 3, 5, 7, 8, 10] : pas;
    const rang = DEGRE[n % 12];
    if (rang < 0) return null;
    const degre = rang + (Math.floor(n / 12) - 5) * 7;
    n = 60 + racine + 12 * Math.floor(degre / gamme.length) + gamme[((degre % gamme.length) + gamme.length) % gamme.length];
  }
  return borne(n + 12 * octave + transposition);
}

// L'octave de la machine (OCT − / OCT +) ne se lit pas : on garde la dernière déduite tant qu'elle colle, sinon la
// plus proche qui colle.
const OCTAVES = [-3, -2, -1, 0, 1, 2, 3];
const parProximite = (octave) => OCTAVES.toSorted((a, b) => Math.abs(a - octave) - Math.abs(b - octave));

// Les touches qui donnent `note` -> {octave, touches: [k, …]}. Plusieurs quand le calage arrondit deux touches sur
// la même note (la machine ne dit pas laquelle) ; aucune si la note ne vient pas des touches.
export function touchesDeNote(note, octave, reglages) {
  for (const o of parProximite(octave)) {
    const touches = [];
    for (let k = 0; k < NB_TOUCHES; k++) if (noteDeTouche(k, o, reglages) === note) touches.push(k);
    if (touches.length) return { octave: o, touches };
  }
  return { octave, touches: [] };
}

// Les notes de l'accord bâti sur n (chord_notes) : degrés de la gamme, ou quinte et octave.
const DEGRES = [[0], [0, 2, 4], [0, 2, 4, 6], [0, 2, 6, 8], [0, 3, 4]];
export function accordDe(n, { racine = 0, pas, accord }) {
  if (accord === 5) return [n, n + 7, n + 12].filter((x) => x < 128);
  const gamme = pas.length === 12 ? [0, 2, 3, 5, 7, 8, 10] : pas;
  return DEGRES[accord].map((d) => {
    let m = n;
    for (let reste = d; reste > 0;) if (gamme.includes((++m - racine + 120) % 12)) reste--;
    return m;
  }).filter((x) => x < 128);
}

// Les touches enfoncées, d'après toutes les notes tenues que la machine a envoyées. En mode accord, une touche envoie
// trois ou quatre notes : on montre la touche, pas les notes. `renversements` (Voice leading) : l'accord peut sortir
// dans un autre ordre et à une octave de là, seules les notes de la gamme comptent alors.
export function touchesTenues(tenues, octave, reglages) {
  if (!tenues.length) return { octave, touches: [] };
  if (reglages.accord) {
    const jouees = new Set(reglages.renversements ? tenues.map((n) => n % 12) : tenues);
    const bas = Math.min(...tenues);
    for (const o of parProximite(octave)) {
      const trouvees = [];
      for (let k = 0; k < NB_TOUCHES; k++) {
        const n = noteDeTouche(k, o, reglages);
        if (n === null) continue;
        const accord = new Set(accordDe(n, reglages).map((x) => (reglages.renversements ? x % 12 : x)));
        if ([...accord].every((x) => jouees.has(x))) trouvees.push([Math.abs(n - bas), k, accord.size]);
      }
      if (!trouvees.length) continue;
      if (!reglages.renversements) return { octave: o, touches: trouvees.map(([, k]) => k) };
      return { octave: o, touches: [trouvees.toSorted((a, b) => b[2] - a[2] || a[0] - b[0])[0][1]] };
    }
    return touchesDeNote(bas, octave, reglages);          // un accord modifié par une touche noire
  }
  const touches = new Set();
  let o = octave;
  for (const n of tenues) {
    const r = touchesDeNote(n, o, reglages);
    if (r.touches.length) o = r.octave;
    r.touches.forEach((k) => touches.add(k));
  }
  return { octave: o, touches: [...touches] };
}

// La batterie : une touche blanche par son, dans l'ordre des 16 voies.
export const toucheDeVoie = (v) => Math.floor(v / 7) * 12 + [0, 2, 4, 6, 7, 9, 11][v % 7];

// Une note venue d'ailleurs (clavier MIDI, écran, séquence), ramenée d'octave en octave sur les 27 touches.
export function toucheProche(note, octave) {
  let k = note - BASE - 12 * octave;
  while (k < 0) k += 12;
  while (k >= NB_TOUCHES) k -= 12;
  return k;
}
