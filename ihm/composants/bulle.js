// SPDX-License-Identifier: GPL-3.0-only
// L'infobulle unique de l'écran : module, réglage ou texte court.
// Tout passe par des attributs, écoutés une fois sur le document :
//   data-module="slicer"   texte de MODULES (catalogue) ; data-info : l'état du moment, dit en tête
//   data-bulle="…"         un texte court (ce que disait un `title`)
//   .r                     un réglage (el.widget.infos()), à la souris ou atteint par Tab
//   data-geste             un bouton, un potard, un motif : même bulle qu'un réglage (commande())
// `popover="manual"` et une place calculée ici : ni popover="hint" ni interestfor (absents de WebKit).
import * as C from '../catalogue.js';

const MODULES = C.MODULES ?? {};
const DELAI = { i: 80, titre: 300, reglage: 600 };
const GRACE = 120;          // départ de la souris : le temps d'entrer dans la bulle
const RECENT = 400;         // une bulle de module vient de se fermer : la suivante vient vite
const MARGE = 6;            // bord de la fenêtre et écart avec l'élément
const CIBLES = '[data-module], [data-bulle], [data-geste], .r';
const COMME_UN_REGLAGE = '.r, [data-geste]';

const creer = (nom, classe, texte) => {
  const e = document.createElement(nom);
  if (classe) e.className = classe;
  if (texte !== undefined) e.textContent = texte;
  return e;
};

/* ---------------------------------------------------------------- ce que les composants appellent */

// Les textes des modules sont aussi la description accessible des éléments qui les portent.
let descriptions = null;
// aria-describedby l'emporte sur aria-description : avec un état du moment, les deux textes vont dans la seconde.
function accessible(el) {
  const id = el.dataset.module;
  const d = id ? decrit(id) : '';
  if (el.dataset.info) {
    el.removeAttribute('aria-describedby');
    el.setAttribute('aria-description', [el.dataset.info, d && document.getElementById(d)?.textContent].filter(Boolean).join(' '));
  } else {
    el.removeAttribute('aria-description');
    if (d) el.setAttribute('aria-describedby', d); else el.removeAttribute('aria-describedby');
  }
}

function decrit(id) {
  descriptions ??= (() => {
    const d = creer('div', 'sr');
    for (const [k, m] of Object.entries(MODULES)) {
      const s = creer('span', '', [m.quoi, m.touches, m.essayer && `Pour essayer : ${m.essayer}`, m.attention && `Attention : ${m.attention}`, surLaMachine(m.machine)].filter(Boolean).join(' '));
      s.id = `mod-${k}`;
      d.append(s);
    }
    document.body.append(d);
    return d;
  })();
  return MODULES[id] ? `mod-${id}` : '';
}

const surLaMachine = (t) => (!t ? '' : /^sur la machine/i.test(t) ? t : `Sur la machine : ${t}`);

// Attache le texte du module `id` à `el` ; rend le bouton « i » à poser à côté s'il en faut un, sinon null.
export function lier(el, id, { bouton = true } = {}) {
  if (el.dataset.module === id) return null;
  el.dataset.module = id;
  accessible(el);
  return bouton && MODULES[id]?.i ? repere(id) : null;
}

export function repere(id) {
  const b = creer('button', 'bulle-i', 'i');
  b.type = 'button';
  b.dataset.module = id;
  b.dataset.repere = '';
  b.setAttribute('aria-label', `À propos : ${MODULES[id]?.titre ?? id}`);
  b.setAttribute('aria-expanded', 'false');
  b.setAttribute('aria-controls', 'bulle');
  const d = decrit(id);
  if (d) b.setAttribute('aria-describedby', d);
  return b;
}

// L'état du moment d'un élément à module (message du relais, ce qu'annuler remettra…).
export function info(el, texte) {
  if ((el.dataset.info ?? '') === (texte ?? '')) return;
  if (texte) el.dataset.info = texte; else delete el.dataset.info;
  accessible(el);
}

// Un texte court, sans module : ce que disait un `title`.
export function court(el, texte) {
  el.dataset.bulle = texte;
  if (!el.getAttribute('aria-label')?.startsWith(texte)) el.setAttribute('aria-description', texte);
}

// Un `title` qui redirait le texte de l'élément : posé au survol, seulement si ce texte est coupé à l'écran.
export function siCoupe(el) {
  el.dataset.siCoupe = '';
  const dire = () => {
    if (el.scrollWidth <= el.clientWidth) el.removeAttribute('title');
    else if (el.title !== el.textContent) el.title = el.textContent;
  };
  el.addEventListener('pointerenter', dire);
  el.addEventListener('pointermove', dire);          // le texte peut changer sous la souris
  el.addEventListener('pointerleave', () => el.removeAttribute('title'));
}

