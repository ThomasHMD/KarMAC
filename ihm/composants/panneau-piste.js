// SPDX-License-Identifier: GPL-3.0-only
// Le panneau de la piste choisie : synthé (enveloppe, LFO, voix, arpège, gamme, Slicer, insert, séquence,
// générateurs) ou batterie (son HEX, générateur, Slicer, insert, séquence).
import { CMD, PISTE_BATTERIE, v14 } from '../karma.js';
import { sonDxEnJeu } from '../sons-dx.js';
import { elt } from './reglage.js';
import { monter as enveloppe } from './enveloppe.js';
import { monter as lfo } from './lfo.js';
import { enMarche, garder, monter as pave } from './pave.js';
import { court, lier } from './bulle.js';

const ICONES = { env: 0xEA12, lfo: 0xEA85, voix: 0xEABC, arp: 0xEACF, gamme: 0xEAA7, slicer: 0xEABA, insert: 0xEAB7, seq: 0xEAEF, delay: 0xEAB5, reverb: 0xEAD1, cloud: 0xEAE6, master: 0xEA73, tempo: 0xEA46, texture: 0xEAE6, harmo: 0xEAA7, gen: 0xEAD6, midi: 0xEABC, batt: 0xEA66, knob: 0xEA70 };

export function groupe(titre, icone, module) {
  const s = elt('section', 'mod');
  const h = elt('header');
  const ic = elt('span', 'ic', String.fromCharCode(ICONES[icone]));
  ic.setAttribute('aria-hidden', 'true');
  const h3 = elt('h3', '', titre);
  const fin = elt('span', 'fin');
  h.append(ic, h3);
  const i = lier(h3, module);
  if (i) h.append(i);
  h.append(fin);
  const corps = elt('div', 'g2');
  s.append(h, corps);
  return { el: s, corps, fin, h3 };
}

// [id, nom court]
const SYNTH = {
  env: [[1, 'Attack'], [2, 'Decay'], [3, 'Sustain'], [4, 'Release'], [5, 'Vers Filtre'], [6, 'Vers Pitch'], [7, 'Vers Forme'], [59, 'Calée tempo']],
  voix: [[37, 'Voix'], [38, 'Glide'], [41, 'Mode Glide'], [42, 'Priorité'], [43, 'Attribution'], [44, 'Detune']],
  niveau: [[8, 'Trim du son']],
  lfo: [[9, 'Rate'], [10, 'Onde'], [11, 'Phase'], [12, 'Fade-in'], [60, 'Sync'], [61, 'Trigger'], [62, 'Polarité'], [13, 'Vers Pitch'], [14, 'Vers Filtre'], [15, 'Vers Forme'], [16, 'Vers Volume']],
  arp: [[17, 'Mode'], [18, 'Rate'], [19, 'Octaves'], [20, 'Gate'], [21, 'Swing'], [22, 'Probabilité'], [23, 'Hold'], [24, 'Ordre']],
  gamme: [[25, 'Tonique'], [26, 'Gamme'], [27, 'Calage'], [49, 'Accord'], [28, 'Transpose'], [51, 'Strum'], [52, 'Voice leading']],
  slicer: [[45, 'Mode'], [46, 'Motif'], [47, 'Rate'], [48, 'Depth']],
  insert: [[53, 'Effet'], [54, null], [55, null], [56, null], [57, 'Mix']],
};
// Noms du catalogue resserrés sous l'en-tête du groupe (les noms complets restent dans la bulle).
const RACCOURCIS = { 'Courbe de Pitch': 'Courbe Pitch', 'Quantité de Pitch': 'Pitch quantité', 'Decay de Pitch': 'Pitch Decay', 'Quantité de FM': 'Quantité FM', 'Onde de modulation': 'Onde modulante' };
function pitch(e) { return RACCOURCIS[e?.nom] ?? e?.nom ?? ''; }

