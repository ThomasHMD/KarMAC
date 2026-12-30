// SPDX-License-Identifier: GPL-3.0-only
// La chanson entière en son, sans que le FM-1 la joue : le même KARMA, compilé pour le Mac, reçoit l'état en cours de la
// machine et joue la chanson bien plus vite que le temps réel. Rien d'affiché, marche aussi sous Node (essais/rendu.mjs).
// Le son est celui de l'USB (USB AUDIO = FULL), tel quel : l'appli met ses fichiers à -1 dB, comme les prises (Prise.swift).
//   const r = await creerRendu(octetsWasm, source, {avant, apres, graine});
//     source : lireSource(karma), l'état en cours du FM-1 : {boucle: {objet, globaux}, parties, ordre, machine}
//     avant, apres : secondes sans la chanson, où la texture du FM-1 (GLO > TEXTURE) s'entend
//   r.mesurer(progres) -> {trames, musique, avant}   un premier passage, qui ne garde rien : la longueur exacte
//   for (const bloc of r.blocs(progres))             le second : le même son, par blocs (Int16Array, stéréo)
// « Piste par piste » : creerRendu(…, {impulsions}) joue ta boucle, en LOOP, et s'arrête après tant de 24es de temps ;
//   r.blocs(progres, {seules: [0]}) la piste 1 seule, {seules: [], fond: true} la texture et le bruit de DUST. Chaque passage
//   rejoue tout et ne garde que ce qu'on demande : mêmes notes, même DUCK, et les fichiers superposés redonnent le mix (au
//   MASTER près : son limiteur et DUST déforment moins une piste seule).
// Deux passages parce que la longueur, à déclarer d'avance, dépend de la fin des effets : la mémoire reste la même pour une
// minute ou une heure. Ils sont identiques : même photo de la machine, même départ du hasard.
import { CMD, ErreurSauvegarde, controlerProjet, crc32, lireObjets, lireV14, restaurerObjets, v14 } from '../karma.js';
import { avecOrdre, duree, photographierChanson, resumer, vides } from '../chanson.js';
import { memeTravail, tempoDe, trierGlobaux } from '../morceaux.js';
import { creerCoeur } from './coeur.js';

export const TAUX = 44100;
export const TRAMES_PAR_BLOC = 65536;     // 256 Ko
const TOUR = 704;                         // trames par tour de la boucle de KARMA (coeur.js)
const METRONOME = 2;
const DUST = 27;
const SYNC = 13;                          // 0 : son horloge à lui
const [SOURCE, NIVEAU, COULEUR, MOUVEMENT, RYTHME, QUAND, DUCK] = [37, 38, 39, 40, 41, 42, 43];      // GLO > TEXTURE
const MESURES = [1, 2, 4, 8, 16];         // RATE : mesures par respiration de la texture
const ELAN = TAUX;                        // une seconde au moins avant le début du fichier : la texture est installée
const SILENCE = 3;                        // sur 32768 : -81 dB
const SILENCE_TENU = 0.75 * TAUX;         // sous ce seuil aussi longtemps : les effets ont fini
const TRAINE_MAX = 10 * TAUX;
const SANS_FIN = 4 * TAUX;                // la texture ne s'arrête jamais : ce qu'on en garde après la chanson
const FONDU = { debut: 0.4 * TAUX, fin: 2.5 * TAUX, bout: 0.05 * TAUX };
const LETTRES = 'ABCD';
const REGLAGES = [1, 6, 7, 8, 9, 10];
const PARTIES = [2, 3, 4, 5];

export const direVides = (liste) => {
  const l = liste.map((p) => LETTRES[p - 1]);
  return l.length > 1 ? `${l.slice(0, -1).join(', ')} et ${l.at(-1)} sont vides.` : `${l[0]} est vide.`;
};

/* ---------------------------------------------------------------- la texture */

// Celle que porte une boucle (project.c, proj_tx_get) : {id du global: valeur}.
export function textureDe(objet) {
  const d = controlerProjet(objet);
  const vue = new DataView(d.buffer, d.byteOffset, d.byteLength);
  const [drapeaux, mot] = [d[74], vue.getInt16(56, true)];
  if (!(drapeaux & 0x80)) return { [SOURCE]: 0, [NIVEAU]: 64, [COULEUR]: 0, [MOUVEMENT]: 40, [RYTHME]: 2, [QUAND]: 0, [DUCK]: 0 };
  return {
    [SOURCE]: drapeaux & 15, [NIVEAU]: mot & 127, [COULEUR]: ((mot >> 7) & 127) - 64, [MOUVEMENT]: vue.getInt16(38, true),
    [RYTHME]: d[75], [QUAND]: (drapeaux >> 4) & 1, [DUCK]: (drapeaux >> 5) & 1,
  };
}
// Ce qui s'entend sans venir d'une piste : la texture, le bruit de DUST. '' : rien.
export function fondDe(objet) {
  const d = controlerProjet(objet);
  return sonne(textureDe(objet)) ? 'Texture' : new DataView(d.buffer, d.byteOffset, d.byteLength).getInt16(8 + 2 * DUST, true) > 0 ? 'Dust' : '';
}
export const sonne = (t) => t[SOURCE] > 0 && t[NIVEAU] > 0;
// Ce qu'on entend avant et après : la texture de ta boucle, celle que le FM-1 joue à l'arrêt ; si elle n'en a pas, celle de
// la première et de la dernière boucle de la chanson.
export function texturesAutour({ boucle, parties, ordre }) {
  const la = textureDe(boucle.objet);
  const autour = ({ partie }) => { const t = textureDe(parties[partie - 1]); return !sonne(la) && sonne(t) ? t : la; };
  return { avant: autour(ordre.blocs[0]), apres: autour(ordre.blocs.at(-1)) };
}

