// SPDX-License-Identifier: GPL-3.0-only
// Le contenu d'une place SONG, dans les deux sens, contre KARMA lui-même (jumeau avec la commande 95) :
//   KARMA_SONGS=<fichier.wasm> node essais/places-format.mjs [nombre de chansons]
import { readFile } from 'node:fs/promises';
import { creer } from '../ihm/jumeau/jumeau.js';
import { crc32, emballerProjet, lireObjets, lireU35, pack7, restaurerObjets, u35, unpack7 } from '../ihm/karma.js';
import { PAGE_BLANCHE } from '../ihm/page-blanche.js';
import { avecOrdre, lireOrdre } from '../ihm/chanson.js';
import { memeTravail } from '../ihm/morceaux.js';
import { deballerPlace, emballerPlace, prolonge, empreinteDe } from '../ihm/places.js';
import { SONGS } from './wasm.mjs';

const N = Number(process.argv[2] ?? 60);
let ok = 0;
const rates = [];
const verifier = (vrai, quoi) => { if (vrai) ok++; else rates.push(quoi); };
const octets = (o) => Uint8Array.from(atob(o.data), (c) => c.charCodeAt(0));
let graine = 20261229;
const hasard = (n) => { graine = (Math.imul(graine, 1103515245) + 12345) >>> 0; return Math.floor((graine / 2 ** 32) * n); };

const j = await creer({ wasm: await readFile(SONGS) });
const sysex = (c, a) => j.sysex(c, a);
const etat = async (k) => { const r = await sysex(95, []); return { len: lireU35(r, 6 + 12 * k), crc: lireU35(r, 11 + 12 * k) >>> 0 }; };
const lirePlace = async (k) => {
  const { len } = await etat(k);
  const d = new Uint8Array(len);
  for (let o = 0; o < len; o += 256) { const n = Math.min(256, len - o); d.set(unpack7((await sysex(35, [40 + k, ...u35(o), n & 127, n >> 7])).slice(9)), o); }
  return d;
};
const ecrirePlace = async (k, d) => {
  let r = await sysex(36, [0, 40 + k, ...u35(d.length), ...u35(crc32(d))]);
  for (let o = 0; !r[2] && o < d.length; o += 256) r = await sysex(36, [1, 40 + k, ...u35(o), ...pack7(d.subarray(o, o + 256))]);
  return r[2] || (await sysex(36, [2, 40 + k]))[2];
};
const objets = async () => { const l = await lireObjets(sysex, { objets: [0, 1, 2, 3, 4, 5] }); return (id) => l.find((o) => o.id === id); };
const vide = (id) => ({ id, len: 0, crc: 0, data: '' });
let reglages = (await lireObjets(sysex, { objets: [1] }))[0];
const poser = async (c) => {
  await restaurerObjets(sysex, { format: 'sloop-backup', version: 1, firmware: 'FELUCCA KARMA 3.2', objects: [c.boucle.objet, avecOrdre(reglages, c.ordre), ...c.parties.map((p, n) => p ?? vide(n + 2))] }, { objets: [0, 1, 2, 3, 4, 5] });
  await j.avancer(4);
  return objets();
};

// Une boucle au hasard : celle d'un FM-1 neuf, dont des pas et le tempo changent ; de presque vide à pleine.
const base = octets(PAGE_BLANCHE.objet);
function boucle(id, densite, depuis = base) {
  const d = Uint8Array.from(depuis);
  for (let t = 0; t < 4; t++) {
    for (let i = 0; i < 64; i++) {
      if (hasard(100) >= densite) continue;
      const o = 76 + t * 934 + 134 + 10 * i;
      if (t === 3) { d[o] = hasard(256); d[o + 1] = hasard(256); } else {
        const n = 1 + hasard(4);
        for (let k = 0; k < 4; k++) d[o + k] = k < n ? 36 + hasard(48) : 0;
        d.set([n, 0, hasard(4), 1 + hasard(127)], o + 4);
      }
    }
  }
  new DataView(d.buffer).setInt16(8, 60 + hasard(120), true);
  return emballerProjet(d, id);
}
const unOrdre = () => ({ recommencer: hasard(2) === 1, blocs: Array.from({ length: 1 + hasard(16) }, () => ({ partie: 1 + hasard(4), mesures: hasard(65) })) });
const chanson = () => {
  const densite = [2, 10, 30, 60][hasard(4)];
  const parente = octets(boucle(2, densite));
  return {
    parties: [0, 1, 2, 3].map((k) => (hasard(3) ? (hasard(2) ? boucle(k + 2, 4, parente) : boucle(k + 2, densite)) : null)),
    boucle: { objet: boucle(0, densite) }, ordre: unOrdre(),
  };
};
const memes = (c, la) => memeTravail(la(0), c.boucle.objet) && c.parties.every((p, x) => (p ? la(x + 2).crc === p.crc : !la(x + 2).len))
  && JSON.stringify(lireOrdre(la(1))) === JSON.stringify(c.ordre);