const G = {
  gen: [[83, 'Générateur'], [84, 'Dérive'], [85, 'Densité'], [86, 'Étendue'], [87, 'Octave'], [88, 'Accents'], [89, 'Slides']],
  acid: [[53, 'Densité'], [54, 'Accents'], [55, 'Slides'], [56, 'Seed'], [57, 'Gamme acid'], [58, 'Octaves'], [59, 'Tonique acid']],
  osc: [[61, 'Modèle'], [62, 'Onde'], [63, 'Pitch'], [64, pitch], [65, 'Attack'], [66, 'Decay'], [67, 'Courbe volume'], [68, 'Volume du son']],
  mod: [[69, pitch], [70, pitch], [71, pitch], [72, pitch]],
  clic: [[73, 'Transitoire'], [74, 'Volume clic'], [75, 'Pitch clic'], [82, 'Crush']],
  filtre: [[76, 'Type'], [77, 'Cutoff'], [78, 'Resonance'], [79, 'Drive']],
  fini: [[80, pitch], [81, 'Distorsion']],
  drumgen: [[91, 'Mode'], [94, 'Chaos'],          // 92 et 93 : la carte (pave.js)
     [95, 'Densité Kick'], [96, 'Densité Snare'], [97, 'Densité Hats'], [98, 'Rotation']],
};
// « Insert Drive » sous l'en-tête Insert se lit « Drive ».
const sansPrefixe = (prefixe) => (e) => (e?.nom ?? '').replace(new RegExp(`^${prefixe} `), '');

