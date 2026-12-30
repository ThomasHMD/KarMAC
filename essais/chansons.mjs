// SPDX-License-Identifier: GPL-3.0-only
// Des chansons d'essai, fabriquées sans machine : quatre pistes et une batterie, au tempo voulu, toujours les mêmes.
import { readFile } from 'node:fs/promises';
import { creer } from '../ihm/jumeau/jumeau.js';
import { emballerProjet, lireObjets } from '../ihm/karma.js';
import { PAGE_BLANCHE } from '../ihm/page-blanche.js';
import { avecOrdre } from '../ihm/chanson.js';
import { emballerPlace } from '../ihm/places.js';

const octets = (o) => Uint8Array.from(atob(o.data), (c) => c.charCodeAt(0));
const base = octets(PAGE_BLANCHE.objet);
// `id` : 0 ta boucle, 2 à 5 A à D. `graine` : le motif.
export function boucle(id, graine, bpm = 100) {
  const d = Uint8Array.from(base);
  const pas = (t, i) => 76 + t * 934 + 134 + 10 * i;
  const gamme = [0, 2, 3, 5, 7, 8, 11];
  const note = (n, octave) => 12 * octave + gamme[((n % 7) + 7) % 7];
  for (let i = 0; i < 16; i++) {
    if (i % 2 === graine % 2 || i % 4 === 0) { d.set([note(i * graine + graine, 3), 0, 0, 0, 1, 0, 1, 100], pas(0, i)); }
    if (i % 8 === (graine % 3) * 2) d.set([note(graine, 5), note(graine + 2, 5), note(graine + 4, 5), 0, 3, 0, 1, 90], pas(1, i));
    if ((i * graine) % 3 === 1) d.set([note(i + graine, 6), 0, 0, 0, 1, 0, 1, 80 + (graine % 48)], pas(2, i));
    d[pas(3, i)] = i % 8 === 0 ? 1 : i % 8 === 4 ? 4 : (i + graine) % 2 ? 16 : 0;
  }
  new DataView(d.buffer).setInt16(8, bpm, true);
  return emballerProjet(d, id);
}
// chanson('AB', {ordre: 'ABBA', bpm, graine}) : A et B remplies ; `ta` : le motif de ta boucle (celui de A sinon)
export function chanson(remplies, { ordre = remplies || 'A', bpm = 100, graine = 1, ta = null, mesures = 4, recommencer = false } = {}) {
  const motif = (n) => graine * 7 + n;
  return {
    parties: [...'ABCD'].map((l, n) => (remplies.includes(l) ? boucle(n + 2, motif(n), bpm) : null)),
    boucle: { objet: boucle(0, ta ?? motif(0), bpm), globaux: structuredClone(PAGE_BLANCHE.globaux) },
    ordre: { recommencer, blocs: [...ordre].map((l) => ({ partie: 'ABCD'.indexOf(l) + 1, mesures })) },
  };
}
export const enFichier = (nom, c) => ({ [`${nom}.fm1chanson.json`]: { format: 'fm1-chanson', version: 1, firmware: 'FELUCCA KARMA 3.2', nom, date: '2026-01-01T10:00:00.000Z', ...c } });
export const boucleEnFichier = (nom, objet) => ({ [`${nom}.fm1morceau.json`]: { format: 'fm1-morceau', version: 1, firmware: 'FELUCCA KARMA 3.2', nom, date: '2026-01-01T09:00:00.000Z', objet: { ...objet, id: 0 }, globaux: structuredClone(PAGE_BLANCHE.globaux) } });
// La machine telle que trouvée au branchement : la chanson en cours, ses places, le dossier du Mac.
export async function machine(wasm, { enCours, places = [], fichiers = {} }) {
  const j = await creer({ wasm: await readFile(wasm) });
  const [reglages] = await lireObjets((c, a) => j.sysex(c, a), { objets: [1] });
  j.fermer();
  const enBase64 = (d) => btoa(String.fromCharCode(...d));
  return {
    format: 'sloop-backup', version: 1, firmware: 'FELUCCA KARMA 3.2', date: '2026-01-01T10:00:00.000Z',
    objects: [enCours.boucle.objet, avecOrdre(reglages, enCours.ordre), ...enCours.parties.map((p, n) => p ?? { id: n + 2, len: 0, crc: 0, data: '' })],
    places: places.map((c) => (c ? enBase64(emballerPlace(c)) : null)), fichiers,
  };
}
