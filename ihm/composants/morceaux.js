// SPDX-License-Identifier: GPL-3.0-only
// La popup « Chanson » : tes boucles,
// l'ordre de la chanson, ce qui est gardé sur le Mac ; et la page blanche, dans la barre. La lecture, le contrôle et
// l'écriture sont dans ../chanson.js et ../morceaux.js, les cartes et la bande dans ./chanson.js.
// Toute écriture d'une boucle suit le même chemin (operer) : l'état d'avant gardé sur le Mac, l'écriture, la relecture,
// un seul ⌘Z. L'ordre, lui, se règle à l'écran et part en une fois, 2 s après le dernier geste.
import { image } from '../image.js';
import { apresSaisie, refaireSiChange, poserTexte } from '../texte.js';
import {
  FORMAT, NOM_MAX, VERSION, controlerMorceau, ecrirePartie, horsPartie, lirePartie, memeTravail, pageBlanche, pareils,
  avecTempo, photographier, remplacerTravail, sonsDe, tempoDe,
} from '../morceaux.js';
import {
  BLOCS_MAX, FORMAT as CHANSON, VERSION as VERSION_CHANSON, controlerChanson, duree, ecrireOrdre,
  nouvelleChanson, pareilles, photographierChanson, relireTout, remplacerChanson, resumer, vides,
} from '../chanson.js';
import { feuille, griser, h, menage, notesDe, planifier, pret } from './jeu-commun.js';
import { court, info, lier } from './bulle.js';
import { LETTRES, carte, creerBande, minutes } from './chanson.js';

