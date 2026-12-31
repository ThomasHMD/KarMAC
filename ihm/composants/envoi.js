// SPDX-License-Identifier: GPL-3.0-only
// « Envoyer dans une autre chanson » : où mettre la boucle, d'un clic. Rien n'est lu ni écrit ici : morceaux.js donne ce
// que contiennent les autres chansons et reçoit la réponse.
import { h } from './jeu-commun.js';
import { LETTRES, dessinBoucle } from './chanson.js';

let numero = 0;
// rangs : [{rang, nom, bpm, boucles: [résumé ou null, quatre fois], illisible}] -> {rang, partie}, {neuve: true} ou null
export function choisirOu({ titre, mot, rangs, dans }) {
  const id = `en-${++numero}`;
  let choix = null;
  const boite = h('dialog', { class: 'confirmation en-ou', 'aria-labelledby': id, closedby: 'any' });
  const prendre = (x) => () => { choix = x; boite.close(); };
  const tuile = (r) => (resume, i) => h('li', {}, h('button', {
    type: 'button', class: `en-tuile${resume ? '' : ' en-vide'}`, 'data-place': r.rang + 1, 'data-lettre': LETTRES[i],
    'aria-label': `SONG ${r.rang + 1}, boucle ${LETTRES[i]}${resume ? `, ${resume.bpm} BPM, à remplacer` : ', vide'}`, onclick: prendre({ rang: r.rang, partie: i + 1 }),
  }, h('span', { class: 'en-tete' }, h('b', { class: 'ch-lettre' }, LETTRES[i]), h('span', {}, resume ? `${resume.bpm} BPM` : '')),
  resume ? dessinBoucle(resume) : h('span', { class: 'ch-dessin ch-rien' }, 'Vide')));
  boite.append(
    h('h2', { id }, titre),
    h('p', {}, mot),
    ...rangs.map((r) => h('section', { class: 'en-song', 'aria-label': `SONG ${r.rang + 1}` },
      h('h3', {}, h('span', { class: 'pl-num' }, `SONG ${r.rang + 1}`), h('b', { class: r.nom ? null : 'en-rien' }, r.nom || 'Vide')),
      r.illisible ? h('p', {}, 'Ce qu’il y a dedans est illisible.') : h('ul', {}, ...r.boucles.map(tuile(r))))),
    h('div', { class: 'en-bas' },
      h('button', { type: 'button', class: 'btn en-neuve', onclick: prendre({ neuve: true }) }, 'Nouvelle chanson'),
      h('span', {}, 'Gardée sur le Mac, à mettre ensuite dans une SONG.'),
      h('button', { type: 'button', class: 'btn en-non', autofocus: true, onclick: prendre(null) }, 'Annuler')));
  dans.append(boite);
  const { promise, resolve } = Promise.withResolvers();
  boite.addEventListener('close', () => { resolve(choix); boite.remove(); }, { once: true });
  boite.showModal();
  return promise;
}
