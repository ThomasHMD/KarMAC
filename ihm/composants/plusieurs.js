// SPDX-License-Identifier: GPL-3.0-only
// Plusieurs notes à la fois : ce que partagent la séquence d'une piste et la batterie. Un lot = les notes choisies d'UNE
// grille. ⌘ en glissant, ou le bouton « Sélectionner » (choix.plusieurs), les choisit ; chaque grille sait les déplacer.
import { borne, h } from './jeu-commun.js';
import { lier } from './bulle.js';

export const AUTRE_CHOSE = 'dialog[open], :popover-open:not(#messages):not(.bulle)';
const SAISIE = 'input:not([type="checkbox"], [type="range"]), textarea, select, [contenteditable], dialog, [popover]:not(#messages)';

// Le bouton, à l'identique dans chaque vue. -> l'élément
export function boutonPlusieurs(ctx, m, classe = 'btn mini') {
  const { choix } = ctx;
  const b = h('button', { type: 'button', class: `${classe} choix-plusieurs`, onclick: () => choix.choisirPlusieurs(!choix.plusieurs) }, 'Sélectionner');
  const dire = () => b.setAttribute('aria-pressed', String(choix.plusieurs));
  lier(b, 'plusieurs', { bouton: false });
  m.ecouter(choix, 'change', dire);
  dire();
  return b;
}

// Ce que l'écran en dit, en phrases, ou null.
export function consigne({ choix }) {
  if (choix.lot) return choix.lot.n > 1 ? [`${choix.lot.mots} : glisse-les.`, 'Option les copie.', 'Suppr les efface.'] : [`${choix.lot.mots} : glisse-la.`, 'Option la copie.', 'Suppr l’efface.'];
  return choix.plusieurs ? ['Glisse sur les notes à sélectionner.'] : null;
}
// Dans un en-tête : une seule ligne, une phrase qui n'y tient pas disparaît entière (.sq-info).
export function direEnPhrases(el, phrases) {
  if (el.textContent !== phrases.join(' ')) el.replaceChildren(...phrases.flatMap((p, k) => [k ? ' ' : '', h('span', {}, p)]));
}

// La copie d'un lot tombe un temps, une mesure… plus loin : la première puissance de deux qui le contient.
export const saut = (etendue) => 2 ** Math.ceil(Math.log2(etendue));

// La case sous la souris ; sortie de la grille, ou sur ce qui borde une rangée (les noms, la fin de la boucle) : la plus proche.
export function caseProche(grille, e) {
  const r = grille.getBoundingClientRect();
  const sous = document.elementFromPoint(borne(e.clientX, r.left + 1, r.right - 1), borne(e.clientY, r.top + 1, r.bottom - 1));
  if (!sous || !grille.contains(sous)) return null;
  const c = sous.closest('[data-i]');
  const cases = c ? [] : sous.closest('.sq-rangee, .bt-rangee')?.querySelectorAll('[data-i]') ?? [];
  if (!cases.length) return c;
  const [premiere, derniere] = [cases[0], cases[cases.length - 1]];
  return e.clientX < premiere.getBoundingClientRect().left ? premiere : e.clientX > derniere.getBoundingClientRect().right ? derniere : null;
}

const visible = (g) => Boolean(g?.isConnected) && !g.inert && g.checkVisibility();

// `piste()` : celle de la grille ; `mot` : ['note', 'notes'] ; `tout()` : les clés de toutes les notes ; `redessiner()` ;
// `donner()` : le clavier vient dans la grille.
export function creerLot(ctx, m, { grille, direct, piste, mot, tout, redessiner, donner }) {
  const { choix } = ctx;
  let cles = new Set();
  let etendu = null;                                   // les clés qu'un geste a prises d'un trait, et d'où il est parti
  let depart = null;
  grille.setAttribute('aria-multiselectable', 'true');
  const lot = {
    get n() { return cles.size; },
    get cles() { return cles; },
    get mots() { return `${cles.size} ${mot[cles.size > 1 ? 1 : 0]}`; },
    a: (cle) => cles.has(cle),
    poser(nouvelles) {
      const voulu = new Set(nouvelles);
      if (voulu.size === cles.size && [...voulu].every((c) => cles.has(c))) return;
      cles = voulu;
      grille.classList.toggle('des-elues', cles.size > 0);
      if (cles.size) choix.poserLot({ de: grille, n: cles.size, mots: lot.mots });
      else {
        grille.querySelectorAll('.elu').forEach((c) => c.classList.remove('elu'));      // débranché, rien ne se redessine
        if (choix.lot?.de === grille) choix.poserLot(null);
      }
      redessiner();
    },
    vider: () => lot.poser([]),
    basculer: (cle) => lot.poser(cles.has(cle) ? [...cles].filter((c) => c !== cle) : [...cles, cle]),
    // D'un trait, depuis `de` ; Maj et flèches continuent ensuite du même départ (`depuis`), sinon d'`ici`.
    etendre(de, nouvelles) { lot.poser(nouvelles); [etendu, depart] = [cles, de]; },
    depuis: (ici) => (cles.size && cles === etendu ? depart : ici),
    // Ce que la machine ou un autre geste a retiré entre-temps n'y est plus.
    garder(encore) { if (cles.size) lot.poser([...cles].filter(encore)); },
  };
  // Un seul lot à la fois : choisir ailleurs vide celui-ci ; dans la vue normale, changer de piste aussi.
  m.ecouter(choix, 'change', ({ detail: { quoi } }) => {
    if (quoi === 'piste') choix.grille = null;
    if ((quoi === 'lot' && choix.lot?.de !== grille) || (quoi === 'piste' && !direct)) lot.vider();
  });
  // La grille à qui parle le clavier quand il n'est dans aucune : la dernière touchée, sinon celle de la piste choisie.
  m.ecouter(grille, 'pointerdown', () => { choix.grille = grille; }, true);
  const mienne = () => {
    const la = document.activeElement?.closest('.sq-grille, .bt-grille');
    if (la) return la === grille;
    return visible(choix.grille) ? choix.grille === grille : piste() === choix.piste;
  };
  m.ecouter(window, 'keydown', (e) => {
    if (e.defaultPrevented || e.target.closest?.(SAISIE) || document.querySelector(AUTRE_CHOSE)) return;
    if (e.key === 'Escape') {
      if (lot.n) lot.vider();
      else if (choix.plusieurs && !choix.lot) choix.choisirPlusieurs(false);
      else return;
      e.preventDefault();
    } else if (e.metaKey && !e.altKey && !e.ctrlKey && !e.shiftKey && e.key.toLowerCase() === 'a' && visible(grille) && mienne()) {
      e.preventDefault();
      lot.poser(tout());
      if (lot.n) donner();
    }
  }, true);
  m.ajouter(ctx.karma.sur('change', ({ portee, valeur }) => { if (portee === 'tout' || (portee === 'connexion' && !valeur)) lot.vider(); }));
  m.ajouter(() => { if (choix.lot?.de === grille) choix.poserLot(null); });
  return lot;
}
