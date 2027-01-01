// SPDX-License-Identifier: GPL-3.0-only
// Les trois places SONG du FM-1 : y mettre une chanson, reconnaître celle qui s'y trouve. Rien d'affiché.
// KARMA donne et prend le contenu d'une place tel quel (objets 40 à 42), sans toucher à la chanson ouverte.
import { ErreurSauvegarde, crc32, emballerProjet } from './karma.js';
import { PAGE_BLANCHE } from './page-blanche.js';
import { avecOrdre, lireOrdre, nouvelleChanson } from './chanson.js';
import { octetsCompares, pageBlanche } from './morceaux.js';
import { deballerOctets, emballerOctets } from './places-format.js';

const octetsDe = (o) => Uint8Array.from(atob(o.data), (c) => c.charCodeAt(0));
const enBase64 = (d) => btoa(Array.from(d, (b) => String.fromCharCode(b)).join(''));
// L'ordre seul, dans un objet 1 de rechange.
const porteOrdre = (brut = []) => { const d = new Uint8Array(84); d.set(brut, 48); return { id: 1, len: 84, crc: 0, data: enBase64(d) }; };

export function emballerPlace({ boucle, parties, ordre }) {
  const d = emballerOctets({
    parties: parties.map((o) => (o?.len ? octetsDe(o) : null)), boucle: octetsDe(boucle.objet), ordre: octetsDe(avecOrdre(porteOrdre(), ordre)).subarray(48),
  });
  if (!d) throw new ErreurSauvegarde('trop-gros', 'Cette chanson est trop grande pour une place du FM-1.');
  return d;
}
export function deballerPlace(d) {
  let lu;
  try { lu = deballerOctets(d); } catch { throw new ErreurSauvegarde('abime', 'Cette place du FM-1 est illisible.'); }
  const objet = (p, id) => {
    const o = emballerProjet(p, id);
    if (o.crc !== crc32(p)) throw new ErreurSauvegarde('abime', 'Cette place du FM-1 est illisible.');      // somme du projet
    return o;
  };
  // une place ne retient pas les réglages hors projet (générateurs, sens de lecture) : ceux d'un FM-1 neuf
  return { boucle: { objet: objet(lu.boucle, 0), globaux: pageBlanche().globaux }, parties: lu.parties.map((p, k) => p && objet(p, k + 2)), ordre: lireOrdre(porteOrdre(lu.ordre)) };
}

/* ---------------------------------------------------------------- reconnaître une chanson */

// La même musique donne la même empreinte, qu'elle vienne du FM-1, d'une place ou du Mac (memeTravail).
const vues = new WeakMap();
function lue(objet) {
  let v = vues.get(objet);
  if (!v) { const d = octetsCompares(objet); v = { d, crc: crc32(d) }; vues.set(objet, v); }
  return v;
}
export const empreinteBoucle = (objet) => (objet?.len ? lue(objet).crc : 0);
const bouclesDe = (c) => [...c.parties, c.boucle.objet];
export const empreinteDe = (c) => `${bouclesDe(c).map(empreinteBoucle).join('.')}/${c.ordre.recommencer ? 1 : 0}:${c.ordre.blocs.map((b) => `${b.partie}x${b.mesures}`).join('.')}`;
// Tout ce que porte `b` est aussi dans `a` : remplacer b par a ne perd aucune boucle.
export function contient(a, b) {
  const vierge = empreinteBoucle(PAGE_BLANCHE.objet);
  const utiles = (c) => bouclesDe(c).map(empreinteBoucle).filter((e) => e && e !== vierge);
  const la = new Set(utiles(a));
  const cherchees = utiles(b);
  return cherchees.length > 0 && cherchees.every((e) => la.has(e));
}
// `a` a gardé tout ce que porte `b`, chaque boucle à sa lettre : `b`, continuée.
export const suiteDe = (a, b) => contient(a, b) && (b.parties.some((p) => p?.len)
  ? b.parties.every((p, i) => !p?.len || empreinteBoucle(p) === empreinteBoucle(a.parties[i])) : empreinteBoucle(a.boucle.objet) === empreinteBoucle(b.boucle.objet));
// Au moins une boucle identique, à la même lettre.
export function enCommun(a, b) {
  const vierge = empreinteBoucle(PAGE_BLANCHE.objet);
  const la = bouclesDe(a).map(empreinteBoucle);
  return bouclesDe(b).map(empreinteBoucle).some((e, i) => e && e !== vierge && la[i] === e);
}
// Une boucle où il y a quelque chose : ni une place vide, ni la page blanche.
export const pleine = (objet) => Boolean(objet?.len) && empreinteBoucle(objet) !== empreinteBoucle(PAGE_BLANCHE.objet);
export const blanche = (c) => c.parties.every((p) => !p?.len) && !pleine(c.boucle.objet);

