// SPDX-License-Identifier: GPL-3.0-only
// Ce que dessine la popup « Chanson » : les cartes des boucles et la bande de l'ordre.
// Rien n'est lu ni écrit ici : morceaux.js donne l'état et reçoit les gestes.
import { h } from './jeu-commun.js';
import { court } from './bulle.js';

export const LETTRES = ['A', 'B', 'C', 'D'];
const PAS_PAR_MESURE = 16;
const BANDE = 24;                                     // hauteur d'une piste dans le dessin
const SEUIL = 6;                                      // px avant qu'un appui devienne un glissement
const NS = 'http://www.w3.org/2000/svg';

const enMesures = (n) => (n === 1 ? '1 mesure' : `${n} mesures`);
// « 1 tour » seul ne dit pas sa longueur : `tours` est celle de la boucle (resumer), inconnue si elle est vide.
export const dureeDite = (mesures, tours) => (mesures ? `joue ${enMesures(mesures)}` : tours ? `joue 1 tour (${enMesures(tours)})` : 'joue 1 tour');
export const minutes = (secondes) => {
  const s = Math.round(secondes);
  return s < 60 ? `${s} s` : `${Math.floor(s / 60)} min ${String(s % 60).padStart(2, '0')}`;
};

/* ---------------------------------------------------------------- le dessin d'une boucle */

const trait = (x, y, w, hauteur, piste, classe) => {
  const r = document.createElementNS(NS, 'rect');
  r.setAttribute('x', x);
  r.setAttribute('y', y);
  r.setAttribute('width', w);
  r.setAttribute('height', hauteur);
  if (piste) r.style.fill = `var(--t${piste})`;
  if (classe) r.setAttribute('class', classe);
  return r;
};

// Quatre bandes : les notes à leur hauteur, la batterie en colonnes. Une piste plus courte se répète, comme à l'oreille.
export function dessinBoucle(resume) {
  const longueurs = resume.pistes.map((p) => p.longueur || PAS_PAR_MESURE);
  const total = Math.max(PAS_PAR_MESURE, ...longueurs);
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', `0 0 ${total} ${4 * BANDE}`);
  svg.setAttribute('preserveAspectRatio', 'none');
  svg.setAttribute('class', 'ch-dessin');
  svg.setAttribute('aria-hidden', 'true');
  for (let x = 4; x < total; x += 4) svg.append(trait(x, 0, 0.08, 4 * BANDE, null, x % PAS_PAR_MESURE ? 'ch-temps' : 'ch-mesure'));
  resume.pistes.forEach((p, t) => {
    const g = document.createElementNS(NS, 'g');
    if (p.muet) g.setAttribute('class', 'ch-muet');
    const haut = t * BANDE;
    if (t) g.append(trait(0, haut, total, 0.4, null, 'ch-sep'));
    const long = longueurs[t];
    const notes = t < 3 ? p.pas.slice(0, long).flatMap((x) => x?.notes ?? []) : [];
    const bas = Math.min(...notes);
    const sommet = Math.max(...notes);
    const etendue = Math.max(11, sommet - bas);
    const centre = (bas + sommet) / 2;
    const hauteurNote = Math.max(3, (BANDE - 4) / (etendue + 1));
    let avant = [];                                     // les notes du pas d'avant, qu'une liaison allonge
    for (let i = 0; i < total; i++) {
      const pas = p.pas[i % long];
      if (t === 3) {
        if (pas?.length) {
          const haute = (BANDE - 4) * Math.min(1, 0.3 + 0.23 * pas.length);
          g.append(trait(i + 0.15, haut + BANDE - 2 - haute, 0.7, haute, t + 1));
        }
        continue;
      }
      if (!pas) { avant = []; continue; }
      if (pas.liaison && avant.length) {
        for (const r of avant) r.setAttribute('width', Number(r.getAttribute('width')) + 1);
        if (!pas.notes.length) continue;
      }
      const ici = [];
      for (const n of pas.notes) {
        const y = haut + 2 + (BANDE - 4 - hauteurNote) * (0.5 - (n - centre) / etendue);
        const liee = pas.liaison && avant.find((r) => Number(r.dataset.note) === n);
        if (liee) { ici.push(liee); continue; }
        const r = trait(i + 0.08, y, 0.84, hauteurNote, t + 1);
        r.dataset.note = n;
        g.append(r);
        ici.push(r);
      }
      if (ici.length) avant = ici;
    }
    svg.append(g);
  });
  return svg;
}