// Ce qui n'est pas un réglage mais s'explique comme lui : `infos` = {nom, texte, machine}, ou une fonction qui le rend.
export function commande(el, infos) {
  el.dataset.geste = '';
  el.infosBulle = typeof infos === 'function' ? infos : () => infos;
  if (typeof infos !== 'function') el.setAttribute('aria-description', infos.texte);
}

/* ---------------------------------------------------------------- la bulle */

export function installer(ctx) {
  const bulle = creer('div', 'bulle');
  bulle.id = 'bulle';
  bulle.popover = 'manual';
  bulle.setAttribute('role', 'tooltip');
  document.body.append(bulle);

  let ouverte = null;         // {el, sorte, epinglee}
  let attente = null;         // {el, x, y, minuterie}
  let fermeture = 0;          // minuterie de la grâce
  let fermeeA = -1e9;         // dernière fermeture d'une bulle de module
  let ecartee = null;         // élément sur lequel on a appuyé : pas de bulle avant d'en être sorti
  let presse = false;
  let reglagesActifs = true;
  let auTab = false;          // la dernière touche frappée est Tab : le focus vient du clavier
  let retenu = null;          // élément dont le `title` est mis de côté pendant le survol

  const sorteDe = (el) => (el.matches('[data-repere]') ? 'i' : el.matches(COMME_UN_REGLAGE) ? 'reglage' : 'titre');
  const visible = (el) => el.isConnected && el.getClientRects().length > 0;
  // Rien pendant une saisie, une liste, une fenêtre : ce qui est ouvert passe avant.
  // Une fenêtre ou un menu ouvert n'empêche que les bulles de ce qui est dessous.
  const libre = (el) => !presse
    && ![...document.querySelectorAll('dialog[open], :popover-open')].some((p) => p !== bulle && !p.matches('#messages, .sv-bulle') && !p.contains(el))
    && !document.activeElement?.matches?.('input.saisie, input[type="text"], input[type="number"], textarea');

  const cibleDe = (t) => {
    const el = t?.closest?.(CIBLES);
    return !el || (el.matches('.r') && !el.widget) ? null : el;
  };

  /* ---- contenu ---- */
  // « FM-1 » ne se coupe jamais à son trait d'union.
  const ecrire = (e, texte) => texte.split('FM-1').forEach((bout, k) => { if (k) e.append(creer('span', 'nb', 'FM-1')); e.append(bout); });

  function remplir(el) {
    const p = (classe, texte, tete) => {
      if (!texte) return;
      const e = creer('p', classe);
      if (tete) e.append(creer('b', '', `${tete} `));
      ecrire(e, texte);
      bulle.append(e);
    };
    bulle.replaceChildren();
    if (el.matches('[data-geste], .r:not([data-module])')) {
      const r = el.widget?.infos() ?? el.infosBulle?.();
      if (!r) return false;
      p('bulle-titre', r.nom);
      p('bulle-attention', r.sansEffet);
      p('bulle-etat', r.valeur);
      p('bulle-quoi', r.texte);
      p('bulle-machine', r.machine);
      return true;
    }
    if (el.dataset.module) {
      const m = MODULES[el.dataset.module];
      if (!m) return false;                       // texte absent : pas de bulle (l'essai le signale)
      p('bulle-titre', m.titre);
      p('bulle-etat', el.dataset.info);
      p('bulle-quoi', m.quoi);
      p('bulle-quoi', m.touches);
      p('bulle-essai', m.essayer, 'Pour essayer :');
      p('bulle-attention', m.attention, 'Attention :');
      p('bulle-machine', surLaMachine(m.machine));
      return true;
    }
    p('bulle-quoi', el.dataset.bulle);
    return Boolean(el.dataset.bulle);
  }

  /* ---- place : à côté de l'élément, entière dans la fenêtre, jamais dessus ---- */
  function placer(el) {
    bulle.style.maxBlockSize = '';
    bulle.style.left = '0px';
    bulle.style.top = '0px';
    const a = el.getBoundingClientRect();
    const W = document.documentElement.clientWidth;
    const H = innerHeight;
    const l = bulle.offsetWidth;
    const h = bulle.offsetHeight;
    const serre = (v, max) => Math.max(MARGE, Math.min(v, max));
    // sous un titre de module, ce sont ses réglages : à côté du module d'abord
    const module = el.matches('[data-module]:not([data-repere])') ? el.closest('.mod') : null;
    const b = (module ?? el).getBoundingClientRect();
    const dessus = [serre(a.left, W - l - MARGE), a.top - MARGE - h];
    const dessous = [serre(a.left, W - l - MARGE), a.bottom + MARGE];
    const droite = [b.right + MARGE, serre(a.top, H - h - MARGE)];
    const gauche = [b.left - MARGE - l, serre(a.top, H - h - MARGE)];
    const ordre = el.matches(COMME_UN_REGLAGE) ? [dessus, dessous, droite, gauche]
      : module ? [dessus, droite, gauche, dessous]
        : [dessous, dessus, droite, gauche];
    const tient = ([x, y]) => x >= MARGE - 0.5 && y >= MARGE - 0.5 && x + l <= W - MARGE + 0.5 && y + h <= H - MARGE + 0.5;
    let choix = ordre.find(tient);
    if (!choix) {                                  // trop haute pour les deux côtés : le plus grand, avec défilement
      const haut = a.top - 2 * MARGE;
      const bas = H - a.bottom - 2 * MARGE;
      const place = Math.max(haut, bas);
      bulle.style.maxBlockSize = `${place}px`;
      choix = [dessous[0], bas >= haut ? a.bottom + MARGE : a.top - MARGE - Math.min(h, place)];
    }
    bulle.style.left = `${Math.round(choix[0])}px`;
    bulle.style.top = `${Math.round(choix[1])}px`;
  }

  /* ---- ouvrir, fermer ---- */
  const annuler = () => { clearTimeout(attente?.minuterie); attente = null; };
  const garder = () => { clearTimeout(fermeture); fermeture = 0; };

  function fermer() {
    garder();
    if (!ouverte) return;
    if (ouverte.sorte !== 'reglage') fermeeA = performance.now();
    if (ouverte.sorte === 'i') ouverte.el.setAttribute('aria-expanded', 'false');
    ouverte = null;
    if (bulle.matches(':popover-open')) bulle.hidePopover();
  }
  const fermerBientot = () => { if (!fermeture) fermeture = setTimeout(() => { fermeture = 0; fermer(); }, GRACE); };

  function ouvrir(el, { epinglee = false, clavier = false } = {}) {
    annuler();
    fermer();
    if (!visible(el) || !libre(el) || !remplir(el)) return false;
    // Dans une fenêtre ou un menu, la bulle y entre : sinon elle serait sous la fenêtre, et sourde.
    const hote = el.closest('dialog[open], [popover]:popover-open') ?? document.body;
    if (bulle.parentElement !== hote) hote.append(bulle);
    const sorte = sorteDe(el);
    bulle.classList.toggle('reglage', sorte === 'reglage');
    bulle.showPopover();
    placer(el);
    ouverte = { el, sorte, epinglee, clavier };
    if (sorte === 'i') el.setAttribute('aria-expanded', 'true');
    return true;
  }

  // Entre l'élément et sa bulle : la souris qui traverse ne la ferme pas.
  function dansLeCouloir(x, y) {
    if (!ouverte || ouverte.sorte === 'reglage') return false;
    const a = ouverte.el.getBoundingClientRect();
    const b = bulle.getBoundingClientRect();
    const entre = (v, p, q) => v >= Math.min(p, q) && v <= Math.max(p, q);
    if (b.bottom <= a.top) return entre(x, a.left, a.right) && entre(y, b.bottom, a.top);
    if (b.top >= a.bottom) return entre(x, a.left, a.right) && entre(y, a.bottom, b.top);
    return entre(y, a.top, a.bottom) && (b.left >= a.right ? entre(x, a.right, b.left) : entre(x, b.right, a.left));
  }

  // Le `title` d'un réglage (valeur tronquée) ferait une seconde bulle : mis de côté tant que la nôtre sert.
  function mettreDeCote(el) {
    if (el === retenu) return;
    if (retenu?.dataset.titre && !retenu.title) retenu.title = retenu.dataset.titre;
    if (retenu) delete retenu.dataset.titre;
    retenu = null;
    if (el?.matches('.r') && el.title && reglagesActifs) { el.dataset.titre = el.title; el.removeAttribute('title'); retenu = el; }
  }

  const sur = (type, f, options) => document.addEventListener(type, f, { capture: true, ...options });

  sur('pointermove', (e) => {
    if (e.pointerType === 'touch') return;
    if (e.buttons) { annuler(); return; }
    presse = false;
    const cible = cibleDe(e.target);
    mettreDeCote(cible);
    if (ecartee && cible !== ecartee) ecartee = null;
    if (ouverte && (bulle.contains(e.target) || cible === ouverte.el || dansLeCouloir(e.clientX, e.clientY))) { garder(); annuler(); return; }
    if (ouverte?.epinglee) return;
    if (ouverte) fermerBientot();
    if (!cible || cible === ecartee) { annuler(); return; }
    const sorte = sorteDe(cible);
    if (sorte === 'reglage' && !reglagesActifs) { annuler(); return; }
    if (attente?.el === cible) {
      if (sorte !== 'reglage' || Math.hypot(e.clientX - attente.x, e.clientY - attente.y) < 1.5) return;      // « sans bouger »
    }
    annuler();
    const delai = sorte === 'titre' && (ouverte && ouverte.sorte !== 'reglage' || performance.now() - fermeeA < RECENT) ? DELAI.i : DELAI[sorte];
    attente = { el: cible, x: e.clientX, y: e.clientY, minuterie: setTimeout(() => ouvrir(cible), delai) };
  });

  sur('pointerout', (e) => {                       // sortie de la fenêtre
    if (e.relatedTarget) return;
    annuler();
    mettreDeCote(null);
    ecartee = null;
    if (ouverte && !ouverte.epinglee) fermerBientot();
  });

  sur('pointerdown', (e) => {
    presse = true;
    auTab = false;
    annuler();
    const cible = cibleDe(e.target);
    ecartee = cible;
    mettreDeCote(null);
    if (bulle.contains(e.target) || cible?.matches('[data-repere]')) return;
    fermer();
  });
  const relacher = () => { presse = false; };
  sur('pointerup', relacher);
  sur('pointercancel', relacher);

  sur('click', (e) => {
    const b = e.target.closest?.('[data-repere]');
    if (!b) return;
    e.preventDefault();                            // dans un <label>, le clic irait au champ
    if (ouverte?.el === b && ouverte.epinglee) fermer();
    else ouvrir(b, { epinglee: true });
  });

  sur('wheel', () => { annuler(); fermer(); }, { passive: true });

  sur('keydown', (e) => {
    auTab = e.key === 'Tab';
    annuler();
    if (e.key === 'Escape') {
      if (!ouverte) return;
      e.preventDefault();
      e.stopPropagation();
      fermer();
      return;
    }
    if (ouverte?.epinglee || ['Shift', 'Meta', 'Control', 'Alt'].includes(e.key)) return;
    if ((e.key === 'Enter' || e.key === ' ') && e.target.matches?.('[data-repere]')) return;      // le clic suit
    fermer();
  });

  sur('focusin', (e) => {
    if (ouverte?.epinglee && e.target !== ouverte.el && !bulle.contains(e.target)) fermer();
    const el = cibleDe(e.target);
    if (!auTab || !el || sorteDe(el) !== 'reglage' || !reglagesActifs || !e.target.matches(':focus-visible')) return;
    annuler();
    attente = { el, clavier: true, minuterie: setTimeout(() => ouvrir(el, { clavier: true }), DELAI.reglage) };
  });
  sur('focusout', () => { if (attente?.clavier) annuler(); if (ouverte?.clavier) fermer(); });
  addEventListener('blur', () => { annuler(); fermer(); presse = false; });
  addEventListener('resize', () => { annuler(); fermer(); });
  // Tab fait défiler jusqu'au réglage : la bulle qu'il attend n'en est pas annulée.
  sur('scroll', (e) => { if (e.target !== bulle && !attente?.clavier) { annuler(); fermer(); } }, { passive: true });
  ctx.choix.addEventListener('change', () => { if (ouverte && !visible(ouverte.el)) fermer(); });

  /* ---- l'interrupteur de la bande du bas, retenu par l'appli ---- */
  const inter = document.getElementById('bulles-reglages');
  inter?.addEventListener('change', () => {
    reglagesActifs = inter.checked;
    if (!reglagesActifs && ouverte?.sorte === 'reglage') fermer();
    ctx.pont.appeler('infobulles.reglages', { oui: inter.checked }).catch((e) => ctx.dire(e.message, 'erreur'));
  });
  ctx.pont.sur('etat', (e) => {
    reglagesActifs = e.infobulles !== false;
    if (inter) inter.checked = reglagesActifs;
  });

  return {
    fermer,
    // Pour les essais et `--capture --bulle` : « slicer », ou « portee:id » d'un réglage.
    montrer(cle) {
      const [portee, id] = cle.split(':');
      const tous = [...document.querySelectorAll(id === undefined ? `[data-module="${CSS.escape(cle)}"]` : `.r[data-portee="${CSS.escape(portee)}"][data-id="${CSS.escape(id)}"]`)];
      const el = tous.find((x) => visible(x) && !x.matches('[data-repere]')) ?? tous.find(visible);
      return el ? ouvrir(el) : false;
    },
    manquants: () => [...new Set([...document.querySelectorAll('[data-module]')].map((e) => e.dataset.module))].filter((id) => !MODULES[id]),
  };
}