// La chanson `c` (null : une nouvelle), où `objet` a pris la lettre de rang `n` (1 à 4). Le reste ne bouge pas, sauf dans une
// chanson où il n'y avait encore rien : elle s'ouvrira sur cette boucle, à son tempo, et son ordre la joue.
export function avecBoucle(c, n, objet) {
  const de = c ?? nouvelleChanson();
  const parties = de.parties.with(n - 1, { ...objet, id: n + 1 });
  const neuve = !de.parties.some((p, i) => i !== n - 1 && pleine(p)) && !pleine(de.boucle.objet);
  return {
    parties, neuve, boucle: neuve ? { ...de.boucle, objet: { ...objet, id: 0 } } : de.boucle,
    ordre: de.ordre.blocs.some((b) => pleine(parties[b.partie - 1])) ? de.ordre : { ...de.ordre, blocs: [{ partie: n, mesures: 4 }] },
  };
}

// Ce qui a été fait dans une boucle : ses octets qui ne sont plus ceux d'un FM-1 neuf. Retoucher une boucle en garde
// l'essentiel ; deux boucles sans rapport n'ont presque rien en commun.
function faits(objet) {
  const v = lue(objet);
  if (!v.faits) { const n = lue(PAGE_BLANCHE.objet).d; v.faits = Array.from(v.d.keys()).filter((i) => v.d[i] !== n[i]); }
  return v.faits;
}
// `a` est `b` retouchée : 85 % de ce qui faisait `b` y est encore. Mesuré sur de vraies boucles, d'une copie à la suivante :
// une retouche en garde 88 % ou plus ; une variante faite pour une autre partie, 74 à 81 % ; un autre morceau, 48 à 57 %.
const RETOUCHE = 0.85;
export function retouchee(a, b) {
  const y = faits(b);
  if (!y.length) return true;
  const [d, e] = [lue(a).d, lue(b).d];
  return y.filter((i) => d[i] === e[i]).length >= RETOUCHE * y.length;
}
// Une boucle de `b` a disparu ou n'a plus rien à voir : l'ancienne version va à la Corbeille du Mac au lieu d'être remplacée.
export const grandChangement = (a, b) => bouclesDe(b).some((p, i) => p?.len && faits(p).length && !(bouclesDe(a)[i]?.len && retouchee(bouclesDe(a)[i], p)));

// De 0 à 1 : ce que deux chansons ont en commun, boucle par boucle.
export function ressemblance(a, b) {
  let communs = 0;
  let tout = 0;
  for (const [i, p] of bouclesDe(b).entries()) {
    const o = bouclesDe(a)[i];
    const [x, y] = [o?.len ? faits(o) : [], p?.len ? faits(p) : []];
    tout += Math.max(x.length, y.length);
    if (x.length && y.length) { const d = lue(p).d; communs += x.filter((n) => lue(o).d[n] === d[n]).length; }
  }
  return tout ? Math.min(1, communs / tout) : 0;
}
// Le même morceau, quelles que soient les lettres : les boucles A à D de celle qui en a le moins (deux au moins) en
// trouvent chacune une à 0,85 ou plus dans l'autre, une à une. Une boucle contre une boucle, comme `ressemblance`.
export function memeMorceau(a, b) {
  const remplies = (c) => (c?.parties ?? []).filter(pleine);
  const seule = (o) => ({ parties: [o], boucle: { objet: null } });
  const [petite, grande] = [remplies(a), remplies(b)].toSorted((x, y) => x.length - y.length);
  if (petite.length < 2) return false;
  const proche = petite.map((p) => grande.map((q) => ressemblance(seule(p), seule(q)) >= RETOUCHE));
  const poser = (i, prises) => i === petite.length || proche[i].some((oui, j) => oui && !prises.has(j) && poser(i + 1, new Set([...prises, j])));
  return poser(0, new Set());
}
// `a` est `b`, continuée : une boucle intacte, ou presque tout pareil. Deux chansons sans rapport se ressemblent déjà un
// peu (mêmes forces, mêmes temps de batterie) : le doute ne suffit pas.
export const prolonge = (a, b) => enCommun(a, b) || ressemblance(a, b) >= 0.8;

/* ---------------------------------------------------------------- les places */

export const lirePlace = async (karma, k) => deballerPlace(await karma.lireOctetsPlace(k));

// Met `chanson` (null : rien) dans la place `k`, sans toucher à la chanson ouverte. attendue : ce que la place porte encore,
// sinon rien n'est écrit (karma.js, #encoreElle). -> true si la place est relue juste.
export async function mettreDansPlace(karma, k, chanson, attendue) {
  const octets = chanson ? emballerPlace(chanson) : new Uint8Array(0);
  await karma.ecrireOctetsPlace(k, octets, attendue);
  const p = (await karma.lirePlaces())?.places[k];
  if (!p) throw new ErreurSauvegarde('lecture', `Le FM-1 ne donne plus ses places : SONG ${k + 1} n’a pas pu être vérifiée.`);
  return p.utilisee === Boolean(chanson) && p.len === octets.length && (!chanson || p.crc === crc32(octets));
}
