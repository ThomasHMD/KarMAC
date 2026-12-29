// SPDX-License-Identifier: GPL-3.0-only
// Le temps du jumeau : une trame de 16 ms quand on le manipule, une par 250 ms au repos.
// Sans son : l'audio n'est calculé que dans la fenêtre active (le séquenceur avance avec lui).
import { creerCoeur, LARGEUR, HAUTEUR } from './coeur.js';

//
// En lecture, il suit une ancre (« la noire N sonne à telle heure, à tel tempo ») au lieu de compter le temps passé :
// un tour de minuteur en retard est rattrapé, une avance attendue. Compter faisait perdre 136 ms par minute (une
// trame dure 15,96 ms de musique, pas 16) et tout ce qui dépassait 128 ms d'un coup.
const TRAME = 16;
const REPOS = 250;
const APRES_GESTE = 1500;
const TOUR_LECTURE = 8;       // ms entre deux tours quand il suit une ancre
// Le dessin se joue par trames entières (arrondies au-dessus : en moyenne une demi-trame d'avance) : on vise une
// demi-trame en retard pour tomber juste. Aucune avance pour le trajet du Worker à l'écran : quelques millisecondes,
// déjà couvertes par le tour de minuteur. Les 40 ms d'avance d'avant se voyaient : 47 ms mesurées sur le FM-1.
const AVANCE = -TRAME / 2;    // ms
const RATTRAPAGE = 40;        // trames au plus par tour, pour que le Worker réponde encore

export async function creerPilote(octetsWasm, emettre) {
  const coeur = await creerCoeur(octetsWasm);
  let touches = 0;
  let boutons = 0;
  let dernierGeste = performance.now();
  let precedent = performance.now();
  let reste = 0;
  let ancre = null;           // {noires, quand (ms depuis 1970), bpm}
  let parti = false;
  let place = 0;              // noires jouées depuis le départ
  let minuterie;
  let arrete = false;
  let ecranVu = -1;
  let ledVues = '';
  let etatVu = '';

  const signaler = (pushs) => {
    for (const p of pushs) emettre({ type: 'push', cmd: p.cmd, octets: p.octets });
    for (const octets of coeur.midiSortie()) emettre({ type: 'midi', octets });
  };
  const tempo = () => {
    const { reponse, pushs } = coeur.sysex(2, [1, 0]);
    signaler(pushs);
    return reponse ? reponse[2] + reponse[3] * 128 - 8192 : 120;
  };
  const courir = (n, audio) => {
    const avant = coeur.joue() || coeur.enAttente();
    const pushs = coeur.avancer(n, audio);
    if (ancre && parti && audio && avant) place += (n * coeur.DUREE * tempo()) / 60000;
    signaler(pushs);
  };
  const suivre = () => {
    const voulu = ancre.noires + ((Date.now() + AVANCE - ancre.quand) * ancre.bpm) / 60000;
    if (!parti) {
      if (voulu < 0) return;
      coeur.lecture(true);
      parti = true;
      place = 0;
    } else if (!coeur.joue() && !coeur.enAttente()) { ancre = null; return; }     // fin de morceau
    const n = Math.ceil(((voulu - place) * 60000) / (coeur.DUREE * tempo()));
    if (n > 0) courir(Math.min(n, RATTRAPAGE), true);
  };
  const publier = () => {
    const gen = coeur.generationEcran();
    if (gen !== ecranVu) {
      ecranVu = gen;
      emettre({ type: 'ecran', largeur: LARGEUR, hauteur: HAUTEUR, rgba: coeur.ecran() });
    }
    const led = coeur.leds();
    const cle = Object.values(led).join();
    if (cle !== ledVues) { ledVues = cle; emettre({ type: 'led', ...led }); }
    const joue = coeur.joue();
    const etat = { joue, pas: coeur.pas(), notes: coeur.notes() };
    const cleEtat = JSON.stringify(etat);
    if (cleEtat !== etatVu) { etatVu = cleEtat; emettre({ type: 'etat', ...etat }); }
  };

  const actif = (maintenant) => ancre || coeur.joue() || coeur.enAttente() || touches !== 0 || boutons !== 0
    || maintenant - dernierGeste < APRES_GESTE;

  const tourner = () => {
    if (arrete) return;
    const maintenant = performance.now();
    const ecoule = maintenant - precedent;
    precedent = maintenant;
    if (ancre) {
      reste = 0;
      suivre();
    } else if (actif(maintenant)) {
      reste = Math.min(reste + ecoule, RATTRAPAGE * coeur.DUREE);
      const n = Math.floor(reste / coeur.DUREE);
      reste -= n * coeur.DUREE;
      if (n) signaler(coeur.avancer(n, true));
    } else {
      reste = 0;
      coeur.attendre(Math.max(0, Math.round(ecoule) - TRAME));
      signaler(coeur.avancer(1, false));
    }
    publier();
    minuterie = setTimeout(tourner, ancre ? TOUR_LECTURE : actif(maintenant) ? TRAME : REPOS);
  };

  // Un geste : on repasse tout de suite à la cadence rapide.
  const reveiller = () => {
    if (!actif(performance.now())) { precedent = performance.now(); reste = 0; }     // le repos n'est pas de la musique à rattraper
    dernierGeste = performance.now();
    clearTimeout(minuterie);
    minuterie = setTimeout(tourner, 0);
  };

  coeur.avancer(200, true);   // le logo d'allumage est passé d'un coup
  tourner();

  const commandes = {
    sysex({ cmd, args }) {
      const { reponse, pushs } = coeur.sysex(cmd, args);
      signaler(pushs);
      // PING, lectures et STAT ne réveillent pas le jumeau ; les écritures, si.
      if (![1, 2, 4, 5, 6, 10, 22, 25, 29, 34, 35, 37, 39, 41, 90].includes(cmd)) reveiller();
      return reponse;
    },
    midi({ octets }) { coeur.midi(octets); reveiller(); },
    touches({ masque }) { touches = masque; coeur.touches(masque); reveiller(); },
    boutons({ masque }) {
      boutons = masque;
      coeur.boutons(masque);
      courir(1, true);                    // un appui bref ne doit pas se perdre entre deux trames
      reveiller();
    },
    encodeur({ role, n }) { coeur.encodeur(role, n); courir(1, true); reveiller(); },
    lecture({ joue }) { ancre = null; coeur.lecture(joue); reveiller(); },
    // depart : repart du début ; sinon, corrige l'ancre de la lecture en cours.
    suivre({ noires, quand, bpm, depart = false }) {
      if (depart) {
        ancre = null;
        coeur.lecture(false);
        signaler(coeur.avancer(2, true));
        parti = false;
      } else if (!ancre) return;
      ancre = { noires, quand, bpm };
      if (depart) reveiller();
    },
    avancer({ trames, audio }) { courir(trames, audio); publier(); },
    couperFlash({ apres }) { coeur.couperFlashApres(apres); },
    arreter() { arrete = true; clearTimeout(minuterie); },
  };

  return { executer: (nom, args = {}) => commandes[nom](args) };
}
