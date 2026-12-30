// SPDX-License-Identifier: GPL-3.0-only
// Une chanson : ta boucle (objet 0), les boucles A à D (objets 2 à 5) et l'ordre qui les enchaîne (objet 1, octets 48 à 83,
// arr_config_t). Lire, résumer, contrôler, écrire et remettre, sans rien d'affiché.
import { ErreurSauvegarde, TAILLE_PROJET, controlerProjet, crc32, emballerProjet } from './karma.js';
import {
  NOM_MAX, arretee, controlerMorceau, ecrireGlobaux, lireGlobaux, memeTravail, pageBlanche, pareils, photographier, sauvegarde, tempoDe,
  avecTempo, texte,
} from './morceaux.js';

export const FORMAT = 'fm1-chanson';
export const VERSION = 1;
export const BLOCS_MAX = 16;
export const MESURES_MAX = 64;

const ORDRE = 48;                     // nombre, recommencer, 2 réservés, 16 × {partie 0..3, mesures 0..64}
const PARTIES = [2, 3, 4, 5];         // les objets des boucles A à D
const octetsDe = (o) => Uint8Array.from(atob(o.data ?? ''), (c) => c.charCodeAt(0));
const enObjet = (id, d) => ({ id, len: d.length, crc: crc32(d), data: btoa(Array.from(d, (b) => String.fromCharCode(b)).join('')) });
const vide = (id) => ({ id, len: 0, crc: crc32(new Uint8Array(0)), data: '' });
const borner = (v, min, max) => Math.max(min, Math.min(max, v));

/* ---------------------------------------------------------------- l'ordre */

export function lireOrdre(objet1) {
  const d = octetsDe(objet1);
  if (d.length < ORDRE + 4 + 2 * BLOCS_MAX) throw new ErreurSauvegarde('abime', 'Les réglages de la machine sont illisibles.');
  return {
    recommencer: d[ORDRE + 1] === 1,
    blocs: Array.from({ length: borner(d[ORDRE], 1, BLOCS_MAX) }, (_, i) => ({
      partie: (d[ORDRE + 4 + 2 * i] & 3) + 1, mesures: Math.min(d[ORDRE + 5 + 2 * i], MESURES_MAX),
    })),
  };
}

const entier = (v, min, max) => Number.isInteger(v) && v >= min && v <= max;
function controlerOrdre(ordre) {
  const blocs = ordre?.blocs;
  if (!Array.isArray(blocs) || !entier(blocs.length, 1, BLOCS_MAX) || typeof ordre.recommencer !== 'boolean'
    || !blocs.every((b) => entier(b?.partie, 1, 4) && entier(b.mesures, 0, MESURES_MAX))) {
    throw new ErreurSauvegarde('abime', 'L’ordre de la chanson est abîmé.');
  }
  return { recommencer: ordre.recommencer, blocs: blocs.map(({ partie, mesures }) => ({ partie, mesures })) };
}
const memeOrdre = (a, b) => JSON.stringify(controlerOrdre(a)) === JSON.stringify(controlerOrdre(b));

// Les entrées au-delà du nombre de blocs ne jouent pas : elles restent comme elles étaient.
export function avecOrdre(objet1, ordre) {
  const { recommencer, blocs } = controlerOrdre(ordre);
  const d = octetsDe(objet1);
  d.set([blocs.length, recommencer ? 1 : 0, 0, 0, ...blocs.flatMap((b) => [b.partie - 1, b.mesures])], ORDRE);
  return enObjet(1, d);
}

/* ---------------------------------------------------------------- ce que contient une boucle */

// project_t : 8 octets, 32 globaux, 4 octets, puis 4 pistes de 934 octets (proj_trk_t).
const PISTE = { debut: 76, taille: 934, kit: 106, moteur: 132, pas: 134, pasTaille: 10 };
const P_SLEN = 29;
const P_SDIV = 30;
const P_MUTE = 40;
const NB_PAS = 64;
const PAS_EN_24 = [24, 12, 6, 3, 8, 4, 48, 96, 192];   // N_SDIV : un pas, en 24es de temps (core.h div_units)

