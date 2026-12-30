// SPDX-License-Identifier: GPL-3.0-only
// Le séquenceur en direct : il remplace la moitié basse de l'écran. Les trois
// pistes de synthé en bandes, la batterie en grand, seize pads, et l'enregistrement d'une piste à la fois, calé sur
// l'heure exacte du Mac (événements `horloge` et `midi` du pont). La barre et les quatre cartes restent en place.
// Ce qui s'écrit d'une note (piste, pas, liaisons) est décidé par sequenceur-prise.js.
import { poserTexte } from '../texte.js';
import { noterGeste } from '../histoire.js';
import { PISTE_BATTERIE as BATT, VOIES_BATTERIE } from '../karma.js';
import { image } from '../image.js';
import { ANNULE, COULEURS, borne, canalPiste, dire, egal, feuille, h, menage, notesDe, pret } from './jeu-commun.js';
import { court, lier } from './bulle.js';
import { monter as monterBatterie } from './batterie.js';
import { monter as monterSequence } from './sequence.js';
import { boutonPlusieurs, consigne } from './plusieurs.js';
import { caseDuPas, grille, heureDe, impulsionA, pasEnCours, debutDeBloc } from './sequenceur-temps.js';
import { corps as corpsDuPas, creerPrise, niveauDe, pisteDeNote, pisteDuCanal } from './sequenceur-prise.js';

// L'ordre d'un batteur : la grille de haut en bas, les pads de bas en haut et de gauche à droite.
export const ORDRE = [0, 1, 2, 8, 3, 7, 4, 5, 6, 9, 10, 11, 12, 13, 14, 15];
// Quatre rangées de quatre à gauche du clavier, par code physique : la rangée du bas joue le Kick.
const CODES = [
  ['KeyZ', 'KeyX', 'KeyC', 'KeyV'], ['KeyA', 'KeyS', 'KeyD', 'KeyF'],
  ['KeyQ', 'KeyW', 'KeyE', 'KeyR'], ['Digit1', 'Digit2', 'Digit3', 'Digit4'],
];
const TOUCHES = CODES.flat();                       // TOUCHES[n] joue ORDRE[n]
const AZERTY = { KeyZ: 'W', KeyQ: 'A', KeyW: 'Z', KeyA: 'Q' };
const CLE_LETTRES = 'fm1.lettres';
// Les notes d'un clavier MIDI vers les 16 voies, comme la machine (drums.c, LANE_OF_GM, notes 35 à 81).
const VOIE_GM = [1, 0, 7, 2, 3, 8, 9, 4, 9, 6, 9, 5, 10, 10, 11, 10, 12, 11, 12, 13, 11, 15, 11, 13, 12, 14, 14, 14, 14, 14,
  14, 14, 15, 15, 13, 13, 15, 15, 13, 13, 7, 7, 7, 14, 14, 15, 15];
export const voieDeNote = (n) => (n < 35 ? 0 : n > 81 ? 13 : VOIE_GM[n - 35]);
export { niveauDe };

const MARGE = 35;                  // ms après l'instant d'un pas avant de l'écrire : la tête de la machine est passée
const G_SWING = 1;
const G_IN = 14;
const G_CANAL_BATTERIE = 24;
const G_CANAL_1 = 33;               // puis 34, 35 : les trois synthés
const G_AUTRE = 36;                 // OTHER : un canal qui n'est celui d'aucune piste
const G_GEN = 83;                   // SEQ > GEN de la piste de synthé choisie
const G_GEN_BATTERIE = 91;          // SEQ > DRUM GEN, 0 = coupé
const G_DIR = 99;
const G_ENJAMBEE = 102;

