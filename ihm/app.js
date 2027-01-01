// SPDX-License-Identifier: GPL-3.0-only
// L'assemblage de l'écran : le pont, KARMA, le jumeau (écran de la machine et tête de lecture), les composants.
// `?jumeau` dans un navigateur : le pont sans machine ; `?sauvegarde=<url>` charge un fichier dans ce jumeau.
import { image } from './image.js';
import pont from './pont.js';
import { Karma, PISTE_BATTERIE } from './karma.js';
import { creerContexte } from './contexte.js';
import { creerHasard } from './hasard.js';
import { creerTableau, elt } from './composants/reglage.js';
import { monter as barre } from './composants/barre.js';
import { monter as cartePiste } from './composants/carte-piste.js';
import { monter as panneau } from './composants/panneau-piste.js';
import { monter as globaux } from './composants/globaux.js';
import { creerPilote } from './pilote.js';
import { installer as bulles } from './composants/bulle.js';

const $ = (s) => document.querySelector(s);
const parametres = new URLSearchParams(location.search);

// Les composants écrits à part : un fichier absent ou cassé n'emporte pas l'écran.
async function charger(nom) {
  try {
    return (await import(`./composants/${nom}.js`)).monter;
  } catch (erreur) {
    console.warn(`composant ${nom} indisponible`, erreur);
    return null;
  }
}
const absent = (nom) => (racine) => {
  const p = elt('p', 'absent', `${nom} : composant indisponible`);
  racine.append(p);
  return { detruire: () => p.remove() };
};
// Un composant qui lève ne doit pas arrêter les autres.
function sur(nom, monter, racine, ctx) {
  try {
    return (monter ?? absent(nom))(racine, ctx) ?? {};
  } catch (erreur) {
    console.error(erreur);
    return absent(nom)(racine);
  }
}

if (pont.jumeau && parametres.get('sauvegarde')) {
  // en lecture (scénario « joue »), la machine refuse une restauration : on arrête puis on relance
  const reponse = await fetch(parametres.get('sauvegarde'));
  if (reponse.ok) {
    const jouait = parametres.get('scenario') === 'joue';
    if (jouait) { await pont.jumeau.lecture(false); await pont.jumeau.avancer(3); }
    const contenu = await reponse.json();
    await pont.jumeau.charger(contenu).then(() => pont.simuler.preparer(contenu)).catch((e) => console.warn('sauvegarde du jumeau non chargée', e.message));
    if (jouait) await pont.jumeau.lecture(true);
  }
}

const karma = new Karma(pont);
let jumeau = null;
let miroir = null;
let retardDe = null;
try {
  const [{ creer }, { Miroir, retardDe: retard }] = await Promise.all([import('./jumeau/jumeau.js'), import('./jumeau/miroir.js')]);
  jumeau = await creer();
  miroir = new Miroir(karma, jumeau);
  retardDe = retard;
} catch (erreur) {
  console.warn('écran simulé indisponible', erreur);
}

const ctx = creerContexte({ pont, karma, jumeau, miroir });
const piloter = creerPilote(ctx);
ctx.tableau = creerTableau(ctx);
ctx.composants = { slicer: (await charger('slicer')) ?? absent('Slicer') };

ctx.changerSon = async (piste, moteur, preset, reglages) => {
  if (!karma.etat.pistes[piste]) return;
  try {
    await ctx.transaction(`Son de la piste ${piste + 1}`, () => karma.choisirSon(piste, moteur, preset, reglages));
  } catch (erreur) { ctx.dire(erreur.message, 'erreur'); }
};

ctx.hasard = creerHasard(ctx);

/* ---- montage ---- */

const lents = await Promise.all(['sequence', 'batterie', 'clavier', 'machine', 'sauvegardes', 'sons', 'sequenceur'].map(charger));
const [sequence, batterie, clavier, machine, sauvegardes, sons, monterSequenceur] = lents;

const barreMontee = barre($('#barre'), ctx);
for (const racine of document.querySelectorAll('.pistes > [data-piste]')) cartePiste(racine, ctx);
panneau($('#detail'), ctx);
const tonaliteMontee = sur('Tonalité', await charger('tonalite'), barreMontee.tonalite, ctx);
globaux($('#globaux'), ctx);

