// SPDX-License-Identifier: GPL-3.0-only
// Un morceau : le travail en cours des quatre pistes (le projet, objet 0) et les réglages qu'un projet ne contient pas
// (générateurs, suite d'accords, sens de lecture : page-blanche.js, mesurés sur le firmware). Lire, contrôler, écrire et
// remettre, sans rien d'affiché ; l'écran est dans composants/morceaux.js.
import { ErreurSauvegarde, controlerProjet, emballerProjet } from './karma.js';
import { PAGE_BLANCHE } from './page-blanche.js';

export const FORMAT = 'fm1-morceau';
export const VERSION = 1;
export const NOM_MAX = 60;

// Le projet : 8 octets, puis ses globaux sur 16 bits, puis les pistes (project.c, project_t).
const GLOBAUX = 8;
const PISTE = { debut: 76, taille: 934, reglages: 106, moteur: 132 };
const P_E0 = 63;                     // le premier des huit réglages du moteur
const CHOISIE = 72;                  // l'octet de la piste choisie (project_t, sel)
const TEMPO = 0;
// Ces globaux sont dans le projet, mais la machine garde les siens (proj_apply) : OUT, SYNC, IN, PART, LOAD, SAVE.
const GARDES = [12, 13, 14, 16, 18, 19];
const GENERATEUR = 83;
const GEN_BATTERIE = 91;
const LECTURE = [99, 100, 101, 102];

const { communs: COMMUNS, pistes: PAR_PISTE } = PAGE_BLANCHE.globaux;
const cles = (o) => Object.keys(o).map(Number);
export const pageBlanche = () => ({ objet: { ...PAGE_BLANCHE.objet }, globaux: structuredClone(PAGE_BLANCHE.globaux) });

/* ---------------------------------------------------------------- le fichier */

// Les seuls réglages connus, chacun dans son étendue ; absent ou illisible : celui d'un FM-1 neuf.
export function trierGlobaux(g) {
  const borner = (modele, source) => Object.fromEntries(cles(modele).map((id) => {
    const v = source?.[id];
    const [min, max] = PAGE_BLANCHE.bornes[id];
    return [id, Number.isInteger(v) ? Math.max(min, Math.min(max, v)) : modele[id]];
  }));
  return { communs: borner(COMMUNS, g?.communs), pistes: PAR_PISTE.map((m, t) => borner(m, g?.pistes?.[t])) };
}

export const texte = (v, max) => (typeof v === 'string' ? v.replace(/\p{Cc}/gu, ' ').trim().slice(0, max) : '');

// Contenu non fiable (fichier importé) -> un morceau propre, rien d'autre que ses champs connus. Lève avant toute écriture.
export function controlerMorceau(c) {
  if (c?.format !== FORMAT) throw new ErreurSauvegarde('format', 'Ce fichier n’est pas un morceau.');
  if (c.version !== VERSION) throw new ErreurSauvegarde('version', 'Ce morceau vient d’une autre version de l’appli.');
  let octets;
  try { octets = controlerProjet(c.objet); } catch (e) {
    throw new ErreurSauvegarde(e.code, e.code === 'version' ? 'Ce morceau vient d’une autre version de KARMA.' : 'Ce fichier est abîmé.');
  }
  const date = new Date(c.date);
  return {
    format: FORMAT, version: VERSION, firmware: texte(c.firmware, 40), nom: texte(c.nom, NOM_MAX) || 'Sans nom',
    date: Number.isNaN(date.getTime()) ? '' : date.toISOString(),
    objet: emballerProjet(octets), globaux: trierGlobaux(c.globaux),
  };
}

