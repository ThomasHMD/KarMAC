// SPDX-License-Identifier: GPL-3.0-only
// « Enregistrer le son » en WAV : le bouton de la barre, son menu, et le « piste par piste » que la page mène (Mute,
// lecture, attente) pendant que l'appli écoute le FM-1 (Enregistreur.swift). Rien à voir avec l'enregistrement des notes
// du séquenceur.
import { refaireSiChange, poserTexte } from '../texte.js';
import { CMD } from '../karma.js';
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
const QUEUE = 3;                        // secondes comptées par passe pour la traîne et les réglages
const STEMS = 'HOME tenu, AUDIO, USB AUDIO';
const attendre = (ms) => new Promise((r) => setTimeout(r, ms));
export const temps = (s) => `${Math.floor(s / 60)}:${String(Math.round(s) % 60).padStart(2, '0')}`;
const nomMoteur = (m) => (m ? m[0] + m.slice(1).toLowerCase() : 'Synthé');
const memoire = {
  lire: () => { try { return JSON.parse(globalThis.localStorage?.getItem(MUTES)); } catch { return null; } },
  ecrire: (v) => { try { if (v) globalThis.localStorage?.setItem(MUTES, JSON.stringify(v)); else globalThis.localStorage?.removeItem(MUTES); } catch { /* sans mémoire : tant pis */ } },
};

