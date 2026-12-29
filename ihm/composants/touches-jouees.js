// SPDX-License-Identifier: GPL-3.0-only
// Ce qui se montre sur les 27 touches, pour la machine dessinée et le grand clavier : la touche pressée (certaine
// ou non) et la note qui sonne. L'octave déduite du FM-1 n'est retenue qu'ici.
import { canalPiste, nomNote, notesDe } from './jeu-commun.js';
import { GAMMES } from './tonalite.js';
import { VOIES_BATTERIE, PISTE_BATTERIE } from '../karma.js';
import { BASE, accordDe, noteDeTouche, touchesDeNote, touchesTenues, toucheDeVoie, toucheProche } from './touches-fm1.js';

const G_MIDI_OUT = 12;                    // 1 : la séquence et l'arpège sortent avec les touches
const octaves = new WeakMap();            // ctx -> OCT − / OCT + de la machine, déduit de ses notes

// -> {marques: Map touche -> {pleine, doute, sonne} (la source de chacune), dites: Map note du FM-1 -> « , touche … »}
export function lireTouches(ctx) {
  const marques = new Map();
  const dites = new Map();
  const marquer = (k, genre, source) => marques.set(k, { ...marques.get(k), [genre]: source });
  const tenues = [...notesDe(ctx).tenues.values()];
  for (const t of tenues) if (t.source !== 'fm1') marquer(toucheProche(t.note, 0), 'sonne', t.source);
  // Les touches de la machine jouent la piste choisie, sur son canal ; les autres canaux sont la séquence (OUT = SEQ).
  const canal = canalPiste(ctx, ctx.choix.piste);
  const duFm1 = tenues.filter((t) => t.source === 'fm1' && t.canal === canal).map((t) => t.note);
  const p = ctx.karma.etat.pistes[ctx.choix.piste];
  if (!duFm1.length || !p) return { marques, dites };
  const joue = ctx.karma.etat.transport.joue;
  // En lecture avec ce réglage, rien ne distingue une touche de la séquence de la piste : des notes, pas de touches.
  const aveugle = joue && ctx.karma.etat.globaux[G_MIDI_OUT] === 1;
  let octave = octaves.get(ctx) ?? 0;
  const dire = (note, touches, lien, o = octave) => {
    const noms = touches.map((k) => nomNote(BASE + k + 12 * o));
    if (noms.length > 1 || (noms.length && noms[0] !== nomNote(note))) dites.set(note, `, touche ${noms.join(lien)}`);
  };
  if (ctx.choix.piste === PISTE_BATTERIE) {
    for (const n of duFm1) {
      const v = VOIES_BATTERIE.findIndex((x) => x.note === n);
      if (v < 0) continue;
      marquer(toucheDeVoie(v), aveugle ? 'sonne' : 'pleine', 'fm1');
      if (!aveugle) dire(n, [toucheDeVoie(v)], '', 0);
    }
    return { marques, dites };
  }
  const [racine, gamme, calage, transposition, accord, renversements] = [25, 26, 27, 28, 49, 52].map((id) => p.params[id]);
  const reglages = { racine, pas: (GAMMES.find((g) => g.v === gamme) ?? GAMMES[0]).pas, calage, transposition, accord, renversements };
  if (!aveugle && accord) {
    const r = touchesTenues(duFm1, octave, reglages);
    octave = r.octave;
    for (const k of r.touches) marquer(k, 'pleine', 'fm1');
    const hauteur = (n) => (renversements ? n % 12 : n);
    for (const n of duFm1) {
      const racines = r.touches.filter((k) => noteDeTouche(k, octave, reglages) === n);
      dire(n, racines.length ? racines : r.touches.filter((k) => {
        const base = noteDeTouche(k, octave, reglages);
        return base !== null && accordDe(base, reglages).some((x) => hauteur(x) === hauteur(n));
      }), ' et ');
    }
  } else if (!aveugle) {
    for (const n of duFm1) {
      const r = touchesDeNote(n, octave, reglages);
      if (!r.touches.length) continue;
      octave = r.octave;
      for (const k of r.touches) marquer(k, r.touches.length > 1 ? 'doute' : 'pleine', 'fm1');
      dire(n, r.touches, ' ou ');
    }
  }
  for (const n of duFm1) marquer(toucheProche(n, octave), 'sonne', 'fm1');
  if (!joue) octaves.set(ctx, octave);     // en lecture, ce peut être la séquence de la piste
  return { marques, dites };
}