const sonsMontes = sons ? sur('Navigateur de sons', sons, $('#sons-emplacement'), ctx) : null;
ctx.ouvrirSons = (piste, ancre) => {
  if (sonsMontes?.ouvrir) sonsMontes.ouvrir(piste, ancre);
  else dispatchEvent(new CustomEvent('fm1:sons', { detail: { piste, ancre } }));
};

let bas = null;
let basBatterie = null;
function monterBas() {
  const estBatterie = ctx.choix.piste === PISTE_BATTERIE;
  if (estBatterie === basBatterie) return;
  basBatterie = estBatterie;
  bas?.detruire?.();
  const racine = $('#seq');
  racine.replaceChildren();
  bas = sur(estBatterie ? 'Batterie' : 'Séquence', estBatterie ? batterie : sequence, racine, ctx);
  const agrandir = elt('button', 'btn mini sq-agrandir', 'Agrandir');
  agrandir.type = 'button';
  racine.querySelector('header .sq-effacer:last-child')?.before(agrandir);      // « Effacer » reste au bout
}
$('#seq').addEventListener('click', (e) => { if (e.target.closest('.sq-agrandir')) ctx.sequenceur.ouvrir(); });

/* ---- le séquenceur en direct : il prend la place de la moitié basse, monté à l'ouverture, détruit à la fermeture ---- */

let direct = null;
ctx.sequenceur = {
  ouvrir() {
    if (direct || !monterSequenceur) return;
    ctx.choix.choisirPas(null);                       // un pas choisi dessous recevrait les notes des pads
    dispatchEvent(new Event('blur'));                 // les notes tenues au clavier sont relâchées
    const racine = $('#sequenceur');
    racine.hidden = false;
    document.body.dataset.vue = 'sequenceur';
    direct = sur('Séquenceur', monterSequenceur, racine, ctx);
    this.marquer();
  },
  fermer() {
    if (!direct) return;
    direct.detruire?.();
    direct = null;
    const racine = $('#sequenceur');
    racine.replaceChildren();
    racine.hidden = true;
    delete document.body.dataset.vue;
    this.marquer();
  },
  basculer() { if (direct) this.fermer(); else this.ouvrir(); },
  marquer() { $('#bouton-sequenceur')?.setAttribute('aria-pressed', String(Boolean(direct))); },
};
ctx.choix.addEventListener('change', (e) => { if (e.detail.quoi === 'piste') { monterBas(); document.body.dataset.piste = ctx.choix.piste + 1; } });
document.body.dataset.piste = 1;
monterBas();
sur('Clavier', clavier, $('#clavier'), ctx);
sur('Machine', machine, $('#machine'), ctx);
const sauvegardesMontees = sur('Sauvegardes', sauvegardes, barreMontee.sauvegardes, ctx);
ctx.sauvegardes = sauvegardesMontees;
ctx.morceaux = sur('Morceaux', await charger('morceaux'), barreMontee.morceaux, ctx);
sur('Progression', await charger('progression'), $('#progression'), ctx);
sur('Mise à jour', await charger('maj'), document.querySelector('.barre .marque'), ctx);
sur('Enregistrement du son', await charger('wav'), barreMontee.wav, ctx);
sur('Aide', await charger('aide'), document.querySelector('.pied'), ctx);

/* ---- clavier global ---- */

addEventListener('keydown', (e) => {
  if (!(e.metaKey || e.ctrlKey) || e.key.toLowerCase() !== 'z') return;
  if (e.target.matches('input[type="text"], input.saisie, textarea, dialog input')) return;
  e.preventDefault();
  if (e.shiftKey) ctx.histoire.refaire();
  else ctx.histoire.annuler();
});
// Espace : lecture ou arrêt, partout, comme dans un logiciel de musique. Entrée active un bouton ou une case. Restent au
// navigateur : la saisie d'un texte, les fenêtres et menus ouverts, un menu ou une coche atteints au clavier.
function espaceLecture(e) {
  if (e.code !== 'Space' || e.metaKey || e.ctrlKey || e.altKey) return;
  if (!e.target.matches?.('[data-apres-saisie]')) {           // un nom vient d’être validé par Entrée (texte.js)
    if (document.querySelector('dialog[open]')) return;
    if (e.target.closest?.('input:not([type="checkbox"], [type="range"]), textarea, [contenteditable], [popover]')) return;
    if (e.target.matches?.('select:focus-visible, [type="checkbox"]:focus-visible')) return;
  }
  e.preventDefault();
  e.stopImmediatePropagation();
  if (e.type === 'keydown' && !e.repeat) document.querySelector('.barre .btn.lecture')?.click();
}
addEventListener('keydown', espaceLecture, true);
addEventListener('keyup', espaceLecture, true);
karma.sur('erreur', ({ erreur }) => ctx.dire(erreur.message, 'erreur'));
ctx.bulles = bulles(ctx);