let grosses = 0;
let taille = 0;
let faites = 0;
let precedente = null;
for (let i = 0; faites < N && i < 6 * N; i++) {
  const c = chanson();
  const k = i % 3;
  let notre = null;
  try { notre = emballerPlace(c); } catch (e) { if (e.code !== 'trop-gros') throw e; }
  if (!notre && grosses >= 5) continue;
  const la = await poser(c);
  verifier(memes(c, la), `chanson ${i} : posée`);
  const rc = (await sysex(95, [2, k]))[2];
  if (!notre || rc) { grosses++; verifier(rc === 5 && (!notre || notre.length > 3600), `chanson ${i} : trop grosse pour l’un et pas pour l’autre (${notre?.length}, rc ${rc})`); continue; }
  faites++;
  taille += notre.length;
  // KARMA -> nous
  const lue = deballerPlace(await lirePlace(k));
  verifier([...lue.parties, lue.boucle.objet].every((o, n) => { const v = [la(2), la(3), la(4), la(5), la(0)][n]; return o ? octets(o).every((b, x) => b === octets(v)[x]) : !v.len; }), `chanson ${i} : lue à l’octet`);
  verifier(empreinteDe(lue) === empreinteDe(c), `chanson ${i} : même empreinte que l’original`);
  if (precedente) verifier(!prolonge(c, precedente) && prolonge(c, lue), `chanson ${i} : reconnue différente de la précédente`);
  // nous -> KARMA, dans une autre place, puis chargée par KARMA
  const k2 = (k + 1) % 3;
  verifier(await ecrirePlace(k2, notre) === 0 && (await etat(k2)).crc === crc32(notre), `chanson ${i} : KARMA prend notre place`);
  const apres = await objets();
  verifier([0, 1, 2, 3, 4, 5].every((id) => apres(id).crc === la(id).crc), `chanson ${i} : la chanson en cours n’a pas bougé`);
  await poser({ parties: [null, null, null, null], boucle: { objet: { ...PAGE_BLANCHE.objet, id: 0 } }, ordre: unOrdre() });
  verifier((await sysex(95, [1, k2]))[2] === 0, `chanson ${i} : KARMA charge notre place`);
  await j.avancer(4);
  verifier(memes(c, await objets()), `chanson ${i} : chargée à l’identique`);
  precedente = c;
}

/* ce que KARMA refuse, nous aussi ; ce qu'il prend (un octet changé peut rester lisible : c'est le CRC qui le voit), nous aussi */
let bonne;
do { try { bonne = emballerPlace(chanson()); } catch { /* trop grosse */ } } while (!bonne);
const desDeuxCotes = async (d) => {
  let non = false;
  try { deballerPlace(d); } catch { non = true; }
  return [non, await ecrirePlace(0, d) === 2];
};
for (const [quoi, abimer] of [['magie', (d) => { d[0] ^= 1; return d; }], ['coupée', (d) => d.slice(0, -5)], ['longueur', (d) => { d[52] ^= 1; return d; }]]) {
  const [ici, la] = await desDeuxCotes(abimer(Uint8Array.from(bonne)));
  verifier(ici && la, `place abîmée (${quoi}) : refusée des deux côtés (ici ${ici ? 'refusée' : 'prise'}, KARMA ${la ? 'refusée' : 'prise'})`);
}
let refusees = 0;
let ecarts = 0;
for (let n = 0; n < 200; n++) {
  const d = Uint8Array.from(bonne);
  d[56 + hasard(d.length - 56)] ^= 1 + hasard(255);
  const [ici, la] = await desDeuxCotes(d);
  if (ici !== la) ecarts++;
  if (la) refusees++;
}
verifier(!ecarts && refusees > 0, `200 octets changés au hasard dans les boucles : même avis des deux côtés (${refusees} refusées, ${ecarts} écarts)`);
j.fermer();
for (const r of rates.slice(0, 20)) console.log(`✗   ${r}`);
console.log(`places-format : ${faites} chansons (${Math.round(taille / faites)} octets en moyenne), ${grosses} trop grosses refusées des deux côtés, ${ok} réussis, ${rates.length} ratés`);
process.exit(rates.length ? 1 : 0);
