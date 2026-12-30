// SPDX-License-Identifier: GPL-3.0-only
// Le jumeau vu de la page : const jumeau = await creer();
//   jumeau.sysex(cmd, args)        -> Promise<Uint8Array>  (octets après `cmd`, comme le pont)
//   jumeau.midi([st, d1, d2]) · jumeau.boutons(masque) · jumeau.touches(masque) · jumeau.encodeur(role, n)
//     masque des boutons : bit b = BOUTONS[b] ; touches : bit k = touche k (0 = fa 3 .. 26 = sol 5) ;
//     encodeurs : role = indice dans ENCODEURS, n = crans (+ à droite).
//   jumeau.charger(sauvegarde, {objets}) -> Promise   objets d'une sauvegarde « sloop-backup » (BK_PUT)
//   jumeau.lecture(joue) · jumeau.suivre({noires, quand, bpm, depart}) : la noire `noires` sonne à `quand` (ms depuis 1970)
//   jumeau.sur(type, fn)           -> désabonnement ; types : 'push' {cmd, octets}, 'ecran' {largeur, hauteur, rgba},
//     'led' {boutons, boutonsFaibles, touches, touchesFaibles}, 'etat' {joue, pas:[4], notes:[4 listes]},
//     'midi' {octets} (MIDI OUT du jumeau). 'ecran', 'led' et 'etat' rejouent le dernier connu à l'abonnement.
//   jumeau.accorder(version)       -> prend le firmware de cette version de KARMA (karma.wasm, karma-3.2.wasm)
//   jumeau.fermer()
// Sous Node (pas de Worker), le même pilote tourne dans le fil courant.
import { restaurerObjets } from '../karma.js';
export { LARGEUR, HAUTEUR, BOUTONS, ENCODEURS } from './coeur.js';

// Le jumeau de la version de la machine : un écran et des moteurs d'une autre version ne suivraient pas.
const fichierDe = (version) => (/(^|\s)3\.2(\.\d+)?$/.test(version ?? '') ? './karma-3.2.wasm' : './karma.wasm');

// Le jumeau de cette version exactement : seul lui rend le son de la machine (rendu.js).
export const copieExacte = (version) => /(^|\s)(3\.1\.6|3\.2(\.\d+)?)$/.test(version ?? '');

async function lireWasm(fichier = './karma.wasm') {
  const url = new URL(fichier, import.meta.url);
  if (url.protocol === 'file:' && globalThis.process?.versions?.node) {
    const { readFile } = await import('node:fs/promises');
    // essais : KARMA_WASM remplace le jumeau de départ (essais/wasm.mjs)
    return readFile((fichier === './karma.wasm' && globalThis.process.env.KARMA_WASM) || url);
  }
  const reponse = await fetch(url);
  if (!reponse.ok) throw new Error(`jumeau : karma.wasm introuvable (${reponse.status})`);
  return reponse.arrayBuffer();
}

// Les octets du firmware de cette version : le labo (hasard.js) en ouvre un second à part.
export const wasmDe = (version) => lireWasm(fichierDe(version));

export async function creer({ wasm } = {}) {
  let fichier = './karma.wasm';
  const octets = wasm ?? await lireWasm();
  const abonnes = new Map();
  const derniers = new Map();
  const emettre = (evenement) => {
    const { type, ...donnees } = evenement;
    if (type === 'ecran' || type === 'led' || type === 'etat') derniers.set(type, donnees);
    for (const fn of abonnes.get(type) ?? []) {
      try { fn(donnees); } catch (erreur) { console.error(erreur); }
    }
  };

  let executer;
  let fermer;
  let changer;                                // un autre firmware dans le même jumeau (flash vierge), abonnés gardés
  if (typeof Worker === 'undefined') {
    const { creerPilote } = await import('./pilote.js');
    const neuf = (o) => creerPilote(o, (e) => queueMicrotask(() => emettre(e)));
    let pilote = await neuf(octets);
    executer = async (nom, args) => pilote.executer(nom, args);
    fermer = () => pilote.executer('arreter');
    changer = async (o) => { pilote.executer('arreter'); pilote = await neuf(o); };
  } else {
    const worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
    const attentes = new Map();
    let numero = 0;
    worker.addEventListener('message', ({ data }) => {
      if (data.evenement) { emettre(data.evenement); return; }
      const attente = attentes.get(data.id);
      attentes.delete(data.id);
      if (data.erreur) attente?.reject(new Error(data.erreur));
      else attente?.resolve(data.resultat);
    });
    worker.addEventListener('error', (e) => {
      for (const a of attentes.values()) a.reject(new Error(e.message || 'jumeau : le Worker est tombé'));
      attentes.clear();
    });
    executer = (nom, args) => {
      const attente = Promise.withResolvers();
      attentes.set(++numero, attente);
      worker.postMessage({ id: numero, nom, args });
      return attente.promise;
    };
    fermer = () => worker.terminate();
    changer = (o) => executer('ouvrir', { wasm: o });
    await executer('ouvrir', { wasm: octets });
  }

  const jumeau = {
    // -> true : le jumeau a changé de version, il est vide.
    async accorder(version) {
      const voulu = fichierDe(version);
      if (wasm || voulu === fichier) return false;
      await changer(await lireWasm(voulu));
      fichier = voulu;
      return true;
    },
    async sysex(cmd, args = []) {
      const reponse = await executer('sysex', { cmd, args: Array.from(args) });
      if (!reponse) throw new Error(`jumeau : pas de réponse à la commande ${cmd}`);
      return reponse;
    },
    sur(type, fn) {
      if (!abonnes.has(type)) abonnes.set(type, new Set());
      abonnes.get(type).add(fn);
      if (derniers.has(type)) fn(derniers.get(type));
      return () => abonnes.get(type).delete(fn);
    },
    midi: (o) => executer('midi', { octets: Array.from(o) }),
    boutons: (masque) => executer('boutons', { masque }),
    touches: (masque) => executer('touches', { masque }),
    encodeur: (role, n) => executer('encodeur', { role, n }),
    lecture: (joue) => executer('lecture', { joue }),
    suivre: (ancre) => executer('suivre', ancre),
    avancer: (trames = 1, audio = true) => executer('avancer', { trames, audio }),
    couperFlash: (apres) => executer('couperFlash', { apres }),
    charger: (sauvegarde, { objets } = {}) => restaurerObjets((c, a) => jumeau.sysex(c, a), sauvegarde, { objets }),
    fermer,
  };
  return jumeau;
}