// `--capture … --piste N --bulle <module ou portee:id>` : la piste choisie et une bulle ouverte sur l'image.
async function preparerCapture() {
  const piste = Number(parametres.get('piste'));
  if (piste >= 1 && piste <= 4) {
    ctx.choix.choisirPiste(piste - 1);
    await karma.vider();
    await new Promise((r) => setTimeout(r, 600));
  }
  if (parametres.get('vue') === 'sequenceur') {
    ctx.sequenceur.ouvrir();
    await new Promise((r) => setTimeout(r, 600));
  }
  // `--ouvrir tonalite|sauvegardes|chanson|wav` : le menu ou la fenêtre sur l'image.
  const ouvrir = parametres.get('ouvrir');
  if (ouvrir === 'chanson' || ouvrir === 'morceaux') await ctx.morceaux.ouvrir?.();
  if (ouvrir === 'tonalite') tonaliteMontee.ouvrir?.();
  if (ouvrir === 'wav') document.querySelector('.menu-wav')?.showPopover();
  if (ouvrir === 'sauvegardes') await sauvegardesMontees.ouvrir?.();
  const cle = parametres.get('bulle');
  if (cle) {
    await new Promise((r) => setTimeout(r, 300));
    if (!ctx.bulles.montrer(cle)) console.error(`bulle introuvable ou sans texte : ${cle}`);
  }
}

/* ---- connexion et branchement à chaud ---- */

let enCours = null;
let miroirLance = false;

const etat = (nom) => {
  document.body.dataset.etat = nom;
  $('#debranche').hidden = nom !== 'hors-ligne';
};

let present = false;

async function lancerMiroir() {
  if (miroir && !miroirLance) { miroirLance = true; await miroir.demarrer(); await miroir.accorder(); pont.sur('horloge', (e) => miroir.horloge(e)); pont.sur('son', (e) => miroir.son(e)); }
}

function connecter() {
  enCours ??= (async () => {
    etat('connexion');
    let dernier = '';
    try {
      // Ratée en route, KARMA retente seul à 1, 2 puis 5 s : connecter() rend la tentative suivante.
      for (;;) {
        try {
          await karma.connecter();
          break;
        } catch (erreur) {
          if (!present) { etat('hors-ligne'); return; }
          ctx.reprise = (ctx.reprise ?? 0) + 1;
          if (erreur.message !== dernier && erreur.message !== 'déconnecté') ctx.dire(`Connexion ratée (${erreur.message}), nouvel essai`, 'erreur');
          dernier = erreur.message;
          etat('connexion');
        }
      }
      ctx.reprise = 0;
      ctx.modifie.reprendre();
      etat('pret');
      await lancerMiroir();
    } catch (erreur) {
      ctx.dire(erreur.message, 'erreur');
    } finally {
      ctx.reprise = 0;
      enCours = null;
      // sur la vraie machine, l'écran simulé a besoin d'un instant de plus pour se peindre
      image(() => image(() => setTimeout(async () => {
        await preparerCapture().catch((e) => console.error(e));
        window.pretPourCapture = true;
      }, pont.jumeau ? (parametres.has('bulle') || parametres.has('ouvrir') ? 900 : 0) : 700)));
    }
  })();
  return enCours;
}

pont.sur('etat', (e) => {
  if (miroir) miroir.retardSon = retardDe(e.relais);
  present = Boolean(e.connecte);
  if (!present) {
    etat('hors-ligne');
    image(() => { window.pretPourCapture = true; });
  } else if (!karma.etat.connecte && !enCours) connecter();
  else if (karma.etat.pret) etat('pret');
});
// Après une reconnexion faite par KARMA lui-même.
karma.sur('change', ({ portee, valeur }) => { if (portee === 'connexion' && valeur) { etat('pret'); ctx.modifie.reprendre(); lancerMiroir(); } });

window.fm1 = { ctx, piloter };                         // pour les essais, le débogage et la télécommande (pilote.js)
