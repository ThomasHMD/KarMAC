// SPDX-License-Identifier: GPL-3.0-only
// La fenêtre « Chanson » : les trois places SONG du FM-1, les boucles et l'ordre de
// celle qui est ouverte, les chansons du Mac ; et la page blanche, dans la barre. La lecture, le contrôle et
// l'écriture sont dans ../chanson.js et ../morceaux.js, les cartes et la bande dans ./chanson.js.
// Toute écriture d'une boucle suit le même chemin (operer) : l'état d'avant gardé sur le Mac, l'écriture, la relecture,
// un seul ⌘Z. L'ordre, lui, se règle à l'écran et part en une fois, 2 s après le dernier geste.
import { image } from '../image.js';
import { apresSaisie, refaireSiChange, poserTexte } from '../texte.js';
import {
  FORMAT, NOM_MAX, VERSION, controlerMorceau, ecrirePartie, horsPartie, lirePartie, memeTravail, pageBlanche, pareils,
  avecTempo, ecrireGlobaux, globauxVus, lireGlobaux, photographier, remplacerTravail, sonsDe, tempoDe,
} from '../morceaux.js';
import {
  BLOCS_MAX, FORMAT as CHANSON, VERSION as VERSION_CHANSON, controlerChanson, duree, ecrireOrdre,
  nouvelleChanson, pareilles, photographierChanson, relireTout, remplacerChanson, resumer, vides,
} from '../chanson.js';
import { feuille, griser, h, menage, notesDe, planifier, pret } from './jeu-commun.js';
import { court, info, lier } from './bulle.js';
import { LETTRES, carte, creerBande, minutes } from './chanson.js';
import { choisirOu } from './envoi.js';
import { cartePlace, points } from './places.js';
import { creerPosition, reperer } from './progression.js';
import { memeEmpreinte } from '../karma.js';
import { avecBoucle, blanche, contient, emballerPlace, empreinteBoucle, empreinteDe, grandChangement, lirePlace, memeMorceau, mettreDansPlace, pleine, prolonge, ressemblance, suiteDe } from '../places.js';

const SUITES = { morceau: '.fm1morceau.json', chanson: '.fm1chanson.json' };
const DEBRANCHE = 'Branche le FM-1.';
const ATTENTE_ORDRE = 2000;                 // ms après le dernier geste
const RELIRE = 1500;                        // popup ouverte, à l'arrêt : ce qui a changé sur le FM-1 (une question de 10 ms)
const KIT = 63;                             // le réglage « Kit » de la batterie
const EN_COURS = 'fm1.chanson';             // le nom de la chanson en cours, gardé d'une ouverture à l'autre
const EN_PLACE = 'fm1.places';              // {ouverte, fiches} : la place ouverte, et ce que l'appli a mis dans chacune
const EN_BANDE = 'fm1.bande';             // la dernière chanson vue en SONG, pour qui arrive en pleine lecture
const ATTENTE_MODE = 500;                   // ms : au-delà, Lecture part avec le mode connu
const CALME = 4000;                         // ms sans geste avant de garder la chanson ouverte
const RIEN = { len: 0, crc: 0, data: '' };     // une place vide
const coupee = (e) => /déconnecté|non branché/i.test(e?.message ?? '');
const quand = (iso) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : new Intl.DateTimeFormat('fr-FR', { dateStyle: 'medium', timeStyle: 'short' }).format(d);
};
const listeDe = (mots) => (mots.length > 1 ? `${mots.slice(0, -1).join(', ')} et ${mots.at(-1)}` : mots[0] ?? '');
const copie = (o) => structuredClone(o);
const memeOrdre = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// Une feuille au coin plié : l'icône de « Page blanche » quand la barre est serrée.
function dessinFeuille() {
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 12 16');
  svg.setAttribute('class', 'mx-feuille');
  svg.setAttribute('aria-hidden', 'true');
  const trait = document.createElementNS(NS, 'path');
  trait.setAttribute('d', 'M1 1h6l4 4v10H1zM7 1v4h4');
  svg.append(trait);
  return svg;
}

