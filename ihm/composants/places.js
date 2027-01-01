// SPDX-License-Identifier: GPL-3.0-only
// Ce que dessinent les trois places SONG dans la fenêtre « Chanson », et le menu « … » de ce qui sert rarement.
// Rien n'est lu ni écrit ici : morceaux.js donne l'état et reçoit les gestes.
import { h } from './jeu-commun.js';
import { LETTRES } from './chanson.js';
import { court } from './bulle.js';

let numero = 0;
// Le bouton « … » et son menu. actions : [{texte, classe, faire, nom, attributs}] ; `nom` : ce que lit VoiceOver.
export function points(nom, actions) {
  const id = `pt-${++numero}`;
  const bouton = h('button', { type: 'button', class: 'btn mini pt-bouton', popovertarget: id, 'aria-label': nom }, '…');
  court(bouton, 'Autres actions');
  const menu = h('div', { id, class: 'pt-menu', popover: 'auto' }, ...actions.filter(Boolean).map((a) => h('button', {
    type: 'button', class: `btn ${a.classe}`, 'aria-label': a.nom, ...a.attributs,
    onclick: () => { menu.hidePopover(); a.faire(); },
  }, a.texte)));
  menu.addEventListener('toggle', (e) => {
    if (e.newState !== 'open') return;
    const b = bouton.getBoundingClientRect();
    const dessous = b.bottom + menu.offsetHeight + 8 < innerHeight;
    menu.style.insetBlockStart = `${dessous ? b.bottom + 4 : b.top - menu.offsetHeight - 4}px`;
    menu.style.insetInlineStart = `${Math.max(8, Math.min(b.right - menu.offsetWidth, innerWidth - menu.offsetWidth - 8))}px`;
    menu.querySelector('button')?.focus();
  });
  return h('span', { class: 'pt' }, bouton, menu);
}

// Une place. Le nom de celle qui est ouverte se change d'un clic (`renommer`) ; `champ` : sa saisie en cours. `quoi` : 'ouverte', 'ouvrir', 'commencer' (vide) 'mettre' (la chanson en cours cherche sa place) ou 'inconnue' (pas encore lue).
export function cartePlace({ rang, quoi, nom, detail, parties, actions, choisir, champ, renommer, deplacer }) {
  const geste = { ouverte: 'Ouverte', ouvrir: 'Ouvrir', commencer: 'Commencer ici', mettre: 'Mettre ici', inconnue: '' }[quoi];
  const corps = [
    h('span', { class: 'pl-tete' }, h('span', { class: 'pl-num' }, `SONG ${rang + 1}`), h('span', { class: 'pl-geste' }, geste)),
    champ ?? (quoi === 'ouverte' ? h('button', { type: 'button', class: 'pl-nommer', 'aria-label': `Renommer « ${nom} »`, onclick: renommer }, h('b', { class: 'pl-nom' }, nom), h('span', { 'aria-hidden': 'true' }, '✎')) : h('b', { class: 'pl-nom' }, nom)),
    h('span', { class: 'pl-detail' }, ...parties.map((oui, k) => (oui ? h('span', { class: 'ch-lettre', 'data-lettre': LETTRES[k] }, LETTRES[k]) : null)), h('span', {}, detail)),
  ];
  const attributs = { class: 'pl-corps', 'data-place': rang + 1 };
  return h('li', { class: `pl-place pl-${quoi}${deplacer ? ' pl-occupee' : ''}`, 'data-place': rang + 1, 'aria-current': quoi === 'ouverte' ? 'true' : null },
    quoi === 'ouverte' || quoi === 'inconnue' ? h('div', attributs, ...corps) : h('button', { type: 'button', ...attributs, onclick: choisir }, ...corps),
    // à côté de la carte, jamais dedans : il ne l'ouvre pas
    deplacer ? h('button', { type: 'button', class: 'btn mini pl-vider', 'aria-label': `Déplacer sur le Mac la chanson de SONG ${rang + 1}`, onclick: deplacer }, 'Déplacer sur le Mac') : null,
    actions?.some(Boolean) ? points(`Autres actions pour SONG ${rang + 1}`, actions) : null);
}
