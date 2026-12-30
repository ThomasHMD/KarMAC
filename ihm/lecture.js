// SPDX-License-Identifier: GPL-3.0-only
// Lecture et Arrêt : le FM-1 fait foi (STAT, lu huit à seize fois par seconde), jamais ce que l'appli lui a demandé un jour.
// Entre un clic et la réponse de la machine, c'est la demande qui s'affiche : un second clic rapide fait bien
// l'inverse du premier. Un arrêt qui n'a pas pris est renvoyé, puis dit ; un départ ne l'est jamais. Une réponse perdue ne
// prouve rien : c'est encore l'état du FM-1 qui dit si l'ordre a pris.
// Le FM-1 n'écoute START et STOP que réglé sur USB : Synchro éteinte, elle est allumée pour l'ordre, puis rendue dès
// que la machine est à l'arrêt.
// Les boutons de la fenêtre « Chanson » pressent la touche PLAY du FM-1, qui arrête lui-même une chanson à sa fin. Synchro
// allumée, c'est le Mac qui bat la mesure et le FM-1 la ferait tourner sans fin : l'appli l'arrête au bout de l'ordre.
//   lecture.lancer({impulsions}) ; lecture.joue ; lecture.basculer() ; lecture.arreter() -> arrêté ? ; lecture.sur(fn) -> désabonnement
import { CMD } from './karma.js';

const DELAI = 700;                 // ms : START part 40 ms d'avance, STAT est lu toutes les 60 à 120 ms
const RENVOIS = 2;
const SYNC = 13;                   // global : 0 INT, 1 USB, 2 TRS
const ATTENTE_SYNC = 1500;         // ms : l'appli écrit SYNC juste après avoir répondu à `tempo.synchro`
const AVANT_LA_FIN = 30;           // ms : l'arrêt part avant le premier pas du tour suivant
const dodo = (ms) => new Promise((r) => setTimeout(r, ms));