const vueDe = (objet) => { const d = controlerProjet(objet); return new DataView(d.buffer, d.byteOffset, d.byteLength); };
export const tempoDe = (objet) => vueDe(objet).getInt16(GLOBAUX + 2 * TEMPO, true);
export function avecTempo(objet, bpm) {
  const vue = vueDe(objet);
  if (vue.getInt16(GLOBAUX + 2 * TEMPO, true) === bpm) return objet;
  vue.setInt16(GLOBAUX + 2 * TEMPO, bpm, true);
  return emballerProjet(new Uint8Array(vue.buffer, vue.byteOffset, vue.byteLength), objet.id);
}
// Le moteur d'une piste, son son d'usine de départ et les réglages du moteur, numérotés comme sur la machine.
export function sonDe(vue, t) {
  const a = PISTE.debut + t * PISTE.taille;
  const params = Object.fromEntries(Array.from({ length: 8 }, (_, k) => [P_E0 + k, vue.getInt16(a + PISTE.reglages + 2 * k, true)]));
  return { moteur: vue.getUint8(a + PISTE.moteur), preset: vue.getUint8(a + PISTE.moteur + 1), params };
}
// Ceux des trois synthés.
export const sonsDe = (objet) => { const vue = vueDe(objet); return [0, 1, 2].map((t) => sonDe(vue, t)); };
// Ce qui, dans un morceau, ne tient pas dans une partie A à D et s'entend : 'générateurs', 'sens de lecture'.
export function horsPartie(globaux) {
  const { communs, pistes } = trierGlobaux(globaux);
  return [
    (pistes.some((p) => p[GENERATEUR]) || communs[GEN_BATTERIE]) && 'générateurs',
    pistes.some((p, t) => LECTURE.some((id) => p[id] !== PAR_PISTE[t][id])) && 'réglages de lecture (sens, hasard, sauts)',
  ].filter(Boolean);
}

// Ce qui compte pour dire que deux boucles sont la même : tout le projet, sauf les réglages que la machine garde, la piste
// choisie (elle suit l'écran, pas la musique) et la somme qui dépend d'eux.
const IGNORES = [CHOISIE, ...GARDES.flatMap((id) => [GLOBAUX + 2 * id, GLOBAUX + 2 * id + 1])];
export function octetsCompares(objet) {
  const d = controlerProjet(objet).slice(0, -4);
  for (const i of IGNORES) d[i] = 0;
  return d;
}
export function memeTravail(a, b) {
  const [x, y] = [octetsCompares(a), octetsCompares(b)];
  return x.every((v, i) => v === y[i]);
}
const memesGlobaux = (a, b) => JSON.stringify(trierGlobaux(a)) === JSON.stringify(trierGlobaux(b));

/* ---------------------------------------------------------------- la machine */

const prendre = (modele, vus) => Object.fromEntries(cles(modele).map((id) => [id, vus[id]]));

export async function lireGlobaux(karma) {
  const pistes = [];
  let communs;
  await karma.tourDesPistes(async (t, lire) => {
    const vus = await lire();
    communs ??= prendre(COMMUNS, vus);
    pistes[t] = prendre(PAR_PISTE[t], vus);
  });
  return { communs, pistes };
}

// Les mêmes, sans rien demander : ce que l'écran a vu la dernière fois que chaque piste était choisie, sinon `faute`.
export function globauxVus(etat, memoire, faute) {
  if (etat.globaux.length) memoire.communs = prendre(COMMUNS, etat.globaux);
  const t = etat.globauxDe;
  if (t !== null && t !== undefined && t === etat.selection) memoire.pistes[t] = prendre(PAR_PISTE[t], etat.globaux);
  return trierGlobaux({ communs: memoire.communs ?? faute?.communs, pistes: PAR_PISTE.map((_, k) => memoire.pistes[k] ?? faute?.pistes?.[k]) });
}