export function carte({ titre, lettre, resume, sons, marque, gestes }) {
  return h('li', { class: `ch-carte${lettre ? '' : ' ch-ta'}${resume ? '' : ' ch-vide'}`, 'data-lettre': lettre },
    h('header', {}, lettre ? h('h4', {}, 'Boucle ', h('b', { class: 'ch-lettre' }, lettre)) : h('h4', {}, titre),
      marque ? h('span', { class: 'ch-mienne' }, marque) : resume && h('span', { class: 'ch-bpm' }, `${resume.bpm} BPM`)),
    resume ? dessinBoucle(resume) : h('p', { class: 'ch-dessin ch-rien' }, 'Vide'),
    h('ul', { class: 'ch-sons' }, ...(resume ? sons : ['', '', '', '']).map((nom, t) => h('li', { class: resume?.pistes[t].muet ? 'ch-muet' : null, style: nom ? `--c: var(--t${t + 1})` : null }, nom ? h('i', {}) : null, nom ? `${nom}${resume.pistes[t].muet ? ' (coupée)' : ''}` : ''))),
    h('div', { class: 'ch-gestes' }, ...gestes));
}

/* ---------------------------------------------------------------- la bande de l'ordre */

// `actions` : deplacer(de, vers), regler(i, mesures), retirer(i). `vus` : les résumés des boucles A à D.
export function creerBande(actions) {
  const ol = h('ol', { class: 'ch-bande', 'aria-label': 'L’ordre de la chanson, de gauche à droite' });
  let ordre = null;
  let vus = [];
  let figee = false;

  const corpsDe = (i) => ol.children[i]?.querySelector('.ch-corps');
  const mettreAuPoint = (i, quoi = '.ch-corps') => (ol.children[i]?.querySelector(quoi) ?? corpsDe(i))?.focus();
  const deplacer = (de, vers, quoi) => {
    if (figee || vers < 0 || vers >= ordre.blocs.length || vers === de) return;
    actions.deplacer(de, vers);
    mettreAuPoint(vers, quoi);
  };
  const pas = (i, sens, quoi) => {
    const m = Math.max(0, Math.min(64, ordre.blocs[i].mesures + sens));
    if (figee || m === ordre.blocs[i].mesures) return;
    actions.regler(i, m);
    mettreAuPoint(i, quoi);
  };
  const retirer = (i) => {
    if (figee || ordre.blocs.length < 2) return;
    actions.retirer(i);
    mettreAuPoint(Math.min(i, ordre.blocs.length - 1));
  };

  function bloc({ partie, mesures }, i) {
    const lettre = LETTRES[partie - 1];
    const vide = !vus[partie - 1];
    const tours = vus[partie - 1]?.tours;
    const poids = mesures || tours || 1;
    const dite = dureeDite(mesures, tours);
    const bouton = (classe, texte, nom, faire, raison, bulle) => {
      const b = h('button', { type: 'button', class: `btn mini ${classe}`, 'aria-label': nom, 'aria-disabled': figee || raison ? 'true' : null, onclick: faire }, texte);
      if (raison || bulle) court(b, raison || bulle);
      return b;
    };
    return h('li', { class: `ch-bloc${vide ? ' ch-bloc-vide' : ''}`, 'data-i': i, 'data-lettre': lettre, style: `flex-grow: ${poids}` },
      h('div', { class: 'ch-corps', tabindex: '0', role: 'group', 'aria-label': `Bloc ${i + 1} : boucle ${lettre}${vide ? ', vide' : ''}, ${dite}. Option et flèches pour le déplacer.` },
        h('span', { class: 'ch-rang', 'aria-hidden': 'true' }, String(i + 1)), h('b', { class: 'ch-lettre' }, lettre), h('span', { class: 'ch-duree' }, dite),
        bouton('ch-moins', '−', `Moins long : bloc ${i + 1}`, () => pas(i, -1, '.ch-moins'), mesures === 0 ? '1 tour est le plus court.' : '', mesures === 1 ? 'Un tour de la boucle, en entier' : 'Une mesure de moins'),
        bouton('ch-plus', '+', `Plus long : bloc ${i + 1}`, () => pas(i, 1, '.ch-plus'), mesures === 64 ? '64 mesures au plus.' : '', mesures ? 'Une mesure de plus' : 'Une mesure'),
        bouton('ch-retirer', '×', `Enlever le bloc ${i + 1}`, () => retirer(i), ordre.blocs.length < 2 ? 'La chanson garde au moins un bloc.' : '')));
  }

  ol.addEventListener('keydown', (e) => {
    const li = e.target.closest?.('.ch-bloc');
    if (!li || !e.altKey || !['ArrowLeft', 'ArrowRight'].includes(e.key)) return;
    e.preventDefault();
    e.stopPropagation();
    const i = Number(li.dataset.i);
    deplacer(i, i + (e.key === 'ArrowLeft' ? -1 : 1), e.target.matches('button') ? `.${e.target.classList[e.target.classList.length - 1]}` : '.ch-corps');
  });

  /* Glisser un bloc : il suit la souris, un trait montre où il tombera, Échap annule. */
  ol.addEventListener('pointerdown', (e) => {
    const li = e.target.closest?.('.ch-bloc');
    if (e.button !== 0 || !li || figee || e.target.closest('button')) return;
    const de = Number(li.dataset.i);
    const depart = { x: e.clientX, y: e.clientY };
    let vers = null;
    let bouge = false;
    const marquer = () => {
      for (const x of ol.children) delete x.dataset.ici;
      if (vers === null || vers === de) return;
      ol.children[vers].dataset.ici = vers < de ? 'avant' : 'apres';
    };
    const aller = (x) => {
      if (x.pointerId !== e.pointerId) return;
      const dx = x.clientX - depart.x;
      const dy = x.clientY - depart.y;
      if (!bouge && Math.hypot(dx, dy) < SEUIL) return;
      bouge = true;
      li.classList.add('ch-pris');
      li.style.translate = `${dx}px ${dy}px`;
      // la place d'après les autres blocs, comptée dans le sens de la lecture (la bande peut passer à la ligne)
      let avant = 0;
      for (const autre of ol.children) {
        if (autre === li) continue;
        const r = autre.getBoundingClientRect();
        if (x.clientY > r.bottom || (x.clientY >= r.top && x.clientX > r.left + r.width / 2)) avant++;
      }
      vers = avant;
      marquer();
    };
    const finir = (poser) => {
      removeEventListener('pointermove', aller);
      removeEventListener('pointerup', lacher);
      removeEventListener('pointercancel', annuler);
      removeEventListener('keydown', echap, true);
      li.classList.remove('ch-pris');
      li.style.translate = '';
      const ou = vers;
      vers = null;
      marquer();
      if (poser && bouge && ou !== null) deplacer(de, ou);
    };
    const lacher = (x) => { if (x.pointerId === e.pointerId) finir(true); };
    const annuler = (x) => { if (x.pointerId === e.pointerId) finir(false); };
    const echap = (k) => {
      if (k.key !== 'Escape') return;
      k.preventDefault();                               // Échap annule le geste, la popup reste
      k.stopPropagation();
      finir(false);
    };
    addEventListener('pointermove', aller);
    addEventListener('pointerup', lacher);
    addEventListener('pointercancel', annuler);
    addEventListener('keydown', echap, true);
    e.preventDefault();
    li.querySelector('.ch-corps').focus();
  });

  return {
    element: ol,
    // le bloc qui joue ; null : aucun
    allumer(rang) { for (const [i, li] of [...ol.children].entries()) li.toggleAttribute('data-joue', i === rang); },
    dessiner(nouvelOrdre, resumes, grisee) {
      const actif = ol.contains(document.activeElement) ? [Number(document.activeElement.closest('.ch-bloc')?.dataset.i), document.activeElement.classList[document.activeElement.classList.length - 1]] : null;
      ordre = nouvelOrdre;
      vus = resumes;
      figee = grisee;
      ol.classList.toggle('ch-figee', figee);
      ol.replaceChildren(...(ordre?.blocs ?? []).map(bloc));
      if (actif) mettreAuPoint(Math.min(actif[0], ol.children.length - 1), `.${actif[1]}`);
    },
  };
}
