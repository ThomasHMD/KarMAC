// SPDX-License-Identifier: GPL-3.0-only
// La carte d'une piste : mute, son (navigateur, précédent, suivant), les huit réglages du moteur en arcs,
// volume, panoramique, filtre, envois, témoin de notes. La batterie a ses seize voies à la place des arcs.
import { image } from '../image.js';
import { cleEnJeu, sonsUsine } from '../sons-dx.js';
import { VOIES_BATTERIE, PISTE_BATTERIE } from '../karma.js';
import { poserTexte } from '../texte.js';
import { elt } from './reglage.js';
import { canalPiste, notesDe } from './jeu-commun.js';
import { court, lier, siCoupe } from './bulle.js';

// `nom` : le nom accessible ; `bulle` : seulement si elle dit ce que le bouton ne montre pas.
const bouton = (classe, texte, nom, bulle) => {
  const b = elt('button', classe, texte);
  b.type = 'button';
  if (nom) b.setAttribute('aria-label', nom);
  if (bulle) court(b, bulle);
  return b;
};

const dessinDe = () => {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 16 16');
  svg.setAttribute('aria-hidden', 'true');
  const chemin = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  chemin.setAttribute('d', 'M2 1h12a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H2a1 1 0 0 1-1-1V2a1 1 0 0 1 1-1zm2 2v3h3V3zm5 0v3h3V3zM6.5 6.5v3h3v-3zM4 10v3h3v-3zm5 0v3h3v-3z');
  chemin.setAttribute('fill-rule', 'evenodd');
  svg.append(chemin);
  return svg;
};