export function monter(racine, ctx) {
  feuille(new URL('./morceaux.css', import.meta.url));
  feuille(new URL('./chanson.css', import.meta.url));
  const { karma, pont, histoire, dire } = ctx;
  const m = menage();
  const appeler = (nom, args) => pont.appeler(nom, args);
  let tempo = null;                 // état du pont : le tempo est celui du Mac quand Synchro est cochée
  let liste = [];                   // les fichiers « chanson » et « morceau » du dossier, le plus récent d'abord
  const lus = new Map();            // nom -> {empreinte, contenu | erreur}
  let cleBande = '';
  let jouait = false;               // le transport, tel que vu la dernière fois
  let renomme = null;               // nom du fichier en cours de renommage
  let recu = null;                  // fichier qui vient d'arriver
  let enCours = false;
  const branche = () => Boolean(karma.etat.pret) && pret(ctx);

  /* ---- ce que contient le FM-1, tel que relu la dernière fois ---- */
  let boucles = [null, null, null, null, null];      // ta boucle (objet 0), puis A à D (objet ou null)
  let resumes = [null, null, null, null, null];
  let connu = false;
  let ordre = null;                 // l'ordre à l'écran
  let envoye = null;                // l'ordre tel que le FM-1 le porte
  let envoi = Promise.resolve();
  let enVol = false;                // un ordre est en train de partir
  let minuterie = 0;
  let lecture = 0;                  // rang de la dernière relecture demandée
  let bientotLu = 0;
  const connus = new Map();         // les objets déjà lus : seul ce qui change est relu
  // Les trois places SONG. null : pas encore lues, ou un KARMA qui ne les ouvre pas à l'appli (`sansPlaces`).
  let places = null;                // [{utilisee, parties, len, crc, contenu}]
  let cable = 0;                    // change au débranchement : ce qui a été lu avant ne vaut plus
  let sansPlaces = false;
  let ouverte = null;               // le rang de la place ouverte ; null : la chanson en cours n'en a pas
  const enAttente = () => Boolean(ordre && envoye) && !memeOrdre(ordre, envoye);

  /* ---- la barre ---- */
  const bouton = h('button', { type: 'button', class: 'btn mx-bouton', popovertarget: 'mx-menu' }, 'Chanson');
  const vider = h('button', { type: 'button', class: 'btn mx-vider', 'aria-label': 'Page blanche', onclick: () => viderTout() },
    dessinFeuille(), h('span', { class: 'mx-vider-nom' }, 'Page blanche'));
  lier(bouton, 'morceaux', { bouton: false });
  lier(vider, 'page-blanche', { bouton: false });
  racine.append(bouton, vider);

  /* ---- la popup ---- */
  // un rappel de touche, pas un bouton
  const touche = (nom) => h('kbd', { class: 'ch-touche' }, nom);
  const quelle = h('span', { class: 'ch-quelle' });
  const aide = h('button', { type: 'button', class: 'btn mini ch-aide', popovertarget: 'aide-fm1', popovertargetaction: 'show', 'data-fiche': 'songs' }, 'Aide');
  const neuve = h('button', { type: 'button', class: 'btn mx-neuve', onclick: () => nouvelle() }, 'Nouvelle chanson');
  const alerte = h('p', { class: 'mx-debranche', role: 'status' }, 'Branche le FM-1 pour voir et changer tes boucles.');

  const motPlaces = h('p', { class: 'pl-mot', role: 'status' });
  const ulPlaces = h('ul', { class: 'pl-places' });
  const arretPlaces = h('button', { type: 'button', class: 'btn mini pl-arreter', hidden: true, onclick: () => ctx.lecture.arreter() }, '■ Arrêter');
  const zonePlaces = h('section', { class: 'pl-zone', 'aria-labelledby': 'pl-t' }, h('div', { class: 'ch-titre' }, h('h3', { id: 'pl-t' }, 'Dans le FM-1'), motPlaces, arretPlaces), ulPlaces);

  const cartes = h('ul', { class: 'ch-cartes' });
  const titreAtelier = h('h3', { class: 'pl-nom-ouvert' });
  const titreBoucles = h('h4', { id: 'ch-t1', class: 'pl-titre' }, 'Les boucles, à placer dans ta chanson');
  const mienne = h('ul', { class: 'ch-cartes ch-mienne-ici' });
  const regle = h('p', { class: 'pl-regle' }, 'Elle n’entre dans ta chanson que par « Sauver ici ».');

  const bande = creerBande({
    deplacer(de, vers) {
      const blocs = copie(ordre.blocs);
      blocs.splice(vers, 0, ...blocs.splice(de, 1));
      geste('Déplacer un bloc', { ...ordre, blocs });
    },
    regler: (i, mesures) => geste('Changer la durée d’un bloc', { ...ordre, blocs: ordre.blocs.map((b, k) => (k === i ? { ...b, mesures } : { ...b })) }),
    retirer: (i) => geste('Enlever un bloc', { ...ordre, blocs: ordre.blocs.filter((_, k) => k !== i).map(copie) }),
  });
  const statut = h('span', { class: 'ch-statut', role: 'status' });
  const total = h('span', { class: 'ch-total' });
  const ajouts = LETTRES.map((lettre, k) => h('button', {
    type: 'button', class: 'btn ch-ajouter', 'data-lettre': lettre, 'data-partie': k + 1, 'aria-label': `Ajouter la boucle ${lettre}`,
    onclick: () => ajouter(k + 1),
  }, lettre));
  const recommencer = h('input', { type: 'checkbox', id: 'ch-recommencer' });
  recommencer.addEventListener('change', () => geste('Recommencer à la fin', { ...ordre, recommencer: recommencer.checked }));
  const enleverVides = h('button', { type: 'button', class: 'btn mini ch-enlever', onclick: () => enlever() }, 'Enlever ces blocs');
  const texteVides = h('span');
  const avisVides = h('p', { class: 'ch-avis ch-vides' }, texteVides, enleverVides);
  const avisTempo = h('p', { class: 'ch-avis ch-tempos', hidden: true });
  const arreter = h('button', { type: 'button', class: 'btn mini ch-arreter', onclick: () => ctx.lecture.arreter() }, 'Arrêter');
  const motLecture = h('span');
  const avisLecture = h('p', { class: 'ch-avis ch-joue' }, motLecture, arreter);
  const ensuite = h('p', { class: 'ch-ensuite' });
  // Les deux modes de PLAY (LOOP MODE et SONG MODE), d'ici quand KARMA le permet.
  const jouerBoucle = h('button', { type: 'button', class: 'btn pl-jouer', 'data-quoi': 'boucle', onclick: () => jouer(false) }, '▶ Ta boucle');
  const jouerTout = h('button', { type: 'button', class: 'btn pri pl-jouer', 'data-quoi': 'chanson', onclick: () => jouer(true) }, '▶ Toute la chanson');
  const ecouter = h('p', { class: 'ch-ecouter' }, h('b', {}, 'Pour l’entendre en entier, sur le FM-1 :'), ' ', touche('HOME'), ' ', touche('SAVE'), ' ', touche('OCT−'), ' → l’écran dit SONG MODE, puis ', touche('PLAY'), '.');
  const zoneOrdre = h('section', { class: 'ch-zone ch-ordre', 'aria-labelledby': 'ch-t2' },
    h('div', { class: 'ch-titre' }, h('h4', { id: 'ch-t2', class: 'pl-titre' }, 'Ta chanson joue ça, dans cet ordre'), jouerTout, total, statut),
    bande.element,
    h('div', { class: 'ch-reglages' }, h('div', { class: 'ch-ajouts', role: 'group', 'aria-label': 'Ajouter une boucle à la fin' }, h('span', {}, 'Ajouter à la suite'), ...ajouts),
      h('label', { class: 'ch-reprise' }, recommencer, 'Recommencer à la fin'), ensuite),
    avisVides, avisTempo, avisLecture,
    ecouter);

  const champ = h('input', { type: 'text', class: 'mx-champ', id: 'mx-nom', maxlength: NOM_MAX, autocomplete: 'off', spellcheck: 'false', autofocus: true });
  const garde = h('button', { type: 'submit', class: 'btn pri mx-garder-ok' }, 'Garder la chanson');
  const formulaire = h('form', { class: 'mx-garder' }, h('label', { for: 'mx-nom' }, 'Nom'), champ, garde);
  formulaire.addEventListener('submit', (e) => { e.preventDefault(); garderChanson(); });
  const compte = h('small', { class: 'mx-compte' });
  const reunirBouton = h('button', { type: 'button', class: 'btn mini mx-reunir', hidden: true, onclick: () => reunir() });
  court(reunirBouton, 'Une chanson enregistrée plusieurs fois redevient une seule ligne');
  const importer = points('Autres actions pour les chansons du Mac', [{ texte: 'Importer…', classe: 'mx-importer', faire: () => ctx.sauvegardes?.importer?.() }]);
  const vide = h('p', { class: 'mx-vide' }, 'Rien pour l’instant.');
  const ul = h('ul', { class: 'mx-liste' });
  const zoneMac = h('section', { class: 'ch-zone ch-mac', 'aria-labelledby': 'ch-t3' },
    h('div', { class: 'ch-titre' }, h('h3', { id: 'ch-t3' }, 'Sur le Mac ', compte), reunirBouton, importer),
    formulaire, vide, ul);

  const zoneAtelier = h('div', { class: 'pl-atelier' }, titreAtelier,
    h('section', { class: 'ch-zone', 'aria-labelledby': 'ch-t1' }, h('div', { class: 'ch-titre' }, titreBoucles), cartes), zoneOrdre);
  // Ta boucle : à part des chansons, elle n'est dans aucune tant qu'elle n'y est pas sauvée.
  const zoneEtabli = h('section', { class: 'pl-etabli', 'aria-labelledby': 'pl-te' }, h('h3', { id: 'pl-te' }, 'Ton établi'), mienne, regle);
  const menu = h('div', { id: 'mx-menu', class: 'mx-menu', popover: 'auto', role: 'dialog', 'aria-label': 'Chanson' },
    h('header', {}, h('h2', {}, 'Chanson', quelle), neuve, aide, h('button', { type: 'button', class: 'btn mini mx-fermer', popovertarget: 'mx-menu', popovertargetaction: 'hide', 'aria-label': 'Fermer' }, '×')),
    alerte,
    h('div', { class: 'pl-haut' }, zoneEtabli, zonePlaces, zoneAtelier),
    zoneMac);
  document.body.append(menu);
  const ouvert = () => menu.matches(':popover-open');

  /* ---- une chose à la fois, et l'écran ne bouge pas pendant ce temps ---- */
  async function sousVoile(texte, faire) {
    if (enCours) return undefined;
    enCours = true;
    const voile = h('dialog', { class: 'confirmation mx-attente', 'aria-label': texte, closedby: 'none', tabindex: -1 }, h('p', { role: 'status' }, texte));
    // ni ⌘Z, ni notes, ni Échap : ce qui est en train de s'écrire va au bout
    voile.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key !== 'Tab') e.preventDefault(); });
    voile.addEventListener('cancel', (e) => e.preventDefault());
    (ouvert() ? menu : document.body).append(voile);
    voile.showModal();
    try { return await faire(); } finally {
      // Le voile ne se lève que sur ce que le FM-1 porte maintenant : un geste sur l'ancien ordre l'écrirait par-dessus.
      try { if (branche() && !await karma.enLecture()) await toutLire(); else perimer(); } catch { perimer(); }
      enCours = false;
      voile.close();
      voile.remove();
      relireBientot();
      planifierGarde();
      dessiner();
      if (coupure && !reprise) reprendreCoupure();      // déjà rebranché
    }
  }

  // Un ⌘Z et un ⇧⌘Z pour tout ce que `ou` écrit. `avant` : l'état à remettre. `melange` : le FM-1 est à moitié écrit
  // (coupure) ; ⌘Z vise `avant`, ⇧⌘Z ce qui devait être écrit (`cible`), jamais ce mélange.
  // `laisse` : ce que le geste a laissé dans `ou`. Autre chose s'y trouve : gardé sur le Mac d'abord (ou.proteger), et dit.
  function entrer({ ou, libelle, attente, avant, noms, cible = null, melange = false, laisse = null }) {
    let apres = null;
    let depart = null;           // l'état d'avant un ⌘Z refusé en route : le suivant ne doit pas garder la machine à moitié écrite
    const rejouer = (quoi, vers, garderIci) => sousVoile(melange ? 'Je remets le FM-1 comme avant…' : quoi === 'Annuler' ? 'J’annule…' : 'Je rétablis…', async () => {
      const la = await ou.lire();
      const entier = melange || depart !== null;
      const premier = depart === null;
      const non = !entier && ou.refus?.(la, laisse);
      if (non) { dire(non, 'erreur'); return { vide: true }; }      // rien n'a bougé : le ⌘Z suivant défait le geste d'avant
      const dit = await ou.proteger?.(la, melange ? [avant, cible] : [laisse], entier) ?? '';
      depart ??= melange ? cible ?? la : la;
      let pris;
      try { pris = await ou.ecrire(vers(), la, { entier }); } catch (erreur) {
        if (erreur.avantEcriture && premier) depart = null;      // rien n'est écrit
        if (coupee(erreur) || !karma.etat.connecte) {
          coupure = melange ? { ou, libelle, attente, avant, noms, cible, retour: true }
            : { ou, libelle: `${quoi} : ${libelle}`, attente, avant: depart, noms: noms && (quoi === 'Annuler' ? noms.toReversed() : noms), cible: vers(), fait: () => (quoi === 'Annuler' ? 'C’est annulé.' : 'C’est rétabli.'), rate: quoi === 'Annuler' ? 'Rien n’est annulé.' : 'Rien n’est rétabli.' };
          dire('Le FM-1 a été débranché en route. Rebranche-le : je regarde ce qui est écrit.', 'erreur');
          return { vide: true };      // l'entrée ne revient pas dans l'historique : la reprise en pose une
        }
        // PLAY sur la machine en plein ⌘Z : des réglages sont déjà changés, on revient à l'état d'avant ce geste
        if (erreur.code === 'lecture-en-cours' && erreur.entame && !melange) { await ctx.lecture.arreter(); await ou.ecrire(depart, await ou.lire(), { entier: true }); depart = null; }
        throw erreur;
      }
      if (!pris) dire('Le FM-1 n’a pas tout repris à l’identique. Écoute avant de continuer.', 'erreur');
      laisse = vers();
      garderIci(depart);
      depart = null;
      melange = false;
      if (dit) dire(dit, 'ok');
      return undefined;
    });
    const entree = histoire.ajouter({
      libelle,
      annuler: () => rejouer('Annuler', () => avant, (la) => { apres = la; if (noms) poser(noms[0], true); }),
      refaire: () => rejouer('Rétablir', () => apres, (la) => { avant = la; if (noms) poser(noms[1], true); }),
    });
    if (noms && !melange) poser(noms[1]);
    return entree;
  }

  // Tout ce qui écrit une boucle passe par là. `ou` : lire() -> état, ecrire(état, étatPrésent) -> true si tout est
  // relu identique. fait() et rate : ce qu'on dit après. noms : [avant, après], quand la chanson en cours change.
  // cible : ce qui doit être écrit (ou une fonction de l'état d'avant), pour savoir après un débranchement si tout l'a été.
  // action : le bouton du message, quand tout s'est bien passé.
  async function operer({ ou, libelle, attente, titreAvant, faire, fait, rate, noms = null, cible = null, unique = false, action = null }) {
    await auto;                     // la garde automatique finit d'abord
    // l'ordre encore à l'écran part d'abord : l'état d'avant le contient, rien ne se perd
    // (sans attente quand rien n'est en route : le voile se pose tout de suite)
    if (enAttente() && !await envoyer()) { dire(`${rate} L’ordre de la chanson n’est pas encore envoyé.`, 'erreur'); return false; }
    // une écriture coupée se règle d'abord
    if (coupure && !await reprendreCoupure()) return false;
    const ecrit = await sousVoile(attente, async () => {
      let avant = null;
      let commence = false;
      try {
        avant = await ou.lire();
        await ctx.sauvegardes.garderAvant(titreAvant, libelle, { unique });
        commence = true;
        const ok = await faire(avant);
        // relu identique : c'est `cible` qui y est
        const vise = typeof cible === 'function' ? cible(avant) : cible;
        entrer({ ou, libelle, attente, avant, noms, laisse: ok && vise ? ou.calee(vise) : null });
        if (ok) dire(fait(), 'ok', action);
        else dire(`${fait()} Mais le FM-1 n’a pas tout repris à l’identique : écoute avant de continuer. ⌘Z remet l’état d’avant.`, 'erreur');
        return true;
      } catch (erreur) {
        console.info('chanson', erreur);
        if (coupee(erreur) || !karma.etat.connecte) {
          if (commence) coupure = { ou, libelle, attente, avant, noms, cible: typeof cible === 'function' ? cible(avant) : cible, fait, rate };
          dire(commence ? `Le FM-1 a été débranché en route. Rebranche-le : je regarde ce qui est écrit. L’état d’avant est dans Sauvegardes : « ${titreAvant} ».`
            : `Le FM-1 a été débranché. ${rate} Rebranche-le et recommence.`, 'erreur');
        }
        else if (!commence || erreur.avantEcriture || (erreur.code === 'lecture-en-cours' && !erreur.entame)) dire(`${rate} ${erreur.message}`, 'erreur');
        else {
          // écriture refusée en route : on remet ce qui y était
          try {
            if (erreur.code === 'lecture-en-cours') await ctx.lecture.arreter();
            const la = await ou.lire();
            const garde = await ou.proteger?.(la, [avant, typeof cible === 'function' ? cible(avant) : cible], true) || '';
            await ou.ecrire(avant, la, { entier: true });
            dire([garde ? '' : rate, erreur.message, garde, 'L’état d’avant est remis.'].filter(Boolean).join(' '), 'erreur');
          } catch { dire(`${rate} ${erreur.message} L’état d’avant est dans Sauvegardes : « ${titreAvant} ».`, 'erreur'); }
        }
        return false;
      }
    });
    ctx.modifie.reprendre();
    return ecrit;
  }

  // Débranché en pleine écriture, puis rebranché : tout était écrit, rien ne l'était, ou une partie. Le dire, et remettre
  // l'état d'avant en un clic. Appli relancée entre-temps : c'est Sauvegardes qui le propose (temoin).
  let coupure = null;
  let reprise = null;
  let encore = false;               // rebranché pendant qu'une reprise finissait
  // -> true si le FM-1 est net : tout était écrit, ou rien. Elle attend l'arrêt s'il joue (rappelée alors).
  function reprendreCoupure() {
    reprise ??= regarderCoupure().catch((erreur) => { console.info('chanson', erreur); return false; }).finally(() => { reprise = null; if (encore) { encore = false; reprendreCoupure(); } });
    return reprise;
  }
  async function regarderCoupure() {
    await auto;
    if (!coupure || enCours || !branche()) return false;
    if (await karma.enLecture()) { dire('Le débranchement a coupé une écriture. Arrête la lecture : je regarderai ce qui est écrit.', 'erreur'); return false; }
    const { ou, libelle, attente, avant, noms, cible, fait, rate, retour = false } = coupure;
    const la = await sousVoile('Je regarde ce qui est écrit dans le FM-1…', async () => { if (ou.proteger) await lireLesPlaces(); return ou.lire(); });
    if (!la) return false;
    const intact = ou.pareils(la, ou.calee(avant));
    const complet = !retour && (cible ? ou.pareils(la, ou.calee(cible)) : !intact);
    coupure = null;
    if (intact || complet) await appeler('temoin.effacer').catch(() => {});
    if (complet) {
      entrer({ ou, libelle, attente, avant, noms, laisse: la });
      if (cible) await ou.suivre(cible).catch((erreur) => console.info('chanson', erreur));
      dire(`${fait()} Tout était écrit avant le débranchement. ⌘Z remet l’état d’avant.`, 'ok');
      return true;
    }
    if (intact) {
      if (retour && noms) poser(noms[0]);
      dire(retour ? 'Le FM-1 est comme avant.' : `${rate} Rien n’a bougé dans le FM-1.`, retour ? 'ok' : undefined);
      return true;
    }
    const entree = entrer({ ou, libelle, attente, avant, noms, cible, melange: true });
    if (!await ctx.confirmer({
      titre: 'Remettre le FM-1 comme avant ?', texte: `Il a été débranché en pleine écriture (${libelle}) : une partie est écrite, pas le reste.`, ok: 'Remettre', dans: ouvert() ? menu : document.body,
    })) {
      await appeler('temoin.effacer').catch(() => {});
      dire('Le FM-1 mélange les deux états. ⌘Z remet l’état d’avant.', 'erreur');
      return false;
    }
    // une copie d'abord : il a pu changer pendant qu'il était débranché
    await sousVoile('Je garde une copie d’abord…', () => ctx.sauvegardes.garderAvant('Avant de remettre le FM-1', libelle)).catch((erreur) => console.info('chanson', erreur));
    if (histoire.contient(entree)) await histoire.annuler();
    const fin = !coupure && branche() ? await sousVoile('Je vérifie…', () => ou.lire()) : null;
    if (fin && ou.pareils(fin, ou.calee(avant))) dire('Le FM-1 est comme avant.', 'ok');
    return false;
  }

  const bpmMac = () => (tempo?.synchro ? tempo.bpm : null);
  // Synchro cochée, c'est le Mac qui bat : il prend le tempo de la boucle écrite
  const suivreTempo = async (objet) => {
    if (!tempo?.synchro) return;
    const bpm = tempoDe(objet);
    await appeler('tempo.bpm', { bpm });
    if (tempo.synchro && tempo.bpm !== bpm) { tempo = { ...tempo, bpm }; dessiner(); }      // sans attendre que le Mac l'annonce
  };
  const calee = (t) => (bpmMac() === null ? t : { ...t, objet: avecTempo(t.objet, bpmMac()) });      // telle que `lire` la rendrait
  const travail = (texte) => ({
    pareils, calee, suivre: (t) => suivreTempo(t.objet),
    lire: () => photographier(karma, { bpm: bpmMac() }),
    async ecrire(cible, la) {
      const ok = await remplacerTravail(karma, cible, la, { texte, macBat: Boolean(tempo?.synchro) });
      await suivreTempo(cible.objet);
      return ok;
    },
  });
  const chanson = (texte) => ({
    pareils: pareilles, calee: (c) => ({ ...c, boucle: calee(c.boucle) }), suivre: (c) => suivreTempo(c.boucle.objet),
    lire: () => photographierChanson(karma, { bpm: bpmMac() }),
    async ecrire(cible, la) {
      const ok = await remplacerChanson(karma, cible, la, { texte, macBat: Boolean(tempo?.synchro) });
      await suivreTempo(cible.boucle.objet);
      return ok;
    },
  });
  // Une place A à D. Ta boucle est dans l'état aussi : écrire la place la fait bouger un instant (ecrirePartie), une
  // coupure à ce moment-là la perdrait. `entier` : la remettre aussi ; sinon elle reste comme elle est.
  const partie = (n, texte) => ({
    pareils: (a, b) => (a.place?.len && b.place?.len ? memeTravail(a.place, b.place) : !a.place?.len === !b.place?.len) && pareils(a.travail, b.travail),
    calee: (c) => ({ ...c, travail: calee(c.travail) }), suivre: async () => {},
    async lire() { return { travail: await photographier(karma, { bpm: bpmMac() }), place: await lirePartie(karma, n) }; },
    async ecrire(cible, _la, { entier = false } = {}) {
      const ok = await ecrirePartie(karma, n, cible.place, { texte });
      return entier ? await travail(texte).ecrire(cible.travail, await travail(texte).lire()) && ok : ok;
    },
  });

  // La question, seulement si quelque chose est remplacé ou si le FM-1 joue ; puis l'arrêt.
  async function feuVert({ remplace, titre, joue, texte, ok, okJoue, danger = false }) {
    if (!branche()) { dire(DEBRANCHE); return false; }
    if (ctx.enregistrement) { dire('Arrête d’abord l’enregistrement.'); return false; }
    const lit = ctx.lecture.joue;
    if (lit || remplace) {
      if (!await ctx.confirmer({ titre: lit ? joue : titre, texte, ok: lit ? okJoue : ok, danger, dans: ouvert() ? menu : document.body })) return false;
    }
    if (await ctx.lecture.arreter()) {
      // Lire ta boucle fait passer la machine d'une piste à l'autre : ce qu'on joue y sonnerait.
      if (![...notesDe(ctx).tenues.values()].some((t) => t.source === 'clavier')) return true;
      dire('Relâche les touches du clavier MIDI, ou coupe son arpège, puis recommence.', 'erreur');
      return false;
    }
    if (branche()) dire('Le FM-1 joue encore. Appuie sur PLAY sur la machine, puis recommence.', 'erreur');
    return false;
  }

  /* ---- l'ordre : réglé à l'écran, envoyé en une fois ---- */
  let enSuspens = [];               // gestes pas encore partis : refusés, ils quittent l'historique
  let refuse = false;
  function oublierGestes() { for (const g of enSuspens) histoire.retirer(g); enSuspens = []; }
  function geste(libelle, nouvel) {
    let avant = copie(ordre);
    let apres = copie(nouvel);
    ordre = copie(apres);
    // ce que l'ordre était juste avant ⌘Z (il a pu changer sur le FM-1 depuis) revient avec ⇧⌘Z
    const rejouer = async (faire) => {
      refuse = false;
      try { await faire(); return undefined; } catch (erreur) { if (refuse) return { vide: true }; throw erreur; }      // refusé : déjà dit
    };
    enSuspens.push(histoire.ajouter({
      libelle,
      annuler: () => rejouer(async () => { apres = await appliquer(avant); }),
      refaire: () => rejouer(async () => { avant = await appliquer(apres); }),
    }));
    planifierEnvoi();
    dessiner();
  }
  // ⌘Z et ⇧⌘Z : écrit tout de suite. -> l'ordre remplacé
  async function appliquer(voulu) {
    if (!branche()) throw new Error(DEBRANCHE);
    if (await karma.enLecture()) throw new Error('Arrête la lecture, puis recommence.');
    await envoi;
    if (!enAttente()) { const la = await relireTout(karma, connus); ordre = copie(la.ordre); envoye = la.ordre; }
    const remplace = copie(ordre);
    ordre = copie(voulu);
    dessiner();
    if (!await envoyer()) {
      if (ordre && memeOrdre(ordre, voulu)) { ordre = copie(remplace); if (enAttente()) planifierEnvoi(); dessiner(); }
      throw new Error('L’ordre n’est pas envoyé au FM-1.');
    }
    return remplace;
  }
  function planifierEnvoi() {
    clearTimeout(minuterie);
    minuterie = setTimeout(envoyer, ATTENTE_ORDRE);
    retenir(true);
  }
  // Quitter juste après un geste perdrait l'ordre : l'appli attend qu'il soit parti.
  let retenu = false;
  function retenir(oui) {
    if (retenu === oui) return;
    retenu = oui;
    appeler('occupe', oui ? { oui, texte: 'L’ordre de la chanson part dans le FM-1.' } : { oui, ok: true }).catch(() => {});
  }
  // -> true si le FM-1 porte l'ordre de l'écran. Un envoi à la fois.
  function envoyer() {
    clearTimeout(minuterie);
    const fait = envoi.then(async () => {
      if (!enAttente()) return true;
      if (!branche() || await karma.enLecture()) return false;
      const voulu = copie(ordre);
      const partis = enSuspens.length;
      enVol = true;
      dessiner();
      try {
        const ok = await ecrireOrdre(karma, voulu, { texte: 'Envoi de l’ordre de la chanson', attendu: envoye });
        if (!ok) { refuse = true; oublierGestes(); perimer(); relireBientot(); dire('Le FM-1 n’a pas pris cet ordre : voici celui qu’il porte.', 'erreur'); return false; }
        envoye = voulu;
        enSuspens.splice(0, partis);
        if (enAttente()) { retenu = false; planifierEnvoi(); }      // l'écriture a rendu la fermeture en finissant
        return true;
      } catch (erreur) {
        console.info('chanson', erreur);
        if (erreur.code === 'ordre-change') {
          refuse = true;
          oublierGestes();
          ordre = copie(erreur.ordre);
          envoye = erreur.ordre;
          dire('L’ordre vient de changer sur le FM-1 : le voici. Refais ton geste.', 'erreur');
          return false;
        }
        if (coupee(erreur) || !karma.etat.connecte) return false;      // dit au débranchement
        dire(erreur.code === 'lecture-en-cours' ? 'Le FM-1 joue : l’ordre partira à l’arrêt.' : `L’ordre n’est pas envoyé. ${erreur.message}`, 'erreur');
        return false;
      }
    }).catch(() => false).then((ok) => {
      enVol = false;
      if (!ok || !enAttente()) retenir(false);
      dessiner();
      return ok;
    });
    envoi = fait;
    return fait;
  }
  const ajouter = (n) => {
    if (!ordre || ctx.lecture.joue || !boucles[n] || ordre.blocs.length >= BLOCS_MAX) return;
    geste(`Ajouter la boucle ${LETTRES[n - 1]}`, { ...ordre, blocs: [...ordre.blocs.map(copie), { partie: n, mesures: 4 }] });
  };
  const resteSansVides = () => ordre.blocs.filter((b) => boucles[b.partie]);
  function enlever() {
    if (!ordre || ctx.lecture.joue || !resteSansVides().length) return;
    geste('Enlever les blocs vides', { ...ordre, blocs: resteSansVides().map(copie) });
  }

  /* ---- relire ---- */
  // Jamais pendant la lecture : lire la mémoire du FM-1 la ferait craquer.
  async function relireMachine() {
    const rang = ++lecture;
    await envoi;
    if (rang !== lecture || !ouvert() || enCours || !branche() || ctx.lecture.joue || await karma.enLecture()) return;
    await lireLesPlaces();
    if (rang !== lecture || enCours) return;
    const lue = await relireTout(karma, connus);
    if (rang !== lecture || enCours) return;
    prendre(lue);
    dessiner();
  }
  async function toutLire() {
    const avant = cable;
    await lireLesPlaces();
    const lue = await relireTout(karma, connus);
    if (avant !== cable) throw new Error('FM-1 déconnecté.');
    prendre(lue);
  }
  // Ce qui vient d'être lu passe à l'écran.
  function prendre(lue) {
    if (connu && lue.boucles.every((o, i) => o === boucles[i]) && memeOrdre(lue.ordre, envoye)) { situer(); return; }      // rien n'a bougé
    if (connu) planifierGarde();                       // changé sur le FM-1, ou par l'appli
    resumes = lue.boucles.map((o, i) => (o === boucles[i] && connu ? resumes[i] : o ? resumer(o) : null));
    boucles = lue.boucles;
    // un ordre pas encore parti reste à l'écran ; il sera refusé si celui du FM-1 a changé (ecrireOrdre)
    if (!enAttente()) { ordre = copie(lue.ordre); envoye = lue.ordre; }
    connu = true;
    situer();
    dessiner();
  }
  // Popup ouverte : sauver, vider ou changer l'ordre SUR le FM-1 ne prévient pas l'appli, elle regarde.
  let veille = 0;
  function veiller() {
    clearTimeout(veille);
    if (!ouvert()) return;
    veille = setTimeout(async () => {
      if (!enCours && !relit && !document.hidden) await relireMachine().catch((e) => { if (!coupee(e)) console.info('chanson', e); });
      veiller();
    }, RELIRE);
  }
  // Ce que l'écran montre n'est plus sûr : rien ne s'y règle avant la relecture.
  function perimer() {
    connu = false;
    ordre = envoye = null;
    lecture++;
  }
  function relireBientot() {
    clearTimeout(bientotLu);
    bientotLu = setTimeout(() => relireMachine().catch((e) => { if (!coupee(e)) console.info('chanson', e); }), 80);
  }
  function oublier() {
    connu = false;
    ordre = envoye = null;
    boucles = [null, null, null, null, null];
    resumes = [null, null, null, null, null];
    lecture++;
    cable++;
    connus.clear();
    places = null;
    derniereVue = null;
    sansPlaces = false;
    clearTimeout(minuterieGarde);
    enSuspens = [];
    position.arreter();
    jouait = false;
    vueBande = null;
    cleVue = '';
    noterHors({ communs: null, pistes: [] });      // éteint, ou un autre FM-1 : ses générateurs ne sont plus ceux-là
    clearTimeout(minuterie);
    retenir(false);      // débranché : plus rien à envoyer, l'appli peut se fermer
  }

  /* ---- les noms : une chanson et une boucle peuvent porter le même ---- */
  const simple = (nom) => nom.normalize('NFC').toLocaleLowerCase('fr');      // comme le disque du Mac : ni casse, ni accents décomposés
  const chercher = (type, nom) => liste.find((f) => f.type === type && simple(f.titre) === simple(nom));
  function libre(type, nom) {
    let essai = nom;
    for (let n = 2; chercher(type, essai); n++) essai = `${nom.slice(0, NOM_MAX - 1 - String(n).length)} ${n}`;
    return essai;
  }
  const sansNumero = (titre) => titre.replace(/ \d+$/, '');
  const base = (titre) => simple(sansNumero(titre));                          // « X » et « X 2 » : le même titre
  // Le fichier qui porte déjà ce morceau, sous une autre version : celui que l'appli y avait lié, sinon un doublon. null : aucun,
  // ou plusieurs titres différents s'y prêtent et l'appli ne devine pas.
  function versionDe(c, k) {
    const air = (x) => { const m = surMac(x); return Boolean(m) && (memeMorceau(c, m) || suiteDe(c, m) || suiteDe(m, c) || ressemblance(c, m) >= 0.8); };
    const liee = k === null || k === ouverte ? courante : rangees[k];
    const la = liee && liste.find((f) => f.nom === liee.nom);
    if (la && air(la)) return la;
    const titre = k === null || k === ouverte ? titreVoulu : '';
    const proches = liste.filter((f) => f.type === 'chanson' && surMac(f) && memeMorceau(c, surMac(f)) && (!titre || base(f.titre) === base(titre)));
    if (new Set(proches.map((f) => base(f.titre))).size !== 1) return null;
    return proches.find((f) => f.titre === sansNumero(f.titre)) ?? proches[0];
  }
  // Ce fichier est celui d'une autre place que `k`, ou de la chanson ouverte (`ouvre`) : il ne se remplace pas.
  const prise = (f, k, ouvre = null) => f.nom === ouvre || (k !== null && k !== ouverte && f.nom === courante?.nom)
    || [0, 1, 2].some((j) => j !== k && (places ? places[j].utilisee && ficheDePlace(j)?.nom : rangees[j]?.nom) === f.nom);
  function numeroter(type, racineNom) {
    let n = 1;
    while (chercher(type, `${racineNom} ${n}`)) n++;
    return `${racineNom} ${n}`;
  }
  // La chanson en cours : le fichier chargé ou gardé en dernier. Son nom est proposé pour la garder à nouveau. Une fiche
  // {nom, titre} par fichier, partagée : renommer la suit partout, ⌘Z compris.
  const fiches = new Map();
  function ficheDe({ nom, titre }) {
    if (!fiches.has(nom)) fiches.set(nom, { nom, titre });
    return Object.assign(fiches.get(nom), { titre });
  }
  let courante = null;
  try { const c = JSON.parse(globalThis.localStorage?.getItem(EN_COURS) ?? 'null'); if (c?.nom && c.titre) courante = ficheDe(c); } catch { /* sans mémoire */ }
  // Ce que l'appli a mis dans chaque place : son nom, tant que le contenu ne dit pas le contraire.
  // `marques` : l'empreinte que la place avait alors. Une autre empreinte : ce n'est plus elle, ni son nom ni le droit d'y écrire.
  let rangees = [null, null, null];
  let marques = [null, null, null];
  try {
    const p = JSON.parse(globalThis.localStorage?.getItem(EN_PLACE) ?? 'null');
    if (Array.isArray(p?.fiches)) rangees = [0, 1, 2].map((k) => (p.fiches[k]?.nom && p.fiches[k].titre ? ficheDe(p.fiches[k]) : null));
    if (Array.isArray(p?.marques)) marques = [0, 1, 2].map((k) => p.marques[k] ?? null);
    if ([0, 1, 2].includes(p?.ouverte)) ouverte = p.ouverte;
  } catch { /* sans mémoire */ }
  const retenirPlaces = () => { try { globalThis.localStorage?.setItem(EN_PLACE, JSON.stringify({ ouverte, fiches: rangees, marques })); } catch { /* sans mémoire */ } };
  const empreinte = (k) => { const p = places?.[k]; return p ? { utilisee: p.utilisee, len: p.len, crc: p.crc } : null; };
  const aNous = (k) => memeEmpreinte(places?.[k], marques[k]);
  // La place `k`, telle qu'elle vient d'être lue, est celle que l'appli connaît sous ce nom.
  function noter(k, fiche) { rangees[k] = fiche; marques[k] = empreinte(k); retenirPlaces(); }
  let titreVoulu = '';              // le nom de la chanson ouverte, avant qu'elle soit sur le Mac
  const situation = () => ({ fiche: courante, place: ouverte, titre: titreVoulu });
  // `retour` : par ⌘Z ou ⇧⌘Z. La place a pu changer depuis : l'appli n'y a que le droit qu'elle avait.
  function poser({ fiche, place, titre = '' }, retour = false) {
    ouverte = place;
    derniereVue = A_VOIR;
    titreVoulu = fiche ? '' : titre;
    if (place !== null && !retour) noter(place, fiche); else retenirPlaces();
    nommer(fiche);
  }
  function proposer() { champ.value = nomPropose(); }
  function nommer(fiche) {
    if (fiche?.nom !== courante?.nom) suivie = null;      // une autre chanson s'ouvre : sa version d'ouverture ira à la Corbeille
    courante = fiche;
    try { if (fiche) globalThis.localStorage?.setItem(EN_COURS, JSON.stringify(fiche)); else globalThis.localStorage?.removeItem(EN_COURS); } catch { /* sans mémoire */ }
    proposer();
    dessiner();
  }
  const nomPropose = () => courante?.titre ?? numeroter('chanson', 'Chanson');
  // Le FM-1 porte-t-il autre chose que ce qui est gardé sous ce nom ? null : pas encore lu, ou jamais gardée.
  function changee() {
    const garde = courante && lus.get(courante.nom)?.contenu;
    if (!garde || !connu || !ordre || !boucles[0]) return null;
    const ta = tempo?.synchro ? avecTempo(boucles[0], tempoDe(garde.boucle.objet)) : boucles[0];
    return !memeTravail(ta, garde.boucle.objet) || !memeOrdre(ordre, garde.ordre)
      || garde.parties.some((x, i) => (x && boucles[i + 1] ? !memeTravail(x, boucles[i + 1]) : Boolean(x) !== Boolean(boucles[i + 1])));
  }
  const rappel = () => (changee() ? ` « ${courante.titre} » a des changements pas gardés.` : '');

  /* ---- les gestes sur les boucles ---- */

  /* ---- garder sur le Mac ---- */
  // Écrit, puis relu identique. `dans` : le fichier à mettre à jour, sinon un nouveau. -> le nom du fichier
  async function ecrireFichier(type, nom, photo, { dans = null, sansCorbeille = false } = {}) {
    const boucle = type === 'morceau';
    const controler = boucle ? controlerMorceau : controlerChanson;
    const fichier = controler({
      format: boucle ? FORMAT : CHANSON, version: boucle ? VERSION : VERSION_CHANSON,
      firmware: karma.etat.machine.version, nom, date: new Date().toISOString(), ...photo,
    });
    const r = await appeler('fichiers.ecrire', { nom: dans ?? `${nom.replace(/[/\\:]/g, '-')}${SUITES[type]}`, contenu: fichier, remplacer: Boolean(dans), sansCorbeille });
    const relu = controler(await appeler('fichiers.lire', { nom: r.nom }));
    if (!(boucle ? pareils : pareilles)(relu, fichier)) throw new Error('Le fichier relu est différent.');
    await relire();
    return r.nom;
  }
  // La copie d'avant un remplacement. Elle précède toute écriture sur le FM-1 : ratée, il n'y a rien à y remettre.
  const copieAvant = (...a) => ecrireFichier(...a).catch((erreur) => { erreur.avantEcriture = true; throw erreur; });

  // Un KARMA qui n'ouvre pas ses places : la chanson se garde à la main, sous un nom.
  async function garderChanson() {
    const voulu = champ.value.trim().slice(0, NOM_MAX) || nomPropose();
    // Le même nom : on met à jour ce qui est gardé. L'ancienne version va à la Corbeille du Mac (fichiers.ecrire).
    // deux fichiers du même titre (déposés dans le dossier) : celui de la chanson en cours
    const ancien = (courante && simple(voulu) === simple(courante.titre) && liste.find((f) => f.nom === courante.nom)) || chercher('chanson', voulu);
    const nom = ancien?.titre ?? voulu;
    if (ancien && branche() && !ctx.lecture.joue && !await ctx.confirmer({
      titre: `Remplacer « ${ancien.titre} » ?`, texte: 'L’ancienne version va à la Corbeille du Mac. Pour garder les deux, annule et change le nom.', ok: 'Remplacer', dans: menu,
    })) return;
    // En lecture, un réglage verrouillé sur un pas vaut un instant une autre valeur : la boucle la garderait.
    if (!await feuVert({
      joue: `Le FM-1 joue. L’arrêter et ${ancien ? `remplacer « ${ancien.titre} »` : 'garder la chanson'} ?`,
      texte: `Pour tout lire, il faut l’arrêter.${ancien ? ' L’ancienne version va à la Corbeille du Mac.' : ''}`, okJoue: ancien ? 'Arrêter et remplacer' : 'Arrêter et garder',
    })) return;
    if (enAttente() && !await envoyer()) { dire('Rien n’est gardé : l’ordre de la chanson n’est pas encore envoyé.', 'erreur'); return; }
    let ecrit = null;
    await sousVoile(`Je garde « ${nom} »…`, async () => {
      try {
        ecrit = await ecrireFichier('chanson', nom, await photographierChanson(karma, { bpm: bpmMac() }), { dans: ancien?.nom });
        nommer(ficheDe({ nom: ecrit, titre: nom }));
        dire(`« ${nom} » est ${ancien ? 'à jour' : 'gardée'} sur le Mac.`, 'ok');
      } catch (e) {
        ecrit = null;
        dire(coupee(e) ? 'Le FM-1 a été débranché : rien n’est gardé.' : `Rien n’est gardé. ${e.message}`, 'erreur');
      }
    });
    if (!ecrit) return;
    proposer();
    apresSaisie(marquer(ecrit, '.mx-charger'));
  }

  // Ta boucle seule : un nom tout prêt, à changer aussitôt si l'on veut.
  async function garderBoucle() {
    if (!await feuVert({ joue: 'Le FM-1 joue. L’arrêter et garder ta boucle ?', texte: 'Pour tout lire, il faut l’arrêter.', okJoue: 'Arrêter et garder' })) return;
    let ecrit = null;
    await sousVoile('Je garde ta boucle…', async () => {
      try {
        const photo = await photographier(karma, { bpm: bpmMac() });
        const deja = dejaDans(photo);
        if (deja) { dire(`Ta boucle est déjà sur le Mac, dans « ${deja} ». Pour la mettre dans une autre chanson : Envoyer.`); return; }
        const nom = numeroter('morceau', 'Boucle');
        ecrit = await ecrireFichier('morceau', nom, photo);
        dire(`« ${nom} » est sur le Mac.`, 'ok');
      } catch (e) {
        dire(coupee(e) ? 'Le FM-1 a été débranché : rien n’est gardé.' : `Rien n’est gardé. ${e.message}`, 'erreur');
      }
    });
    if (!ecrit) return;
    renomme = recu = ecrit;
    dessiner();
    ul.querySelector(`li[data-nom="${CSS.escape(ecrit)}"]`)?.scrollIntoView({ block: 'nearest' });
  }
  // Le titre d'une chanson du Mac qui contient déjà cette boucle. Un générateur en marche n'y serait pas : la boucle compte alors.
  function dejaDans({ objet, globaux }) {
    if (horsPartie(globaux).length) return null;
    const e = empreinteBoucle(objet);
    return liste.find((f) => { const c = f.type === 'chanson' && lus.get(f.nom)?.contenu; return c && [c.boucle.objet, ...c.parties].some((o) => o?.len && empreinteBoucle(o) === e); })?.titre ?? null;
  }

  /* ---- les trois places SONG ---- */
  const SONG = (k) => `SONG ${k + 1}`;
  const enChanson = ({ boucles: b, ordre: o }) => ({ boucle: { objet: b[0] }, parties: b.slice(1), ordre: o });
  const presente = () => enChanson({ boucles, ordre: envoye });      // la chanson en cours, telle que relue la dernière fois
  const surMac = (fiche) => (fiche ? lus.get(fiche.nom)?.contenu ?? null : null);
  const memeChanson = (a, b) => Boolean(a && b) && empreinteDe(a) === empreinteDe(b);
  // Synchro allumée, le FM-1 prend le tempo du Mac dès qu'une chanson y est chargée : le sien ne se compare plus.
  const sansTempo = (c) => ({ ...c, boucle: { ...c.boucle, objet: avecTempo(c.boucle.objet, 100) } });
  const memeAuTempoPres = (a, b) => memeChanson(a, b) || (bpmMac() !== null && Boolean(a && b) && memeChanson(sansTempo(a), sansTempo(b)));
  const jumelle = (c) => liste.find((f) => f.type === 'chanson' && memeChanson(surMac(f), c));
  const appelee = (fiche, sinon) => (fiche ? `« ${fiche.titre} »` : sinon);

  // Les réglages qu'une place ne retient pas (générateurs, sens de lecture) : vus en passant. Demandés une seule fois, pour
  // une chanson sans fichier dont des pistes n'ont jamais été choisies (garderSeule).
  const vusHors = { communs: null, pistes: [] };
  const noterHors = (globaux) => { vusHors.communs = globaux.communs; vusHors.pistes = [...globaux.pistes]; };
  async function photoComplete() {
    const photo = await photographierChanson(karma, { bpm: bpmMac() });
    noterHors(photo.boucle.globaux);
    return photo;
  }

  // Seul un contenu qui a changé est relu.
  async function lireLesPlaces() {
    if (sansPlaces) return;
    if (places && (ctx.lecture.joue || karma.etat.transport.joue)) return;      // en lecture : ce qui était connu
    if (ancien()) { sansPlaces = true; return; }
    const avant = cable;
    // une réponse perdue : redemandée une fois avant d'en parler
    const la = await karma.lirePlaces().catch((e) => { if (e.code !== 'lecture') throw e; return karma.lirePlaces(); });
    if (!la) { if (avant === cable) { sansPlaces = true; places = null; } return; }
    if (!liste.length) await relire();
    const suite = [];
    for (const [k, p] of la.places.entries()) {
      const a = places?.[k];
      const pareille = a && a.utilisee === p.utilisee && a.len === p.len && a.crc === p.crc && memeOrdre(a.parties, p.parties);
      let contenu = pareille ? a.contenu : null;
      if (p.utilisee && !contenu) {
        contenu = await lirePlace(karma, k).catch((e) => { if (coupee(e) || e.code === 'change') throw e; console.info('chanson', e); return null; });
      }
      suite.push({ ...p, contenu });
    }
    if (avant !== cable) throw new Error('FM-1 déconnecté.');
    places = suite;
  }

  // Le fichier du Mac qui correspond à une place : le même contenu, sinon celui que l'appli y avait mis.
  function ficheDePlace(k) {
    if (k === ouverte) return courante;
    const p = places[k];
    if (!p.utilisee) return null;
    if (aNous(k) && liste.some((f) => f.nom === rangees[k]?.nom)) return rangees[k];
    return ficheDuContenu(p.contenu, null);
  }
  // Une chanson du Mac dont toutes les boucles sont dans la place : la même, continuée sur le FM-1.
  function ficheDuContenu(c, connue) {
    const mise = connue && liste.some((f) => f.nom === connue.nom) ? connue : null;
    if (!c || memeChanson(surMac(mise), c)) return mise;
    const f = jumelle(c);
    if (f) return ficheDe(f);
    if (surMac(mise) && prolonge(c, surMac(mise))) return mise;
    const suite = seuleDans(c);
    return suite && !rangees.some((r, k) => r?.nom === suite.nom && aNous(k)) && courante?.nom !== suite.nom ? ficheDe(suite) : null;
  }
  // Une boucle commune ne prouve rien (un mélange de deux chansons en a) : il faut toutes celles du fichier, à leur lettre, et d'un seul fichier.
  function seuleDans(c) {
    const la = liste.filter((x) => x.type === 'chanson' && surMac(x) && suiteDe(c, surMac(x)));
    return la.length === 1 ? la[0] : null;
  }
  // Le nom d'une chanson qui n'est pas sur le Mac : celui de la chanson qu'elle continue, ou de la seule boucle qu'elle a.
  function titrePour(c) {
    const proche = c && (seuleDans(c)
      ?? liste.find((f) => f.type === 'morceau' && lus.get(f.nom)?.contenu && contient({ parties: [], boucle: lus.get(f.nom).contenu }, c)));
    return libre('chanson', proche?.titre ?? 'Sans titre');
  }
  // Les noms montrés des trois places, tous différents : « Sans titre », « Sans titre 2 ». C'est sous eux qu'elles se gardent.
  function titresDesPlaces() {
    const vus = new Set();
    return places.map((p, k) => {
      if (!p.utilisee) return null;
      const fiche = ficheDePlace(k);
      if (fiche) return fiche.titre;
      const debut = (k === ouverte && titreVoulu) || titrePour(p.contenu);
      let titre = debut;
      for (let n = 2; vus.has(titre) || (titre !== debut && chercher('chanson', titre)); n++) titre = `${debut} ${n}`;
      vus.add(titre);
      return titre;
    });
  }

  // Quelle place est ouverte ? Le FM-1 ne le dit pas : l'appli s'en souvient, et regarde si une chanson y a été chargée
  // ou commencée sans elle.
  const A_VOIR = Symbol('la prochaine lecture est celle de la chanson ouverte');
  let vusRemplaces = 0;
  let derniereVue = null;           // la chanson ouverte, telle que vue la dernière fois
  // Une chanson chargée sur le FM-1 garde son tempo : le Mac le prend, comme quand elle s'ouvre d'ici.
  let enTempo = null;
  function prendreTempo(c) {
    if (bpmMac() === null || !c || tempoDe(c.boucle.objet) === bpmMac()) return;
    enTempo = suivreTempo(c.boucle.objet);
    enTempo.catch(() => {});                 // dit par la garde, qui l'attend
  }
  function situer() {
    if (!places || !connu || !boucles[0] || !envoye) return;
    const c = presente();
    if (derniereVue === A_VOIR) { derniereVue = c; vusRemplaces = karma.etat.remplacements; return; }
    if (blanche(c)) {
      // tout effacé : ce que la place contient n'est plus la chanson en cours
      if (ouverte !== null && (places[ouverte].utilisee || !aNous(ouverte))) poser({ fiche: null, place: null });
      return;
    }
    const suivi = derniereVue !== null;        // sous nos yeux depuis le branchement ; sinon la mémoire de l'appli peut être fausse
    const autre = !suivi || karma.etat.remplacements !== vusRemplaces;
    if (ouverte !== null && memeAuTempoPres(places[ouverte].contenu, c)) {
      if (!suivi) prendreTempo(places[ouverte].contenu);      // sous nos yeux, un autre tempo est celui qu'on vient de choisir sur le Mac
      if (!aNous(ouverte)) poser({ fiche: ficheDuContenu(places[ouverte].contenu, suivi ? courante : null), place: ouverte });      // sauvée sur le FM-1
    } else {
      const la = places.findIndex((p) => memeAuTempoPres(p.contenu, c));
      if (la >= 0) {
        const { contenu: elle } = places[la];
        prendreTempo(elle);
        poser({ fiche: aNous(la) ? ficheDePlace(la) : ficheDuContenu(elle, suivi && ouverte === null ? courante : null), place: la });
        derniereVue = c;
        vusRemplaces = karma.etat.remplacements;
        return;
      }
      // Une chanson chargée sur le FM-1, ou le branchement : il faut une preuve que c'est la suite de la chanson ouverte.
      const note = (x) => (x && prolonge(c, x) ? ressemblance(c, x) : -1);
      const ici = !autre ? 1 : Math.max(note(derniereVue), ouverte === null ? -1 : note(places[ouverte].contenu));
      // Chargée sous nos yeux puis retouchée : la place qu'elle continue. Sans place connue, seulement si elle n'y
      // effacerait aucune boucle. Au branchement, seulement une place telle que l'appli l'a laissée : c'est peut-être un autre FM-1.
      const notes = places.map((p, k) => ((!suivi && !aNous(k)) || !autre || k === ouverte || (ouverte === null && !(p.contenu && contient(c, p.contenu))) ? -1 : note(p.contenu)));
      const mieux = notes.indexOf(Math.max(...notes));
      if (notes[mieux] > ici) { prendreTempo(places[mieux].contenu); poser({ fiche: ficheDePlace(mieux), place: mieux }); }
      // Pas de preuve, ou la place a changé sans l'appli (vidée, réécrite, un autre FM-1) : plus de place, et rien ne s'écrit sans un clic.
      else if (ici < 0) poser({ fiche: ouverte === null && note(surMac(courante)) >= 0 ? courante : null, place: null });
      else if (ouverte !== null && !aNous(ouverte)) poser({ fiche: suivi || note(surMac(courante)) >= 0 ? courante : null, place: null, titre: titreVoulu });
      else if (!suivi && ouverte !== null) prendreTempo(places[ouverte].contenu);
    }
    derniereVue = c;
    vusRemplaces = karma.etat.remplacements;
    if (!courante) { const f = ficheDuContenu(c, null); if (f) poser({ fiche: f, place: ouverte }); derniereVue = c; }
  }
  // La chanson en cours n'est dans aucune place, et il y a quelque chose à y mettre.
  const cherchePlace = () => Boolean(places && connu && envoye && boucles[0]) && ouverte === null && !blanche(presente());

  // La chanson en cours, sauvée dans la place `k`, puis relue. -> true si c'est bien elle.
  async function sauverDans(k, c, attendue) {
    // Synchro allumée, le FM-1 n'est pas encore au tempo du Mac : SAVE garderait le sien, et la garde recommencerait sans fin.
    const attend = bpmMac() !== null && boucles[0] && tempoDe(boucles[0]) !== tempoDe(c.boucle.objet);
    if (attend) await mettreDansPlace(karma, k, c, attendue);
    else try { await karma.sauverPlace(k, attendue); } catch (erreur) {
      // l'appli tasse un peu mieux que le FM-1 : elle y arrive parfois encore
      if (erreur.code !== 'trop-gros') throw erreur;
      await mettreDansPlace(karma, k, c, attendue);
    }
    await lireLesPlaces();
    if (!memeChanson(places[k].contenu, c)) {
      // SAVE prend ce que le FM-1 porte à cet instant. Une autre de ses chansons, chargée depuis la photo : celle-ci est remise.
      const partie = places.some((p, j) => j !== k && memeAuTempoPres(p.contenu, places[k].contenu));
      if (partie) { await mettreDansPlace(karma, k, c, empreinte(k)); await lireLesPlaces(); }
      if (!places[k].contenu || (partie && !memeChanson(places[k].contenu, c))) return false;
    }
    // Retouchée depuis la photo : pas encore `c`, mais c'est l'appli qui l'a écrite, et la prochaine garde finira.
    noter(k, k === ouverte ? courante : rangees[k]);
    return memeChanson(places[k].contenu, c);
  }

  // Le fichier que l'appli tient à jour depuis son ouverture. Au premier changement, l'ancienne version va à la Corbeille.
  let suivie = null;
  // La chanson en cours, gardée sur le Mac puis dans sa place : seulement ce qui a changé. -> {fiche, ok}
  // `attendue` : ce que la place porte encore (sinon elle a changé sans l'appli : la chanson n'est gardée que sur le Mac).
  // `seule` : la garde automatique, qui n'écrit alors rien du tout.
  async function garderOuverte(photo, place = ouverte, { attendue = place === null ? null : marques[place], seule = false, choisi = null } = {}) {
    if (blanche(photo)) return { fiche: courante, ok: true };
    await relire();                 // un fichier effacé dans le Finder n'est plus une copie
    if (place !== null) await lireLesPlaces();
    if (place !== null && !memeEmpreinte(places[place], attendue)) {
      if (seule) return { fiche: courante, ok: false };
      place = null;
    }
    const la = place !== null && place === ouverte ? places[place].contenu : null;
    let fiche = courante;
    if (seule && !fiche && la && memeChanson(la, photo)) return { fiche, ok: true };      // reconnue, jamais changée : rien à garder
    const orpheline = la && !jumelle(la);
    // sauvé sur le FM-1 sans l'appli, et très différent : gardé à part avant d'être remplacé
    if (orpheline && grandChangement(photo, la)) await copier(la, place);
    const mac = surMac(courante);
    if (!memeChanson(mac, photo) || JSON.stringify(mac.boucle.globaux) !== JSON.stringify(photo.boucle.globaux)) {
      let dans = liste.find((f) => f.nom === courante?.nom)?.nom ?? null;
      // pas de fichier, mais ce morceau est déjà sur le Mac : c'est lui qui se met à jour, pas un de plus
      const version = dans ? null : versionDe(photo, place);
      const reprise4 = version && !prise(version, place) ? version : null;
      // le fichier qu'on va justement mettre là ne prend pas ce qu'on quitte : cette version-là passe par la Corbeille
      if (reprise4 && reprise4.nom === choisi) { await versLaCorbeille(reprise4.titre, photo); return { fiche: courante, ok: true }; }
      const nom = courante?.titre ?? reprise4?.titre ?? libre('chanson', version ? sansNumero(version.titre) : titreVoulu || titrePour(photo));
      dans ??= reprise4?.nom ?? null;
      // pas encore de fichier : la version trouvée dans la place y passe d'abord, la suivante l'enverra à la Corbeille
      if (!dans && orpheline && !memeChanson(la, photo) && !grandChangement(photo, la)) dans = await copieAvant('chanson', nom, la);
      // À la Corbeille : la version trouvée en ouvrant la chanson, et celle dont une boucle s'en va. Les retouches se remplacent.
      const ecrit = await copieAvant('chanson', nom, photo, { dans, sansCorbeille: Boolean(mac) && suivie === dans && !grandChangement(photo, mac) });
      fiche = ficheDe({ nom: ecrit, titre: liste.find((f) => f.nom === ecrit)?.titre ?? nom });
      titreVoulu = '';
      if (place !== null && place === ouverte) { rangees[place] = fiche; retenirPlaces(); nommer(fiche); }
      suivie = ecrit;
    }
    if (place === null || memeChanson(places[place].contenu, photo)) return { fiche, ok: true };
    try { return { fiche, ok: await sauverDans(place, photo, attendue) }; } catch (erreur) {
      if (erreur.code === 'place-changee') return { fiche, ok: !seule };
      if (erreur.code !== 'trop-gros') throw erreur;
      if (place === ouverte) dire(`${appelee(fiche)} est trop grande pour ${SONG(place)} : elle est gardée sur le Mac seulement.`, 'erreur');
      return { fiche, ok: true };
    }
  }

  // Toute seule : la machine à l'arrêt, plus aucun geste depuis CALME, et quelque chose de changé.
  let auto = null;
  let dejaDit = '';
  let minuterieGarde = 0;
  function planifierGarde(ms = CALME) {
    clearTimeout(minuterieGarde);
    minuterieGarde = 0;
    if (ouverte !== null && !sansPlaces) minuterieGarde = setTimeout(() => garderSeule(), ms);
  }
  // On joue des notes, sur le FM-1 ou au clavier : écrire dans sa mémoire peut s'entendre, la garde attend le silence.
  const surNote = ({ octets: [statut, , force] }) => { if (minuterieGarde && (statut & 0xf0) === 0x90 && force) planifierGarde(); };
  // `ecrire` à faux : regarder seulement quelle place est ouverte. Une chanson vient peut-être d'être chargée sur le FM-1 :
  // la reconnaître avant que des retouches ne la rendent différente de sa place.
  let minuterieVoir = 0;
  const surRecharge = () => {
    clearTimeout(minuterieVoir);
    if (ouverte !== null) minuterieVoir = setTimeout(() => (auto ? auto.then(surRecharge) : garderSeule({ ecrire: false })), 300);
  };
  // Fenêtre fermée : ce que porte le FM-1 est lu d'avance, à la connexion puis à l'arrêt, sans rien écrire. Ouverte en
  // pleine lecture, elle a de quoi montrer. (Une place ouverte est déjà suivie par la garde.)
  let minuterieLire = 0;
  function lireDAvance(ms = 1500) {
    clearTimeout(minuterieLire);
    minuterieLire = setTimeout(() => { if (!ouvert()) garderSeule({ ecrire: false }); }, ms);
  }
  function garderSeule({ ecrire = true } = {}) {
    if (ecrire) minuterieGarde = 0;
    if (auto || (ecrire && (ouverte === null || sansPlaces)) || !branche() || ctx.lecture.joue) return;      // l'arrêt la relance
    if (enCours || coupure || reprise || relit || ctx.enregistrement || karma.restaurationEnCours || enAttente() || enVol
      || [...notesDe(ctx).tenues.values()].some((t) => t.source === 'clavier')) { if (ecrire) planifierGarde(); else lireDAvance(CALME); return; }
    auto = (async () => {
      if (await karma.enLecture()) return;
      if (!liste.length) await relire();
      await toutLire();
      const suivant = enTempo;
      enTempo = null;
      await suivant;
      if (ouverte === null || !places || !connu || !ecrire) return;
      const c = presente();
      const objet = bpmMac() === null ? c.boucle.objet : avecTempo(c.boucle.objet, bpmMac());
      const connus4 = surMac(courante)?.boucle.globaux;
      globauxVus(karma.etat, vusHors);
      // Pas de fichier, et des pistes jamais choisies : leurs générateurs sont lus, sinon ils seraient gardés comme éteints.
      if (!connus4 && [0, 1, 2, 3].some((t) => !vusHors.pistes[t]) && !memeChanson(places[ouverte].contenu, { ...c, boucle: { objet } })) noterHors(await lireGlobaux(karma));
      if (ouverte === null || !places || !connu) return;
      const { ok } = await garderOuverte({ ...c, boucle: { objet, globaux: globauxVus(karma.etat, vusHors, connus4) } }, ouverte, { seule: true });
      dejaDit = '';
      if (!ok) planifierGarde();                       // changée pendant ce temps
    })().catch((erreur) => {
      console.info('chanson', erreur);
      if (coupee(erreur) || !karma.etat.connecte || ['en-lecture', 'lecture-en-cours'].includes(erreur.code)) return;
      // un disque plein, un dossier interdit : dit une fois, réessayé plus tard
      if (erreur.message !== dejaDit) { dejaDit = erreur.message; dire(`${citee()} n’est pas gardée : ${erreur.message}`, 'erreur'); }
      planifierGarde(4 * CALME);
    }).finally(() => { auto = null; dessiner(); });
  }

  // La chanson en cours, avec un raccourci : celle d'une place se charge d'un coup, sans repasser par l'USB.
  const atelier = (texte) => ({
    ...chanson(texte), lire: photoComplete,
    // une autre chanson va prendre la place de celle-ci : gardée d'abord (à moitié écrite, elle ne se garde pas)
    async proteger(la, laisses, entier) {
      if (entier || blanche(la)) return '';
      if (ouverte !== null) { await garderOuverte(la); return ''; }
      return laisses.some((x) => x && pareilles(la, x)) ? '' : garderInconnue(la, null);
    },
    async ecrire(cible, la) {
      const k = bpmMac() === null ? places?.findIndex((p) => memeChanson(p.contenu, cible)) ?? -1 : -1;
      let ok = false;
      if (k >= 0) {
        try {
          const pris = await ecrireGlobaux(karma, cible.boucle.globaux, la.boucle.globaux);
          await karma.chargerPlace(k);
          await karma.relireGlobaux();
          ok = pris && memeChanson(enChanson(await relireTout(karma, connus)), cible);
        } catch (erreur) { erreur.entame = true; throw erreur; }
      }
      if (ok) await suivreTempo(cible.boucle.objet); else ok = await chanson(texte).ecrire(cible, la);
      noterHors(cible.boucle.globaux);
      return ok;
    },
  });
  // Une place qui n'est pas ouverte : son contenu (null si elle est vide), le nom que l'appli lui connaît, son empreinte.
  const lieu = (k) => ({
    pareils: (a, b) => (a.contenu && b.contenu ? memeChanson(a.contenu, b.contenu) : !a.contenu === !b.contenu),
    calee: (x) => x, suivre: async () => {},
    async lire() {
      await lireLesPlaces();
      if (places[k].utilisee && !places[k].contenu) throw new Error(`Ce qu’il y a dans ${SONG(k)} est illisible : efface-la d’abord sur le FM-1, SAVE deux fois, puis KNOB 2.`);
      return { contenu: places[k].contenu, fiche: aNous(k) ? rangees[k] : null, empreinte: empreinte(k) };
    },
    // `la` : ce que lire() vient de rendre. La place porte autre chose : rien ne s'écrit (karma.js, #encoreElle).
    async ecrire({ contenu: c, fiche = null }, la) {
      const ok = await mettreDansPlace(karma, k, c, la?.empreinte);
      await lireLesPlaces();
      if (ok) {
        noter(k, fiche);
        // elle portait la chanson en cours, sauvée là sur le FM-1 : celle-ci n'a plus de place
        if (k === ouverte) { const vue = derniereVue; poser({ fiche: courante, place: null, titre: titreVoulu }); derniereVue = vue; }
      }
      return ok;
    },
    async proteger(la, laisses) {
      return !la.contenu || laisses.some((x) => x && this.pareils(la, x)) ? '' : garderInconnue(la.contenu, k);
    },
  });

  // Écrit puis mis à la Corbeille : une version ancienne n'écrase pas le fichier, et ne disparaît pas sans trace.
  async function versLaCorbeille(titre, photo) {
    const nom = await copieAvant('chanson', libre('chanson', titre), photo);
    await appeler('fichiers.corbeille', { nom }).catch((erreur) => { erreur.avantEcriture = true; throw erreur; });
    await relire();
  }
  // Ce qu'une place contenait reste sur le Mac. Un morceau déjà là sous une autre version ne fait pas un fichier de plus :
  // le plus récent reste dans le fichier, l'autre passe par la Corbeille. `choisi` : le fichier qu'on met à sa place, qui ne
  // change pas ; `ouvre` : celui de la chanson ouverte. -> {titre, jetee} ou null s'il n'y avait rien à garder
  async function garderCopie(c, k, { choisi = null, ouvre = null } = {}) {
    if (!c || blanche(c)) return null;
    await relire();
    const deja = jumelle(c);
    if (deja) return { titre: deja.titre, jetee: false };
    const f = versionDe(c, k);
    // tenu ailleurs et vraiment différent : c'est une variante, gardée à part
    const ailleurs = f && prise(f, k, ouvre);
    if (f && (!ailleurs || memeAuTempoPres(surMac(f), c))) {
      // une place ne retient pas les générateurs : ceux du fichier restent
      const photo = { boucle: { objet: c.boucle.objet, globaux: surMac(f).boucle.globaux }, parties: c.parties, ordre: c.ordre };
      // plus ancien : ce que l'appli a mis dans une place fermée, quand son fichier a été réécrit depuis
      if (ailleurs || f.nom === choisi || (k !== null && k !== ouverte && aNous(k))) { await versLaCorbeille(f.titre, photo); return { titre: f.titre, jetee: true }; }
      await copieAvant('chanson', f.titre, photo, { dans: f.nom });
      return { titre: f.titre, jetee: false };
    }
    const titre = libre('chanson', f ? sansNumero(f.titre) : (k === null ? null : titresDesPlaces()[k]) ?? titrePour(c));
    await copieAvant('chanson', titre, c);
    return { titre, jetee: false };
  }
  const ditGardee = (g, verbe = 'reste') => (!g ? '' : g.jetee ? ` L’ancienne version de « ${g.titre} » est dans la Corbeille du Mac.` : ` « ${g.titre} » ${verbe} sur le Mac.`);
  async function copier(c, k, options, verbe) { return ditGardee(await garderCopie(c, k, options), verbe); }
  // Autre chose que ce que le geste y avait laissé : gardé d'abord, et dit.
  async function garderInconnue(c, k) {
    const g = await garderCopie(c, k);
    return g ? `${k === null ? 'La chanson en cours' : SONG(k)} avait changé sur le FM-1 : ce qu’il y avait est ${g.jetee ? 'dans la Corbeille du Mac' : 'gardé sur le Mac'}, « ${g.titre} ».` : '';
  }

  // La chanson en cours n'avait pas de place : elle prend celle-là.
  function changeeEntreTemps(k) { throw Object.assign(new Error(`${SONG(k)} vient de changer sur le FM-1 : regarde ce qu’il y a dedans, puis recommence.`), { avantEcriture: true }); }
  async function placer(k) {
    const nom = citee().replace(/^Ta/, 'ta');
    if (!await feuVert({ joue: `Le FM-1 joue. L’arrêter et mettre ${nom} dans ${SONG(k)} ?`, texte: 'Rien ne se perd : ce qui y est reste sur le Mac.', okJoue: 'Arrêter et mettre' })) return;
    const libelle = `Mettre ${nom} dans ${SONG(k)}`;
    const apres = { fiche: courante, place: k };
    let reste = '';
    let photo = null;
    await operer({
      ou: lieu(k), libelle, attente: `Je mets ${nom} dans ${SONG(k)}…`, titreAvant: `Avant de remplir ${SONG(k)}`, cible: () => ({ contenu: photo }),
      async faire(avant) {
        reste = await copier(avant.contenu, k);
        photo = await photoComplete();
        const { fiche, ok } = await garderOuverte(photo, k, { attendue: avant.empreinte });
        if (ok && !memeChanson(places[k].contenu, photo)) {
          if (!memeEmpreinte(places[k], avant.empreinte)) changeeEntreTemps(k);
          throw Object.assign(new Error('Elle est trop grande pour une place du FM-1 : elle est gardée sur le Mac seulement.'), { avantEcriture: true });
        }
        rangees[k] = fiche;
        apres.fiche = fiche;
        return ok;
      },
      noms: [situation(), apres], fait: () => `${appelee(apres.fiche)} est dans ${SONG(k)}.${reste}`, rate: `${SONG(k)} n’a pas changé.`,
    });
  }

  async function ouvrirPlace(k) {
    if (!places || k === ouverte) return;
    if (cherchePlace()) { await placer(k); return; }
    const p = places[k];
    const fiche = ficheDePlace(k);
    const titre = titresDesPlaces()[k] ?? '';
    const nom = p.utilisee ? `« ${titre} »` : 'une nouvelle chanson';
    if (!await feuVert({
      joue: `Le FM-1 joue. L’arrêter et ${p.utilisee ? 'ouvrir' : 'commencer'} ${nom} ?`, texte: 'La chanson ouverte est gardée d’abord.', okJoue: p.utilisee ? 'Arrêter et ouvrir' : 'Arrêter et commencer',
    })) return;
    // Une place ne retient pas les générateurs : ceux du fichier du Mac, si c'est la même chanson.
    if (p.utilisee && !p.contenu) { dire(`Ce qu’il y a dans ${SONG(k)} est illisible.`, 'erreur'); return; }
    const hors = memeChanson(surMac(fiche), p.contenu) ? surMac(fiche).boucle.globaux : pageBlanche().globaux;
    const cible = !p.utilisee ? nouvelleChanson() : { ...p.contenu, boucle: { objet: p.contenu.boucle.objet, globaux: hors } };
    const libelle = p.utilisee ? `Ouvrir ${SONG(k)}` : `Commencer une chanson dans ${SONG(k)}`;
    const depuis = situation();
    const ou = atelier(libelle);
    await operer({
      ou, libelle, attente: p.utilisee ? `J’ouvre ${nom}…` : 'Je prépare une nouvelle chanson…', titreAvant: 'Avant d’ouvrir une chanson', unique: true,
      async faire(avant) {
        depuis.fiche = (await garderOuverte(avant)).fiche;
        await lireLesPlaces();
        if (!memeEmpreinte(places[k], p)) changeeEntreTemps(k);
        return ou.ecrire(cible, avant);
      },
      noms: [depuis, { fiche, place: k, titre }], cible,
      fait: () => (p.utilisee ? `${nom} est ouverte.` : `Nouvelle chanson, dans ${SONG(k)}.`), rate: `${SONG(k)} n’est pas ouverte.`,
    });
  }

  // Une chanson du Mac dans une place. Dans celle qui est ouverte, elle s'ouvre.
  // La place ouverte va être remplacée : la chanson en cours est gardée, et ce que la place porte aussi s'il a changé sans l'appli.
  async function liberer(k, avant, depuis, choisi = null) {
    depuis.fiche = (await garderOuverte(avant, ouverte, { choisi })).fiche;
    const autre = memeChanson(places[k].contenu, avant) ? null : await garderCopie(places[k].contenu, k, { choisi, ouvre: depuis.fiche?.nom });
    return depuis.fiche ? ` « ${depuis.fiche.titre} » reste sur le Mac.` : ditGardee(autre);
  }
  // Un refus après une première écriture : l'état d'avant est à remettre.
  const apresCoup = (p) => p.catch((erreur) => { erreur.avantEcriture = false; throw erreur; });
  async function mettreChanson(f, k) {
    const c = contenu(f);
    if (!c || !places) return;
    if (memeChanson(places[k].contenu, c) && k !== ouverte) { dire(`« ${f.titre} » est déjà dans ${SONG(k)}.`); return; }
    if (k === ouverte && f.nom === courante?.nom) { dire(`« ${f.titre} » est déjà ouverte.`); return; }
    if (!await feuVert({ joue: `Le FM-1 joue. L’arrêter et mettre « ${f.titre} » dans ${SONG(k)} ?`, texte: 'Rien ne se perd : ce qui y est reste sur le Mac.', okJoue: 'Arrêter et mettre' })) return;
    const libelle = `Mettre « ${f.titre} » dans ${SONG(k)}`;
    const attente = `Je mets « ${f.titre} » dans ${SONG(k)}…`;
    const rate = `${SONG(k)} n’a pas changé.`;
    let reste = '';
    const fait = () => `« ${f.titre} » est dans ${SONG(k)}.${reste}`;
    if (k !== ouverte) {
      const ou = lieu(k);
      const cible = { contenu: c, fiche: ficheDe(f) };
      await operer({
        ou, libelle, attente, titreAvant: `Avant de remplir ${SONG(k)}`, cible, fait, rate,
        async faire(avant) { reste = await copier(avant.contenu, k, { choisi: f.nom }); return ou.ecrire(cible, avant); },
      });
      return;
    }
    const depuis = situation();
    const ou = atelier(libelle);
    await operer({
      ou, libelle, attente, titreAvant: 'Avant d’ouvrir une chanson', unique: true, cible: c, fait, rate, noms: [depuis, { fiche: ficheDe(f), place: k }],
      async faire(avant) {
        reste = await liberer(k, avant, depuis, f.nom);
        const la = empreinte(k);
        return await ou.ecrire(c, avant) && apresCoup(sauverDans(k, c, la));
      },
    });
  }

  async function viderPlace(k) {
    const titre = titresDesPlaces()[k] ?? '';
    if (!await feuVert({ joue: `Le FM-1 joue. L’arrêter et déplacer « ${titre} » sur le Mac ?`, texte: 'Rien ne se perd : ce qui est dans la place est sur le Mac avant qu’elle se vide.', okJoue: 'Arrêter et déplacer' })) return;
    const libelle = `Déplacer ${SONG(k)} sur le Mac`;
    const commun = { libelle, attente: `Je déplace « ${titre} » sur le Mac…`, rate: `${SONG(k)} n’a pas changé.` };
    let reste = '';
    const fait = () => `${SONG(k)} est libre.${reste}`;
    if (k !== ouverte) {
      const ou = lieu(k);
      await operer({ ...commun, ou, titreAvant: `Avant de libérer ${SONG(k)}`, cible: { contenu: null }, fait, async faire(avant) { reste = await copier(avant.contenu, k, {}, 'est'); return ou.ecrire({ contenu: null }, avant); } });
      return;
    }
    const depuis = situation();
    const ou = atelier(libelle);
    await operer({
      ...commun, ou, titreAvant: 'Avant d’ouvrir une chanson', unique: true, cible: nouvelleChanson(), fait, noms: [depuis, { fiche: null, place: k }],
      async faire(avant) {
        reste = `${(await liberer(k, avant, depuis)).replace(' reste ', ' est ')} Ta boucle repart à zéro : ⌘Z remet tout.`;
        const la = { empreinte: empreinte(k) };
        return await ou.ecrire(nouvelleChanson(), avant) && apresCoup(lieu(k).ecrire({ contenu: null }, la));
      },
    });
  }

  /* ---- écouter ---- */
  // Où en est la chanson : le FM-1 ne le dit pas, l'appli le calcule (progression.js), pour la bande de la fenêtre comme
  // pour celle du haut.
  const position = creerPosition();
  let metronome = 0;
  const longueursDe = (o, vus) => o.blocs.map((b) => b.mesures || (vus[b.partie]?.tours ?? 1));
  const tempoJoue = () => bpmMac() ?? karma.etat.globaux[0];
  function suivreBande() {
    const m = ordre && karma.etat.modeChanson && karma.etat.transport.joue ? position.lire(tempoJoue()) : null;
    bande.allumer(m === null ? null : reperer(m, longueursDe(ordre, resumes), ordre.recommencer).rang);
  }
  function partir(joue, depuisLeDebut) {
    clearInterval(metronome);
    // arrivée en pleine lecture : la position est inconnue, jamais comptée de zéro
    if (joue) position.partir(depuisLeDebut && !karma.etat.douteux); else position.arreter();
    if (joue) metronome = setInterval(suivreBande, 200);
    suivreBande();
  }
  // Ce que montre la bande du haut, ou null : pas branché, LOOP MODE, ou KARMA ne dit pas le mode.
  let vueBande = null;
  let cleVue = '';
  function noterBande() {
    const cle = JSON.stringify([ordre, courante?.titre, titreVoulu, liste.length, resumes.map((r) => r?.tours ?? 0)]);
    if (cle === cleVue) return;
    cleVue = cle;
    vueBande = {
      nom: nomOuverte(), recommencer: ordre.recommencer,
      blocs: ordre.blocs.map((b, i) => ({ lettre: LETTRES[b.partie - 1], mesures: longueursDe(ordre, resumes)[i], vide: !resumes[b.partie] })),
    };
    try { globalThis.localStorage?.setItem(EN_BANDE, JSON.stringify(vueBande)); } catch { /* sans mémoire */ }
  }
  function suivi() {
    if (!branche()) return null;
    const mode = karma.etat.modeChanson;
    const joue = Boolean(karma.etat.transport.joue);
    if (mode === false) {
      cleVue = '';
      vueBande = null;
      try { globalThis.localStorage?.removeItem(EN_BANDE); } catch { /* sans mémoire */ }
      return null;
    }
    if (mode === true && connu && ordre) noterBande();
    let vue = vueBande;
    // branchée alors qu'elle jouait déjà : KARMA ne dit rien avant l'arrêt, on montre la dernière chanson vue, sans trait
    const arrivee = joue && Boolean(karma.etat.douteux);
    if (!vue && arrivee) { try { vue = JSON.parse(globalThis.localStorage?.getItem(EN_BANDE) ?? 'null'); } catch { /* sans mémoire */ } }
    if (!vue || (mode === null && !arrivee)) return null;
    const bpm = tempoJoue();
    const mesures = joue && mode === true ? position.lire(bpm) : null;
    return { ...vue, bpm, mesures, inconnue: joue && mesures === null };
  }

  // La longueur de la chanson, en 24es de temps ; 0 si elle recommence.
  const impulsions = () => (ordre.recommencer ? 0 : ordre.blocs.reduce((n, b) => n + (b.mesures || (resumes[b.partie]?.tours ?? 1)), 0) * 96);
  async function jouer(tout) {
    if (!branche()) { dire(DEBRANCHE); return; }
    const jouait4 = ctx.lecture.joue;
    if (jouait4 && !await ctx.lecture.arreter()) return;
    if (jouait4 && karma.etat.modeChanson === tout) return;      // le même bouton : il arrêtait
    try {
      if (enAttente() && !await envoyer() && tout) return;      // l'ancien ordre jouerait ; pourquoi : dit par envoyer
      if (tout && !connu) prendre(await relireTout(karma, connus));
      const manque = tout ? vides(ordre, resumes.slice(1)).map((n) => LETTRES[n - 1]) : [];
      if (manque.length) { dire(`${listeDe(manque)} ${manque.length > 1 ? 'sont vides' : 'est vide'} : sauve ta boucle dedans, ou enlève ${manque.length > 1 ? 'ces blocs' : 'ce bloc'} de l’ordre.`, 'erreur'); return; }
      await karma.jouerChanson(tout);
      await ctx.lecture.lancer({ impulsions: tout ? impulsions() : 0 });
    } catch (erreur) { dire(coupee(erreur) ? DEBRANCHE : erreur.message, 'erreur'); }
  }

  const contenu = (f) => {
    const c = lus.get(f.nom);
    if (c?.contenu) return c.contenu;
    dire(c?.erreur ?? 'Ce fichier est illisible.', 'erreur');
    return null;
  };

  async function charger(f) {
    await relire().catch(() => {});
    if (!liste.some((x) => x.nom === f.nom)) { dessiner(); dire(`« ${f.titre} » n’est plus dans le dossier des sauvegardes.`, 'erreur'); return; }
    const fichier = contenu(f);
    const entiere = f.type === 'chanson';
    if (!fichier || !await feuVert({
      remplace: true, titre: `Charger « ${f.titre} » ?`, joue: `Le FM-1 joue. L’arrêter et charger « ${f.titre} » ?`,
      texte: entiere ? `Elle remplace ta boucle, les boucles A à D et l’ordre. ⌘Z les remet.${rappel()}` : 'Elle remplace ta boucle. ⌘Z la remet.',
      ok: 'Charger', okJoue: 'Arrêter et charger',
    })) return;
    const libelle = `Charger « ${f.titre} »`;
    const ou = entiere ? chanson(libelle) : travail(libelle);
    if (await operer({
      ou, libelle, attente: `Je charge « ${f.titre} »…`, titreAvant: `Avant de charger ${f.titre}`,
      faire: (avant) => ou.ecrire(fichier, avant), fait: () => `« ${f.titre} » est chargée.`, rate: `« ${f.titre} » n’est pas chargée.`,
      noms: entiere ? [situation(), { fiche: ficheDe(f), place: ouverte }] : null, cible: fichier,
    })) fermer();
  }

  // Ce qu'une boucle A à D ne retient pas, dit en une phrase.
  const perdu = (globaux, lettre) => {
    const quoi = horsPartie(globaux);
    return quoi.length ? ` Une boucle du FM-1 ne retient pas les ${listeDe(quoi)} : ${lettre} jouera les notes, sans eux.` : '';
  };

  // SAVE + une touche, sur le FM-1, remplit une boucle sans prévenir l'appli : elle est relue avant de décider s'il faut
  // demander. En lecture, la lire ferait craquer le son : on demande. -> null si une autre lecture est déjà en route.
  let relit = false;
  async function avantEcriture(n) {
    if (relit) return null;
    relit = true;
    try {
      if (!branche() || ctx.lecture.joue || await karma.enLecture()) return { doute: true };
      await karma.vider();
      const [ta, objet] = await karma.lireObjets({ objets: [0, n + 1] });
      return { pleine: objet.len > 0, pareille: objet.len > 0 && memeTravail(objet, ta) };
    } catch (erreur) {
      console.info('chanson', erreur);
      return { doute: true };
    } finally { relit = false; }
  }

  async function mettre(f, n) {
    const fichier = contenu(f);
    if (!fichier) return;
    const lettre = LETTRES[n - 1];
    const place = await avantEcriture(n);
    if (!place) return;
    const pleine = place.pleine || place.doute;
    const phrase = perdu(fichier.globaux, lettre);
    if (!await feuVert({
      remplace: pleine, titre: `Remplacer la boucle ${lettre} ?`, joue: `Le FM-1 joue. L’arrêter et mettre « ${f.titre} » en ${lettre} ?`,
      texte: `${place.pleine ? `${lettre} n’est pas vide. ⌘Z la remet.` : place.doute ? `${lettre} contient peut-être une autre boucle. ⌘Z la remet.` : 'Ta boucle ne bouge pas.'}${phrase}`,
      ok: 'Remplacer', okJoue: pleine ? 'Arrêter et remplacer' : 'Arrêter et mettre',
    })) return;
    const libelle = `Mettre « ${f.titre} » en ${lettre}`;
    const ou = partie(n, libelle);
    await operer({
      ou, libelle, attente: `Je mets « ${f.titre} » en ${lettre}…`, titreAvant: `Avant de remplir la boucle ${lettre}`,
      faire: () => ou.ecrire({ place: fichier.objet }), cible: ({ travail: ta }) => ({ travail: ta, place: fichier.objet }), fait: () => `« ${f.titre} » est dans la boucle ${lettre}.${phrase}`, rate: `La boucle ${lettre} n’est pas remplie.`,
    });
  }

  async function ranger(n) {
    const lettre = LETTRES[n - 1];
    const place = await avantEcriture(n);
    if (!place) return;
    // rien à demander si elle est vide ou contient déjà ta boucle
    const autre = place.doute || (place.pleine && !place.pareille);
    if (!await feuVert({
      remplace: autre, titre: `Remplacer la boucle ${lettre} ?`, joue: `Le FM-1 joue. L’arrêter et sauver ta boucle en ${lettre} ?`,
      texte: place.doute ? `${lettre} contient peut-être une autre boucle. ⌘Z la remet.` : autre ? `${lettre} contient une autre boucle. ⌘Z la remet.` : 'Ta boucle ne bouge pas.',
      ok: 'Remplacer', okJoue: autre ? 'Arrêter et remplacer' : 'Arrêter et sauver',
    })) return;
    const libelle = `Sauver dans la boucle ${lettre}`;
    const ou = partie(n, libelle);
    let phrase = '';
    await operer({
      ou, libelle, attente: `Je sauve ta boucle en ${lettre}…`, titreAvant: `Avant de remplir la boucle ${lettre}`,
      async faire() {
        const { objet, globaux } = await photographier(karma);
        phrase = perdu(globaux, lettre);
        await karma.enregistrerProjet(n);
        return memeTravail(await lirePartie(karma, n), objet);
      },
      cible: ({ travail: ta }) => ({ travail: ta, place: ta.objet }), fait: () => `Sauvée dans ${lettre}.${phrase}`, rate: `La boucle ${lettre} n’est pas remplie.`,
    });
  }

  /* ---- envoyer une boucle dans une autre chanson ---- */
  // Le fichier est aussi celui de la chanson ouverte, ou d'une autre place que `k` : la chanson de `k` en prend un à elle.
  const partage = (f, k) => Boolean(f) && (f.nom === courante?.nom || [0, 1, 2].some((j) => j !== k && (places ? places[j].utilisee && ficheDePlace(j)?.nom : rangees[j]?.nom) === f.nom));      // débranché : ce qu'on savait
  // Une place qui n'est pas ouverte et le fichier du Mac de sa chanson, écrits l'un après l'autre : le Mac a toujours la
  // même chanson que la place, et ses générateurs, qu'une place ne retient pas.
  function lieuGarde(k) {
    const nu = lieu(k);
    let creee = null;               // le fichier que ce geste a fait naître : défait, il va à la Corbeille
    async function retirer(sauf) {
      const nom = creee?.nom;
      if (!nom || nom === sauf?.nom) return;
      creee = null;
      if (liste.some((f) => f.nom === nom)) { await appeler('fichiers.corbeille', { nom }); await relire(); }
    }
    return {
      ...nu,
      // Ouverte ou retouchée depuis : défaire l'envoi emporterait ce qui y a été fait, dans la place et dans son fichier.
      refus(la, laisse) {
        if (k === ouverte) return `${SONG(k)} est ouverte maintenant : rien n’a bougé, ce que tu y fais reste.`;
        return laisse && !this.pareils(la, laisse) ? `${SONG(k)} a changé depuis : rien n’a bougé, ce que tu y as fait reste.` : '';
      },
      async lire() {
        const la = await nu.lire();
        const fiche = la.contenu ? ficheDePlace(k) : null;
        return { ...la, fiche, globaux: surMac(fiche)?.boucle.globaux ?? null };
      },
      async ecrire(cible, la) {
        const ok = await nu.ecrire(cible, la);
        if (ok) await this.suivre(cible);
        return ok;
      },
      async suivre({ contenu: c, fiche = null, titre = 'Sans titre', globaux = null }) {
        await relire();
        if (!c) { await retirer(null); return; }
        if (k === ouverte || partage(fiche, k)) { await retirer(fiche); return; }      // ce fichier suit une autre chanson
        // déjà sur le Mac, dans une chanson qui n'est nulle part : c'est elle, pas une deuxième fois la même
        const jumelle4 = fiche ? null : jumelle(c);
        let f = liste.find((x) => x.nom === fiche?.nom) ?? (jumelle4 && !partage(jumelle4, k) ? jumelle4 : undefined);
        // une autre version du même morceau : mise à jour, l'ancienne à la Corbeille
        const version = f ? null : versionDe(c, k);
        if (version && !partage(version, k)) f = version;
        const photo = { boucle: { objet: c.boucle.objet, globaux: globaux ?? pageBlanche().globaux }, parties: c.parties, ordre: c.ordre };
        const mac = surMac(f);
        let gardee = f && ficheDe(f);
        if (!memeChanson(mac, photo) || JSON.stringify(mac.boucle.globaux) !== JSON.stringify(photo.boucle.globaux)) {
          const nom = f?.titre ?? libre('chanson', version ? sansNumero(version.titre) : fiche?.titre ?? titre);
          const ecrit = await ecrireFichier('chanson', nom, photo, { dans: f?.nom ?? null, sansCorbeille: !version && Boolean(mac) && !grandChangement(photo, mac) });      // une boucle s'en va : l'ancienne version va à la Corbeille
          gardee = ficheDe({ nom: ecrit, titre: nom });
          if (!f) creee = gardee;
        }
        noter(k, gardee);
        await retirer(gardee);
      },
    };
  }
  const nomDe = (i) => (i ? `la boucle ${LETTRES[i - 1]}` : 'ta boucle');
  const majuscule = (texte) => texte.charAt(0).toUpperCase() + texte.slice(1);
  const AUTRE_CHARGEE = 'Une autre boucle ou une autre chanson a été chargée sur le FM-1 : rien n’est envoyé. Regarde, puis recommence.';
  // `montree` : A à D, la boucle qu'on voyait en cliquant. Pas son tempo : jouer la chanson lui donne celui de ta boucle.
  async function lireSource(i, montree) {
    if (!i) return photographier(karma, { bpm: bpmMac() });
    const objet = await lirePartie(karma, i);
    if (!objet.len || !memeTravail(avecTempo(objet, tempoDe(montree)), montree)) throw new Error(AUTRE_CHARGEE);
    return { objet, globaux: null };
  }
  // `i` : 0 ta boucle, 1 à 4 A à D. C'est une copie : la chanson ouverte ne bouge pas.
  async function envoyerBoucle(i) {
    if (!branche()) { dire(DEBRANCHE); return; }
    if (!places || !boucles[i]) return;
    if (!pleine(boucles[i])) { dire(`${majuscule(nomDe(i))} est vide : il n’y a rien à envoyer.`); return; }
    const titres = titresDesPlaces();
    const vues = places;
    // La chanson jouée en SONG passe d'une boucle à l'autre dans ta boucle ; A à D, elles, ne bougent pas : on les compare.
    const [depuis, montree] = [[ouverte, i ? 0 : karma.etat.remplacements], boucles[i]];
    const ou4 = await choisirOu({
      titre: `Envoyer ${nomDe(i)} dans une autre chanson`, mot: `Clique l’endroit où la mettre. C’est une copie : ${citee()} ne change pas.`, dans: ouvert() ? menu : document.body,
      rangs: [0, 1, 2].filter((k) => k !== ouverte).map((k) => ({
        rang: k, nom: titres[k], illisible: vues[k].utilisee && !vues[k].contenu,
        boucles: [0, 1, 2, 3].map((n) => { const o = vues[k].contenu?.parties[n]; return pleine(o) ? resumer(o) : null; }),
      })),
    });
    if (ou4 && !memeOrdre(depuis, [ouverte, i ? 0 : karma.etat.remplacements])) {
      dire(ctx.lecture.joue ? 'Ta boucle a changé pendant la lecture : rien n’est envoyé. Arrête la lecture, puis recommence.' : AUTRE_CHARGEE, 'erreur');
      return;
    }
    if (ou4?.neuve) await envoyerDansNeuve(i, montree);
    else if (ou4) await envoyerDansPlace(i, montree, ou4.rang, ou4.partie, vues[ou4.rang], titres[ou4.rang]);
  }
  async function envoyerDansPlace(i, montree, k, n, vue, titre) {
    const lettre = LETTRES[n - 1];
    const remplace = pleine(vue.contenu?.parties[n - 1]);
    if (!await feuVert({
      remplace, titre: `Remplacer la boucle ${lettre} de « ${titre} » ?`, joue: `Le FM-1 joue. L’arrêter et envoyer ${nomDe(i)} dans ${SONG(k)} ?`,
      texte: remplace ? `${lettre} contient une autre boucle. ⌘Z la remet.` : `${lettre} est vide : rien n’est remplacé.`,
      ok: 'Remplacer', okJoue: remplace ? 'Arrêter et remplacer' : 'Arrêter et envoyer',
    })) return;
    const libelle = `Envoyer ${nomDe(i)} dans ${SONG(k)}`;
    const nu = lieuGarde(k);
    let source = null;
    let apres = null;
    let partagee = null;              // su avant d'écrire : débranché en route, les places ne se lisent plus
    // lue avec la place : débranché avant la première écriture, il n'y a rien à reprendre
    const ou = { ...nu, async lire() { source ??= await lireSource(i, montree); return nu.lire(); } };
    const voulue = (avant) => {
      apres ??= avecBoucle(avant.contenu, n, source.objet);
      partagee ??= partage(avant.fiche, k);
      return { contenu: apres, fiche: partagee ? null : avant.fiche, titre: titre ?? undefined, globaux: apres.neuve && source.globaux ? source.globaux : avant.globaux };
    };
    const phrases = () => {
      const [elle, chanson4] = [tempoDe(source.objet), tempoDe(apres.boucle.objet)];
      return `${source.globaux ? perdu(source.globaux, lettre) : ''}${elle === chanson4 ? '' : ` ${SONG(k)} est à ${chanson4} BPM : elle y jouera à ce tempo.`}`;
    };
    await operer({
      ou, libelle, attente: `J’envoie ${nomDe(i)} dans ${SONG(k)}…`, titreAvant: `Avant de remplir ${SONG(k)}`, cible: voulue,
      async faire(avant) {
        if (k === ouverte || !memeEmpreinte(vue, avant.empreinte)) changeeEntreTemps(k);
        try { emballerPlace(voulue(avant).contenu); } catch (erreur) { erreur.avantEcriture = true; throw erreur; }
        // Ce que la place contient reste sur le Mac : son fichier, ou une copie si elle n'en a pas.
        if (!avant.fiche && avant.contenu) { await copier(avant.contenu, k); avant.fiche = ficheDePlace(k); }
        return ou.ecrire(voulue(avant), avant);
      },
      fait: () => `${majuscule(nomDe(i))} est dans ${SONG(k)}, boucle ${lettre}.${phrases()}`, rate: `${SONG(k)} n’a pas changé.`,
      action: { libelle: `Ouvrir ${SONG(k)}`, faire: async () => { await ouvrir(); await ouvrirPlace(k); } },      // cliquer le message a fermé la fenêtre
    });
  }
  // Un fichier de plus sur le Mac ; le FM-1 n'est pas touché.
  async function envoyerDansNeuve(i, montree) {
    if (!await feuVert({ joue: `Le FM-1 joue. L’arrêter et envoyer ${nomDe(i)} dans une nouvelle chanson ?`, texte: 'Pour tout lire, il faut l’arrêter.', okJoue: 'Arrêter et envoyer' })) return;
    let ecrit = null;
    await sousVoile('Je prépare la nouvelle chanson…', async () => {
      try {
        const { objet, globaux } = await lireSource(i, montree);
        const { boucle, parties, ordre: o } = avecBoucle(null, 1, objet);
        const nom = libre('chanson', 'Sans titre');
        ecrit = await ecrireFichier('chanson', nom, { boucle: { objet: boucle.objet, globaux: globaux ?? boucle.globaux }, parties, ordre: o });
        dire(`${majuscule(nomDe(i))} est dans une nouvelle chanson, sur le Mac. Donne-lui un nom, puis mets-la dans une SONG.`, 'ok');
      } catch (e) {
        dire(coupee(e) ? 'Le FM-1 a été débranché : rien n’est envoyé.' : `Rien n’est envoyé. ${e.message}`, 'erreur');
      }
    });
    if (!ecrit) return;
    renomme = recu = ecrit;
    dessiner();
    ul.querySelector(`li[data-nom="${CSS.escape(ecrit)}"]`)?.scrollIntoView({ block: 'nearest' });
  }

  async function chargerBoucle(n) {
    const lettre = LETTRES[n - 1];
    const place = await avantEcriture(n);
    if (!place) return;
    if (place.doute ? !karma.etat.projets[n - 1] : !place.pleine) { dire(branche() ? `La boucle ${lettre} est vide.` : DEBRANCHE); relireBientot(); return; }
    if (!await feuVert({
      remplace: true, titre: `Charger la boucle ${lettre} ?`, joue: `Le FM-1 joue. L’arrêter et charger la boucle ${lettre} ?`,
      texte: 'Elle remplace ta boucle. ⌘Z la remet.', ok: `Charger ${lettre}`, okJoue: `Arrêter et charger ${lettre}`,
    })) return;
    const libelle = `Charger la boucle ${lettre}`;
    const ou = travail(libelle);
    await operer({
      ou, libelle, attente: `Je charge la boucle ${lettre}…`, titreAvant: `Avant de charger la boucle ${lettre}`,
      async faire() {
        const voulue = await lirePartie(karma, n);
        if (!voulue.len) throw new Error('Elle est vide.');
        await karma.chargerProjet(n);
        const [ta] = await karma.lireObjets({ objets: [0] });
        return memeTravail(ta, voulue);
      },
      fait: () => `Boucle ${lettre} chargée.`, rate: `La boucle ${lettre} n’est pas chargée.`,
    });
  }

  async function viderBoucle(n) {
    const lettre = LETTRES[n - 1];
    if (!await feuVert({
      remplace: true, titre: `Vider la boucle ${lettre} ?`, joue: `Le FM-1 joue. L’arrêter et vider la boucle ${lettre} ?`,
      texte: 'Ta boucle ne bouge pas. ⌘Z la remet.', ok: `Vider ${lettre}`, okJoue: `Arrêter et vider ${lettre}`, danger: true,
    })) return;
    const libelle = `Vider la boucle ${lettre}`;
    const ou = partie(n, libelle);
    await operer({
      ou, libelle, attente: `Je vide la boucle ${lettre}…`, titreAvant: `Avant de vider la boucle ${lettre}`,
      faire: () => ou.ecrire({ place: RIEN }), cible: ({ travail: ta }) => ({ travail: ta, place: RIEN }), fait: () => `La boucle ${lettre} est vide.`, rate: `La boucle ${lettre} n’est pas vidée.`,
    });
  }

  async function nouvelle() {
    if (!await feuVert({
      remplace: true, titre: 'Commencer une nouvelle chanson ?', joue: 'Le FM-1 joue. L’arrêter et commencer une nouvelle chanson ?',
      texte: `Ta boucle repart à zéro, A à D sont vidées, l’ordre se réduit à A. ⌘Z remet tout.${rappel()}`,
      ok: 'Nouvelle chanson', okJoue: 'Arrêter et commencer', danger: true,
    })) return;
    const ou = chanson('Nouvelle chanson');
    await operer({
      ou, libelle: 'Nouvelle chanson', attente: 'Je prépare une nouvelle chanson…', titreAvant: 'Avant nouvelle chanson',
      faire: (avant) => ou.ecrire(nouvelleChanson(), avant), fait: () => 'Nouvelle chanson. ⌘Z remet la précédente.', rate: 'La nouvelle chanson n’est pas faite.',
      noms: [situation(), { fiche: null, place: ouverte }], cible: nouvelleChanson(),
    });
  }

  async function viderTout() {
    if (!await feuVert({
      remplace: true, titre: 'Repartir d’une page blanche ?', joue: 'Le FM-1 joue. L’arrêter et repartir d’une page blanche ?',
      texte: `Ta boucle repart à zéro ; les boucles A à D, ce que tu as gardé sur le Mac et les réglages du FM-1 ne bougent pas. ⌘Z remet tout.${places && ouverte !== null && boucles.slice(1).some(pleine) ? ` Tu restes dans ${citee()} : pour une autre chanson, ouvre plutôt une autre SONG dans « Chanson ».` : ''}`,
      ok: 'Tout remettre à zéro', okJoue: 'Arrêter et tout remettre à zéro', danger: true,
    })) return;
    const ou = travail('Page blanche');
    await operer({
      ou, libelle: 'Page blanche', attente: 'Je remets les quatre pistes à zéro…', titreAvant: 'Avant page blanche',
      faire: (avant) => ou.ecrire(pageBlanche(), avant), fait: () => 'Page blanche. ⌘Z remet ta boucle.', rate: 'La page blanche n’est pas faite.', cible: pageBlanche(),
      // il ne reste rien de la chanson ouverte : sa place la garde, la suite sera une autre chanson
      noms: places && ouverte !== null && places[ouverte].utilisee && boucles.slice(1).every((o) => !o) ? [situation(), { fiche: null, place: null }] : null,
    });
  }

  async function renommer(f, nouveau, { surPlace = false } = {}) {
    renomme = null;
    await auto;                       // la garde écrit peut-être ce fichier, sous son nom d'avant
    const propre = nouveau.trim().slice(0, NOM_MAX);
    let nom = f.nom;
    if (propre && propre !== f.titre) {
      try {
        const pris = chercher(f.type, propre);
        const r = await appeler('fichiers.renommer', { nom: f.nom, nouveau: `${(pris && pris.nom !== f.nom ? libre(f.type, propre) : propre).replace(/[/\\:]/g, '-')}${SUITES[f.type]}` });
        nom = r.nom;
        await relire();
        const fiche = fiches.get(f.nom);
        if (fiche) {
          fiches.delete(f.nom);
          fiches.set(nom, Object.assign(fiche, { nom, titre: liste.find((x) => x.nom === nom)?.titre ?? propre }));
          if (suivie === f.nom) suivie = nom;
          if (fiche === courante) nommer(fiche);
          retenirPlaces();
        }
      } catch (e) { dire(`Pas renommé. ${e.message}`, 'erreur'); }
    }
    dessiner();
    return surPlace ? ulPlaces.querySelector('.pl-nommer') : marquer(nom, '.pt-bouton', false);
  }
  // Le nom de la place ouverte se change sur la place.
  let nommee = null;                  // la place dont le nom se tape
  function champNommer(titre) {
    const c = h('input', { type: 'text', class: 'mx-champ pl-champ', value: titre, maxlength: NOM_MAX, 'aria-label': 'Nom de la chanson', autocomplete: 'off', spellcheck: 'false' });
    const finir = async (nouveau) => {
      if (nommee === null || !c.isConnected) return;
      nommee = null;
      if (nouveau === null) { dessiner(); apresSaisie(ulPlaces.querySelector('.pl-nommer')); return; }
      await auto;                     // la garde crée peut-être son fichier : c'est lui qui prend ce nom
      const f = liste.find((x) => x.nom === courante?.nom);
      if (f) { apresSaisie(await renommer(f, nouveau, { surPlace: true })); return; }
      titreVoulu = nouveau.trim().slice(0, NOM_MAX);
      dessiner();
      apresSaisie(ulPlaces.querySelector('.pl-nommer'));
    };
    c.addEventListener('keydown', (e) => {
      if (e.isComposing || e.keyCode === 229) return;
      if (e.key === 'Enter') { e.preventDefault(); finir(c.value); } else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); finir(null); }
    });
    c.addEventListener('blur', () => { if (ouvert()) finir(c.value === titre ? null : c.value); });
    image(() => { c.focus(); c.select(); });
    return c;
  }
  async function jeter(f) {
    if (places && ouverte !== null && courante?.nom === f.nom) { dire(`« ${f.titre} » est ouverte dans ${SONG(ouverte)} : ouvre une autre place d’abord.`, 'erreur'); return; }
    const rang = liste.findIndex((x) => x.nom === f.nom);
    try {
      await appeler('fichiers.corbeille', { nom: f.nom });
      await relire();
      if (courante?.nom === f.nom) nommer(null);
      dire(`« ${f.titre} » est dans la Corbeille du Mac.`);
    } catch (e) { dire(e.message, 'erreur'); }
    dessiner();
    const voisin = liste[Math.min(rang, liste.length - 1)];
    if (voisin) marquer(voisin.nom, '.pt-bouton', false); else (places ? menu.querySelector('.mx-fermer') : champ).focus();
  }
  const exporter = (f) => appeler('fichiers.exporter', { nom: f.nom })
    .then((r) => { if (!r.annule) dire(`Exporté : ${r.chemin}`, 'ok'); }).catch((e) => dire(e.message, 'erreur'));

  /* ---- les doublons ---- */
  const enPlace = (f) => f.nom === courante?.nom || [0, 1, 2].some((j) => (places ? places[j].utilisee && ficheDePlace(j)?.nom : rangees[j]?.nom) === f.nom);
  // Les chansons de même titre (au numéro près) et de même morceau. Deux d'entre elles dans des places : on n'y touche pas.
  function doublons() {
    const groupes = [];
    for (const f of liste.filter((x) => x.type === 'chanson' && surMac(x))) {
      const g = groupes.find((x) => x.titre === base(f.titre) && x.fichiers.some((y) => memeMorceau(surMac(y), surMac(f))));
      if (g) g.fichiers.push(f); else groupes.push({ titre: base(f.titre), fichiers: [f] });
    }
    return groupes.filter((g) => g.fichiers.length > 1).flatMap(({ fichiers }) => {
      const prises = fichiers.filter(enPlace);
      if (prises.length > 1) return [];
      const gardee = prises[0] ?? fichiers.toSorted((a, b) => b.date.localeCompare(a.date))[0];
      return [{ gardee, autres: fichiers.filter((f) => f !== gardee), titre: sansNumero(gardee.titre) }];
    });
  }
  async function reunir() {
    await auto;
    await relire();
    const groupes = doublons();
    if (!groupes.length) return;
    const texte = groupes.map((g) => `Gardée : « ${g.gardee.titre} »${g.gardee.titre === g.titre ? '' : `, sous le nom « ${g.titre} »`} ; à la Corbeille du Mac : ${listeDe(g.autres.map((f) => `« ${f.titre} »`))}.`).join(' ');
    if (!await ctx.confirmer({ titre: 'Réunir les doublons ?', texte, ok: 'Réunir', dans: menu })) return;
    try {
      for (const g of groupes) {
        for (const f of g.autres) { await appeler('fichiers.corbeille', { nom: f.nom }); fiches.delete(f.nom); }
        await relire();
        if (g.gardee.titre !== g.titre && !chercher('chanson', g.titre)) await renommer(g.gardee, g.titre);
      }
      retenirPlaces();
      dire('Réunis : les autres versions sont dans la Corbeille du Mac.', 'ok');
    } catch (e) { await relire().catch(() => {}); dire(`Pas tout réuni. ${e.message}`, 'erreur'); }
    dessiner();
  }

  /* ---- la liste ---- */
  async function relire() {
    liste = (await appeler('fichiers.lister')).filter((f) => f.type === 'morceau' || f.type === 'chanson');
    for (const f of liste) {
      const empreinte = `${f.date}|${f.taille}|${f.titre}`;
      if (lus.get(f.nom)?.empreinte === empreinte) continue;
      try {
        const controler = f.type === 'chanson' ? controlerChanson : controlerMorceau;
        lus.set(f.nom, { empreinte, contenu: controler(await appeler('fichiers.lire', { nom: f.nom })) });
      } catch (e) {
        lus.set(f.nom, { empreinte, erreur: e.code ? e.message : 'Ce fichier est abîmé.' });
      }
    }
    for (const nom of lus.keys()) if (!liste.some((f) => f.nom === nom)) lus.delete(nom);
  }

  const NUMEROS = new Map(Object.entries(ctx.cat.MOTEURS).filter(([, x]) => x.numero !== null).map(([cle, x]) => [x.numero, cle]));
  // Un moteur hors catalogue (SAMPLE) : le nom que la machine donne à son son.
  const nomSon = ({ moteur, preset, params }) => ctx.cat.nomSon(NUMEROS.get(moteur), preset, params) ?? karma.etat.sons?.[moteur]?.presets[preset] ?? 'son inconnu';
  const nomKit = (kit) => ctx.cat.param('piste', KIT, 'BATTERIE', 3)?.valeurs?.find((v) => v.v === kit)?.libelle ?? 'Batterie';
  const sonsDe4 = (resume) => resume.pistes.map((p, t) => (t === 3 ? nomKit(p.kit) : nomSon(p)));

  const sonsDits = (morceau) => sonsDe(morceau.objet).map(nomSon).join(' · ');
  const chansonDite = (c) => `${tempoDe(c.boucle.objet)} BPM · ${c.parties.some((o) => o?.len) ? `ordre ${c.ordre.blocs.map((b) => LETTRES[b.partie - 1]).join(' ')}` : 'rien dans A à D'}`;
  const resumeDit = (f, c) => (f.type === 'chanson' ? chansonDite(c) : sonsDits(c));
  // Les places où se trouve cette chanson ; celle qui est ouverte y est toujours.
  const placesDe = (f) => (places && f.type === 'chanson' ? places.map((p, k) => k).filter((k) => ficheDePlace(k)?.nom === f.nom) : []);
  // Une boucle seule qui est déjà dans une chanson ne se montre pas deux fois ; les chansons d'abord.
  const visibles = () => liste.filter((f) => f.type === 'chanson' || f.nom === renomme || f.nom === recu || !lus.get(f.nom)?.contenu || !dejaDans(lus.get(f.nom).contenu))
    .toSorted((a, b) => (a.type === b.type ? 0 : a.type === 'chanson' ? -1 : 1));
  function ligne(f) {
    const lu = lus.get(f.nom) ?? {};
    const la = placesDe(f);
    const titre = f.nom === renomme ? champRenommer(f) : h('b', {}, f.titre);
    const infos = h('div', { class: 'mx-infos' }, h('span', { class: `mx-genre mx-genre-${f.type}` }, f.type === 'chanson' ? 'Chanson' : 'Boucle seule'), titre, h('small', {}, quand(f.date)),
      lu.contenu ? h('span', { class: 'mx-sons' }, resumeDit(f, lu.contenu)) : h('span', { class: 'mx-abime' }, `${lu.erreur ?? 'Ce fichier est illisible.'}`));
    const choix = (nom, texte, classe, boutons) => h('div', { class: 'mx-mettre', role: 'group', 'aria-label': nom }, h('span', { class: 'mx-mettre-nom' }, texte), h('span', { class: classe }, ...boutons));
    const chargerNom = `Charger « ${f.titre} »`;
    return h('li', { 'data-nom': f.nom, class: [f.nom === recu && 'recu', ouverte !== null && la.includes(ouverte) && 'mx-ouverte'].filter(Boolean).join(' ') }, infos,
      h('div', { class: 'mx-actions' },
        lu.contenu && ancien() && h('button', { type: 'button', class: 'btn mx-charger besoin', 'aria-label': chargerNom, onclick: () => charger(f) }, 'Charger'),
        lu.contenu && f.type === 'chanson' && !ancien() && choix(`Mettre « ${f.titre} » dans une place du FM-1`, 'Mettre dans SONG', 'mx-lettres mx-songs', [0, 1, 2].map((k) => h('button', {
          type: 'button', class: 'btn mini besoin mx-mettre-song', 'data-place': k + 1, 'aria-pressed': String(la.includes(k)), 'aria-label': `${SONG(k)}${la.includes(k) ? ', elle y est' : ''}`, onclick: () => mettreChanson(f, k),
        }, String(k + 1)))),
        lu.contenu && f.type === 'morceau' && choix(`Mettre « ${f.titre} » dans une boucle du FM-1`, 'Mettre en', 'mx-lettres', LETTRES.map((lettre, k) => h('button', {
          type: 'button', class: 'btn mini besoin mx-mettre-en', 'data-partie': k + 1, 'data-lettre': lettre, onclick: () => mettre(f, k + 1),
        }, lettre))),
        points(`Autres actions pour « ${f.titre} »`, [
          lu.contenu && !ancien() && f.type === 'morceau' && { texte: 'Charger dans ta boucle', classe: 'mx-charger besoin', faire: () => charger(f), nom: chargerNom },
          { texte: 'Renommer', classe: 'mx-renommer', faire: () => { renomme = f.nom; dessiner(); }, nom: `Renommer « ${f.titre} »` },
          { texte: 'Exporter…', classe: 'mx-exporter', faire: () => exporter(f), nom: `Exporter « ${f.titre} »` },
          { texte: 'Corbeille', classe: 'mx-jeter', faire: () => jeter(f), nom: `Mettre « ${f.titre} » à la corbeille` },
        ])));
  }
  function champRenommer(f) {
    const c = h('input', { type: 'text', class: 'mx-champ mx-champ-renommer', value: f.titre, maxlength: NOM_MAX, 'aria-label': 'Nouveau nom', autocomplete: 'off', spellcheck: 'false' });
    c.addEventListener('keydown', (e) => {
      if (e.isComposing || e.keyCode === 229) return;
      if (e.key === 'Enter') { e.preventDefault(); renommer(f, c.value).then(apresSaisie); }
      else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); renommer(f, f.titre).then(apresSaisie); }      // Échap ne ferme pas le menu
    });
    c.addEventListener('blur', () => { if (renomme === f.nom && c.isConnected && ouvert()) renommer(f, c.value); });
    image(() => { c.focus(); c.select(); });
    return c;
  }
  // Amène un fichier sous les yeux et met le clavier sur l'un de ses boutons.
  function marquer(nom, ou, signaler = true) {
    if (signaler) recu = nom;
    dessiner();
    const li = ul.querySelector(`li[data-nom="${CSS.escape(nom)}"]`);
    li?.scrollIntoView({ block: 'nearest' });
    const la = li?.querySelector(ou);
    la?.focus();
    return la;
  }

  /* ---- affichage ---- */
  const bouge = (b, pourquoi) => {
    griser(b, pourquoi);
    if (pourquoi) court(b, pourquoi); else if (b.matches('.pt-bouton')) court(b, 'Autres actions'); else { delete b.dataset.bulle; b.removeAttribute('aria-description'); }
  };

  function cartesDe() {
    const ici = cartes.contains(document.activeElement) ? cartes : null;
    const actif = ici ? [document.activeElement.closest('.ch-carte')?.dataset.lettre, document.activeElement.dataset.geste] : null;
    const action = (classe, quoi, n, texte, faire, nom) => h('button', {
      type: 'button', class: `btn mini ${classe}`, 'data-geste': quoi, 'data-partie': n, 'aria-label': nom,
      'aria-disabled': branche() ? null : 'true', onclick: faire,
    }, texte);
    const montre = [connu, branche(), Boolean(places), boucles.map((o) => o?.crc ?? 0), resumes.map((r) => r?.bpm), resumes.map((r) => r && sonsDe4(r))];
    const faire = (rangs) => rangs.map((i) => {
      const objet = boucles[i];
      const lettre = i ? LETTRES[i - 1] : null;
      const gestes = !i || !connu ? [] : [
        objet && action('ch-charger', 'charger', i, 'Charger', () => chargerBoucle(i), `Charger la boucle ${lettre}`),
        action('mx-ranger-en', 'sauver', i, 'Sauver ici', () => ranger(i), `Sauver ta boucle dans la boucle ${lettre}`),
        objet && points(`Autres actions pour la boucle ${lettre}`, [places && { texte: 'Envoyer dans une autre chanson…', classe: 'en-envoyer', faire: () => envoyerBoucle(i), nom: `Envoyer la boucle ${lettre} dans une autre chanson`, attributs: { 'data-partie': i } }, { texte: 'Vider', classe: 'ch-vider', faire: () => viderBoucle(i), nom: `Vider la boucle ${lettre}`, attributs: { 'data-partie': i, 'data-geste': 'vider' } }]),
      ].filter(Boolean);
      if (!i && objet) gestes.push(jouerBoucle, places && action('en-envoyer', 'envoyer', 0, 'Envoyer…', () => envoyerBoucle(0), 'Envoyer ta boucle dans une autre chanson'), points('Autres actions pour ta boucle', [{ texte: 'La garder seule sur le Mac', classe: 'mx-garder-boucle', faire: garderBoucle }]));
      const resume = resumes[i];
      const laMienne = (o) => Boolean(o && boucles[0] && memeTravail(o, boucles[0]));
      const marque = i ? (laMienne(objet) ? 'C’est ta boucle' : '')
        : connu && objet && !blanche({ parties: [], boucle: { objet } }) && !boucles.slice(1).some(laMienne) ? 'Pas dans A, B, C ou D' : '';
      return carte({ titre: 'Ta boucle', lettre, resume, sons: resume ? sonsDe4(resume) : [], marque, gestes });
    });
    refaireSiChange(cartes, montre, () => faire([1, 2, 3, 4]));
    refaireSiChange(mienne, montre, () => faire([0]));
    for (const ul4 of [cartes, mienne]) ul4.classList.toggle('ch-inconnues', !connu);
    if (actif?.[1]) cartes.querySelector(`.ch-carte[data-lettre="${actif[0]}"] [data-geste="${actif[1]}"]`)?.focus();
    for (const b of [...cartes.querySelectorAll('button'), ...mienne.querySelectorAll('button')]) bouge(b, branche() ? '' : DEBRANCHE);
  }

  function ordreDe() {
    const joue = Boolean(ctx.lecture.joue);
    const boucles4 = resumes.slice(1);
    zoneOrdre.hidden = !ordre;
    if (!ordre) return;
    // refaite seulement si elle change : un glisser ou le clavier sur un bloc n'en sont pas coupés
    const cle = JSON.stringify([ordre, joue, boucles4.map((r) => r?.tours ?? 0)]);
    if (cle !== cleBande) { cleBande = cle; bande.dessiner(ordre, boucles4, joue); suivreBande(); }
    const manquantes = vides(ordre, boucles4).map((n) => LETTRES[n - 1]);
    const bpm = bpmMac() ?? karma.etat.globaux[0];
    poserTexte(total, !manquantes.length && bpm ? `${minutes(duree(ordre, boucles4, bpm))} à ${bpm} BPM` : '');
    const attend = enVol || enAttente();
    poserTexte(statut, attend ? 'Pas encore envoyé' : joue ? '' : 'Ordre envoyé au FM-1');
    statut.classList.toggle('ch-attend', attend);
    ajouts.forEach((b, k) => {
      const pourquoi = !branche() ? DEBRANCHE : joue ? 'Arrête la lecture pour changer l’ordre.'
        : !boucles[k + 1] ? `La boucle ${LETTRES[k]} est vide : sauve ta boucle dedans d’abord.`
          : ordre.blocs.length >= BLOCS_MAX ? `${BLOCS_MAX} blocs au plus.` : '';
      bouge(b, pourquoi);
    });
    jouerBoucle.hidden = jouerTout.hidden = !places;
    arreter.hidden = Boolean(places);                        // un des deux boutons dit déjà « Arrêter »
    poserTexte(motLecture, places ? 'Arrête pour changer l’ordre.' : 'Le FM-1 joue : voici ce que j’y ai lu avant. Arrête-le pour changer l’ordre.');
    ecouter.hidden = Boolean(places);
    for (const [b, tout] of [[jouerBoucle, false], [jouerTout, true]]) {
      const celle = joue && karma.etat.modeChanson === tout;
      poserTexte(b, celle ? '■ Arrêter' : tout ? '▶ Toute la chanson' : '▶ Ta boucle');
      b.setAttribute('aria-pressed', String(celle));
      bouge(b, branche() ? '' : DEBRANCHE);
    }
    // Un KARMA qui n'ouvre pas ses places : le Mac bat la mesure, une chanson lancée par lui ne finit jamais.
    poserTexte(ensuite, places ? (ordre.recommencer ? '' : 'À la fin, elle s’arrête.')
      : `${ordre.recommencer || tempo?.synchro ? 'Elle recommence jusqu’à ce que tu l’arrêtes.' : 'À la fin, elle s’arrête et ta boucle revient. Lancée avec Lecture dans l’appli, elle recommence.'} En LOOP MODE, PLAY répète ta boucle. SONG MODE est à refaire après avoir éteint le FM-1 ou enregistré avec REC.`);
    recommencer.checked = ordre.recommencer;
    recommencer.disabled = joue || !branche();
    avisVides.hidden = !manquantes.length || !connu;
    // premier usage : rien n'est rangé, on dit par où commencer au lieu d'avertir
    const debut = boucles.slice(1).every((o) => !o);
    avisVides.classList.toggle('ch-debut', debut);
    enleverVides.hidden = debut;
    poserTexte(texteVides, debut ? 'Sauve d’abord ta boucle dans A, puis une autre dans B.'
      : `${listeDe(manquantes)} ${manquantes.length > 1 ? 'sont vides' : 'est vide'} : le FM-1 refusera de jouer la chanson.`);
    bouge(enleverVides, joue ? 'Arrête la lecture pour changer l’ordre.' : !resteSansVides().length ? 'La chanson garde au moins un bloc : sauve d’abord ta boucle dans A.' : '');
    // « The song keeps one tempo » (arranger_scene.c) : une boucle qui joue est réécrite avec le tempo en cours dès qu'on touche une touche.
    const tempos = [...new Set(ordre.blocs.map((b) => b.partie))].filter((n) => resumes[n]).toSorted().map((n) => [LETTRES[n - 1], resumes[n].bpm]);
    const melange = new Set(tempos.map((x) => x[1])).size > 1;
    // Toutes au même tempo, sauf ta boucle : c'est pourtant le sien que la chanson prendra.
    const seule = !melange && !tempo?.synchro && resumes[0] && tempos.length && resumes[0].bpm !== tempos[0][1];
    avisTempo.hidden = !melange && !seule;
    if (seule) poserTexte(avisTempo, `Le FM-1 joue toute la chanson au tempo de ta boucle : ${resumes[0].bpm} BPM. Pour revenir à ${tempos[0][1]} BPM, charge ${tempos[0][0]}.`);
    else poserTexte(avisTempo, avisTempo.hidden ? '' : `${listeDe(tempos.map(([lettre, v], i) => `${lettre} ${i ? '' : 'est '}à ${v}${i ? '' : ' BPM'}`))}. Le FM-1 joue toute la chanson à un seul tempo, celui ${tempo?.synchro ? 'du Mac' : 'de ta boucle'}, et peut l’écrire dans A à D. Donne-leur le même.`);
    avisLecture.hidden = !joue;
  }

  function nomOuverte() {
    if (courante) return courante.titre;
    if (titreVoulu) return titreVoulu;
    if (!connu || !envoye || !boucles[0] || blanche(presente())) return 'Nouvelle chanson';
    const titre = titrePour(presente());
    return ouverte === null && /^Sans titre/.test(titre) ? 'Ta chanson' : titre;
  }
  const citee = () => (nomOuverte() === 'Ta chanson' ? 'Ta chanson' : `« ${nomOuverte()} »`);
  // Les trois places, puis le titre de ce qu'il y a dessous.
  // Un KARMA qui n'ouvre pas ses places à l'appli. Le 3.1 et avant : inutile de leur demander.
  const ancien = () => sansPlaces || (!places && /\b3\.[01]\b/.test(karma.etat.machine?.version ?? ''));
  const rienLu = () => !connu && boucles.every((o) => !o);
  // Pourquoi ce que porte le FM-1 n'est pas à l'écran, sinon ''.
  const pasLu = () => (!branche() || !(rienLu() || (!places && !ancien())) ? ''
    : ctx.lecture.joue ? `Arrête la lecture pour voir ${ancien() ? 'tes boucles' : 'tes chansons et tes boucles'}.` : 'Je lis tes chansons dans le FM-1…');
  function dessinerPlaces() {
    const joue = Boolean(ctx.lecture.joue);
    // rien de lu (branché en pleine lecture) : ni « Vide » ni pointillé, on ne sait pas
    zoneAtelier.hidden = zoneEtabli.hidden = rienLu();
    arretPlaces.hidden = !joue || !branche() || !(rienLu() || (!places && !ancien()));
    ulPlaces.hidden = ancien();
    menu.classList.toggle('pl-avec', !ancien());
    if (!places) {
      nommee = null;
      motPlaces.classList.remove('pl-cherche');
      poserTexte(motPlaces, pasLu() || (ancien() ? 'Les trois places SONG 1, 2 et 3 s’ouvriront ici après la mise à jour de KARMA.' : ''));
      const inconnues = ancien() ? [] : [0, 1, 2].map((rang) => ({ rang, quoi: 'inconnue', nom: '\u00a0', detail: '', parties: [] }));
      refaireSiChange(ulPlaces, inconnues, () => inconnues.map(cartePlace));
      titreAtelier.hidden = true;
      return;
    }
    const cherche = cherchePlace();
    motPlaces.classList.toggle('pl-cherche', cherche);
    poserTexte(motPlaces, cherche ? `${citee()} n’est pas encore dans le FM-1 : clique SONG 1, 2 ou 3 pour l’y mettre. Ce qui s’y trouve est d’abord copié sur le Mac.` : 'Clique une place pour l’ouvrir. Tout ce que tu changes se garde tout seul.');
    const titres = titresDesPlaces();
    const etats = places.map((p, k) => {
      const ici = k === ouverte && (!connu || aNous(k));
      const c = ici && connu && envoye ? presente() : p.contenu;
      const pleine = ici ? Boolean(c) && !blanche(c) : p.utilisee;
      const fiche = ficheDePlace(k);
      return {
        rang: k, quoi: ici ? 'ouverte' : cherche ? 'mettre' : p.utilisee ? 'ouvrir' : 'commencer',
        nom: ici ? nomOuverte() : pleine ? titres[k] : 'Vide',
        detail: !pleine ? '' : !c ? 'Illisible' : chansonDite(c),
        parties: c && pleine ? c.parties.map((o) => Boolean(o?.len)) : [],
        nommer: ici && nommee === k, vider: p.utilisee, illisible: p.utilisee && !p.contenu,
      };
    });
    const actif = ulPlaces.contains(document.activeElement) ? document.activeElement.closest('.pl-place')?.dataset.place : null;
    // Une autre chanson chargée sur le FM-1 pendant la saisie : elle s'arrête là, et Entrée ne doit rien ouvrir.
    const laissee = nommee !== null && nommee !== ouverte && ulPlaces.contains(document.activeElement);
    if (nommee !== ouverte) nommee = null;
    // un nom qui se tape, un menu ouvert : la garde finit souvent à ce moment-là, et refaire la liste les effacerait
    if (!ulPlaces.querySelector('.pt-menu:popover-open') && !(nommee !== null && ulPlaces.querySelector('.pl-champ'))) refaireSiChange(ulPlaces, etats, () => etats.map((x) => cartePlace({
      ...x, choisir: () => ouvrirPlace(x.rang), champ: x.nommer ? champNommer(x.nom) : null, renommer: () => { nommee = x.rang; dessiner(); },
      deplacer: x.vider ? () => viderPlace(x.rang) : null,
    })));
    if (laissee) (ulPlaces.querySelector('.pl-nommer') ?? menu.querySelector('.mx-fermer')).focus();
    else if (actif && !ulPlaces.contains(document.activeElement)) ulPlaces.querySelector(`.pl-place[data-place="${actif}"] button`)?.focus();
    for (const b of ulPlaces.querySelectorAll('button')) {
      const rang = Number(b.closest('.pl-place').dataset.place) - 1;
      const deplacer = b.matches('.pl-vider');
      bouge(b, !branche() ? DEBRANCHE : deplacer && etats[rang].illisible ? 'Illisible : efface cette place sur le FM-1.' : '');
      if (deplacer && !b.hasAttribute('aria-disabled')) court(b, `La chanson va sur le Mac et ${SONG(rang)} se libère`);
    }
    titreAtelier.hidden = false;
    poserTexte(titreAtelier, `${ouverte === null ? '' : `${SONG(ouverte)} · `}${nomOuverte()}`);
  }

  function dessiner() {
    const la = branche();
    const pourquoi = la ? '' : DEBRANCHE;
    info(vider, pourquoi);
    griser(vider, pourquoi);
    if (!ouvert()) return;
    alerte.hidden = la;
    // Un KARMA qui n'ouvre pas ses places à l'appli : la chanson se garde et se charge à la main.
    poserTexte(quelle, ancien() && courante ? ` « ${courante.titre} »${changee() ? ', changements pas gardés' : ''}` : '');
    neuve.hidden = formulaire.hidden = !ancien();
    for (const b of [garde, neuve]) bouge(b, pourquoi);
    dessinerPlaces();
    cartesDe();
    ordreDe();
    const vues = visibles();
    const enTrop = doublons().reduce((n, g) => n + g.autres.length, 0);
    reunirBouton.hidden = !enTrop;
    poserTexte(reunirBouton, `Réunir ${enTrop} doublon${enTrop > 1 ? 's' : ''}`);
    compte.textContent = vues.length ? `(${vues.length})` : '';
    vide.hidden = vues.length > 0;
    const actif = document.activeElement?.closest?.('.mx-liste li') ? [document.activeElement.closest('li').dataset.nom, document.activeElement.dataset.partie, document.activeElement.classList[document.activeElement.classList.length - 1], document.activeElement.dataset.place] : null;
    const montre = [renomme, recu, ancien(), ouverte, vues.map((f) => { const lu = lus.get(f.nom) ?? {}; return [f.nom, f.titre, f.date, f.taille, placesDe(f), lu.contenu ? resumeDit(f, lu.contenu) : lu.erreur ?? '']; })];
    if (!ul.querySelector('.pt-menu:popover-open') && !(renomme && ul.querySelector('.mx-champ-renommer'))) refaireSiChange(ul, montre, () => vues.map(ligne));
    if (actif && !renomme) ul.querySelector(`li[data-nom="${CSS.escape(actif[0])}"] .${actif[2]}${actif[1] ? `[data-partie="${actif[1]}"]` : ''}${actif[3] ? `[data-place="${actif[3]}"]` : ''}`)?.focus();
    for (const b of ul.querySelectorAll('.besoin')) bouge(b, pourquoi || pasLu());
  }
  const fermer = () => { if (ouvert()) menu.hidePopover(); };
  async function ouvrir() {
    if (!ouvert()) menu.showPopover();
    await relire().catch((e) => dire(e.message, 'erreur'));
    await relireMachine().catch((e) => console.info('chanson', e));
    dessiner();
  }

  // Lecture part avec l'ordre de l'écran, et le mode que le FM-1 a maintenant : LOOP ou SONG se change aussi sur la machine.
  const basculerNu = ctx.lecture.basculer;
  let depart = null;                // un départ en préparation : un second clic l'annule
  ctx.lecture.basculer = async function basculer() {
    if (this.joue) return basculerNu.call(this);
    if (depart) { depart = null; return undefined; }
    const celui = {};
    depart = celui;
    let parti = true;
    try {
      if (enAttente()) parti = await envoyer();
      await Promise.race([lireMode(true), new Promise((f) => { setTimeout(f, ATTENTE_MODE); })]);
    } finally { if (depart === celui) depart = null; else parti = null; }
    if (parti === null || this.joue) return undefined;
    // SONG MODE : la chanson s'arrête à sa fin, comme avec PLAY sur le FM-1. Son ordre n'est pas passé : l'ancien jouerait.
    if (karma.etat.modeChanson) return parti ? jouer(true) : undefined;
    return basculerNu.call(this);
  };

  m.ecouter(menu, 'toggle', (e) => {
    if (e.newState !== 'open') {
      renomme = null;
      recu = null;
      envoyer().then((ok) => { if (!ok && enAttente()) dire('L’ordre de la chanson n’est pas encore envoyé : il partira à l’arrêt.', 'erreur'); });
      return;
    }
    relire().then(() => { proposer(); dessiner(); if (document.activeElement === champ) champ.select(); else if (!menu.contains(document.activeElement)) menu.querySelector('.mx-fermer').focus(); }).catch((x) => dire(x.message, 'erreur'));
    relireBientot();
    veiller();
    dessiner();
  });
  const bientot = planifier(dessiner);
  m.ajouter(pont.sur('etat', (e) => {
    const change = e.connecte !== tempo?.connecte || Boolean(e.tempo?.synchro) !== Boolean(tempo?.synchro) || (e.tempo?.synchro && e.tempo.bpm !== tempo?.bpm);
    tempo = { ...e.tempo, connecte: e.connecte };
    if (change) bientot();
  }));
  m.ajouter(pont.sur('midi', surNote));
  m.ajouter(karma.sur('recharge', surRecharge));
  m.ajouter(ctx.lecture.sur(() => bientot()));
  m.ajouter(pont.sur('horloge', (e) => position.horloge(e)));
  m.ajouter(karma.sur('bloc', (quand) => { if (ordre && karma.etat.modeChanson) position.recaler(quand, longueursDe(ordre, resumes), ordre.recommencer, tempoJoue()); }));
  // LOOP ou SONG, pour la barre. KARMA 3.1 et avant ne le disent pas : inutile de leur demander.
  // `presse` : même si la garde écrit, un départ l'attend.
  async function lireMode(presse = false) {
    if (!branche() || sansPlaces || enCours || (auto && !presse) || ctx.lecture.joue || karma.etat.transport.joue || /\b3\.[01]\b/.test(karma.etat.machine?.version ?? '')) return;
    try { if (!await karma.lirePlaces()) sansPlaces = true; } catch { /* le mode d'avant */ }
  }
  ctx.lecture.regarder = () => { lireMode(); };
  m.ajouter(karma.sur('change', ({ portee, valeur }) => {
    if (portee === 'connexion') {
      if (!valeur) {
        if (enVol || enAttente()) dire('Le FM-1 a été débranché : ton dernier changement d’ordre n’est peut-être pas passé. Rebranche-le et regarde l’ordre.', 'erreur');
        oublier();
      } else { relireBientot(); planifierGarde(1500); lireDAvance(); encore = Boolean(reprise); reprendreCoupure(); }
    }
    if (portee === 'transport') {
      const joue = Boolean(karma.etat.transport.joue);
      if (jouait && !joue) { relireBientot(); planifierGarde(CALME / 2); lireDAvance(CALME / 2); if (enAttente()) planifierEnvoi(); reprendreCoupure(); }
      if (jouait !== joue) partir(joue, !jouait);
      if (jouait && !joue) lireMode();      // LOOP ou SONG, changé sur le FM-1 entre-temps ?
      jouait = joue;
    }
    if (portee === 'projets' || portee === 'tout') { relireBientot(); lireDAvance(CALME); }
    if (portee === 'global' || portee === 'tout') globauxVus(karma.etat, vusHors);
    if (!['transport', 'connexion', 'selection', 'mode'].includes(portee)) planifierGarde();
    if (['connexion', 'projets', 'tout', 'transport', 'mode'].includes(portee) && !renomme) bientot();
  }));
  dessiner();

  return {
    ouvrir,
    suivi,
    chargerBoucle,                                   // les boutons A à D de la barre
    get enCours() { return enCours || Boolean(auto); },
    get reprend() { return Boolean(coupure); },      // sauvegardes.js laisse alors la main (voirTemoin)
    // Un fichier importé (sauvegardes.js l'a contrôlé) : la popup s'ouvre sur son bouton « Charger ».
    async recevoir(nom) {
      await ouvrir();
      let f = liste.find((x) => x.nom === nom);
      let dit = 'Importé : il est dans la liste.';
      // la même chanson déjà là : une question
      const deja = f?.type === 'chanson' && surMac(f) ? liste.filter((x) => x !== f && x.type === 'chanson' && surMac(x) && base(x.titre) === base(f.titre)
        && (memeChanson(surMac(x), surMac(f)) || memeMorceau(surMac(x), surMac(f)))).toSorted((a, b) => Number(base(b.titre) === simple(b.titre)) - Number(base(a.titre) === simple(a.titre)))[0] : null;
      if (deja && deja.nom === courante?.nom) dit = `« ${deja.titre} » est ouverte : les deux sont gardées.`;
      else if (deja && await ctx.confirmer({ titre: `« ${deja.titre} » est déjà sur le Mac`, texte: 'Si tu remplaces, l’ancienne va à la Corbeille du Mac.', ok: 'Remplacer', non: 'Garder les deux', dans: menu })) {
        await appeler('fichiers.corbeille', { nom: deja.nom });
        ({ nom } = await appeler('fichiers.renommer', { nom, nouveau: deja.nom }));
        await relire();
        f = null;
        dit = `« ${deja.titre} » est remplacée.`;
      }
      // le même titre qu'un autre : le titre prend le nom du fichier, déjà numéroté par le Mac
      if (f && liste.some((x) => x !== f && x.type === f.type && simple(x.titre) === simple(f.titre))) {
        await appeler('fichiers.renommer', { nom, nouveau: nom }).catch((e) => console.info('chanson', e));
        await relire();
      }
      marquer(nom, ancien() ? '.mx-charger' : '.mx-lettres button');
      dire(dit, 'ok');
    },
    detruire() { ctx.lecture.basculer = basculerNu; clearTimeout(minuterie); retenir(false); clearTimeout(bientotLu); clearTimeout(veille); clearTimeout(minuterieGarde); clearTimeout(minuterieVoir); clearTimeout(minuterieLire); clearInterval(metronome); m.finir(); menu.remove(); bouton.remove(); vider.remove(); },
  };
}
