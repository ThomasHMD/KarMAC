// SPDX-License-Identifier: GPL-3.0-only
// « Enregistrer le son » en WAV : le bouton de la barre et son menu. « La chanson, d'un coup » et « Piste par piste »
// n'écoutent rien : le Mac les calcule (jumeau/rendu.js) et l'appli écrit les fichiers (Enregistreur.swift). Quand le Mac ne
// peut pas calculer la boucle (raisonDeJouer), la page mène le « piste par piste » (Mute, lecture, attente) pendant que
// l'appli écoute le FM-1. Rien à voir avec l'enregistrement des notes du séquenceur.
import { refaireSiChange, poserTexte } from '../texte.js';
import { CMD } from '../karma.js';
import { duree as dureeChanson, relireTout, resumer, vides } from '../chanson.js';
import { copieExacte, wasmDe } from '../jumeau/jumeau.js';
import { TAUX, direVides, fondDe, lireSource, sonne, texturesAutour, textureDe } from '../jumeau/rendu.js';
import { grille } from './sequenceur-temps.js';
import { borne, feuille, h, menage, pret } from './jeu-commun.js';
import { info, lier } from './bulle.js';

const BOUCLES = [1, 2, 4, 8];
const MUTES = 'fm1.wav-mutes';          // ce qui reste à remettre si le FM-1 part en route
const G_GEN = 83;
const G_DERIVE = 84;
const G_GEN_BATTERIE = 91;
const G_CHAOS = 94;
const G_SWING = 1;
const G_SYNC = 13;                      // 1 = USB
const G_DUST = 27;
const QUEUE = 3;                        // secondes comptées par passe pour la traîne et les réglages
const STEMS = 'HOME tenu, AUDIO, USB AUDIO';
const SECONDES = [0, 5, 10, 15];        // à garder avant et après la chanson
const UNE_HEURE = 3600;
const BLANCS = 'fm1.wav-blancs';        // le dernier choix, {avant, apres}
const CHANSON = 'fm1.chanson';          // la chanson en cours, {nom, titre} (morceaux.js)
const VIDE = 'La séquence est vide : pose des notes, ou retire les Mute.';
const TEXTURES = { 1: 'le vinyle', 2: 'la bande', 3: 'la pluie', 4: 'le vent', 5: 'la radio', 6: 'la pièce', 7: 'USR1', 8: 'USR2', 9: 'USR3', 10: 'USR4' };
const [G_TEMPO, G_TEXTURE, G_TEXTURE_NIVEAU] = [0, 37, 38];
const SANS_USR = 'Tes sons USR1 à USR4 n’y sont pas : le Mac ne les a pas.';
const attendre = (ms) => new Promise((r) => setTimeout(r, ms));
export const temps = (s) => `${Math.floor(s / 60)}:${String(Math.round(s) % 60).padStart(2, '0')}`;
const nomMoteur = (m) => (m ? m[0] + m.slice(1).toLowerCase() : 'Synthé');
const nomDePiste = (t, moteur) => `${t + 1} ${t === 3 ? 'Batterie' : nomMoteur(moteur)}`;
const lireMemoire = (cle) => { try { return JSON.parse(globalThis.localStorage?.getItem(cle)); } catch { return null; } };
const garder = (cle, v) => { try { if (v) globalThis.localStorage?.setItem(cle, JSON.stringify(v)); else globalThis.localStorage?.removeItem(cle); } catch { /* sans mémoire : tant pis */ } };
const memoire = { lire: () => lireMemoire(MUTES), ecrire: (v) => garder(MUTES, v) };
const phrase = (l) => (l.length > 1 ? `${l.slice(0, -1).join(', ')} et ${l.at(-1)}` : l[0]);