export function resumer(objet) {
  if (!objet?.len) return null;
  const d = controlerProjet(objet);
  const vue = new DataView(d.buffer, d.byteOffset, d.byteLength);
  let tours = 1;
  const pistes = [0, 1, 2, 3].map((t) => {
    const a = PISTE.debut + t * PISTE.taille;
    const param = (id) => vue.getInt16(a + 2 * id, true);
    const longueur = borner(param(P_SLEN), 1, NB_PAS);
    const impulsions = longueur * PAS_EN_24[(param(P_SDIV) >>> 0) % 9];        // un tour de la piste, en 24es de temps
    // comme section_bars (arranger_scene.c) : la plus longue des quatre pistes, en mesures entières
    tours = Math.max(tours, Math.ceil(impulsions / 96));
    const pas = Array.from({ length: longueur }, (_, i) => {
      const p = a + PISTE.pas + i * PISTE.pasTaille;
      if (t === 3) {
        const on = d[p] | (d[p + 1] << 8);
        return on ? Array.from({ length: 16 }, (__, v) => v).filter((v) => on & (1 << v)) : null;
      }
      const [n, temps] = [Math.min(d[p + 4], 4), d[p + 5]];
      if (temps === 1) return { notes: Array.from(d.subarray(p, p + n)), liaison: true };
      return temps === 0 && n ? { notes: Array.from(d.subarray(p, p + n)), liaison: false } : null;
    });
    return {
      moteur: d[a + PISTE.moteur], preset: d[a + PISTE.moteur + 1], muet: param(P_MUTE) !== 0, longueur, pas, impulsions,
      ...(t === 3 && { kit: vue.getInt16(a + PISTE.kit, true) }),
    };
  });
  return { bpm: tempoDe(objet), tours: Math.min(tours, MESURES_MAX), pistes };
}

export function duree(ordre, resumes, bpm) {
  const mesures = ordre.blocs.reduce((s, b) => s + (b.mesures || (resumes[b.partie - 1]?.tours ?? 1)), 0);
  return (mesures * 240) / bpm;
}

export const vides = (ordre, resumes) => [...new Set(ordre.blocs.map((b) => b.partie).filter((p) => !resumes[p - 1]))];

/* ---------------------------------------------------------------- la machine */

const boucles = (objets) => PARTIES.map((id) => { const o = objets.find((x) => x.id === id); return o?.len ? o : null; });
const pareilObjet = (a, b) => (a?.len ?? 0) === (b?.len ?? 0) && (!a?.len || a.crc === b.crc);

export async function lireChanson(karma) {
  await karma.vider();
  const objets = await karma.lireObjets({ objets: [1, ...PARTIES] });
  return { parties: boucles(objets), ordre: lireOrdre(objets.find((o) => o.id === 1)) };
}

// Ta boucle, A à D et l'ordre, pour l'écran. `connus` (Map) : seul ce qui a changé depuis la dernière fois est relu.
export async function relireTout(karma, connus) {
  await karma.vider();
  const objets = await karma.lireObjets({ objets: [0, 1, ...PARTIES], connus });
  return { boucles: [objets.find((o) => o.id === 0), ...boucles(objets)], ordre: lireOrdre(objets.find((o) => o.id === 1)) };
}

// L'ordre seul : l'objet 1 relu juste avant, dont rien d'autre ne change. KARMA garde le branchement (karma.restaurer).
// `attendu` : l'ordre que l'écran montrait. Si le FM-1 en porte un autre, changé dessus entre-temps, rien n'est écrit :
// erreur « ordre-change », avec cet ordre.
export async function ecrireOrdre(karma, ordre, { attendu = null, ...options } = {}) {
  const voulu = controlerOrdre(ordre);
  await arretee(karma);
  await karma.vider();
  const [travail, reglages] = await karma.lireObjets({ objets: [0, 1] });
  const ici = lireOrdre(reglages);
  if (memeOrdre(ici, voulu)) return true;
  if (attendu && !memeOrdre(ici, attendu)) throw Object.assign(new ErreurSauvegarde('ordre-change', 'L’ordre a changé sur le FM-1.'), { ordre: ici });
  try {
    // l'objet 0 n'est pas écrit : une sauvegarde sans lui est refusée
    await karma.restaurer(sauvegarde(karma, [travail, avecOrdre(reglages, voulu)]), { objets: [1], ...options });
    const [relu] = await karma.lireObjets({ objets: [1] });
    return memeOrdre(lireOrdre(relu), voulu);
  } catch (erreur) {
    erreur.entame = true;
    throw erreur;
  }
}

export async function photographierChanson(karma, { bpm = null } = {}) {
  const boucle = await photographier(karma, { bpm });
  return { boucle, ...await lireChanson(karma) };
}

/* Remplace ta boucle, A à D et l'ordre par `cible`. N'écrit que ce qui diffère de ce que le FM-1 contient, relu ici :
   `la`, la photo d'avant, peut être périmée (remise après une coupure). Un seul passage. Les réglages d'abord : certains réécrivent la séquence dès qu'on les change. Ta boucle
   est reposée dès qu'une boucle de A à D change : c'est là que la machine est décrochée de celle qu'elle avait rappelée
   (Karma#detacher). -> true si tout est relu identique. `macBat` : voir remplacerTravail (morceaux.js). */
