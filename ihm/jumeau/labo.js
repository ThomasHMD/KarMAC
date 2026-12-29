// SPDX-License-Identifier: GPL-3.0-only
// Le labo : un second firmware simulé, à part du jumeau de l'écran, qui joue un son sans que personne l'entende et le
// mesure (5 ms pour une note). Le bouton Random s'en sert pour ne garder que des sons qui se jouent (tirage.js).
import { creerCoeur } from './coeur.js';
import { CMD, v14, lireV14 } from '../karma.js';

export const TAUX = 22050;
const energie = (s, de = 0, a = s.length) => {
  let e = 0;
  for (let i = Math.max(0, de); i < Math.min(s.length, a); i++) e += s[i] * s[i];
  return e / Math.max(1, Math.min(s.length, a) - Math.max(0, de));
};
export const dB = (puissance) => 10 * Math.log10(puissance + 1e-10);

// Pondération K (ITU-R BS.1770) : l'oreille entend moins les graves. Deux filtres du second ordre.
const biquad = (f, q, gain) => {
  const [w, A] = [(2 * Math.PI * f) / TAUX, 10 ** (gain / 40)];
  const [c, a] = [Math.cos(w), Math.sin(w) / (2 * q)];
  if (!gain) return [(1 + c) / 2, -(1 + c), (1 + c) / 2, 1 + a, -2 * c, 1 - a];                       // passe-haut
  const r = 2 * Math.sqrt(A) * a;                                                                     // plateau aigu
  return [A * (A + 1 + (A - 1) * c + r), -2 * A * (A - 1 + (A + 1) * c), A * (A + 1 + (A - 1) * c - r),
    A + 1 - (A - 1) * c + r, 2 * (A - 1 - (A + 1) * c), A + 1 - (A - 1) * c - r];
};
const FILTRES = [biquad(1500, 0.71, 4), biquad(60, 0.5, 0)].map((f) => f.map((v) => v / f[3]));
export function ponderer(s) {
  let entree = s;
  for (const [b0, b1, b2, , a1, a2] of FILTRES) {
    const sortie = new Float32Array(entree.length);
    let [x1, x2, y1, y2] = [0, 0, 0, 0];
    for (let i = 0; i < entree.length; i++) {
      const x = entree[i];
      const y = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
      [x2, x1, y2, y1] = [x1, x, y1, y];
      sortie[i] = y;
    }
    entree = sortie;
  }
  return entree;
}

// À quel point le son se répète à la période de la note demandée : 1 = juste et tenu, 0 = bruit ou autre hauteur.
export function justesse(s, note) {
  const periode = TAUX / (440 * 2 ** ((note - 69) / 12));
  const n = Math.min(2600, s.length);
  if (n < periode * 3) return 0;
  const debut = Math.floor((s.length - n) / 2);
  let mieux = 0;
  for (let fois = 1; fois <= 2; fois++) {
    for (let d = Math.floor(periode * fois * 0.988); d <= Math.ceil(periode * fois * 1.012); d++) {
      let [ab, aa, bb] = [0, 0, 0];
      for (let i = debut; i + d < debut + n; i++) { ab += s[i] * s[i + d]; aa += s[i] * s[i]; bb += s[i + d] * s[i + d]; }
      if (aa && bb) mieux = Math.max(mieux, ab / Math.sqrt(aa * bb));
    }
  }
  return mieux;
}

export async function creerLabo(octets) {
  const coeur = await creerCoeur(octets);
  if (!coeur.son) return null;
  const dire = (cmd, args) => {
    const { reponse } = coeur.sysex(cmd, args);
    if (!reponse) throw new Error(`labo : pas de réponse à ${cmd}`);
    return reponse;
  };
  const usine = new Map();
  let [piste, moteur] = [-1, -1];

  function choisir(t, m, preset = 0) {
    dire(CMD.TRACK, [t]);
    dire(CMD.PRESET, [m, preset]);
    [piste, moteur] = [-1, -1];
  }
  const lire = (id) => lireV14(dire(CMD.GET, [0, id]), 2);
  const poser = (params) => { for (const [id, v] of Object.entries(params)) dire(CMD.TRACK_PARAM, [piste, Number(id), ...v14(v)]); };
  // Arpège, drive, envois, Slicer, accord, filtre de piste, insert : hors du son, à zéro.
  const NEUTRE = Object.fromEntries([17, 33, 34, 35, 36, 45, 49, 50, 53].map((id) => [id, 0]));

  return {
    // {ACID: 14, …} : les numéros des moteurs changent d'une version de KARMA à l'autre.
    moteurs() {
      const mots = String.fromCharCode(...dire(CMD.INFO, [])).split('\0');           // version, 5 octets et le premier nom, …
      const noms = [mots[1].slice(5), ...mots.slice(2)];
      return Object.fromEntries(noms.map((n, i) => [n, i]).filter(([n]) => /^[A-Z]+$/.test(n)));
    },
    // Les sons d'usine d'un moteur, réglage par réglage : la matière du tirage.
    sonsUsine(t, m, nombre, ids) {
      const cle = `${t}|${m}`;
      if (!usine.has(cle)) {
        usine.set(cle, Array.from({ length: nombre }, (_, n) => {
          choisir(t, m, n);
          return Object.fromEntries(ids.map((id) => [id, lire(id)]));
        }));
      }
      return usine.get(cle);
    },
    // Le même son en notes rapprochées : combien se perdent (KARMA ne redéclenche pas STRING et MODAL sur une voix qui sonne).
    perdues({ piste: t, note, duree }) {
      const niveaux = Array.from({ length: 6 }, (_, i) => {
        const n = note + [0, 3, 7][i % 3];
        coeur.midi([0x90 | t, n, 100]);
        const joue = coeur.son(duree);
        coeur.midi([0x80 | t, n, 0]);
        coeur.son(60);
        return dB(energie(joue));
      });
      coeur.midi([0xB0 | t, 120, 0]);
      return niveaux.filter((x) => x < Math.max(...niveaux) - 14).length;
    },
    // Joue `notes` l'une après l'autre avec ces réglages. Volume, envois, arpège, Slicer et insert n'y sont pas.
    ecouter(t, m, params, { notes, duree, transpose = 0 }) {
      if (t !== piste || m !== moteur) {
        choisir(t, m);
        [piste, moteur] = [t, m];
        poser(NEUTRE);
      }
      poser({ 4: 0 });                      // la queue du son d'avant : une voix qui sonne encore ne déclenche pas tout
      coeur.son(20);
      poser(params);
      coeur.son(60);
      return notes.map((note) => {
        coeur.midi([0x90 | t, note, 100]);
        const joue = coeur.son(duree);
        coeur.midi([0x80 | t, note, 0]);
        const queue = coeur.son(700);
        coeur.midi([0xB0 | t, 120, 0]);
        coeur.son(20);
        const pese = ponderer(joue);
        let [plein, passages] = [0, 0];
        for (let i = 1; i < joue.length; i++) {
          if (Math.abs(joue[i]) > 0.93) plein++;
          if ((joue[i] < 0) !== (joue[i - 1] < 0)) passages++;
        }
        return {
          note, niveau: dB(energie(pese)), attaque: dB(energie(pese, 0, Math.round(0.09 * TAUX))),
          queue: dB(energie(ponderer(queue.subarray(-Math.round(0.2 * TAUX))))),
          sature: plein / joue.length, justesse: justesse(joue, note + transpose), brillance: (passages * TAUX) / (2 * joue.length),
        };
      });
    },
  };
}