export function monter(racine, ctx) {
  feuille(new URL('./wav.css', import.meta.url));
  const { karma, pont, dire } = ctx;
  const m = menage();
  const appeler = (nom, args) => pont.appeler(nom, args);
  let etat = null;                      // le dernier `etat` du pont : etat.wav
  let boucles = 2;
  let serie = null;                     // {annule} pendant un « piste par piste » ou une chanson d'un coup
  const blancs = { avant: 0, apres: 0 };
  for (const cote of ['avant', 'apres']) { const v = lireMemoire(BLANCS)?.[cote]; if (SECONDES.includes(v)) blancs[cote] = v; }
  let vue = null;                       // la chanson telle que lue à l'arrêt : {duree, manquent, textes, sansUsr}
  let aVoir = false;                    // le menu est ouvert et la chanson a pu changer
  let dite = 0;                         // dernière prise annoncée
  let remise = false;

  /* ---- la barre ---- */
  const libelle = h('span', { class: 'wav-lib' }, 'WAV');
  const bouton = h('button', { type: 'button', class: 'btn wav-bouton', popovertarget: 'wav-menu', 'aria-label': 'Enregistrer le son en WAV' },
    h('span', { class: 'wav-rond', 'aria-hidden': 'true' }), libelle);
  lier(bouton, 'wav', { bouton: false });
  racine.append(bouton);
  bouton.addEventListener('click', (e) => {
    if (etat?.wav.mode !== 'direct') return;
    e.preventDefault();                  // l'arrêt ne doit pas ouvrir le menu, même si l'état change pendant ce clic
    appeler('wav.arreter').catch((e) => dire(e.message, 'erreur'));
  });

  /* ---- le menu ---- */
  const pourquoi = h('p', { class: 'wav-alerte', role: 'status' });
  const direct = h('button', { type: 'button', class: 'btn wav-direct', onclick: () => jouer() }, 'Ce que je joue');
  const ditDirect = h('p', {});
  const parPiste = h('button', { type: 'button', class: 'btn wav-serie', onclick: () => pisteParPiste() }, 'Piste par piste');
  const ditSerie = h('p', {});
  const choix = (nom, titre, valeurs, coche, unite, choisir) => h('fieldset', { class: `wav-choix ${nom}`, 'aria-labelledby': `${nom}-titre` }, h('span', { id: `${nom}-titre`, class: 'wav-choix-titre' }, titre), ...valeurs.map((n) => {
    const r = h('input', { type: 'radio', name: nom, value: n });
    r.checked = n === coche;
    r.addEventListener('change', () => { choisir(n); dessiner(); });
    return h('label', {}, r, h('span', {}, n && unite ? `${n} ${unite}` : String(n)));
  }));
  const choixBoucles = choix('wav-boucles', 'Boucles', BOUCLES, boucles, '', (n) => { boucles = n; });
  const choixBlanc = (cote, titre) => choix(`wav-${cote}`, titre, SECONDES, blancs[cote], 's', (n) => { blancs[cote] = n; garder(BLANCS, blancs); });
  const [choixAvant, choixApres] = [choixBlanc('avant', 'Avant'), choixBlanc('apres', 'Après')];
  const dUnCoup = h('button', { type: 'button', class: 'btn wav-chanson', onclick: () => chansonDUnCoup() }, 'La chanson, d’un coup');
  const ditChanson = h('p', {});
  const ditBlancs = h('p', { class: 'wav-dit-blancs' });
  const dureeTotale = h('small', { class: 'wav-total' });
  const duree = h('small', { class: 'wav-duree' });
  const liste = h('ul', { class: 'wav-prises' });
  const vide = h('p', { class: 'wav-vide' }, 'Aucune pour l’instant.');
  const cheminDossier = h('span', { class: 'wav-chemin' });
  const ligneDossier = h('div', { class: 'wav-dossier' }, h('span', {}, 'Enregistrés dans ', cheminDossier), h('button', { type: 'button', class: 'btn mini wav-changer', 'aria-label': 'Changer le dossier des enregistrements', onclick: () => changerDossier() }, 'Changer…'));
  const menu = h('div', { id: 'wav-menu', class: 'menu-ranger menu-wav', popover: 'auto', role: 'dialog', 'aria-label': 'Enregistrer le son' },
    h('h2', {}, 'Enregistrer le son (WAV)'), pourquoi,
    h('section', {}, direct, ditDirect),
    h('section', {}, dUnCoup, ditChanson, h('div', { class: 'wav-reglage wav-blancs' }, choixAvant, choixApres, dureeTotale), ditBlancs),
    h('section', {}, parPiste, ditSerie, h('div', { class: 'wav-reglage' }, choixBoucles, duree)),
    h('div', { class: 'wav-tete' }, h('h3', {}, 'Dernières prises'), h('button', { type: 'button', class: 'btn mini', onclick: () => montrer('') }, 'Ouvrir le dossier')),
    vide, liste, ligneDossier);
  document.body.append(menu);
  menu.addEventListener('toggle', (e) => { if (e.newState === 'open') { aVoir = true; dessiner(); relireListe(); } });
  const fermer = () => { if (menu.matches(':popover-open')) menu.hidePopover(); };

  const montrer = (nom) => appeler('wav.montrer', { nom }).catch((e) => dire(e.message, 'erreur'));
  async function relireListe() {
    const prises = await appeler('wav.prises').catch(() => []);
    vide.hidden = prises.length > 0;
    refaireSiChange(liste, prises.map((p) => [p.nom, p.duree]), () => prises.map((p) => h('li', {},
      h('span', { class: 'wav-nom' }, p.nom), h('span', { class: 'wav-long' }, temps(p.duree)),
      h('button', { type: 'button', class: 'btn mini', onclick: () => montrer(p.nom) }, 'Montrer dans le Finder'))));
  }

  async function changerDossier() {
    try {
      const r = await appeler('wav.dossier.choisir');
      if (r.annule) return;
      dire(`Les enregistrements vont maintenant dans ${r.dossier}.`, 'ok');
      relireListe();
    } catch (e) { dire(e.message, 'erreur'); }
  }

  /* ---- ce que la séquence a à jouer ---- */
  const piste = (t) => karma.etat.pistes[t];
  const longueur = (t) => borne(piste(t).params[29] ?? 16, 1, karma.etat.machine?.nstep ?? 64);
  function aJouer(t) {
    const p = piste(t);
    const generateur = t === 3 ? karma.etat.globaux[G_GEN_BATTERIE]
      : karma.etat.selection === t ? karma.etat.globaux[G_GEN] : karma.etat.generateurs?.[t];
    return Boolean(generateur) || p.pas.slice(0, longueur(t)).some((x) => (t === 3 ? x?.voies?.some((v) => v.actif) : x?.temps === 'note' && x.notes.length));
  }
  // Un générateur qui dérive ne rejoue jamais deux fois pareil : les fichiers ne se superposeront pas tout à fait.
  const change = (t) => (t === 3 ? karma.etat.globaux[G_GEN_BATTERIE] > 0 && karma.etat.globaux[G_CHAOS] > 0
    : (karma.etat.selection === t ? karma.etat.globaux[G_GEN] : karma.etat.generateurs?.[t]) > 0 && karma.etat.globaux[G_DERIVE] > 0);
  const pistesAJouer = () => [0, 1, 2, 3].filter((t) => !piste(t).muet && aJouer(t));
  // Impulsions (24 par temps) d'un tour de la plus longue piste.
  const tour = (liste) => Math.max(0, ...liste.map((t) => longueur(t) * grille({ division: piste(t).params[30] ?? 2, swingGeneral: karma.etat.globaux[G_SWING] ?? 0 }).u));
  const bpm = () => (etat?.tempo.synchro ? etat.tempo.bpm : karma.etat.globaux[0]) || 120;
  const secondes = (impulsions) => (impulsions * 60) / (bpm() * 24);

  const refusCommun = () => (ctx.enregistrement ? 'Le séquenceur enregistre des notes. Arrête-le d’abord.'
    : ctx.morceaux?.enCours || etat.temoin ? 'Une écriture dans le FM-1 n’est pas finie.' : '');
  // Le Mac calcule la boucle, sauf ce qu'il n'a pas : là, le FM-1 la joue. '' : il a tout.
  const nomDuKit = (v) => { const kits = karma.desc(3, karma.etat.machine.pE0); return kits?.noms?.[v - kits.min] ?? ''; };
  function raisonDeJouer() {
    const { version, pE0 } = karma.etat.machine;
    if (!copieExacte(version)) return `Le Mac ne sait pas encore calculer ${version.replace(/^FELUCCA /, '')}`;
    const usr = pistesAJouer().some((t) => (t === 3 ? nomDuKit(piste(t).params[pE0]).startsWith('USR') : piste(t).nomMoteur === 'SAMPLE'));
    return usr || (karma.etat.globaux[G_TEXTURE] >= 7 && karma.etat.globaux[G_TEXTURE_NIVEAU] > 0) ? 'Le Mac n’a pas tes sons USR1 à USR4' : '';
  }
  const TROP_LONG = 'La séquence est trop longue : une heure au plus. Choisis moins de boucles.';
  function refusSerie() {
    if (!etat.connecte || !karma.etat.pret) return 'Branche le FM-1.';
    const refus = refusCommun() || (karma.etat.pistes.some((p) => p.solo) ? 'Un solo est actif sur le FM-1 : coupe-le d’abord.' : !pistesAJouer().length ? VIDE : '');
    if (refus || !raisonDeJouer()) return refus || (etat.wav.mode ? 'Un enregistrement est en cours.' : secondes(boucles * tour(pistesAJouer())) > UNE_HEURE ? TROP_LONG : '');
    if (etat.wav.stems) return `Le FM-1 est réglé sur STEMS : « Ce que je joue » sépare déjà les pistes. Pour revenir : ${STEMS}.`;
    return etat.tempo.possible && etat.wav.possible ? '' : 'Branche le FM-1.';
  }

  /* ---- ce que je joue ---- */
  async function jouer() {
    if (direct.getAttribute('aria-disabled') === 'true') return;
    fermer();
    try {
      await appeler('wav.direct', { noms: [0, 1, 2].map((t) => nomMoteur(piste(t)?.nomMoteur)) });
    } catch (e) { dire(e.message, 'erreur'); }
  }

  /* ---- piste par piste, jouée par le FM-1 ---- */
  function annoncer({ nom, duree: s, avis }) {
    dire(`Enregistré : ${nom} (${temps(s)}).${avis ? ` ${avis}` : ''}`, 'ok', { libelle: 'Montrer', faire: () => montrer(nom) });
    if (menu.matches(':popover-open')) relireListe();
  }

  // La fenêtre d'attente des deux longs travaux : un titre qui dit où on en est, une barre, « Annuler ». Ni ⌘Z ni notes.
  function ouvrirAttente({ texte, max, moi, couper }) {
    const titre = h('h2', { id: 'wav-titre' }, 'Préparation…');
    const barre = h('progress', { max, 'aria-labelledby': 'wav-titre' });
    const annuler = h('button', { type: 'button', class: 'btn wav-annuler', autofocus: true }, 'Annuler');
    const boite = h('dialog', { class: 'confirmation wav-attente', closedby: 'none', 'aria-labelledby': 'wav-titre' }, titre, barre, h('p', {}, texte), annuler);
    const arreter = () => {
      if (moi.annule) return;
      moi.annule = true;
      annuler.disabled = true;
      poserTexte(titre, 'Annulation…');
      couper();
    };
    annuler.addEventListener('click', arreter);
    ctx.arreterSerie = arreter;                      // la télécommande
    boite.addEventListener('cancel', (e) => { e.preventDefault(); arreter(); });
    boite.addEventListener('keydown', (e) => { e.stopPropagation(); if (!['Tab', 'Enter', ' ', 'Escape'].includes(e.key)) e.preventDefault(); });
    document.body.append(boite);
    boite.showModal();
    return {
      barre, trop: () => { annuler.disabled = true; },      // trop tard pour annuler
      dire: (t) => { if (!moi.annule) poserTexte(titre, t); },
      fermer() { boite.close(); boite.remove(); ctx.arreterSerie = null; },
    };
  }

  // L'appli écrit SYNC juste après avoir répondu : la machine doit suivre l'horloge avant le premier départ.
  async function suivreHorloge() {
    await appeler('tempo.synchro', { synchro: true });
    const fin = performance.now() + 1500;
    while (performance.now() < fin) {
      const r = await karma.sysex(CMD.GET, [1, G_SYNC]);
      if (r[2] + r[3] * 128 - 8192 === 1) return;
      await attendre(40);
    }
  }
  const muets = () => karma.etat.pistes.map((p) => p.muet);
  async function couper(voulu, avant) {
    memoire.ecrire({ avant, pose: voulu });          // noté avant : une coupure en route se rattrape
    voulu.forEach((x, t) => { if (piste(t).muet !== x) karma.mixer(t, { muet: x }); });
    await karma.vider();
  }
  // Remet les Mute d'avant, sur les pistes qui ont encore le nôtre. Sans FM-1 : gardé pour son retour.
  async function remettre() {
    const note = memoire.lire();
    if (!note || remise || !pret(ctx) || !karma.etat.pret) return false;
    remise = true;
    try {
      note.avant.forEach((x, t) => { if (piste(t).muet === note.pose[t] && piste(t).muet !== x) karma.mixer(t, { muet: x }); });
      await karma.vider();
      if (!karma.etat.connecte) return false;
      memoire.ecrire(null);
      return true;
    } catch { return false; } finally { remise = false; }
  }

  ctx.pisteParPiste = () => pisteParPiste();          // la télécommande
  function pisteParPiste() {
    if (serie || refusSerie()) return undefined;
    fermer();
    return raisonDeJouer() ? pistesJouees() : pistesCalculees();
  }
  async function pistesJouees() {
    const pistes = pistesAJouer();
    const passes = [...pistes.map((t) => ({ t, nom: nomDePiste(t, piste(t).nomMoteur) })), { t: null, nom: 'Mix' }];
    const impulsions = boucles * tour(pistes);
    const avant = muets();
    const synchroAvant = etat.tempo.synchro;
    const moi = (serie = { annule: false });
    ctx.wavEnSerie = true;                           // la copie en direct attend : elle garderait les Mute du moment

    const attente = ouvrirAttente({
      texte: `${passes.length} passages, ${temps(passes.length * (secondes(impulsions) + QUEUE))} environ. Ne joue pas et ne touche pas au FM-1 pendant ce temps.`, max: passes.length, moi,
      couper() {
        appeler('wav.annuler').catch(() => {});
        appeler('tempo.lecture', { joue: false }).catch(() => {});
      },
    });
    const { barre } = attente;
    barre.value = 0;

    let faites = 0;
    let echec = null;
    let resultat = null;
    let minuterie = 0;
    try {
      if (!await ctx.lecture.arreter()) throw new Error('Le FM-1 joue encore : arrête-le, puis recommence.');
      if (!synchroAvant) await suivreHorloge();
      await appeler('wav.serie.debut');
      for (const [i, passe] of passes.entries()) {
        if (moi.annule) break;
        attente.dire(`Passage ${i + 1} sur ${passes.length} : ${passe.t === null ? 'le mix' : `piste ${passe.nom[0]}, ${passe.nom.slice(2)}`}`);
        barre.value = i;
        await couper(avant.map((x, t) => (passe.t === null ? x : t !== passe.t)), avant);
        await appeler('wav.passe.debut', { impulsions });
        if (moi.annule) break;
        const enchainements = karma.etat.enchainements;
        await appeler('tempo.lecture', { joue: true });
        const depart = performance.now();
        minuterie = setInterval(() => { barre.value = i + Math.min(0.95, (performance.now() - depart) / 1000 / (secondes(impulsions) + 1)); }, 200);
        await appeler('wav.passe.jouer', { nom: passe.nom });
        clearInterval(minuterie);
        await appeler('tempo.lecture', { joue: false });
        await karma.vider();
        // en SONG, chaque passage jouerait la chanson, avec ses Mute à elle : les fichiers ne seraient pas des pistes
        if (karma.etat.enchainements !== enchainements) throw new Error('Le FM-1 est en SONG : repasse en LOOP (HOME, SAVE, puis OCT−), puis recommence.');
        faites++;
      }
    } catch (e) {
      echec = e.message;
    }
    clearInterval(minuterie);
    try {
      await appeler('tempo.lecture', { joue: false }).catch(() => {});
      if (moi.annule) await appeler('wav.annuler');
      else if (faites) {
        attente.dire('Écriture des fichiers…');
        const coupe = echec ? `${echec} ${faites > 1 ? `Seuls les ${faites} premiers passages sont gardés.` : 'Seul le premier passage est gardé.'}` : undefined;
        resultat = await appeler('wav.serie.fin', coupe ? { avis: coupe } : {});
      } else await appeler('wav.annuler');
    } catch (e) {
      echec = e.message;
      await appeler('wav.annuler').catch(() => {});
    }
    try {
      await remettre();
      // Même FM-1 débranché : l'appli retient le choix et rend au FM-1 son réglage à son retour.
      if (!synchroAvant) await appeler('tempo.synchro', { synchro: false });
    } catch (e) { echec ??= e.message; }
    attente.fermer();
    serie = null;
    ctx.wavEnSerie = false;
    if (resultat) annoncer(resultat);
    else if (moi.annule) dire('Enregistrement annulé. Les pistes sont comme avant.');
    else if (echec) dire(echec, 'erreur');
    if (memoire.lire()) dire('Les Mute seront remis dès que le FM-1 sera rebranché.', 'info');
  }

  /* ---- ce que le Mac calcule ---- */
  const macBat = () => (etat.tempo.synchro ? etat.tempo.bpm : null);
  function refusChanson() {
    if (!etat.connecte || !karma.etat.pret) return 'Branche le FM-1.';
    if (etat.wav.mode) return 'Un enregistrement est en cours.';
    if (refusCommun()) return refusCommun();
    const { version } = karma.etat.machine;
    if (!copieExacte(version)) return `Pas encore possible avec ${version.replace(/^FELUCCA /, '')}.`;
    if (vue?.manquent.length) return `${direVides(vue.manquent)} ${vue.manquent.length > 1 ? 'Remplis-les ou enlève-les' : 'Remplis-la ou enlève-la'} de l’ordre, dans Chanson.`;
    if (vue && blancs.avant + vue.duree + blancs.apres > UNE_HEURE) return 'La chanson est trop longue : une heure au plus.';
    return '';
  }

  // Les sons enregistrés dans le FM-1 (USR1 à USR4) ne sont pas lus : une chanson qui s'en sert les aurait en moins.
  const sonUsr = (p, t) => (t === 3 ? nomDuKit(p.kit).startsWith('USR') : karma.etat.machine.moteurs[p.moteur] === 'SAMPLE');
  function sansUsr({ parties, ordre, resumes }, autour) {
    return ordre.blocs.some(({ partie }) => resumes[partie - 1]?.pistes.some((p, t) => !p.muet && sonUsr(p, t)) || textureDe(parties[partie - 1])[G_TEXTURE] >= 7) || (blancs.avant && autour.avant[G_TEXTURE] >= 7) || (blancs.apres && autour.apres[G_TEXTURE] >= 7);
  }

  // Ce qu'on entend dans les secondes d'avant et d'après, et pendant la chanson si ce n'est pas la même chose.
  function direTextures({ parties, ordre }, autour) {
    const nom = (t) => (sonne(t) ? TEXTURES[t[G_TEXTURE]] : '');
    const [avant, apres] = [nom(autour.avant), nom(autour.apres)];
    if (!avant && !apres) return 'Avant et après, rien ne sonne. Pour y entendre la pluie ou le vent, choisis une Texture.';
    const quoi = (n) => (n ? `on entend ${n}` : 'rien ne sonne');
    const dehors = avant === apres ? `Avant et après, ${quoi(avant)}.` : `Avant, ${quoi(avant)}. Après, ${quoi(apres)}.`;
    const dedans = [...new Set(ordre.blocs.map((b) => nom(textureDe(parties[b.partie - 1]))))];
    return dedans.length === 1 && dedans[0] === avant && avant === apres ? dehors
      : `${dehors} Pendant la chanson : ${phrase(dedans.filter(Boolean)) ?? 'pas de texture'}.`;
  }

  // À l'arrêt seulement : lire la mémoire du FM-1 en lecture fait craquer le son. Seul ce qui a changé est relu.
  const connus = new Map();
  let regarde = false;
  async function regarder() {
    if (regarde || !aVoir || !menu.matches(':popover-open') || ctx.lecture.joue || !etat.connecte || !karma.etat.pret || refusCommun()) return;
    regarde = true;
    aVoir = false;
    try {
      const { boucles: [ta, ...parties], ordre } = await relireTout(karma, connus);
      const resumes = parties.map(resumer);
      const c = { boucle: { objet: ta }, parties, ordre, resumes };
      const manquent = vides(ordre, resumes);
      const autour = manquent.length ? null : texturesAutour(c);
      vue = { c, manquent, autour, duree: dureeChanson(ordre, resumes, macBat() ?? resumer(ta).bpm) };
    } catch (e) {
      vue = null;
      console.info('wav', e);
    } finally { regarde = false; }
    dessiner();
  }

  // Le calcul se fait hors du fil de la page ; chaque bloc attend que l'appli ait pris le précédent.
  function calculer(source, wasm, { nom, options, passes, voies }, { moi, attente }) {
    const { promise, resolve, reject } = Promise.withResolvers();
    const worker = new Worker(new URL('../jumeau/rendu-worker.js', import.meta.url), { type: 'module' });
    moi.couper = () => reject(new Error('annulé'));
    worker.addEventListener('error', () => reject(new Error('Le calcul s’est arrêté. Recommence.')));
    worker.addEventListener('message', async ({ data }) => {
      try {
        if (moi.annule) return;
        if (data.erreur) throw new Error(data.erreur);
        if (data.part !== undefined) { attente.barre.value = data.part; return; }
        if (data.fini) { resolve(); return; }
        if (data.trames) {
          moi.ouvert = true;
          await appeler('wav.calcul.debut', { nom, taux: TAUX, canaux: 2, trames: data.trames, ...(voies && { voies }) });
          attente.dire(voies ? 'Écriture des fichiers…' : 'Écriture du fichier…');
        } else await appeler('wav.calcul.bloc', { octets: data.octets });
        worker.postMessage({ suite: true });
      } catch (e) { reject(e); }
    });
    worker.postMessage({ wasm, source, passes, options: { ...options, graine: Math.floor(Math.random() * 0xFFFFFFFF) + 1 } });
    return promise.finally(() => worker.terminate());
  }

  // Lit le FM-1 à l'arrêt, calcule, fait écrire. `preparer(source)` -> ce que veut `calculer`, et `manque` : sans les sons USR.
  async function faireCalculer(texte, preparer) {
    const moi = (serie = { annule: false, ouvert: false, couper: null });
    ctx.wavEnSerie = true;                           // la copie en direct attend la fin de la lecture
    const attente = ouvrirAttente({ texte, max: 1, moi, couper: () => moi.couper?.() });
    let echec = '';
    let resultat = null;
    let manque = false;
    const stop = () => { if (moi.annule) throw new Error('annulé'); };
    try {
      if (!await ctx.lecture.arreter()) throw new Error('Le FM-1 joue encore : arrête-le, puis recommence.');
      stop();
      attente.dire('Je lis le FM-1…');
      const [source, wasm] = await Promise.all([lireSource(karma, { bpm: macBat() }), wasmDe(karma.etat.machine.version)]);
      stop();
      const travail = preparer(source);
      manque = travail.manque;
      attente.dire('Calcul…');
      await calculer(source, wasm, travail, { moi, attente });
      stop();
      attente.trop();
      resultat = await appeler('wav.calcul.fin');
    } catch (e) {
      if (!moi.annule) echec = karma.etat.connecte || moi.ouvert ? e.message : 'Branche le FM-1.';
    }
    if (!resultat && moi.ouvert) await appeler('wav.annuler').catch(() => {});
    attente.fermer();
    serie = null;
    ctx.wavEnSerie = false;
    if (resultat) annoncer({ ...resultat, avis: [resultat.avis, manque && SANS_USR].filter(Boolean).join(' ') });
    else if (echec) dire(echec, 'erreur');
    else dire('Annulé. Aucun fichier n’est gardé.');
  }

  ctx.chansonDUnCoup = () => chansonDUnCoup();        // la télécommande
  function chansonDUnCoup() {
    if (serie || refusChanson()) return undefined;
    fermer();
    return faireCalculer('Le Mac calcule la chanson. Le FM-1 ne joue pas.', (source) => {
      const resumes = source.parties.map(resumer);
      const manquent = vides(source.ordre, resumes);
      if (manquent.length) throw new Error(direVides(manquent));
      return { nom: lireMemoire(CHANSON)?.titre || 'Chanson', options: { ...blancs }, manque: sansUsr({ ...source, resumes }, texturesAutour(source)) };
    });
  }

  // Ce qui joue se lit dans la boucle relue à l'arrêt : en SONG, l'écran peut montrer encore celle qui jouait.
  function pistesCalculees() {
    return faireCalculer('Le Mac calcule chaque piste. Le FM-1 ne joue pas.', ({ boucle: { objet, globaux } }) => {
      const quatre = resumer(objet).pistes;
      const joue = ({ muet, pas }, t) => !muet && ((t === 3 ? globaux.communs[G_GEN_BATTERIE] : globaux.pistes[t][G_GEN]) > 0 || pas.some((x) => x && (t === 3 || !x.liaison)));
      const pistes = [0, 1, 2, 3].filter((t) => joue(quatre[t], t));
      if (!pistes.length) throw new Error(VIDE);
      const texture = textureDe(objet);
      if (pistes.some((t) => sonUsr(quatre[t], t)) || (sonne(texture) && texture[G_TEXTURE] >= 7)) throw new Error('Ta boucle se sert de tes sons USR1 à USR4, que le Mac n’a pas. Recommence : le FM-1 la jouera.');
      const fond = fondDe(objet);
      const titre = lireMemoire(CHANSON)?.titre;
      return {
        nom: titre ? `${titre.slice(0, 30).trim()} - pistes` : '',                 // sans titre, l'appli met la date
        options: { impulsions: boucles * Math.max(...pistes.map((t) => quatre[t].impulsions)) },
        voies: [...pistes.map((t) => nomDePiste(t, karma.etat.machine.moteurs[quatre[t].moteur])), ...(fond ? [fond] : []), 'Mix'],
        passes: [...pistes.map((t) => ({ seules: [t] })), ...(fond ? [{ seules: [], fond: true }] : []), null],
      };
    });
  }

  /* ---- affichage ---- */
  function dessiner() {
    if (!etat) return;
    const { wav } = etat;
    const enDirect = wav.mode === 'direct';
    bouton.classList.toggle('actif', enDirect);
    poserTexte(libelle, enDirect ? `■ ${temps(wav.secondes)}` : 'WAV');
    bouton.setAttribute('aria-label', enDirect ? `Arrêter l’enregistrement du son, ${temps(wav.secondes)}` : 'Enregistrer le son en WAV');
    if (enDirect) { bouton.removeAttribute('popovertarget'); fermer(); } else bouton.setAttribute('popovertarget', menu.id);
    info(bouton, enDirect ? 'Arrêter et garder le fichier' : '');
    if (!menu.matches(':popover-open')) return;
    const absent = !etat.connecte || !wav.possible;
    pourquoi.textContent = absent ? 'Branche le FM-1.' : etat.relais.micro === 'refuse' ? 'Micro refusé : autorise KarMAC - FM1 dans Réglages Système > Confidentialité > Micro.' : '';
    griser(direct, absent ? pourquoi.textContent : '');
    poserTexte(ditDirect, `Tout ce que tu joues, jusqu’à ce que tu arrêtes. ${wav.stems ? 'Un fichier par piste, plus le mix.' : `Un seul fichier. Pour un fichier par piste en jouant\u00A0: ${STEMS} sur STEMS.`}`);
    const refus = refusSerie();
    griser(parPiste, refus);
    poserTexte(ditSerie, refus || direPistes());
    ditSerie.classList.toggle('wav-alerte', Boolean(refus) && refus !== 'Branche le FM-1.');
    choixBoucles.disabled = Boolean(refus) && refus !== TROP_LONG;
    const pistes = refus ? [] : pistesAJouer();
    const unTour = refus ? 0 : secondes(boucles * tour(pistes));
    dessinerChanson();
    poserTexte(cheminDossier, wav.dossier ?? '');
    ligneDossier.hidden = !wav.dossier;
    poserTexte(duree, refus ? '' : raisonDeJouer() ? `${temps((pistes.length + 1) * (unTour + QUEUE))} environ` : `${temps(unTour)} ou plus`);
  }
  function direPistes() {
    const raison = raisonDeJouer();
    if (raison) return `${raison} : le FM-1 joue la séquence une fois par piste, un fichier pour chacune, puis le mix.${pistesAJouer().some(change) ? ' Un générateur tourne : chaque passage sera un peu différent.' : ''}`;
    const g = karma.etat.globaux;
    const fond = g[G_TEXTURE] && g[G_TEXTURE_NIVEAU] ? TEXTURES[g[G_TEXTURE]] : g[G_DUST] ? 'le bruit de Dust' : '';
    return `Le Mac calcule un fichier par piste${fond ? `, un pour ${fond}` : ''}, et le mix. Le FM-1 ne joue pas.`;
  }
  function dessinerChanson() {
    const refus = refusChanson();
    griser(dUnCoup, refus);
    poserTexte(ditChanson, refus || 'Le Mac calcule toute la chanson en quelques secondes. Le FM-1 ne joue pas.');
    ditChanson.classList.toggle('wav-alerte', Boolean(refus) && refus !== 'Branche le FM-1.');
    choixAvant.disabled = choixApres.disabled = Boolean(refus);
    const connue = !refus && vue?.autour ? vue : null;
    poserTexte(dureeTotale, refus ? '' : connue ? `${temps(blancs.avant + connue.duree + blancs.apres)}${blancs.apres ? ' en tout' : ' environ'}` : ctx.lecture.joue ? 'Durée connue à l’arrêt' : '');
    poserTexte(ditBlancs, connue ? `${direTextures(connue.c, connue.autour)}${sansUsr(connue.c, connue.autour) ? ` ${SANS_USR}` : ''}` : '');
    regarder();
  }
  function griser(b, raison) {
    if (raison) b.setAttribute('aria-disabled', 'true'); else b.removeAttribute('aria-disabled');
  }

  function fini(f) {
    if (!f || f.n <= dite) return;
    dite = f.n;
    if (f.erreur) dire(f.erreur, 'erreur');
    else annoncer(f);
  }

  m.ajouter(pont.sur('etat', (e) => {
    etat = e;
    dessiner();
    fini(e.wav.fini);
  }));
  // Ce qui change la chanson, ou ce qu'on entend autour : relu, une fois calmé.
  let bientot = 0;
  m.ajouter(karma.sur('change', ({ portee, id }) => {
    if (portee === 'pas' || !menu.matches(':popover-open')) return;
    dessiner();
    if (!['projets', 'tout', 'transport', 'connexion'].includes(portee) && !(portee === 'global' && [G_TEMPO, G_TEXTURE, G_TEXTURE_NIVEAU].includes(id))) return;
    clearTimeout(bientot);
    bientot = setTimeout(() => { aVoir = true; regarder(); }, 400);
  }));
  m.ajouter(() => clearTimeout(bientot));
  // Un FM-1 revenu après une coupure en plein « piste par piste » retrouve ses Mute.
  const rattraper = setInterval(async () => {
    if (!serie && memoire.lire() && await remettre()) dire('Les pistes coupées pour l’enregistrement sont remises.', 'ok');
  }, 1500);
  m.ajouter(() => clearInterval(rattraper));
  return { detruire() { m.finir(); menu.remove(); bouton.remove(); } };
}