export function monter(racine, ctx) {
  feuille(new URL('./wav.css', import.meta.url));
  const { karma, pont, dire } = ctx;
  const m = menage();
  const appeler = (nom, args) => pont.appeler(nom, args);
  let etat = null;                      // le dernier `etat` du pont : etat.wav
  let boucles = 2;
  let serie = null;                     // {annule} pendant un « piste par piste »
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
  const choixBoucles = h('fieldset', { class: 'wav-boucles' }, h('legend', {}, 'Boucles'), ...BOUCLES.map((n) => {
    const r = h('input', { type: 'radio', name: 'wav-boucles', value: n });
    r.checked = n === boucles;
    r.addEventListener('change', () => { boucles = n; dessiner(); });
    return h('label', {}, r, h('span', {}, String(n)));
  }));
  const duree = h('small', { class: 'wav-duree' });
  const liste = h('ul', { class: 'wav-prises' });
  const vide = h('p', { class: 'wav-vide' }, 'Aucune pour l’instant.');
  const menu = h('div', { id: 'wav-menu', class: 'menu-ranger menu-wav', popover: 'auto', role: 'dialog', 'aria-label': 'Enregistrer le son' },
    h('h2', {}, 'Enregistrer le son (WAV)'), pourquoi,
    h('section', {}, direct, ditDirect),
    h('section', {}, parPiste, ditSerie, h('div', { class: 'wav-reglage' }, choixBoucles, duree)),
    h('div', { class: 'wav-tete' }, h('h3', {}, 'Dernières prises'), h('button', { type: 'button', class: 'btn mini', onclick: () => montrer('') }, 'Ouvrir le dossier')),
    vide, liste);
  document.body.append(menu);
  menu.addEventListener('toggle', (e) => { if (e.newState === 'open') { dessiner(); relireListe(); } });
  const fermer = () => { if (menu.matches(':popover-open')) menu.hidePopover(); };

  const montrer = (nom) => appeler('wav.montrer', { nom }).catch((e) => dire(e.message, 'erreur'));
  async function relireListe() {
    const prises = await appeler('wav.prises').catch(() => []);
    vide.hidden = prises.length > 0;
    refaireSiChange(liste, prises.map((p) => [p.nom, p.duree]), () => prises.map((p) => h('li', {},
      h('span', { class: 'wav-nom' }, p.nom), h('span', { class: 'wav-long' }, temps(p.duree)),
      h('button', { type: 'button', class: 'btn mini', onclick: () => montrer(p.nom) }, 'Montrer dans le Finder'))));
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

  function refusSerie() {
    if (etat.wav.stems) return `Le FM-1 est réglé sur STEMS : « Ce que je joue » sépare déjà les pistes. Pour revenir : ${STEMS}.`;
    if (ctx.enregistrement) return 'Le séquenceur enregistre des notes. Arrête-le d’abord.';
    if (ctx.morceaux?.enCours || etat.temoin) return 'Une écriture dans le FM-1 n’est pas finie.';
    if (karma.etat.pistes.some((p) => p.solo)) return 'Un solo est actif sur le FM-1 : coupe-le d’abord.';
    if (!etat.tempo.possible) return 'Branche le FM-1.';
    if (!pistesAJouer().length) return 'La séquence est vide : pose des notes, ou retire les Mute.';
    return '';
  }

  /* ---- ce que je joue ---- */
  async function jouer() {
    if (direct.getAttribute('aria-disabled') === 'true') return;
    fermer();
    try {
      await appeler('wav.direct', { noms: [0, 1, 2].map((t) => nomMoteur(piste(t)?.nomMoteur)) });
    } catch (e) { dire(e.message, 'erreur'); }
  }

  /* ---- piste par piste ---- */
  function annoncer({ nom, duree: s, avis }) {
    dire(`Enregistré : ${nom} (${temps(s)}).${avis ? ` ${avis}` : ''}`, 'ok', { libelle: 'Montrer', faire: () => montrer(nom) });
    if (menu.matches(':popover-open')) relireListe();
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
  async function pisteParPiste() {
    if (serie || refusSerie()) return;
    fermer();
    const pistes = pistesAJouer();
    const passes = [...pistes.map((t) => ({ t, nom: `${t + 1} ${t === 3 ? 'Batterie' : nomMoteur(piste(t).nomMoteur)}` })), { t: null, nom: 'Mix' }];
    const impulsions = boucles * tour(pistes);
    const avant = muets();
    const synchroAvant = etat.tempo.synchro;
    const moi = (serie = { annule: false });
    ctx.wavEnSerie = true;                           // la copie en direct attend : elle garderait les Mute du moment

    const titre = h('h2', { id: 'wav-titre' }, 'Préparation…');
    const barre = h('progress', { max: passes.length, value: 0, 'aria-labelledby': 'wav-titre' });
    const annuler = h('button', { type: 'button', class: 'btn wav-annuler', autofocus: true }, 'Annuler');
    const boite = h('dialog', { class: 'confirmation wav-attente', closedby: 'none', 'aria-labelledby': 'wav-titre' },
      titre, barre, h('p', {}, `${passes.length} passages, ${temps(passes.length * (secondes(impulsions) + QUEUE))} environ. Ne joue pas et ne touche pas au FM-1 pendant ce temps.`), annuler);
    const arreter = () => {
      if (moi.annule) return;
      moi.annule = true;
      annuler.disabled = true;
      poserTexte(titre, 'Annulation…');
      appeler('wav.annuler').catch(() => {});
      appeler('tempo.lecture', { joue: false }).catch(() => {});
    };
    annuler.addEventListener('click', arreter);
    ctx.arreterSerie = arreter;                      // la télécommande
    boite.addEventListener('cancel', (e) => { e.preventDefault(); arreter(); });
    // ni ⌘Z ni notes pendant ce temps
    boite.addEventListener('keydown', (e) => { e.stopPropagation(); if (!['Tab', 'Enter', ' ', 'Escape'].includes(e.key)) e.preventDefault(); });
    document.body.append(boite);
    boite.showModal();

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
        poserTexte(titre, `Passage ${i + 1} sur ${passes.length} : ${passe.t === null ? 'le mix' : `piste ${passe.nom[0]}, ${passe.nom.slice(2)}`}`);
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
        poserTexte(titre, 'Écriture des fichiers…');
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
    boite.close();
    boite.remove();
    serie = null;
    ctx.arreterSerie = null;
    ctx.wavEnSerie = false;
    if (resultat) annoncer(resultat);
    else if (moi.annule) dire('Enregistrement annulé. Les pistes sont comme avant.');
    else if (echec) dire(echec, 'erreur');
    if (memoire.lire()) dire('Les Mute seront remis dès que le FM-1 sera rebranché.', 'info');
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
    poserTexte(ditDirect, `Tout ce que tu joues, jusqu’à ce que tu arrêtes. ${wav.stems ? 'Un fichier par piste, plus le mix.' : `Un seul fichier. Pour un fichier par piste en jouant : ${STEMS} sur STEMS.`}`);
    const refus = absent || !karma.etat.pret ? 'Branche le FM-1.' : refusSerie();
    griser(parPiste, refus);
    poserTexte(ditSerie, refus || `L’appli joue la séquence une fois par piste et fait un fichier pour chacune, plus le mix.${pistesAJouer().some(change) ? ' Un générateur tourne : chaque passage sera un peu différent.' : ''}`);
    ditSerie.classList.toggle('wav-alerte', Boolean(refus) && !absent);
    choixBoucles.disabled = Boolean(refus);
    const pistes = refus ? [] : pistesAJouer();
    poserTexte(duree, refus ? '' : `${temps((pistes.length + 1) * (secondes(boucles * tour(pistes)) + QUEUE))} environ`);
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
  m.ajouter(karma.sur('change', ({ portee }) => { if (portee !== 'pas' && menu.matches(':popover-open')) dessiner(); }));
  // Un FM-1 revenu après une coupure en plein « piste par piste » retrouve ses Mute.
  const rattraper = setInterval(async () => {
    if (!serie && memoire.lire() && await remettre()) dire('Les pistes coupées pour l’enregistrement sont remises.', 'ok');
  }, 1500);
  m.ajouter(() => clearInterval(rattraper));
  return { detruire() { m.finir(); menu.remove(); bouton.remove(); } };
}