/* ---------------------------------------------------------------- la copie du FM-1 */

// À l'arrêt. `bpm` : le tempo du Mac quand c'est lui qui bat (Synchro cochée), sinon null.
export const lireSource = async (karma, { bpm = null } = {}) => ({
  ...await photographierChanson(karma, { bpm }), machine: await karma.lireObjets({ objets: REGLAGES }),
});

function creerReglages(x) {
  const lire = (id) => lireV14(x.sysex(CMD.GET, [1, id]).reponse, 2);
  return { lire, poser(id, v) { if (lire(id) !== v) x.sysex(CMD.SET, [1, id, ...v14(v)]); } };
}

// Les réglages et les sons, puis ce qu'une chanson ne contient pas (générateurs, sens de lecture), puis les boucles : certains
// réglages réécrivent la séquence dès qu'on les change. Tout est relu : une copie à moitié faite ne donne pas de fichier.
async function copier(x, { boucle, parties, ordre, machine }) {
  const sysex = async (cmd, args = []) => x.sysex(cmd, Array.from(args)).reponse;
  const reglages = creerReglages(x);
  const objects = [
    { ...boucle.objet, id: 0 },
    // une chanson qui recommence ne finirait jamais
    ...machine.map((o) => (o.id === 1 ? avecOrdre(o, { ...ordre, recommencer: false }) : o)),
    ...PARTIES.map((id, i) => (parties[i]?.len ? { ...parties[i], id } : { id, len: 0, crc: crc32(new Uint8Array(0)), data: '' })),
  ];
  const ecrire = (ids) => restaurerObjets(sysex, { format: 'sloop-backup', version: 1, objects }, { objets: ids });
  const globaux = trierGlobaux(boucle.globaux);
  // Ces réglages montrent la piste choisie : KARMA les range et les affiche à son image suivante.
  const parPiste = (faire) => globaux.pistes.forEach((g, t) => {
    x.sysex(CMD.TRACK, [t]);
    x.avancer(3, true);
    faire(Object.entries({ ...(t === 0 && globaux.communs), ...g }).map(([id, v]) => [Number(id), v]));
    x.avancer(3, true);
  });

  x.avancer(200, true);                   // l'animation d'allumage : avant sa fin, KARMA ne range aucun réglage par piste
  await ecrire(REGLAGES);
  reglages.poser(SYNC, 0);                // sur USB, KARMA attendrait l'horloge d'un Mac
  parPiste((liste) => liste.forEach(([id, v]) => reglages.poser(id, v)));
  await ecrire([...PARTIES, 0]);
  x.avancer(30, true);

  const faux = [];
  parPiste((liste) => faux.push(...liste.filter(([id, v]) => reglages.lire(id) !== v).map(([id]) => `global ${id}`)));
  const lus = await lireObjets(sysex, { objets: [0, ...PARTIES, 6, 7, 9] });
  for (const o of objects) {
    const lu = lus.find((y) => y.id === o.id);
    if (lu && !(o.id === 0 ? memeTravail(lu, o) : lu.len === o.len && (!o.len || lu.crc === o.crc >>> 0))) faux.push(`objet ${o.id}`);
  }
  if (faux.length) throw Object.assign(new ErreurSauvegarde('copie', 'Le calcul n’a pas pu être préparé. Recommence.'), { cause: faux });
}

/* ---------------------------------------------------------------- la chanson */