export function monter(racine, ctx) {
  feuille(new URL('./sequence.css', import.meta.url));
  feuille(new URL('./batterie.css', import.meta.url));
  feuille(new URL('./sequenceur.css', import.meta.url));
  const { karma, pont, choix } = ctx;
  const m = menage();
  choix.poserLot(null);            // des notes choisies dessous ne se voient plus
  const notes = notesDe(ctx);
  const sens = [0, 1, 2, 3].map(() => ({ dir: 0, enjambee: 1 }));   // SEQ > PLAY, lu quand la piste est choisie
  let etatPont = null;
  let horloge = null;              // le dernier événement du pont, ses impulsions comptées depuis le bloc en cours
  let origine = 0;                 // l'impulsion, depuis START, où ce bloc (chanson, chaîne) a commencé
  let vuJoue = false;              // la machine a confirmé cette lecture
  let reprend = 0;                 // minuterie : la lecture relancée est bien celle que la machine joue
  let perdu = false;               // elle s'est arrêtée de son côté : l'horloge ne dit plus où elle en est
  let dernieres = [null, null, null, null];
  let jumeauPas = [null, null, null, null];
  let boucle = false;

  /* ---------------------------------------------------------------- l'écran */

  const titre = h('h2', {}, 'Séquenceur');
  const boutons = [0, 1, 2, 3].map((t) => {
    const b = h('button', { type: 'button', class: 'btn sr-enr', 'data-piste': t, 'aria-pressed': 'false', onclick: () => basculerEnregistrement(t) });
    b.style.setProperty('--trk', COULEURS[t]);
    return b;
  });
  const groupe = h('div', { class: 'sr-enrs', role: 'group', 'aria-label': 'Enregistrer une piste' },
    h('span', { class: 'sr-enr-lib', 'aria-hidden': 'true' }, 'Enregistrer'), ...boutons);
  const etatTexte = h('span', { class: 'sr-etat', role: 'status' });
  const plusieurs = boutonPlusieurs(ctx, m, 'btn mini sr-plusieurs');
  const relancer = h('button', { type: 'button', class: 'btn mini sr-relancer', hidden: true, onclick: () => relancerDeLAppli() }, 'Relancer depuis l’appli');
  const fermer = h('button', { type: 'button', class: 'btn mini sr-fermer', onclick: () => ctx.sequenceur?.fermer() }, 'Fermer (Échap)');
  const entete = h('header', { class: 'sr-entete' }, titre, groupe, plusieurs, relancer, etatTexte, fermer);
  const bandes = h('div', { class: 'sr-bandes' });
  const zoneBatterie = h('div', { class: 'sr-batterie' });
  const pads = h('div', { class: 'sr-pads', role: 'group', 'aria-label': 'Seize pads de batterie' });
  const corps = h('div', { class: 'sr-corps' }, h('div', { class: 'sr-grilles' }, bandes, zoneBatterie), pads);
  const el = h('div', { class: 'sr-vue' }, entete, corps);
  lier(titre, 'sequenceur', { bouton: false });
  lier(pads, 'pads', { bouton: false });
  boutons.forEach((b, t) => court(b, t === BATT
    ? 'Écrit dans la boucle ce que tu joues sur les pads, les touches du Mac ou le clavier MIDI (canal batterie).'
    : 'Écrit dans la boucle ce que tu joues au clavier MIDI. Les touches du Mac et l’écran n’y écrivent pas.'));
  racine.append(el);

  const composants = [0, 1, 2].map((t) => {
    const lieu = h('div', { class: 'sr-bande', 'data-piste': t });
    lieu.style.setProperty('--trk', COULEURS[t]);
    bandes.append(lieu);
    return monterSequence(lieu, ctx, { direct: true, piste: t });
  });
  const lieuBatterie = h('div', { class: 'sr-bloc' });
  zoneBatterie.style.setProperty('--trk', COULEURS[BATT]);
  zoneBatterie.append(lieuBatterie);
  composants.push(monterBatterie(lieuBatterie, ctx, { direct: true, ordre: ORDRE }));

  /* ---------------------------------------------------------------- les pads */

  const lettres = (() => {
    let appris = {};
    try { appris = JSON.parse(globalThis.localStorage?.getItem(CLE_LETTRES) ?? '{}'); } catch { /* sans mémoire */ }
    return { ...(navigator.language?.startsWith('fr') ? AZERTY : {}), ...appris };
  })();
  const lettre = (code) => lettres[code] ?? code.replace(/^(Key|Digit)/, '');
  const lacher = new Map();                    // voie -> minuterie de relâchement
  const eteindre = new Map();
  const padDe = (v) => pads.querySelector(`[data-voie="${v}"]`);
  const allumer = (v) => {
    const p = padDe(v);
    if (!p) return;
    p.classList.add('on');
    clearTimeout(eteindre.get(v));
    eteindre.set(v, setTimeout(() => p.classList.remove('on'), 130));
  };

  function frapper(v, velocite, heureMs) {
    if (!pret(ctx)) return;
    const { note } = VOIES_BATTERIE[v];
    // une rafale : la note précédente est relâchée d'abord, sinon la frappe suivante serait ignorée
    clearTimeout(lacher.get(v));
    notes.lacher(note, BATT);
    notes.jouer(note, velocite, BATT);
    lacher.set(v, setTimeout(() => notes.lacher(note, BATT), 120));
    allumer(v);
    enregistrerFrappe(v, velocite, heureMs);
  }

  // Rang 0 (Kick) en bas à gauche : la grille des pads se remplit de la rangée du haut vers celle du bas.
  for (let rangee = 3; rangee >= 0; rangee--) {
    for (let col = 0; col < 4; col++) {
      const rang = rangee * 4 + col;
      const v = ORDRE[rang];
      const touche = h('kbd', {}, lettre(TOUCHES[rang]));
      const p = h('button', {
        type: 'button', class: 'sr-pad', 'data-voie': v, 'data-code': TOUCHES[rang],
        'aria-label': `${VOIES_BATTERIE[v].nom}, touche ${lettre(TOUCHES[rang])}`,
      }, h('span', { class: 'sr-pad-nom' }, VOIES_BATTERIE[v].nom), touche);
      p.addEventListener('pointerdown', (e) => {
        if (e.button) return;
        e.preventDefault();
        const r = p.getBoundingClientRect();
        // bas fort, haut doux
        frapper(v, Math.round(borne(40 + ((e.clientY - r.top) / r.height) * 87, 1, 127)), Date.now() - (performance.now() - e.timeStamp));
      });
      p.addEventListener('click', (e) => { if (!e.detail) frapper(v, 100, Date.now()); });     // activé au clavier (Entrée)
      pads.append(p);
    }
  }

  /* ---------------------------------------------------------------- touches du Mac, Échap (Espace : app.js) */

  const saisie = (t) => t.closest?.('input:not([type="checkbox"]):not([type="range"]), textarea, select, [contenteditable], dialog[open]');
  const tenues = new Set();
  const clavierDuMac = (e) => {
    // Relâchée pendant que ⌘ est tenu, une touche n'a pas de keyup sur macOS : au relâchement de ⌘, tout est oublié,
    // sinon le pad resterait muet.
    if (e.type === 'keyup') { if (e.key === 'Meta') tenues.clear(); else tenues.delete(e.code); }
    if (e.metaKey || e.ctrlKey || e.altKey || saisie(e.target)) return;
    if (document.querySelector('dialog[open]')) return;
    const rang = TOUCHES.indexOf(e.code);
    if (rang < 0 && !/^(Key|Digit|Comma|Period|Semicolon|Slash|Quote)/.test(e.code)) return;
    // dans cette vue, les touches jouent les pads : le clavier de notes ne les voit pas
    e.preventDefault();
    e.stopPropagation();
    if (rang < 0) return;
    if (e.type === 'keyup') return;
    if (e.key.length === 1 && /^Key/.test(e.code) && /\p{L}/u.test(e.key)) apprendre(e.code, e.key.toUpperCase());
    if (e.repeat || tenues.has(e.code)) return;
    tenues.add(e.code);
    frapper(ORDRE[rang], 100, Date.now() - (performance.now() - e.timeStamp));
  };
  function apprendre(code, l) {
    if (lettre(code) === l) return;
    lettres[code] = l;
    const p = pads.querySelector(`[data-code="${code}"]`);
    poserTexte(p.querySelector('kbd'), l);
    p.setAttribute('aria-label', `${p.querySelector('.sr-pad-nom').textContent}, touche ${l}`);
    try { globalThis.localStorage?.setItem(CLE_LETTRES, JSON.stringify(lettres)); } catch { /* sans mémoire */ }
  }
  m.ecouter(window, 'keydown', clavierDuMac, true);
  m.ecouter(window, 'keyup', clavierDuMac, true);
  m.ecouter(window, 'blur', () => tenues.clear());
  m.ecouter(window, 'keydown', (e) => {
    if (e.key !== 'Escape' || e.defaultPrevented || saisie(e.target) || document.querySelector('dialog[open], :popover-open:not(#messages):not(.bulle)')) return;
    ctx.sequenceur?.fermer();
  });

  /* ---------------------------------------------------------------- où en est la machine */

  const laPiste = (t) => karma.etat.pistes[t];
  const lireSens = () => {
    const t = karma.etat.selection;
    const g = karma.etat.globaux;
    if (g[G_DIR] !== undefined && sens[t]) sens[t] = { dir: g[G_DIR], enjambee: g[G_ENJAMBEE] || 1 };
  };
  const grilleDe = (t) => {
    const p = laPiste(t);
    return grille({
      longueur: borne(p?.params[29] ?? 16, 1, karma.etat.machine?.nstep ?? 64), division: p?.params[30] ?? 2,
      swing: p?.params[31] ?? 0, swingGeneral: karma.etat.globaux[G_SWING] ?? 0, enjambee: sens[t].enjambee,
      decalages: (p?.pas ?? []).map((x) => x?.decalage ?? 0),
    });
  };
  const vivante = (ms = Date.now()) => Boolean(horloge?.joue) && ms - horloge.heure < 2.5 * (60000 / horloge.bpm) + 500;
  // Pourquoi la position d'une piste est inconnue, ou '' quand elle est connue.
  function inconnue(t = BATT) {
    if (!pret(ctx)) return 'FM-1 débranché';
    if (!etatPont?.tempo.synchro) return 'Synchro décochée';
    if (sens[t].dir !== 0) return `sens de lecture de ${t === BATT ? 'la batterie' : `la piste ${t + 1}`} autre que « À l’endroit »`;
    if (perdu) return 'le FM-1 s’est arrêté de son côté';
    if (!horloge?.joue) return karma.etat.transport.joue ? 'lecture lancée sur le FM-1' : 'lecture arrêtée';
    if (!vivante()) return 'horloge perdue';
    return '';
  }

  function tetes() {
    const ms = Date.now();
    if (!horloge?.joue || perdu || !vivante(ms) || !pret(ctx)) return null;
    const p = impulsionA(horloge, ms - (ctx.miroir?.decalage ?? 0));
    return [0, 1, 2, 3].map((t) => {
      if (sens[t].dir !== 0) return jumeauPas[t];
      const g = grilleDe(t);
      const k = pasEnCours(g, p);
      return k < 0 ? null : caseDuPas(g, k);
    });
  }

  function dessinerTetes() {
    const connues = tetes();
    const pas = connues ?? jumeauPas;
    pas.forEach((i, t) => composants[t]?.tete?.(i));
    if (connues && pas[BATT] !== dernieres[BATT] && pas[BATT] !== null) {
      laPiste(BATT)?.pas[pas[BATT]]?.voies.forEach((f, v) => { if (f.actif && !laPiste(BATT).muet) allumer(v); });
    }
    dernieres = pas;
  }
  const tourner = () => {
    if (!boucle) return;
    dessinerTetes();
    if (horloge?.joue && !perdu && vivante()) image(tourner);
    else boucle = false;
  };
  const relancerBoucle = () => {
    if (boucle || !horloge?.joue || perdu) return;
    boucle = true;
    image(tourner);
  };

  const clavier = () => etatPont?.clavier.branche ?? null;
  // comme sur la carte : « Juno », pas « JUNO »
  const casse = (m) => (m ? m.charAt(0) + m.slice(1).toLowerCase() : '');
  const nomDe = (t) => (t === BATT ? 'Batterie' : pret(ctx) ? casse(ctx.cat.moteur(t)) : '');

  function dire_etat() {
    boutons.forEach((b, t) => {
      const texte = `${arme === t ? '■' : '●'} ${t + 1} ${nomDe(t)}`;
      poserTexte(b, texte);
      b.setAttribute('aria-label', `Enregistrer la piste ${t + 1}, ${nomDe(t)}`);
      b.setAttribute('aria-pressed', String(arme === t));
      b.disabled = !pret(ctx);
    });
    el.classList.toggle('arme', arme !== null);
    const why = inconnue();
    const n = borne(laPiste(arme ?? BATT)?.params[29] ?? 16, 1, 64);
    let texte = `Batterie : boucle de ${n} pas`;
    if (arme !== null) {
      const joue = arme !== BATT ? `joue sur le ${clavier()}` : `joue les pads${clavier() ? ` ou le ${clavier()}` : ''}`;
      texte = avis || `Piste ${arme + 1} : ${joue}, ça s’écrit dans la boucle de ${n} pas`;
    } else if (karma.etat.transport.joue || horloge?.joue) {
      texte += why ? ` · tête de lecture approximative (${why})` : ' · en lecture, position exacte';
    }
    if (arme === null) texte = consigne(ctx)?.join(' ') ?? texte;
    if (etatTexte.textContent !== texte) etatTexte.textContent = texte;
    relancer.hidden = arme !== null || !why || !karma.etat.transport.joue || !etatPont?.tempo.synchro || !pret(ctx);
  }

  /* ---------------------------------------------------------------- l'enregistrement */

  let arme = null;                 // la piste armée (0..3)
  let armeDepuis = 0;
  let demande = 0;                 // le dernier clic sur un bouton : lui seul arme
  let avis = '';                   // le clavier joue une autre piste que celle qu'on enregistre
  let minuterie = 0;               // la prochaine écriture
  const passes = new Map();        // 'piste:tour' -> l'annulation de ce tour de boucle
  let ajout = false;
  let detruit = false;             // la vue fermée pendant qu'on arme : rien ne s'arme après coup
  const memoire = new Map();       // où est partie chaque note du clavier
  const pedaleDe = new Map();      // canal -> piste dont la pédale est enfoncée
  const prise = creerPrise({ grille: grilleDe, poly: (t) => laPiste(t)?.params[37] === 0 });

  const enMarche = () => Boolean(horloge?.joue) && !perdu;
  const impulsion = (ms) => (enMarche() ? impulsionA(horloge, ms) : -Infinity);

  // Pourquoi on n'enregistre pas la piste `t` (déjà choisie sur la machine), en une phrase, ou ''.
  function refus(t) {
    if (t !== BATT && !clavier()) return 'Aucun clavier MIDI branché : branche-le pour enregistrer cette piste.';
    if (t !== BATT && laPiste(t)?.params[17]) return `L’arpège de la piste ${t + 1} est allumé : coupe-le pour enregistrer.`;
    if (karma.etat.globaux[t === BATT ? G_GEN_BATTERIE : G_GEN]) return `Le générateur de la piste ${t + 1} est allumé : coupe-le pour enregistrer.`;
    if (sens[t].dir !== 0) return `La piste ${t + 1} ne joue pas « À l’endroit » : remets son sens de lecture à « À l’endroit ».`;
    return '';
  }

  async function relancerDeLAppli() {
    try { await pont.appeler('tempo.lecture', { joue: true }); perdu = false; vuJoue = false; } catch (e) { ctx.dire(e.message, 'erreur'); }
    dire_etat();
  }

  async function basculerEnregistrement(t) {
    if (arme === t) return desarmer('');
    const moi = ++demande;
    const perime = () => detruit || moi !== demande;
    desarmer('');                   // passer d'une piste à l'autre : la lecture continue
    if (!pret(ctx)) return;
    if (t !== BATT && !clavier()) return ctx.dire(refus(t), 'erreur');
    // Sens de lecture et générateur ne se lisent que la piste choisie (comme le REC du FM-1).
    choix.choisirPiste(t);
    try { await karma.vider(); } catch { return; }
    if (perime()) return;
    lireSens();
    if (refus(t)) return ctx.dire(refus(t), 'erreur');
    if (!etatPont?.tempo.synchro) {
      const ok = await ctx.confirmer({ titre: 'Enregistrer demande la Synchro', texte: 'Le Mac doit donner le tempo pour savoir où en est la boucle. Cocher Synchro et lancer la lecture ?', ok: 'Cocher et lancer' });
      if (!ok || perime()) return;
      try { await pont.appeler('tempo.synchro', { synchro: true }); } catch (e) { return dire(ctx)(e); }
      // l'appli met le FM-1 sur l'horloge USB : laisser l'écriture partir avant START
      await new Promise((r) => setTimeout(r, 500));
      if (perime()) return;
    } else if (karma.etat.transport.joue && inconnue(t)) {
      const ok = await ctx.confirmer({ titre: 'Position de la boucle inconnue', texte: 'La lecture a été lancée sur le FM-1. La relancer depuis l’appli pour enregistrer ?', ok: 'Relancer' });
      if (!ok || perime()) return;
    }
    if (!(enMarche() && vivante())) {
      try { await pont.appeler('tempo.lecture', { joue: true }); } catch (e) { return dire(ctx)(e); }
      if (perime()) return;
      perdu = false;
      vuJoue = false;
    }
    // une autre piste choisie ou un refus arrivé pendant qu'on lançait
    if (choix.piste !== t) return;
    if (refus(t)) return ctx.dire(refus(t), 'erreur');
    arme = t;
    armeDepuis = Date.now();
    avis = '';
    passes.clear();
    ctx.enregistrement = true;          // pas de copie en direct tant qu'on enregistre
    dire_etat();
  }

  // Plus de liaison après maintenant ; les notes en avance s'écrivent à leur heure.
  function desarmer(raison) {
    if (arme === null) return;
    const t = arme;
    arme = null;
    avis = '';
    prise.arreter(impulsion(Date.now()), t);
    if (raison) ctx.dire(raison, 'info');
    ecrireAVenir();
    dire_etat();
  }
  // La copie en direct reprend quand les dernières notes sont écrites.
  function finirAttente() {
    if (arme === null && !prise.enCours) { ctx.enregistrement = false; passes.clear(); }
  }

  const lire = (t, i) => (pret(ctx) ? laPiste(t)?.pas[i] : null);

  // Écrit ce qui est dû (tout de suite si la tête a passé le pas), puis attend la suite.
  function ecrireAVenir() {
    clearTimeout(minuterie);
    if (!enMarche()) prise.arreter(-Infinity);
    for (let e = prise.prochaine(); e; e = prise.prochaine()) {
      const attendre = enMarche() ? heureDe(horloge, e.du) + MARGE - Date.now() : 0;
      if (attendre > 0) { minuterie = setTimeout(ecrireAVenir, attendre); return; }
      appliquer(prise.suivante(e.du, lire));
    }
    finirAttente();
  }
  // La vue se ferme : ce qui attendait son pas est écrit maintenant, sans autre liaison.
  function viderAttente() {
    clearTimeout(minuterie);
    prise.arreter(-Infinity);
    for (let w = prise.suivante(Infinity, lire); w; w = prise.suivante(Infinity, lire)) appliquer(w);
    finirAttente();
  }

  const photo = ({ piste, i, v }) => {
    const p = laPiste(piste)?.pas[i];
    if (!p) return null;
    return v === undefined ? corpsDuPas(p) : { ...p.voies[v] };
  };
  const ecrirePas = ({ piste, i, v }, quoi, options) => (v === undefined ? karma.reglerPas(piste, i, quoi, options) : karma.reglerPasBatterie(i, v, quoi, options));

  function appliquer(w) {
    if (!w) return;
    const avant = photo(w);
    if (egal(avant, w.corps)) return;
    noterGeste(karma, `s:${w.piste}:${w.i}:${w.v === undefined ? 'corps' : `voie:${w.v}`}`);
    ecrirePas(w, w.corps).catch(dire(ctx));       // l'état local change aussitôt
    noter(w, avant, photo(w));
  }

  // Un tour de boucle = une annulation : on y range ce qui a été posé, et rien d'autre n'est remis.
  function noter(w, avant, apres) {
    const cle = `${w.piste}:${w.tour}`;
    let entree = passes.get(cle);
    if (!entree || entree.annulee) {
      entree = { pas: new Map(), annulee: false };
      passes.set(cle, entree);
      const { pas } = entree;
      const remettre = async (quoi) => {
        const travaux = [];
        for (const x of pas.values()) {
          // changé depuis (à la main, sur la machine) : laissé tel quel
          if (egal(photo(x), quoi === 'avant' ? x.apres : x.avant)) travaux.push(ecrirePas(x, x[quoi], ANNULE));
        }
        await Promise.all(travaux);
      };
      const laquelle = entree;
      ajout = true;
      ctx.histoire.ajouter({
        libelle: `Enregistrement piste ${w.piste + 1} (tour ${w.tour + 1})`,
        annuler: async () => { laquelle.annulee = true; await remettre('avant'); },
        refaire: async () => { await remettre('apres'); },
      });
      ajout = false;
    }
    // deux notes sur le même pas : on retient le pas d'avant la première et d'après la dernière
    const ou = `${w.i}:${w.v ?? ''}`;
    const deja = entree.pas.get(ou);
    if (deja && egal(deja.apres, avant)) deja.apres = apres;
    else entree.pas.set(ou, { piste: w.piste, i: w.i, v: w.v, avant, apres });
  }

  // Une correction à la souris au milieu du tour : ce qui suit s'annule à part, dans l'ordre des gestes.
  m.ecouter(ctx.histoire, 'change', () => { if (!ajout) passes.clear(); });
  // ⌘Z ou ⇧⌘Z pendant une tenue : plus aucune liaison.
  m.ecouter(ctx.histoire, 'rejouer', () => { prise.couper(); ecrireAVenir(); });

  function enregistrerFrappe(v, velocite, heureMs) {
    if (arme !== BATT || inconnue()) return;
    prise.frapper(v, niveauDe(velocite), impulsion(heureMs));
    ecrireAVenir();
  }

  /* ---------------------------------------------------------------- le clavier MIDI */

  const routage = () => {
    const g = karma.etat.globaux;
    return {
      route: g[G_IN] ?? 0, autre: g[G_AUTRE] ?? 0, choisie: karma.etat.selection,
      canaux: [g[G_CANAL_1] ?? 1, g[G_CANAL_1 + 1] ?? 2, g[G_CANAL_1 + 2] ?? 3, g[G_CANAL_BATTERIE] ?? 10],
    };
  };

  function pedaler(canal, enfoncee, p) {
    const piste = pisteDuCanal(canal, routage());
    if (piste === null) return;
    const avant = pedaleDe.get(canal);
    if (avant !== undefined && avant !== piste) prise.pedale(avant, false, p);
    if (enfoncee) pedaleDe.set(canal, piste); else pedaleDe.delete(canal);
    prise.pedale(piste, enfoncee, p);
  }

  function ailleurs(piste, canal) {
    if (piste === arme) { avis = ''; return; }
    if (avis) return;
    const c = `canal ${canal + 1}`;
    avis = piste === null
      ? `Le ${clavier() ?? 'clavier MIDI'} ne joue aucune piste (${c}) : rien ne s’écrit dans la piste ${arme + 1}`
      : `Le ${clavier() ?? 'clavier MIDI'} joue la piste ${piste + 1} (${c}), pas la piste ${arme + 1}`;
  }

  function duClavier([statut, d1, d2], heureMs) {
    const type = statut & 0xF0;
    const canal = statut & 0x0F;
    const p = impulsion(heureMs);
    if (type === 0xB0 && d1 === 64) pedaler(canal, d2 >= 64, p);
    else if (type === 0x90 || type === 0x80) {
      const on = type === 0x90 && d2 > 0;
      const piste = pisteDeNote(memoire, { canal, note: d1, on }, routage());
      if (!on) { if (piste !== null) prise.relacher(piste, d1, p); }
      else {
        if (piste === BATT) allumer(voieDeNote(d1));
        if (arme === null) return;
        ailleurs(piste, canal);
        if (piste === arme) {
          if (arme === BATT) enregistrerFrappe(voieDeNote(d1), d2, heureMs);
          else if (!inconnue(arme)) prise.appuyer(arme, d1, d2, p);
        }
        dire_etat();
      }
    } else return;
    ecrireAVenir();
  }

  /* ---------------------------------------------------------------- abonnements */

  m.ajouter(pont.sur('horloge', (e) => {
    const reprise = e.joue && (!horloge?.joue || e.compte === 0);
    if (reprise) origine = 0;
    horloge = { ...e, compte: e.compte - origine };
    if (reprise) {
      vuJoue = false;
      perdu = false;
      prise.arreter(-Infinity);
      passes.clear();
      // la machine jouait déjà avant ce départ : elle n'annonce pas de changement, on la croit après un instant
      clearTimeout(reprend);
      reprend = setTimeout(() => { if (horloge?.joue && karma.etat.transport.joue) vuJoue = true; }, 1500);
    }
    if (!e.joue) {
      dernieres = [null, null, null, null];
      desarmer('Lecture arrêtée : enregistrement terminé.');
    }
    ecrireAVenir();                  // STOP : les notes en attente ; tempo changé : on recale
    relancerBoucle();
    dire_etat();
  }));
  m.ajouter(karma.sur('bloc', (quand) => {
    if (!horloge?.joue) return;
    const debut = debutDeBloc((impulsionA(horloge, quand) + origine) / 24);
    if (debut === null) return;
    horloge = { ...horloge, compte: horloge.compte - (debut * 24 - origine) };
    origine = debut * 24;
  }));
  m.ajouter(pont.sur('etat', (e) => {
    etatPont = e;
    if (!e.connecte) {
      prise.oublier();
      memoire.clear();
      pedaleDe.clear();
      desarmer('FM-1 débranché : enregistrement arrêté.');
      ecrireAVenir();
    } else if (!e.tempo.synchro && horloge) desarmer('Synchro décochée : enregistrement arrêté.');
    else if (arme !== null && arme !== BATT && !e.clavier.branche) desarmer('Clavier MIDI débranché : enregistrement arrêté.');
    dire_etat();
  }));
  const autrePiste = (t) => desarmer(`Piste ${t + 1} choisie : enregistrement arrêté.`);
  m.ecouter(choix, 'change', ({ detail: { quoi } }) => {
    if (quoi === 'piste' && arme !== null && choix.piste !== arme) autrePiste(choix.piste);
    if (quoi === 'lot' || quoi === 'plusieurs') dire_etat();
  });
  m.ajouter(karma.sur('change', (c) => {
    if (c.portee === 'transport') {
      if (c.valeur.joue) vuJoue = true;
      else if (vuJoue && horloge?.joue) { perdu = true; desarmer('Le FM-1 s’est arrêté : enregistrement arrêté.'); }
    }
    if (c.portee === 'global' && (c.id === G_DIR || c.id === G_ENJAMBEE)) lireSens();
    if (c.portee === 'tout' || c.portee === 'selection') lireSens();
    if (arme !== null && (c.portee === 'selection' || c.portee === 'tout') && karma.etat.selection !== arme) autrePiste(karma.etat.selection);
    else if (arme !== null && (c.portee === 'global' || c.portee === 'param' || c.portee === 'tout') && pret(ctx)) {
      const non = refus(arme);
      if (non) { desarmer(''); ctx.dire(`${non} Enregistrement arrêté.`, 'erreur'); }
    }
    if (c.portee !== 'pas') dire_etat();
  }));
  m.ajouter(pont.sur('midi', ({ source, octets, heure }) => {
    if (source === 'clavier') duClavier(octets, heure ?? Date.now());
    else if (source === 'fm1') {
      const [statut, d1, d2] = octets;
      if ((statut & 0xF0) === 0x90 && d2 && (statut & 0x0F) === canalPiste(ctx, BATT)) allumer(voieDeNote(d1));
    }
  }));
  // Sans heure exacte, la tête vient du jumeau (approximative) ; les sons qu'il joue allument les pads.
  let fin = null;
  let essai = 0;
  const suivre = () => {
    if (!ctx.jumeau) { essai = setTimeout(suivre, 300); return; }
    fin = ctx.jumeau.sur('etat', (e) => {
      jumeauPas = [0, 1, 2, 3].map((t) => (e.joue ? e.pas[t] : null));
      if (!tetes()) { e.notes?.[BATT]?.forEach(allumer); dessinerTetes(); }
    });
  };
  suivre();
  m.ajouter(() => { clearTimeout(essai); fin?.(); });

  // Sans nouvelle de l'horloge pendant l'enregistrement, on arrête et on le dit.
  const garde = setInterval(() => {
    if (arme === null) return;
    const muette = horloge?.joue ? !vivante() : Date.now() - armeDepuis > 2000;
    if (muette) { prise.arreter(-Infinity); desarmer('Horloge perdue : enregistrement arrêté.'); }
    else if (!karma.etat.transport.joue && Date.now() - armeDepuis > 2000) desarmer('Le FM-1 ne joue pas : enregistrement arrêté.');
  }, 200);
  m.ajouter(() => clearInterval(garde));

  lireSens();
  dire_etat();

  return {
    detruire() {
      detruit = true;
      clearTimeout(reprend);
      desarmer('');
      viderAttente();
      ctx.enregistrement = false;
      boucle = false;
      lacher.forEach(clearTimeout);
      eteindre.forEach(clearTimeout);
      for (const v of VOIES_BATTERIE) notes.lacher(v.note, BATT);
      m.finir();
      composants.forEach((c) => c.detruire());
      el.remove();
    },
  };
}