export function monter(racine, ctx) {
  const { karma, cat, choix, tableau, dire } = ctx;
  const i = Number(racine.dataset.piste);
  const batterie = i === PISTE_BATTERIE;
  racine.classList.add('piste', `p${i + 1}`);

  const tete = elt('header');
  const num = bouton('num', String(i + 1), `Choisir la piste ${i + 1}`);
  const son = bouton('son');
  const nom = elt('b');
  const sous = elt('span');
  son.append(nom, sous);
  siCoupe(nom);
  const prec = bouton('fleche', '‹', `Son précédent, piste ${i + 1}`, 'Son précédent');
  const suiv = bouton('fleche', '›', `Son suivant, piste ${i + 1}`, 'Son suivant');
  const temoin = elt('i', 'temoin');
  temoin.setAttribute('role', 'img');
  temoin.setAttribute('aria-label', 'Notes jouées sur cette piste');
  court(temoin, 'Notes jouées sur cette piste');
  const moteur = elt('select', 'moteur');
  moteur.setAttribute('aria-label', `Moteur de la piste ${i + 1}`);
  const mute = tableau.reglage({ portee: 'piste', piste: i, id: 40, sorte: 'mute', court: () => (karma.etat.pistes[i]?.muet ? 'Muet' : 'Mute') });
  // Random : un dé, et le mot quand la carte est large.
  const de = bouton('de', '', `Random : ${batterie ? 'un kit de batterie' : 'un son'} au hasard, piste ${i + 1}`);
  de.append(dessinDe(), elt('span', '', 'Random'));
  lier(de, batterie ? 'random-batterie' : 'random', { bouton: false });
  de.addEventListener('click', () => ctx.hasard.tirer(i));
  tete.append(num, son, prec, suiv, de, moteur, temoin, mute);
  racine.append(tete);

  if (batterie) {
    const pads = elt('div', 'pads');
    VOIES_BATTERIE.forEach((v, k) => {
      const b = bouton('pad', v.nom, v.nom);
      b.dataset.voie = k;
      b.addEventListener('click', () => {
        choix.choisirPiste(i);
        choix.choisirVoie(k);
        const canal = Math.max(1, karma.etat.globaux[24] ?? 10) - 1;
        const note = (velocite) => ctx.pont.appeler('note', { canal, note: v.note, velocite }).catch(() => {});
        note(100);
        setTimeout(() => note(0), 160);
      });
      pads.append(b);
    });
    racine.append(pads);
  } else {
    const arcs = elt('div', 'arcs');
    for (let k = 0; k < 8; k++) arcs.append(tableau.reglage({ portee: 'piste', piste: i, id: 63 + k, sorte: 'arc' }));
    racine.append(arcs);
  }

  racine.append(batterie
    ? tableau.reglage({ portee: 'global', id: 25, sorte: 'barre', court: 'Volume' })
    : tableau.reglage({ portee: 'piste', piste: i, id: 0, sorte: 'barre', court: 'Volume' }));
  const mix = elt('div', `mix${batterie ? ' batt' : ''}`);
  const piste = (id, court) => tableau.reglage({ portee: 'piste', piste: i, id, court });
  const global = (id, court) => tableau.reglage({ portee: 'global', id, court });
  if (batterie) {
    mix.append(piste(63, 'Kit'), piste(39, 'Panoramique'), piste(50, 'Filtre de piste'), global(26, 'Envoi Reverb'), global(32, 'Envoi Delay'));
  } else {
    mix.append(piste(39, 'Panoramique'), piste(50, 'Filtre de piste'), piste(33, 'Drive'), piste(34, 'Envoi Chorus'), piste(35, 'Envoi Delay'), piste(36, 'Envoi Reverb'));
  }
  racine.append(mix);

  num.addEventListener('click', () => choix.choisirPiste(i));
  son.addEventListener('click', () => ctx.ouvrirSons(i, son));
  // Couper une piste, changer son son ou la parcourir au clavier ne la choisit pas.
  racine.addEventListener('pointerdown', (e) => {
    if (!e.target.closest('.r-mute, .fleche, .de, .moteur, .son')) choix.choisirPiste(i);
  }, { capture: true });

  const pas = (sens) => {
    const p = karma.etat.pistes[i];
    if (!p) return;
    if (batterie) {
      const d = karma.desc(i, 63);
      const n = d.max - d.min + 1;
      const v = d.min + ((p.params[63] - d.min + sens + n) % n);
      const t = tableau.transaction('Kit de batterie');
      t.poser({ portee: 'piste', piste: i, id: 63 }, v);
      t.fin();
      return;
    }
    const sons = sonsUsine(karma, p.moteur);                 // la même liste que la fenêtre des sons
    if (!sons.length) { dire('Aucun autre son pour ce moteur.'); return; }
    const la = sons.findIndex((s) => s.cle === cleEnJeu(karma, p));
    // hors de la liste (une banque DX7 dont le modèle a changé) : le premier son de sa banque, ou celui d'avant
    const de = la >= 0 ? la : sons.findIndex((s) => s.n === p.preset) - (sens > 0 ? 1 : 0);
    const { n, reglages } = sons[(de + sens + sons.length) % sons.length];
    ctx.changerSon(i, p.moteur, n, reglages);
  };
  prec.addEventListener('click', () => pas(-1));
  suiv.addEventListener('click', () => pas(1));
  moteur.addEventListener('change', () => ctx.changerSon(i, Number(moteur.value), 0));

  let signature = '';
  const maj = () => {
    const p = karma.etat.pistes[i];
    racine.classList.toggle('choisie', choix.piste === i);
    racine.classList.toggle('muet', Boolean(p?.muet));
    racine.classList.toggle('solo', Boolean(p?.solo));
    num.setAttribute('aria-pressed', String(choix.piste === i));
    const m = cat.moteur(i);
    const moteurs = !batterie && p ? p.moteursPermis : [];
    const sig = `${moteurs.join()}|${p?.moteur}`;
    if (sig !== signature) {
      signature = sig;
      moteur.replaceChildren(...moteurs.map((k) => new Option(titre(karma.etat.machine.moteurs[k]), k)));
      if (p) moteur.value = String(p.moteur);
    }
    moteur.hidden = moteurs.length < 2;
    if (batterie) {
      poserTexte(nom, p ? cat.format(cat.param('piste', 63, 'BATTERIE', i), p.params[63]).texte : '—');
      poserTexte(sous, `Batterie${p?.muet ? ' · Muet' : ''}${p?.solo ? ' · Solo' : ''}`);
      lier(sous, 'moteur-batterie', { bouton: false });
      racine.querySelectorAll('.pad').forEach((b) => b.setAttribute('aria-pressed', String(choix.voie === Number(b.dataset.voie))));
    } else {
      poserTexte(nom, !p ? '—' : ctx.hasard.tire(i) ? 'Au hasard' : cat.nomSon(m, p.preset, p.params) ?? karma.nomSon(i));
      poserTexte(sous, `${titre(m)}${p?.muet ? ' · Muet' : ''}${p?.solo ? ' · Solo' : ''}`);
      const id = `moteur-${m.toLowerCase()}`;
      lier(sous, id, { bouton: false });
      lier(moteur, id, { bouton: false });
    }
    son.setAttribute('aria-label', `Piste ${i + 1} : ${nom.textContent}. Ouvrir la liste des sons`);
    prec.disabled = suiv.disabled = !karma.etat.connecte;
    de.disabled = Boolean(ctx.hasard.possible(i));
  };
  const titre = (m) => (m ? m.charAt(0) + m.slice(1).toLowerCase() : '');

  let prevu = false;
  const prevoir = () => { if (!prevu) { prevu = true; image(() => { prevu = false; maj(); }); } };
  const fin = karma.sur('change', ({ portee, piste }) => {
    if (portee === 'global') { if (batterie) prevoir(); } else if (portee !== 'pas' && (piste === undefined || piste === i || portee === 'selection')) prevoir();
  });
  choix.addEventListener('change', prevoir);
  maj();

  // Témoin de notes : le jumeau joue la même séquence que la machine ; clavier et FM-1 vont à la piste choisie.
  // Une note est à la piste choisie au moment de l'appui, et s'y relâche ; le débranchement les lâche toutes (notesDe).
  const tenues = new Set();
  let jumeauJoue = false;
  const allumer = () => temoin.classList.toggle('on', tenues.size > 0 || jumeauJoue);
  const finNotes = notesDe(ctx).sur(({ type, source, note, canal }) => {
    const cle = `${source}:${canal}:${note}`;
    if (type === 'off') tenues.delete(cle);
    // jouée d'ici, elle nomme sa piste par son canal : un pad n'allume pas le synthé choisi
    else if (source === 'ecran' ? canal === canalPiste(ctx, i) : batterie ? canal === Math.max(1, karma.etat.globaux[24] ?? 10) - 1 : choix.piste === i) tenues.add(cle);
    allumer();
  });
  const finEtat = ctx.jumeau?.sur('etat', (e) => {
    const joue = e.joue && Boolean(e.notes?.[i]?.length);
    if (joue !== jumeauJoue) { jumeauJoue = joue; allumer(); }
  });

  return { detruire() { fin(); finNotes(); finEtat?.(); racine.replaceChildren(); } };
}