// N'écrit que ce qui diffère de `la`, relit, et réessaie une fois. -> true si la machine a tout pris.
export async function ecrireGlobaux(karma, voulus, la) {
  const ecarts = (modele, de, vers) => cles(modele).filter((id) => de[id] !== vers[id]).map((id) => [id, vers[id]]);
  const communs = ecarts(COMMUNS, la.communs, voulus.communs);
  const pistes = PAR_PISTE.map((m, t) => ecarts(m, la.pistes[t], voulus.pistes[t]));
  const aVoir = [0, 1, 2, 3].filter((t) => pistes[t].length);
  if (!aVoir.length && communs.length) aVoir.push(karma.etat.selection);
  if (!aVoir.length) return true;
  let pris = true;
  let resteCommuns = communs;
  await karma.tourDesPistes(async (t, lire, ecrire) => {
    const aEcrire = [...resteCommuns, ...pistes[t]];
    resteCommuns = [];
    const manque = async () => { const vus = await lire(); return aEcrire.filter(([id, v]) => vus[id] !== v); };
    await ecrire(aEcrire);
    let reste = await manque();
    if (reste.length) { await ecrire(reste); reste = await manque(); }
    if (reste.length) pris = false;
  }, aVoir);
  return pris;
}

// Le travail en cours tel qu'on l'entend. `bpm` : le tempo du Mac quand c'est lui qui bat (Synchro cochée), sinon null.
export async function photographier(karma, { bpm = null } = {}) {
  const depuis = karma.etat.enchainements;
  await karma.vider();
  karma.verifierTaBoucle(depuis);
  const globaux = await lireGlobaux(karma);
  const [objet] = await karma.lireObjets({ objets: [0] });
  await karma.vider();
  karma.verifierTaBoucle(depuis);
  return { objet: bpm === null ? objet : avecTempo(objet, bpm), globaux };
}

/* Remplace le travail en cours par `cible` ({objet, globaux}). Les réglages d'abord : certains réécrivent la séquence
   dès qu'on les change, et le projet, écrit ensuite, la remet. -> true si tout ce que la machine relit est bien là.
   `macBat` : Synchro cochée, le FM-1 recopie le tempo du Mac dans le projet dès qu'il est écrit ; il n'est pas comparé. */
export async function remplacerTravail(karma, cible, la, { macBat = false, ...options } = {}) {
  await arretee(karma);
  // `entame` : à partir d'ici des réglages peuvent avoir changé, un échec (PLAY sur la machine compris) se défait.
  try {
    const pris = await ecrireGlobaux(karma, cible.globaux, la.globaux);
    const [reglages] = await karma.lireObjets({ objets: [1] });
    await karma.restaurer(sauvegarde(karma, [{ ...cible.objet, id: 0 }, reglages]), { objets: [0], ...options });
    await karma.relireGlobaux();
    const [relu] = await karma.lireObjets({ objets: [0] });
    return pris && memeTravail(macBat ? avecTempo(relu, tempoDe(cible.objet)) : relu, cible.objet);
  } catch (erreur) {
    erreur.entame = true;
    throw erreur;
  }
}

/* Écrit `objet` (un projet, ou un objet vide) dans la partie `n` (1 à 4) sans toucher au travail en cours : il est relu,
   puis reposé à l'identique, le temps de décrocher la machine de la partie qu'elle avait rappelée (Karma#detacher). */
export async function ecrirePartie(karma, n, objet, options = {}) {
  await arretee(karma);
  await karma.vider();
  const ids = [0, n + 1];
  const [travail, reglages] = await karma.lireObjets({ objets: [0, 1] });
  await karma.restaurer(sauvegarde(karma, [travail, reglages, { ...objet, id: n + 1 }]), { objets: ids, ...options });
  await karma.relireGlobaux();
  const relus = await karma.lireObjets({ objets: ids });
  return relus[0].crc === travail.crc && relus[1].len === objet.len && relus[1].crc === objet.crc;
}
export const lirePartie = async (karma, n) => (await karma.lireObjets({ objets: [n + 1] }))[0];

export const pareils = (a, b) => memeTravail(a.objet, b.objet) && memesGlobaux(a.globaux, b.globaux);

export async function arretee(karma) {
  if (await karma.enLecture()) throw new ErreurSauvegarde('lecture-en-cours', 'Arrête la séquence, puis recommence.');
}
export const sauvegarde = (karma, objects) => ({ format: 'sloop-backup', version: 1, firmware: karma.etat.machine.version, date: '', objects });