const SUITES = { morceau: '.fm1morceau.json', chanson: '.fm1chanson.json' };
const DEBRANCHE = 'Branche le FM-1.';
const ATTENTE_ORDRE = 2000;                 // ms après le dernier geste
const RELIRE = 1500;                        // popup ouverte, à l'arrêt : ce qui a changé sur le FM-1 (une question de 10 ms)
const KIT = 63;                             // le réglage « Kit » de la batterie
const EN_COURS = 'fm1.chanson';             // le nom de la chanson en cours, gardé d'une ouverture à l'autre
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
  const neuve = h('button', { type: 'button', class: 'btn mx-neuve', onclick: () => nouvelle() }, 'Nouvelle chanson');
  const alerte = h('p', { class: 'mx-debranche', role: 'status' }, 'Branche le FM-1 pour voir et changer tes boucles.');

  const cartes = h('ul', { class: 'ch-cartes' });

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
  const avisLecture = h('p', { class: 'ch-avis ch-joue' }, h('span', {}, 'Le FM-1 joue : voici ce que j’y ai lu avant. Arrête-le pour changer l’ordre.'), arreter);
  const ensuite = h('p', { class: 'ch-ensuite' });
  const zoneOrdre = h('section', { class: 'ch-zone ch-ordre', 'aria-labelledby': 'ch-t2' },
    h('div', { class: 'ch-titre' }, h('h3', { id: 'ch-t2' }, 'L’ordre de la chanson'), total, statut),
    bande.element,
    h('div', { class: 'ch-reglages' }, h('div', { class: 'ch-ajouts', role: 'group', 'aria-label': 'Ajouter une boucle à la fin' }, h('span', {}, 'Ajouter'), ...ajouts),
      h('label', { class: 'ch-reprise' }, recommencer, 'Recommencer à la fin (avec PLAY sur le FM-1)')),
    avisVides, avisTempo, avisLecture,
    h('p', { class: 'ch-ecouter' }, h('b', {}, 'Pour l’entendre en entier, sur le FM-1 :'), ' ', touche('HOME'), ' ', touche('SAVE'), ' ', touche('OCT−'), ' → l’écran dit SONG MODE, puis ', touche('PLAY'), '.',
      ' ', h('button', { type: 'button', class: 'btn mini ch-aide', popovertarget: 'aide-fm1', popovertargetaction: 'show', 'data-fiche': 'autre' }, 'Voir les gestes sur le FM-1')),
    ensuite);

  const champ = h('input', { type: 'text', class: 'mx-champ', id: 'mx-nom', maxlength: NOM_MAX, autocomplete: 'off', spellcheck: 'false', autofocus: true });
  const garde = h('button', { type: 'submit', class: 'btn pri mx-garder-ok' }, 'Garder la chanson');
  const gardeBoucle = h('button', { type: 'button', class: 'btn mx-garder-boucle', onclick: () => garderBoucle() }, 'Garder ta boucle');
  const formulaire = h('form', { class: 'mx-garder' }, h('label', { for: 'mx-nom' }, 'Nom'), champ, garde, gardeBoucle);
  formulaire.addEventListener('submit', (e) => { e.preventDefault(); garderChanson(); });
  const compte = h('small', { class: 'mx-compte' });
  const importer = h('button', { type: 'button', class: 'btn mini mx-importer', onclick: () => ctx.sauvegardes?.importer?.() }, 'Importer…');
  const vide = h('p', { class: 'mx-vide' }, 'Rien de gardé pour l’instant.');
  const ul = h('ul', { class: 'mx-liste' });
  const zoneMac = h('section', { class: 'ch-zone ch-mac', 'aria-labelledby': 'ch-t3' },
    h('div', { class: 'ch-titre' }, h('h3', { id: 'ch-t3' }, 'Gardées sur le Mac ', compte), importer),
    formulaire, vide, ul);

  const menu = h('div', { id: 'mx-menu', class: 'mx-menu', popover: 'auto', role: 'dialog', 'aria-label': 'Chanson' },
    h('header', {}, h('h2', {}, 'Chanson', quelle), h('p', {}, 'Des boucles à la suite. Pour revenir en arrière sur tout le FM-1, prends Sauvegardes.'),
      neuve, h('button', { type: 'button', class: 'btn mini mx-fermer', popovertarget: 'mx-menu', popovertargetaction: 'hide', 'aria-label': 'Fermer' }, '×')),
    alerte,
    h('section', { class: 'ch-zone', 'aria-labelledby': 'ch-t1' }, h('div', { class: 'ch-titre' }, h('h3', { id: 'ch-t1' }, 'Tes boucles')), cartes),
    zoneOrdre, zoneMac);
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
      try { if (branche() && !await karma.enLecture()) prendre(await relireTout(karma, connus)); else perimer(); } catch { perimer(); }
      enCours = false;
      voile.close();
      voile.remove();
      relireBientot();
      dessiner();
      if (coupure && !reprise) reprendreCoupure();      // déjà rebranché
    }
  }

  // Un ⌘Z et un ⇧⌘Z pour tout ce que `ou` écrit. `avant` : l'état à remettre. `melange` : le FM-1 est à moitié écrit
  // (coupure) ; ⌘Z vise `avant`, ⇧⌘Z ce qui devait être écrit (`cible`), jamais ce mélange.
  function entrer({ ou, libelle, attente, avant, noms, cible = null, melange = false }) {
    let apres = null;
    let depart = null;           // l'état d'avant un ⌘Z refusé en route : le suivant ne doit pas garder la machine à moitié écrite
    const rejouer = (quoi, vers, garderIci) => sousVoile(attente, async () => {
      const la = await ou.lire();
      const entier = melange || depart !== null;
      depart ??= melange ? cible ?? la : la;
      let pris;
      try { pris = await ou.ecrire(vers(), la, { entier }); } catch (erreur) {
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
      garderIci(depart);
      depart = null;
      melange = false;
      return undefined;
    });
    const entree = histoire.ajouter({
      libelle,
      annuler: () => rejouer('Annuler', () => avant, (la) => { apres = la; if (noms) nommer(noms[0]); }),
      refaire: () => rejouer('Rétablir', () => apres, (la) => { avant = la; if (noms) nommer(noms[1]); }),
    });
    if (noms && !melange) nommer(noms[1]);
    return entree;
  }

  // Tout ce qui écrit une boucle passe par là. `ou` : lire() -> état, ecrire(état, étatPrésent) -> true si tout est
  // relu identique. fait() et rate : ce qu'on dit après. noms : [avant, après], quand la chanson en cours change.
  // cible : ce qui doit être écrit (ou une fonction de l'état d'avant), pour savoir après un débranchement si tout l'a été.
  async function operer({ ou, libelle, attente, titreAvant, faire, fait, rate, noms = null, cible = null }) {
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
        await ctx.sauvegardes.garderAvant(titreAvant, libelle);
        commence = true;
        const ok = await faire(avant);
        entrer({ ou, libelle, attente, avant, noms });
        if (ok) dire(fait(), 'ok');
        else dire(`${fait()} Mais le FM-1 n’a pas tout repris à l’identique : écoute avant de continuer. ⌘Z remet l’état d’avant.`, 'erreur');
        return true;
      } catch (erreur) {
        console.info('chanson', erreur);
        if (coupee(erreur) || !karma.etat.connecte) {
          if (commence) coupure = { ou, libelle, attente, avant, noms, cible: typeof cible === 'function' ? cible(avant) : cible, fait, rate };
          dire(commence ? `Le FM-1 a été débranché en route. Rebranche-le : je regarde ce qui est écrit. L’état d’avant est dans Sauvegardes : « ${titreAvant} ».`
            : `Le FM-1 a été débranché. ${rate} Rebranche-le et recommence.`, 'erreur');
        }
        else if (!commence || (erreur.code === 'lecture-en-cours' && !erreur.entame)) dire(`${rate} ${erreur.message}`, 'erreur');
        else {
          // écriture refusée en route : on remet ce qui y était
          try {
            if (erreur.code === 'lecture-en-cours') await ctx.lecture.arreter();
            await ou.ecrire(avant, await ou.lire(), { entier: true });
            dire(`${rate} ${erreur.message} L’état d’avant est remis.`, 'erreur');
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
    if (!coupure || enCours || !branche()) return false;
    if (await karma.enLecture()) { dire('Le débranchement a coupé une écriture. Arrête la lecture : je regarderai ce qui est écrit.', 'erreur'); return false; }
    const { ou, libelle, attente, avant, noms, cible, fait, rate, retour = false } = coupure;
    const la = await sousVoile('Je regarde ce qui est écrit dans le FM-1…', () => ou.lire());
    if (!la) return false;
    const intact = ou.pareils(la, ou.calee(avant));
    const complet = !retour && (cible ? ou.pareils(la, ou.calee(cible)) : !intact);
    coupure = null;
    if (intact || complet) await appeler('temoin.effacer').catch(() => {});
    if (complet) {
      entrer({ ou, libelle, attente, avant, noms });
      if (cible) await ou.suivre(cible).catch((erreur) => console.info('chanson', erreur));
      dire(`${fait()} Tout était écrit avant le débranchement. ⌘Z remet l’état d’avant.`, 'ok');
      return true;
    }
    if (intact) {
      if (retour && noms) nommer(noms[0]);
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
    await sousVoile(attente, () => ctx.sauvegardes.garderAvant('Avant de remettre le FM-1', libelle)).catch((erreur) => console.info('chanson', erreur));
    if (histoire.contient(entree)) await histoire.annuler();
    const fin = !coupure && branche() ? await sousVoile(attente, () => ou.lire()) : null;
    if (fin && ou.pareils(fin, ou.calee(avant))) dire('Le FM-1 est comme avant.', 'ok');
    return false;
  }

  const bpmMac = () => (tempo?.synchro ? tempo.bpm : null);
  // Synchro cochée, c'est le Mac qui bat : il prend le tempo de la boucle écrite
  const suivreTempo = async (objet) => { if (tempo?.synchro) await appeler('tempo.bpm', { bpm: tempoDe(objet) }); };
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
    const lue = await relireTout(karma, connus);
    if (rang !== lecture || enCours) return;
    prendre(lue);
  }
  // Ce qui vient d'être lu passe à l'écran.
  function prendre(lue) {
    if (connu && lue.boucles.every((o, i) => o === boucles[i]) && memeOrdre(lue.ordre, envoye)) return;      // rien n'a bougé
    resumes = lue.boucles.map((o, i) => (o === boucles[i] && connu ? resumes[i] : o ? resumer(o) : null));
    boucles = lue.boucles;
    // un ordre pas encore parti reste à l'écran ; il sera refusé si celui du FM-1 a changé (ecrireOrdre)
    if (!enAttente()) { ordre = copie(lue.ordre); envoye = lue.ordre; }
    connu = true;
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
    connus.clear();
    enSuspens = [];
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
  let tape = false;                 // le nom du champ a été tapé, pas proposé
  function proposer() { champ.value = nomPropose(); tape = false; }
  champ.addEventListener('input', () => { tape = true; });
  function nommer(fiche) {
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

  async function garder(genre) {
    const boucle = genre === 'boucle';
    const type = boucle ? 'morceau' : 'chanson';
    const ecritDans = champ.value.trim().slice(0, NOM_MAX);
    const voulu = boucle && (!ecritDans || (!tape && ecritDans === nomPropose())) ? numeroter('morceau', 'Boucle') : ecritDans || nomPropose();
    // Le même nom : on met à jour ce qui est gardé. L'ancienne version va à la Corbeille du Mac (fichiers.ecrire).
    // deux fichiers du même titre (déposés dans le dossier) : celui de la chanson en cours
    const ancien = (!boucle && courante && simple(voulu) === simple(courante.titre) && liste.find((f) => f.nom === courante.nom)) || chercher(type, voulu);
    const nom = ancien?.titre ?? voulu;
    if (ancien && branche() && !ctx.lecture.joue && !await ctx.confirmer({
      titre: `Remplacer « ${ancien.titre} » ?`, texte: 'L’ancienne version va à la Corbeille du Mac. Pour garder les deux, annule et change le nom.', ok: 'Remplacer', dans: menu,
    })) return;
    // En lecture, un réglage verrouillé sur un pas vaut un instant une autre valeur : la boucle la garderait.
    if (!await feuVert({
      joue: `Le FM-1 joue. L’arrêter et ${ancien ? `remplacer « ${ancien.titre} »` : `garder ${boucle ? 'ta boucle' : 'la chanson'}`} ?`,
      texte: `Pour tout lire, il faut l’arrêter.${ancien ? ' L’ancienne version va à la Corbeille du Mac.' : ''}`, okJoue: ancien ? 'Arrêter et remplacer' : 'Arrêter et garder',
    })) return;
    if (enAttente() && !await envoyer()) { dire('Rien n’est gardé : l’ordre de la chanson n’est pas encore envoyé.', 'erreur'); return; }
    let ecrit = null;
    await sousVoile(`Je garde « ${nom} »…`, async () => {
      try {
        const controler = boucle ? controlerMorceau : controlerChanson;
        const photo = await (boucle ? photographier(karma, { bpm: bpmMac() }) : photographierChanson(karma, { bpm: bpmMac() }));
        const fichier = controler({
          format: boucle ? FORMAT : CHANSON, version: boucle ? VERSION : VERSION_CHANSON,
          firmware: karma.etat.machine.version, nom, date: new Date().toISOString(), ...photo,
        });
        const r = await appeler('fichiers.ecrire', { nom: ancien?.nom ?? `${nom.replace(/[/\\:]/g, '-')}${SUITES[type]}`, contenu: fichier, remplacer: Boolean(ancien) });
        const relu = controler(await appeler('fichiers.lire', { nom: r.nom }));
        if (!(boucle ? pareils : pareilles)(relu, fichier)) throw new Error('Le fichier relu est différent.');
        ecrit = r.nom;
        await relire();
        if (!boucle) nommer(ficheDe({ nom: r.nom, titre: nom }));
        dire(`« ${nom} » est ${ancien ? 'à jour' : 'gardée'} sur le Mac.`, 'ok');
      } catch (e) {
        dire(coupee(e) ? 'Le FM-1 a été débranché : rien n’est gardé.' : `Rien n’est gardé. ${e.message}`, 'erreur');
      }
    });
    if (!ecrit) return;
    proposer();
    apresSaisie(marquer(ecrit, '.mx-charger'));
  }
  const garderChanson = () => garder('chanson');
  const garderBoucle = () => garder('boucle');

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
      noms: entiere ? [courante, ficheDe(f)] : null, cible: fichier,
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
      noms: [courante, null], cible: nouvelleChanson(),
    });
  }

  async function viderTout() {
    if (!await feuVert({
      remplace: true, titre: 'Repartir d’une page blanche ?', joue: 'Le FM-1 joue. L’arrêter et repartir d’une page blanche ?',
      texte: 'Ta boucle repart à zéro ; les boucles A à D, ce que tu as gardé sur le Mac et les réglages du FM-1 ne bougent pas. ⌘Z remet tout.',
      ok: 'Tout remettre à zéro', okJoue: 'Arrêter et tout remettre à zéro', danger: true,
    })) return;
    const ou = travail('Page blanche');
    await operer({
      ou, libelle: 'Page blanche', attente: 'Je remets les quatre pistes à zéro…', titreAvant: 'Avant page blanche',
      faire: (avant) => ou.ecrire(pageBlanche(), avant), fait: () => 'Page blanche. ⌘Z remet ta boucle.', rate: 'La page blanche n’est pas faite.', cible: pageBlanche(),
    });
  }

  async function renommer(f, nouveau) {
    renomme = null;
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
          if (fiche === courante) nommer(fiche);
        }
      } catch (e) { dire(`Pas renommé. ${e.message}`, 'erreur'); }
    }
    dessiner();
    return marquer(nom, '.mx-renommer', false);
  }
  async function jeter(f) {
    const rang = liste.findIndex((x) => x.nom === f.nom);
    try {
      await appeler('fichiers.corbeille', { nom: f.nom });
      await relire();
      if (courante?.nom === f.nom) nommer(null);
      dire(`« ${f.titre} » est dans la Corbeille du Mac.`);
    } catch (e) { dire(e.message, 'erreur'); }
    dessiner();
    const voisin = liste[Math.min(rang, liste.length - 1)];
    if (voisin) marquer(voisin.nom, '.mx-jeter', false); else champ.focus();
  }
  const exporter = (f) => appeler('fichiers.exporter', { nom: f.nom })
    .then((r) => { if (!r.annule) dire(`Exporté : ${r.chemin}`, 'ok'); }).catch((e) => dire(e.message, 'erreur'));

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
  const nomSon = ({ moteur, preset }) => ctx.cat.nomSon(NUMEROS.get(moteur), preset) ?? karma.etat.sons?.[moteur]?.presets[preset] ?? 'son inconnu';
  const nomKit = (kit) => ctx.cat.param('piste', KIT, 'BATTERIE', 3)?.valeurs?.find((v) => v.v === kit)?.libelle ?? 'Batterie';
  const sonsDe4 = (resume) => resume.pistes.map((p, t) => (t === 3 ? nomKit(p.kit) : nomSon(p)));

  const sonsDits = (morceau) => sonsDe(morceau.objet).map(nomSon).join(' · ');
  const resumeDit = (f, c) => (f.type === 'chanson' ? `Ordre ${c.ordre.blocs.map((b) => LETTRES[b.partie - 1]).join(' ')}` : sonsDits(c));
  function ligne(f) {
    const lu = lus.get(f.nom) ?? {};
    const action = (classe, texte, fn, nom) => h('button', { type: 'button', class: `btn ${classe}`, 'aria-label': nom, onclick: fn }, texte);
    const titre = f.nom === renomme ? champRenommer(f) : h('b', {}, f.titre);
    const genre = f.type === 'chanson' ? 'Chanson' : 'Boucle';
    const infos = h('div', { class: 'mx-infos' }, h('span', { class: `mx-genre mx-genre-${f.type}` }, genre), titre, h('small', {}, quand(f.date)),
      lu.contenu ? h('span', { class: 'mx-sons' }, resumeDit(f, lu.contenu)) : h('span', { class: 'mx-abime' }, `${lu.erreur ?? 'Ce fichier est illisible.'}`));
    return h('li', { 'data-nom': f.nom, class: f.nom === recu ? 'recu' : '' }, infos,
      h('div', { class: 'mx-actions' },
        lu.contenu && action('mx-charger besoin', 'Charger', () => charger(f), `Charger « ${f.titre} »`),
        lu.contenu && f.type === 'morceau' && h('div', { class: 'mx-mettre', role: 'group', 'aria-label': `Mettre « ${f.titre} » dans une boucle du FM-1` }, h('span', { class: 'mx-mettre-nom' }, 'Mettre en'),
          h('span', { class: 'mx-lettres' }, ...LETTRES.map((lettre, k) => h('button', { type: 'button', class: 'btn mini besoin mx-mettre-en', 'data-partie': k + 1, 'data-lettre': lettre, onclick: () => mettre(f, k + 1) }, lettre)))),
        h('div', { class: 'mx-ranges' },
          action('mini mx-renommer', 'Renommer', () => { renomme = f.nom; dessiner(); }, `Renommer « ${f.titre} »`),
          action('mini mx-exporter', 'Exporter…', () => exporter(f), `Exporter « ${f.titre} »`),
          action('mini mx-jeter', 'Corbeille', () => jeter(f), `Mettre « ${f.titre} » à la corbeille`))));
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
    if (pourquoi) court(b, pourquoi); else { delete b.dataset.bulle; b.removeAttribute('aria-description'); }
  };

  function cartesDe() {
    const actif = cartes.contains(document.activeElement) ? [document.activeElement.closest('.ch-carte')?.dataset.lettre, document.activeElement.dataset.geste] : null;
    const action = (classe, quoi, n, texte, faire, nom) => h('button', {
      type: 'button', class: `btn mini ${classe}`, 'data-geste': quoi, 'data-partie': n, 'aria-label': nom,
      'aria-disabled': branche() ? null : 'true', onclick: faire,
    }, texte);
    const montre = [connu, branche(), boucles.map((o) => o?.crc ?? 0), resumes.map((r) => r?.bpm), resumes.map((r) => r && sonsDe4(r))];
    refaireSiChange(cartes, montre, () => boucles.map((objet, i) => {
      const lettre = i ? LETTRES[i - 1] : null;
      const gestes = !i || !connu ? [] : [
        objet && action('ch-charger', 'charger', i, 'Charger', () => chargerBoucle(i), `Charger la boucle ${lettre}`),
        action('mx-ranger-en', 'sauver', i, 'Sauver ici', () => ranger(i), `Sauver ta boucle dans la boucle ${lettre}`),
        objet && action('ch-vider', 'vider', i, 'Vider', () => viderBoucle(i), `Vider la boucle ${lettre}`),
      ].filter(Boolean);
      const resume = resumes[i];
      const marque = i && objet && boucles[0] && memeTravail(objet, boucles[0]) ? 'C’est ta boucle' : '';
      return carte({ titre: 'Ta boucle', lettre, resume, sons: resume ? sonsDe4(resume) : [], marque, gestes });
    }));
    cartes.classList.toggle('ch-inconnues', !connu);
    if (actif?.[1]) cartes.querySelector(`.ch-carte[data-lettre="${actif[0]}"] [data-geste="${actif[1]}"]`)?.focus();
    for (const b of cartes.querySelectorAll('button')) bouge(b, branche() ? '' : DEBRANCHE);
  }

  function ordreDe() {
    const joue = Boolean(ctx.lecture.joue);
    const boucles4 = resumes.slice(1);
    zoneOrdre.hidden = !ordre;
    if (!ordre) return;
    // refaite seulement si elle change : un glisser ou le clavier sur un bloc n'en sont pas coupés
    const cle = JSON.stringify([ordre, joue, boucles4.map((r) => r?.tours ?? 0)]);
    if (cle !== cleBande) { cleBande = cle; bande.dessiner(ordre, boucles4, joue); }
    const manquantes = vides(ordre, boucles4).map((n) => LETTRES[n - 1]);
    const bpm = bpmMac() ?? karma.etat.globaux[0];
    poserTexte(total, !manquantes.length && bpm ? `${minutes(duree(ordre, boucles4, bpm))} à ${bpm} BPM` : '');
    const attend = enVol || enAttente();
    poserTexte(statut, attend ? 'Pas encore envoyé' : joue ? '' : 'Envoyé au FM-1');
    statut.classList.toggle('ch-attend', attend);
    ajouts.forEach((b, k) => {
      const pourquoi = !branche() ? DEBRANCHE : joue ? 'Arrête la lecture pour changer l’ordre.'
        : !boucles[k + 1] ? `La boucle ${LETTRES[k]} est vide : sauve ta boucle dedans d’abord.`
          : ordre.blocs.length >= BLOCS_MAX ? `${BLOCS_MAX} blocs au plus.` : '';
      bouge(b, pourquoi);
    });
    // Synchro cochée, le Mac bat la mesure et KARMA ne finit jamais une chanson.
    poserTexte(ensuite, `${ordre.recommencer || tempo?.synchro ? 'Elle recommence jusqu’à ce que tu l’arrêtes.' : 'À la fin, elle s’arrête et ta boucle revient. Lancée avec Lecture dans l’appli, elle recommence.'} En LOOP MODE, PLAY répète ta boucle. SONG MODE est à refaire après avoir éteint le FM-1 ou enregistré avec REC.`);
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
    avisTempo.hidden = new Set(tempos.map((x) => x[1])).size < 2;
    poserTexte(avisTempo, avisTempo.hidden ? '' : `${listeDe(tempos.map(([lettre, v], i) => `${lettre} ${i ? '' : 'est '}à ${v}${i ? '' : ' BPM'}`))}. Le FM-1 joue toute la chanson à un seul tempo, celui ${tempo?.synchro ? 'du Mac' : 'de ta boucle'}, et peut l’écrire dans A à D. Donne-leur le même.`);
    avisLecture.hidden = !joue;
  }

  function dessiner() {
    const la = branche();
    const pourquoi = la ? '' : DEBRANCHE;
    info(vider, pourquoi);
    griser(vider, pourquoi);
    if (!ouvert()) return;
    alerte.hidden = la;
    poserTexte(quelle, courante ? ` « ${courante.titre} »${changee() ? ', changements pas gardés' : ''}` : '');
    for (const b of [garde, gardeBoucle, neuve]) bouge(b, pourquoi);
    cartesDe();
    ordreDe();
    compte.textContent = liste.length ? `(${liste.length})` : '';
    vide.hidden = liste.length > 0;
    const actif = document.activeElement?.closest?.('.mx-liste li') ? [document.activeElement.closest('li').dataset.nom, document.activeElement.dataset.partie, document.activeElement.classList[document.activeElement.classList.length - 1]] : null;
    const montre = [renomme, recu, liste.map((f) => { const lu = lus.get(f.nom) ?? {}; return [f.nom, f.titre, f.date, f.taille, lu.contenu ? resumeDit(f, lu.contenu) : lu.erreur ?? '']; })];
    refaireSiChange(ul, montre, () => liste.map(ligne));
    if (actif && !renomme) ul.querySelector(`li[data-nom="${CSS.escape(actif[0])}"] .${actif[2]}${actif[1] ? `[data-partie="${actif[1]}"]` : ''}`)?.focus();
    for (const b of ul.querySelectorAll('.besoin')) bouge(b, pourquoi);
  }
  const fermer = () => { if (ouvert()) menu.hidePopover(); };
  async function ouvrir() {
    if (!ouvert()) menu.showPopover();
    await relire().catch((e) => dire(e.message, 'erreur'));
    await relireMachine().catch((e) => console.info('chanson', e));
    dessiner();
  }

  // Lecture part avec l'ordre de l'écran.
  const basculerNu = ctx.lecture.basculer;
  ctx.lecture.basculer = async function basculer() {
    if (!this.joue && enAttente()) await envoyer();
    return basculerNu.call(this);
  };

  m.ecouter(menu, 'toggle', (e) => {
    if (e.newState !== 'open') {
      renomme = null;
      recu = null;
      envoyer().then((ok) => { if (!ok && enAttente()) dire('L’ordre de la chanson n’est pas encore envoyé : il partira à l’arrêt.', 'erreur'); });
      return;
    }
    relire().then(() => { proposer(); dessiner(); if (document.activeElement === champ) champ.select(); }).catch((x) => dire(x.message, 'erreur'));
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
  m.ajouter(ctx.lecture.sur(() => bientot()));
  let jouait = false;
  m.ajouter(karma.sur('change', ({ portee, valeur }) => {
    if (portee === 'connexion') {
      if (!valeur) {
        if (enVol || enAttente()) dire('Le FM-1 a été débranché : ton dernier changement d’ordre n’est peut-être pas passé. Rebranche-le et regarde l’ordre.', 'erreur');
        oublier();
      } else { relireBientot(); encore = Boolean(reprise); reprendreCoupure(); }
    }
    if (portee === 'transport') {
      const joue = Boolean(karma.etat.transport.joue);
      if (jouait && !joue) { relireBientot(); if (enAttente()) planifierEnvoi(); reprendreCoupure(); }
      jouait = joue;
    }
    if (portee === 'projets' || portee === 'tout') relireBientot();
    if (['connexion', 'projets', 'tout', 'transport'].includes(portee) && !renomme) bientot();
  }));
  dessiner();

  return {
    ouvrir,
    chargerBoucle,                                   // les boutons A à D de la barre
    get enCours() { return enCours; },
    get reprend() { return Boolean(coupure); },      // sauvegardes.js laisse alors la main (voirTemoin)
    // Un fichier importé (sauvegardes.js l'a contrôlé) : la popup s'ouvre sur son bouton « Charger ».
    async recevoir(nom) {
      await ouvrir();
      // le même titre qu'un autre : le titre prend le nom du fichier, déjà numéroté par le Mac
      const f = liste.find((x) => x.nom === nom);
      if (f && liste.some((x) => x !== f && x.type === f.type && simple(x.titre) === simple(f.titre))) {
        await appeler('fichiers.renommer', { nom, nouveau: nom }).catch((e) => console.info('chanson', e));
        await relire();
      }
      marquer(nom, '.mx-charger');
      dire('Importé : il est dans la liste.', 'ok');
    },
    detruire() { ctx.lecture.basculer = basculerNu; clearTimeout(minuterie); retenir(false); clearTimeout(bientotLu); clearTimeout(veille); m.finir(); menu.remove(); bouton.remove(); vider.remove(); },
  };
}