export async function remplacerChanson(karma, cible, _la, { macBat = false, ...options } = {}) {
  const ordre = controlerOrdre(cible.ordre);
  await arretee(karma);
  await karma.vider();
  try {
    const voulus = cible.boucle.globaux;
    const ici = await lireGlobaux(karma);
    const reglagesChangent = JSON.stringify(voulus) !== JSON.stringify(ici);
    const pris = await ecrireGlobaux(karma, voulus, ici);
    const travailVoulu = { ...cible.boucle.objet, id: 0 };
    const parties = PARTIES.map((id, i) => (cible.parties[i]?.len ? { ...cible.parties[i], id } : vide(id)));
    const [travail, reglages, ...rangees] = await karma.lireObjets({ objets: [0, 1, ...PARTIES] });
    const aEcrire = PARTIES.filter((_, i) => !pareilObjet(cible.parties[i], rangees[i]));
    const changeTravail = aEcrire.length > 0 || reglagesChangent
      || !memeTravail(macBat ? avecTempo(travail, tempoDe(travailVoulu)) : travail, travailVoulu);
    const changeOrdre = !memeOrdre(lireOrdre(reglages), ordre);
    const ids = [...(changeTravail ? [0] : []), ...(changeOrdre ? [1] : []), ...aEcrire];
    if (ids.length) {
      const objets = [travailVoulu, changeOrdre ? avecOrdre(reglages, ordre) : reglages, ...parties.filter((o) => aEcrire.includes(o.id))];
      await karma.restaurer(sauvegarde(karma, objets), { objets: ids, ...options });
      await karma.relireGlobaux();
    }
    const relus = await karma.lireObjets({ objets: [0, 1, ...PARTIES] });
    const relu = (id) => relus.find((o) => o.id === id);
    return pris && memeTravail(macBat ? avecTempo(relu(0), tempoDe(travailVoulu)) : relu(0), travailVoulu)
      && memeOrdre(lireOrdre(relu(1)), ordre) && PARTIES.every((id, i) => pareilObjet(relu(id), parties[i]));
  } catch (erreur) {
    erreur.entame = true;       // à partir d'ici des réglages peuvent avoir changé : un échec se défait
    throw erreur;
  }
}

/* ---------------------------------------------------------------- le fichier */

export const nouvelleChanson = () => ({
  boucle: pageBlanche(), parties: [null, null, null, null], ordre: { recommencer: false, blocs: [{ partie: 1, mesures: 4 }] },
});

// Contenu non fiable (fichier importé) -> une chanson propre, rien d'autre que ses champs connus. Lève avant toute écriture.
export function controlerChanson(c) {
  if (c?.format !== FORMAT) throw new ErreurSauvegarde('format', 'Ce fichier n’est pas une chanson.');
  if (c.version !== VERSION) throw new ErreurSauvegarde('version', 'Cette chanson vient d’une autre version de l’appli.');
  const autreKarma = (e) => new ErreurSauvegarde(e.code, e.code === 'version' ? 'Cette chanson vient d’une autre version de KARMA.' : 'Ce fichier est abîmé.');
  let boucle;
  let parties;
  let ordre;
  try {
    boucle = controlerMorceau({ format: 'fm1-morceau', version: 1, objet: c.boucle?.objet, globaux: c.boucle?.globaux });
    if (!Array.isArray(c.parties) || c.parties.length !== 4) throw new ErreurSauvegarde('abime', '');
    parties = c.parties.map((o, i) => {
      if (o === null || o?.len === 0) return null;
      if (!(o?.len <= TAILLE_PROJET)) throw new ErreurSauvegarde('abime', '');
      return emballerProjet(controlerProjet(o), PARTIES[i]);
    });
    ordre = controlerOrdre(c.ordre);
  } catch (e) { throw autreKarma(e); }
  const date = new Date(c.date);
  return {
    format: FORMAT, version: VERSION, firmware: texte(c.firmware, 40), nom: texte(c.nom, NOM_MAX) || 'Sans nom',
    date: Number.isNaN(date.getTime()) ? '' : date.toISOString(),
    boucle: { objet: boucle.objet, globaux: boucle.globaux }, parties, ordre,
  };
}

export const pareilles = (a, b) => pareils(a.boucle, b.boucle) && memeOrdre(a.ordre, b.ordre)
  && a.parties.every((x, i) => (x?.len && b.parties[i]?.len ? memeTravail(x, b.parties[i]) : !x?.len === !b.parties[i]?.len));