export async function creerRendu(wasm, source, { avant = 0, apres = 0, graine = 0, impulsions = 0 } = {}) {
  const { boucle, parties, ordre } = source;
  const resumes = parties.map(resumer);
  const manquent = impulsions ? [] : vides(ordre, resumes);
  if (manquent.length) throw new ErreurSauvegarde('vide', direVides(manquent));
  const x = await creerCoeur(wasm);
  await copier(x, source);

  const reglages = creerReglages(x);
  const poserTexture = (t, quand) => Object.entries({ ...t, [QUAND]: quand }).forEach(([id, v]) => reglages.poser(Number(id), v));
  const bpm = tempoDe(boucle.objet);
  const la = textureDe(boucle.objet);
  const autour = impulsions ? { avant: la, apres: la } : texturesAutour(source);
  const jouees = (impulsions ? (impulsions * 60) / (24 * bpm) : duree(ordre, resumes, bpm)) * TAUX;
  const nAvant = Math.round(avant * TAUX);
  const toursAvant = Math.ceil(nAvant / TOUR);
  const saut = toursAvant * TOUR - nAvant;                       // la chanson part à l'échantillon près
  // Au PLAY, KARMA remet la respiration de la texture à son sommet : elle y est déjà, l'élan est réglé pour ça.
  poserTexture(autour.avant, avant ? 1 : 0);
  const respiration = sonne(autour.avant) ? ((TAUX * 240) / bpm) * MESURES[autour.avant[RYTHME]] : ELAN;
  const toursElan = Math.round((Math.ceil((nAvant + ELAN) / respiration) * respiration) / TOUR) - toursAvant;
  reglages.poser(METRONOME, 0);
  x.modeChanson(!impulsions);
  const prise = x.prise(graine);
  if (impulsions) x.arreterA(Math.floor(jouees));
  for (let i = 0; i < toursElan; i++) prise.tour();
  const depart = x.photo();

  function* jouer(piste) {
    x.revenir(depart);
    if (piste) x.seules(piste.seules, piste.fond);
    for (let i = 0; i < toursAvant; i++) yield prise.tour();
    // KARMA met ta boucle de côté au PLAY et la reprend à la fin : c'est ici que se décide la texture d'après
    poserTexture(piste && !piste.fond ? { ...la, [SOURCE]: 0 } : apres ? autour.apres : la, apres ? 1 : la[QUAND]);
    x.lecture(true);
    for (;;) yield prise.tour();
  }
  const dansLeFichier = (trame) => (trame === null ? null : trame - toursElan * TOUR - saut);
  const attendu = nAvant + jouees + apres * TAUX;

  let mesure = null;                                             // {trames, fin, fondu}
  return {
    mesurer(progres = () => {}) {
      let place = -saut;                                         // où commence le tour, dans le fichier
      let fort = 0;                                              // après le dernier échantillon qui s'entend
      for (const son of jouer()) {
        const fin = dansLeFichier(prise.fin());
        if (place > nAvant + TOUR && prise.depart() === null) throw new ErreurSauvegarde('depart', 'Le calcul n’a pas démarré. Recommence.');
        if (fin === null && place > attendu * 1.05 + TAUX) throw new ErreurSauvegarde('sans-fin', 'Le calcul ne trouve pas la fin.');
        if (fin !== null) {
          if (apres) mesure = { fin, trames: fin + Math.round(apres * TAUX), fondu: Math.min(FONDU.fin, (apres * TAUX) / 2) };
          else if (sonne(la) && la[QUAND]) mesure = { fin, trames: fin + SANS_FIN, fondu: FONDU.fin };
          else {
            const k = son.findLastIndex((v) => Math.abs(v) > SILENCE);
            if (k >= 0) fort = place + (k >> 1) + 1;
            if (place - Math.max(fort, fin) > SILENCE_TENU) mesure = { fin, trames: Math.max(fort, fin) + FONDU.bout, fondu: FONDU.bout };
            else if (place > fin + TRAINE_MAX) mesure = { fin, trames: fin + TRAINE_MAX, fondu: FONDU.fin };
          }
          if (mesure) break;
        }
        place += TOUR;
        progres(Math.min(1, place / attendu));
      }
      return { trames: mesure.trames, musique: mesure.fin - nAvant, avant: nAvant };
    },

    * blocs(progres = () => {}, piste = null) {
      if (!mesure) this.mesurer();
      const { trames, fin, fondu } = mesure;
      const gain = (n) => (n < nAvant && n < FONDU.debut ? Math.sin((Math.PI / 2) * (n / FONDU.debut)) ** 2 : 1)
        * (n >= trames - fondu ? Math.sin((Math.PI / 2) * ((trames - n) / fondu)) ** 2 : 1);
      let bloc = new Int16Array(2 * Math.min(TRAMES_PAR_BLOC, trames));
      let [n, k] = [-saut, 0];
      for (const son of jouer(piste)) {
        for (let i = 0; i < TOUR && n < trames; i++, n++) {
          if (n < 0) continue;
          const g = gain(n);
          bloc[k++] = Math.round(g * son[2 * i]);
          bloc[k++] = Math.round(g * son[2 * i + 1]);
          if (k < bloc.length) continue;
          progres((n + 1) / trames);
          yield bloc;
          bloc = new Int16Array(2 * Math.min(TRAMES_PAR_BLOC, trames - n - 1));
          k = 0;
        }
        if (n >= trames) break;
      }
      if (dansLeFichier(prise.fin()) !== fin) throw new Error('les deux passages ne finissent pas au même endroit');
    },
  };
}

// Des entiers 16 bits, petit-boutistes sur toutes les machines où l'appli tourne.
export function enBase64(pcm) {
  const octets = new Uint8Array(pcm.buffer, pcm.byteOffset, pcm.byteLength);
  if (octets.toBase64) return octets.toBase64();
  let texte = '';
  for (let i = 0; i < octets.length; i += 0x8000) texte += String.fromCharCode(...octets.subarray(i, i + 0x8000));
  return btoa(texte);
}