export function monter(racine, ctx) {
  const { karma, cat, choix, tableau, dire } = ctx;
  const idKit = () => karma.etat.machine?.pE0 ?? 63;
  let monture = null;
  let batterie = null;
  let gros = [];

  const tete = elt('div', 'sr');
  const titre = elt('h2');
  tete.append(titre);
  const usine = elt('button', 'usine', 'Son d’usine');
  usine.type = 'button';
  court(usine, 'Remet tous les réglages de cette piste à ceux du son d’usine. S’annule.');
  usine.addEventListener('click', () => {
    const p = karma.etat.pistes[choix.piste];
    if (!p || p.batterie) return;
    const dx = sonDxEnJeu(karma, p.moteur, p.preset, p.params);       // le son DX7 en jeu, pas le premier de sa banque
    ctx.changerSon(p.index, p.moteur, dx?.n ?? p.preset, dx?.reglages);
  });
  const corps = elt('div', 'cols');
  let son = null;                 // vue batterie : le groupe « Son HEX » et ses quatre suivants
  let synthHex = [];
  racine.replaceChildren(tete, corps);

  const reglages = (g, portee, liste) => {
    for (const [id, court] of liste) {
      g.corps.append(tableau.reglage({ portee, piste: 'choisie', id, court: court ?? sansPrefixe('Insert') }));
    }
    return g;
  };
  const colonne = (...enfants) => {
    const c = elt('div', 'colonne');
    const els = enfants.map((x) => x.el ?? x);
    if (els.length < 2) c.append(...els);
    else {
      const haut = elt('div', 'haut');
      haut.append(...els.slice(0, -1));
      c.append(haut, els.at(-1));
    }
    return c;
  };

  function construire() {
    monture?.forEach((m) => m.detruire());
    monture = [];
    corps.replaceChildren();
    batterie = choix.piste === PISTE_BATTERIE;
    corps.classList.toggle('batt', batterie);
    corps.classList.toggle('synth', !batterie);
    usine.hidden = batterie;

    const slicer = () => {
      const g = reglages(groupe('Slicer', 'slicer', 'slicer'), 'piste', SYNTH.slicer);
      const bande = elt('div', 'bande');
      bande.dataset.emplacement = 'slicer';
      g.el.insertBefore(bande, g.corps);
      monture.push(ctx.composants.slicer(bande, ctx));
      return g;
    };
    // le Trim du son complète la rangée de l'insert
    // l'effet prend toute la rangée : son nom complet y tient
    const insert = () => {
      const g = batterie ? reglages(groupe('Insert', 'insert', 'insert'), 'piste', SYNTH.insert)
        : reglages(reglages(groupe('Insert et niveau', 'insert', 'insert'), 'piste', SYNTH.insert), 'piste', SYNTH.niveau);
      g.corps.classList.add('insert');
      return g;
    };

    if (!batterie) {
      const env = reglages(groupe('Enveloppe', 'env', 'enveloppe'), 'piste', SYNTH.env);
      const boiteE = elt('div', 'zone-graphe');
      env.el.insertBefore(boiteE, env.corps);
      monture.push(enveloppe(boiteE, ctx));
      const osc = reglages(groupe('LFO', 'lfo', 'lfo'), 'piste', SYNTH.lfo);
      const boiteL = elt('div', 'zone-graphe');
      osc.el.insertBefore(boiteL, osc.corps);
      monture.push(lfo(boiteL, ctx));
      const gen = reglages(groupe('Générateur', 'gen', 'generateur'), 'global', G.gen);
      const nouvelle = elt('button', 'r r-action', 'Nouvelle boucle');
      nouvelle.type = 'button';
      nouvelle.dataset.action = '90';
      nouvelle.addEventListener('click', nouvellePartie);
      gen.corps.append(nouvelle);
      const voix = reglages(groupe('Voix', 'voix', 'voix'), 'piste', SYNTH.voix);
      voix.fin.append(usine);
      corps.append(
        colonne(env, voix),
        colonne(osc),
        colonne(reglages(groupe('Arpège', 'arp', 'arpege'), 'piste', SYNTH.arp), reglages(groupe('Touches et gamme', 'gamme', 'gamme'), 'piste', SYNTH.gamme)),
        colonne(slicer(), insert()),
        colonne(gen, reglages(groupe('Générateur acid', 'gen', 'acid'), 'global', G.acid)),
      );
      gros = [gen];
    } else {
      son = reglages(groupe('Son HEX', 'batt', 'hex'), 'global', G.osc);
      gros = [son];
      // la machine règle le son choisi sur elle : aucune commande USB ne le lit, le pad cliqué ici n’y change rien
      const hexBoom = elt('button', 'usine', 'Kit HEX BOOM');
      hexBoom.type = 'button';
      hexBoom.hidden = true;
      court(hexBoom, 'Seuls les kits HEX se règlent ici. S’annule.');
      hexBoom.addEventListener('click', boom);
      son.fin.append(elt('span', 'hex-note', 'celui choisi sur le FM-1'), hexBoom);
      // la carte de grooves remplit la colonne sous les réglages du générateur
      const auto = reglages(groupe('Générateur', 'gen', 'gen-batterie'), 'global', G.drumgen);
      auto.el.classList.add('remplit');
      const boiteP = elt('div', 'zone-pave');
      auto.el.append(boiteP);
      const rythme = elt('button', 'usine garder', 'Garder ce rythme');
      rythme.type = 'button';
      court(rythme, 'Coupe le générateur. Ce qu’il vient d’écrire reste, à corriger à la main. S’annule.');
      rythme.addEventListener('click', () => garder(ctx));
      auto.fin.append(rythme);
      const montrer = () => { rythme.hidden = !karma.etat.connecte || !enMarche(ctx); };
      montrer();
      monture.push({ detruire: karma.sur('change', ({ portee }) => { if (portee !== 'pas' && portee !== 'param') montrer(); }) });
      monture.push(pave(boiteP, ctx));
      const [modulation, transitoire, filtre, fini] = [
        reglages(groupe('Modulation', 'knob', 'modulation'), 'global', G.mod), reglages(groupe('Transitoire', 'batt', 'transitoire'), 'global', G.clic),
        reglages(groupe('Filtre HEX', 'knob', 'filtre-hex'), 'global', G.filtre), reglages(groupe('Finition', 'master', 'finition'), 'global', G.fini)];
      synthHex = [son, modulation, transitoire, filtre, fini];
      corps.append(
        colonne(son, modulation),
        colonne(transitoire, filtre, fini),
        colonne(auto),
        colonne(slicer(), insert()),
      );
    }
    tableau.menage();
    tableau.toutMaj();
    entete();
    kit();
  }

  // Kit qui n’est pas un kit HEX : les cinq groupes du synthé HEX s’estompent et l’en-tête du premier le dit.
  let ligne = null;
  function kit() {
    if (!batterie) return;
    const p = karma.etat.pistes[PISTE_BATTERIE];
    const sans = Boolean(p && cat.sansEffet(cat.param('global', G.osc[0][0]), PISTE_BATTERIE));
    for (const g of synthHex) g.el.classList.toggle('sans-kit', sans);
    // à droite du titre : la note, ou le bouton qui sort de l'impasse ; dessous, la raison en une ligne
    const note = son.fin.querySelector('.hex-note');
    const bouton = son.fin.querySelector('button');
    note.hidden = sans;
    bouton.hidden = !sans;
    bouton.disabled = !karma.etat.connecte;
    if (!sans) { ligne?.remove(); ligne = null; return; }
    if (!ligne?.isConnected) {
      ligne = elt('p', 'hex-sans');
      son.el.querySelector('header').append(ligne);
    }
    const nom = cat.format(cat.param('piste', idKit(), 'BATTERIE', PISTE_BATTERIE), p.params[idKit()]).texte;
    ligne.textContent = `Kit ${nom} : pas un kit HEX, sans effet`;
  }
  async function boom() {
    try {
      await ctx.transaction('Kit HEX BOOM', () => karma.regler(PISTE_BATTERIE, idKit(), 0));
    } catch (e) { dire(e.message, 'erreur'); }
  }

  async function nouvellePartie() {
    if (!karma.etat.connecte) { dire('Branche le FM-1.'); return; }
    if (!karma.etat.globaux[83]) { dire('Active d’abord le générateur : sans lui, la machine n’écrit rien.'); return; }
    const ok = await ctx.confirmer({ titre: 'Écrire une nouvelle boucle ?', texte: `Le générateur remplace la séquence de la piste ${choix.piste + 1}. Annuler (⌘Z) la remet.`, ok: 'Nouvelle boucle' });
    if (!ok) return;
    try {
      await ctx.transaction('Nouvelle boucle', async () => {
        await karma.sysex(CMD.SET, [1, 90, ...v14(1)]);
        await new Promise((r) => setTimeout(r, 500));
        await karma.relire();
      });
    } catch (e) { dire(e.message, 'erreur'); }
  }

  function entete() {
    const i = choix.piste;
    const p = karma.etat.pistes[i];
    const nom = !p ? '' : batterie ? 'Batterie' : cat.nomSon(cat.moteur(i), p.preset, p.params) ?? karma.nomSon(i);
    titre.textContent = `Piste ${i + 1}${nom ? ` · ${nom}` : ''}`;
    usine.disabled = !karma.etat.connecte;
  }

  const fin1 = karma.sur('change', ({ portee, piste, id }) => {
    if (portee === 'tout' || portee === 'son' || portee === 'connexion') { entete(); kit(); }
    else if (portee === 'param' && piste === PISTE_BATTERIE && id === idKit()) kit();
    else if (portee === 'param' && piste === choix.piste && id >= karma.etat.machine.pE0) entete();      // un autre son DX7
  });
  choix.addEventListener('change', (e) => {
    if (e.detail.quoi === 'piste' && (choix.piste === PISTE_BATTERIE) !== batterie) construire();
    else entete();
  });
  construire();
  return { detruire() { fin1(); monture?.forEach((m) => m.detruire()); racine.replaceChildren(); } };
}