export function creerLecture({ karma, pont, dire }) {
  let fin = 0;                     // impulsions (24es de temps) après lesquelles arrêter ; 0 : jamais
  let minuterieFin = 0;
  let demande = null;              // {joue, renvois, minuterie} : demandé, pas encore constaté
  const abonnes = new Set();
  const prevenir = () => abonnes.forEach((f) => f());
  const oublier = () => { clearTimeout(demande?.minuterie); demande = null; prevenir(); rendre(); };

  let tempo = null;                // état du pont
  let pretee = false;              // Synchro allumée d'ici, à rendre
  let retour = Promise.resolve();  // Synchro en train d'être rendue
  pont.sur('etat', (e) => { tempo = e.tempo; if (!tempo.synchro) pretee = false; });

  // Allume ou éteint Synchro, et attend que la machine ait son réglage : écrire un projet entre-temps figerait l'autre.
  async function synchro(oui) {
    const voulu = oui ? 1 : tempo?.syncOrigine ?? null;           // null : la machine était déjà sur USB
    await pont.appeler('tempo.synchro', { synchro: oui });
    if (voulu === null) return;
    const fin = performance.now() + ATTENTE_SYNC;
    while (karma.etat.connecte && performance.now() < fin) {
      const r = await karma.sysex(CMD.GET, [1, SYNC]);
      if (r[2] + r[3] * 128 - 8192 === voulu) return;
      await dodo(40);
    }
  }
  function rendre() {
    if (!pretee || demande || karma.etat.transport.joue) return;
    pretee = false;
    retour = synchro(false).catch(() => {});
  }
  let jouait = karma.etat.transport.joue;
  karma.sur('change', ({ portee }) => {
    if (portee !== 'transport' && portee !== 'connexion') return;
    const { joue } = karma.etat.transport;
    if (joue && demande) demande.vu = true;
    // Arrêtée, sur le FM-1 aussi : la lecture suivante ne s'arrête pas à la fin de celle-ci. Sauf si cet arrêt date d'avant
    // le départ qu'on attend encore.
    if (jouait && !joue && !(demande?.joue && !demande.vu)) { fin = 0; clearTimeout(minuterieFin); }
    jouait = joue;
    rendre();
  });

  // L'horloge du Mac annonce chaque temps à l'avance : l'arrêt se cale sur elle, tempo changé en route compris.
  pont.sur('horloge', (e) => {
    clearTimeout(minuterieFin);
    if (!e.joue) { fin = 0; return; }
    if (!fin) return;
    const reste = e.heure + ((fin - e.compte) * 60000) / (e.bpm * 24) - Date.now();
    minuterieFin = setTimeout(() => { fin = 0; lecture.arreter(); }, Math.max(0, reste - AVANT_LA_FIN));
  });

  async function envoyer(d) {
    if (!karma.etat.connecte) throw new Error('Branche le FM-1.');
    await retour;
    fin = 0;
    if ((d.touche || !d.joue) && !tempo?.synchro && await karma.appuyerPlay(d.joue) !== false) {
      if (demande === d) d.minuterie = setTimeout(() => verifier(d), DELAI);
      return;
    }
    if (tempo && !tempo.synchro) { try { await synchro(true); } finally { pretee = tempo.synchro; } }
    if (demande !== d) return;     // un autre clic depuis
    fin = d.impulsions ?? 0;
    await pont.appeler('tempo.lecture', { joue: d.joue });
    if (demande !== d) return;     // un autre clic depuis
    d.minuterie = setTimeout(() => verifier(d), DELAI);
  }
  function rater(d, erreur) {
    if (demande === d) oublier();
    dire(erreur.message, 'erreur');
  }
  function verifier(d) {
    if (demande !== d) return;
    if (!karma.etat.connecte) return rater(d, new Error('Branche le FM-1.'));
    if (karma.etat.transport.joue === d.joue) return oublier();
    if (d.renvois < RENVOIS) {
      d.renvois++;
      // un départ en retard n'est pas redemandé (il repartirait du début) : on lui laisse le temps
      if (d.joue) d.minuterie = setTimeout(() => verifier(d), DELAI);
      else envoyer(d).catch((erreur) => rater(d, erreur));
      return;
    }
    oublier();
    dire(d.joue ? 'Le FM-1 n’a pas démarré. Appuie sur PLAY sur la machine.' : 'Le FM-1 joue encore. Appuie sur PLAY sur la machine pour l’arrêter.', 'erreur');
  }

  const lecture = {
    get joue() { return demande ? demande.joue : karma.etat.transport.joue; },
    basculer() { return this.demander({ joue: !this.joue }); },
    async lancer({ impulsions = 0 } = {}) { if (!this.joue) await this.demander({ joue: true, touche: true, impulsions }); },
    async demander(quoi) {
      const d = { ...quoi, renvois: 0, minuterie: 0 };
      clearTimeout(demande?.minuterie);
      demande = d;
      prevenir();
      try { await envoyer(d); } catch (erreur) { rater(d, erreur); }
    },
    // Pour ce qui ne se fait qu'à l'arrêt : arrête, attend que la machine le dise, rend false si elle joue encore.
    async arreter() {
      try {
        if (!this.joue) {
          if (!await karma.enLecture()) return true;
          // PLAY pressé à l'instant sur la machine : l'écran ne l'a pas encore lu, et sans le lire aucun STOP ne partirait
          const vu = performance.now() + DELAI;
          while (karma.etat.connecte && !this.joue && !demande && performance.now() < vu) await dodo(60);
        }
        if (this.joue) await this.basculer();
        const fin = performance.now() + 2 * (RENVOIS + 1) * DELAI;      // chaque renvoi peut attendre une réponse perdue
        while (karma.etat.connecte && !this.joue && performance.now() < fin) {
          if (!karma.etat.transport.joue && !await karma.enLecture()) {
            if (demande && !demande.joue) oublier();
            await retour;
            return true;
          }
          await dodo(60);
        }
      } catch (erreur) { dire(karma.etat.connecte ? erreur.message : 'Branche le FM-1.', 'erreur'); }
      return false;
    },
    sur(f) { abonnes.add(f); return () => abonnes.delete(f); },
  };
  return lecture;
}
