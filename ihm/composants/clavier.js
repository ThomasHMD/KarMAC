// SPDX-License-Identifier: GPL-3.0-only
// Le grand clavier : les notes jouées, une couleur par source, la vélocité, l'étendue du FM-1 ; on y joue aussi.
import { COULEURS, NOMS, NOMS_SOURCES, borne, feuille, h, menage, nomNote, notesDe, planifier, suivreJumeau } from './jeu-commun.js';
import { court, lier } from './bulle.js';
import { marquesGamme } from './tonalite.js';
import { poserTexte } from '../texte.js';
import { lireTouches } from './touches-jouees.js';

const NOIRES = new Set([1, 3, 6, 8, 10]);
const COURTS = { fm1: 'FM-1', clavier: 'clavier', ecran: 'écran' };     // la couleur dit déjà la source
const PLAGE_FM1 = [53, 79];                       // les 27 touches, F3 à G5 à l'octave d'origine
// Touches physiques (indépendant de l'AZERTY) : la disposition de l'émulateur de KARMA, 27 demi-tons depuis F.
const CODES = {
  KeyZ: 0, KeyS: 1, KeyX: 2, KeyD: 3, KeyC: 4, KeyF: 5, KeyV: 6, KeyB: 7, KeyH: 8, KeyN: 9, KeyJ: 10, KeyM: 11, Comma: 12,
  KeyL: 13, Period: 14, Semicolon: 15, Slash: 16, Quote: 17, KeyQ: 18, KeyW: 19, KeyE: 20, KeyR: 21, KeyT: 22, KeyY: 23,
  KeyU: 24, KeyI: 25, KeyO: 26,
};

export function monter(racine, ctx) {
  feuille(new URL('./clavier.css', import.meta.url));
  const m = menage();
  const notes = notesDe(ctx);
  let entier = false;
  let octave = 0;                                  // du clavier du Mac
  let decalageFm1 = 0;                             // octaves, déduites des notes que la machine envoie
  let bornes = [48, 84];
  let sequence = [[], [], []];
  const pointeurs = new Map();                     // pointerId -> {n, piste} de l'appui, ou null (entre deux touches)
  const codes = new Map();                         // code de touche -> {n, piste} de l'appui

  const joue = h('p', { class: 'cl-joue', 'aria-live': 'off' });
  const zoom = h('button', { type: 'button', class: 'btn mini', 'aria-pressed': 'false', onclick: () => { entier = !entier; zoom.setAttribute('aria-pressed', entier); forme = ''; bientot(); } }, 'Tout le clavier');
  const mac = h('input', { type: 'checkbox', checked: true });
  const octTexte = h('span', { class: 'cl-oct' });
  const octBouton = (d, t, nom) => h('button', { type: 'button', class: 'btn mini', 'aria-label': nom, onclick: () => { lacherCodes(); octave = borne(octave + d, -3, 3); direOctave(); } }, t);
  const direOctave = () => { octTexte.textContent = `Mac : ${nomNote(53 + 12 * octave)} à ${nomNote(79 + 12 * octave)}`; };
  direOctave();
  // Ce qui change les notes jouées sur la piste choisie se voit là où elles s'entendent, et se coupe d'ici en un geste.
  // Accords et calage ne valent que pour les touches du FM-1 (seq.c, kb_pitch) ; l'arpège pour tout ce qu'on joue.
  // Avec les accords, le calage ne change rien : il ne s'affiche qu'une fois les accords coupés.
  const [ARPEGE, SCL, CALAGE, ACCORD] = [17, 26, 27, 49];
  const libelle = (id, v) => ctx.cat.param('piste', id)?.valeurs.find((x) => x.v === v)?.libelle.toLowerCase();
  const ETATS = [
    { classe: 'cl-accord', id: ACCORD, couper: 'Couper les accords', valeur: (p) => p[ACCORD], dire: (v) => `FM-1 : ${libelle(ACCORD, v) ?? 'un accord'}` },
    { classe: 'cl-arp', id: ARPEGE, couper: 'Couper l’arpège', valeur: (p) => p[ARPEGE], dire: (v) => `Arpège : ${libelle(ARPEGE, v) ?? 'allumé'}` },
    { classe: 'cl-calage', id: CALAGE, couper: 'Couper le calage', valeur: (p) => (p[ACCORD] || (p[CALAGE] === 1 && !p[SCL]) ? 0 : p[CALAGE]), dire: (v) => (v === 2 ? 'FM-1 : gamme sur les blanches' : 'FM-1 : calé sur la gamme') },
  ];
  const etats = h('span', { class: 'cl-etats' }, ...ETATS.map((e) => {
    e.texte = h('span', {});
    e.el = h('span', { class: `cl-etat ${e.classe}`, hidden: true }, e.texte,
      h('button', { type: 'button', class: 'btn mini', 'aria-label': e.couper, onclick: () => {
        const t = ctx.tableau.transaction(e.couper);
        t.poser({ portee: 'piste', piste: ctx.choix.piste, id: e.id }, 0);
        t.fin();
      } }, 'Couper'));
    return e.el;
  }));
  const direEtats = () => {
    const p = ctx.karma.etat.pistes[ctx.choix.piste];
    for (const e of ETATS) {
      const v = p && !p.batterie ? e.valeur(p.params) : 0;
      e.el.hidden = !v;
      if (v) poserTexte(e.texte, e.dire(v));
    }
  };
  const legende = h('ul', { class: 'cl-legende', 'aria-label': 'Sources des notes' },
    ...Object.entries(NOMS_SOURCES).map(([k, t]) => h('li', {}, h('i', { class: k, 'aria-hidden': 'true' }), t)));
  const touches = h('div', { class: 'cl-touches', role: 'group', 'aria-label': 'Clavier : notes jouées' });
  const el = h('section', { class: 'cl', 'aria-label': 'Clavier' },
    h('header', {}, joue, etats, legende,
      h('span', { class: 'cl-outils' }, h('label', {}, mac, h('span', {}, 'Jouer avec le clavier du Mac')),
        octBouton(-1, '−', 'Octave plus grave pour le clavier du Mac'), octTexte, octBouton(1, '+', 'Octave plus aiguë pour le clavier du Mac'), zoom)),
    touches);
  racine.append(el);
  lier(legende, 'clavier', { bouton: false });

  let forme = '';
  function construire() {
    const toutes = [...notes.tenues.values()].map((t) => t.note);
    let [bas, haut] = entier ? [24, 108] : [48, 84];
    const plage = PLAGE_FM1.map((n) => n + 12 * decalageFm1);
    for (const n of [...toutes, ...plage, ...sequence.flat()]) {
      if (n < bas) bas = n - (n % 12);
      if (n > haut) haut = n - (n % 12) + 12;
    }
    bas = borne(Math.min(bas, bornes[0]), 0, 120);    // une fois élargi, le clavier ne se resserre pas
    haut = borne(Math.max(haut, bornes[1]), 12, 127);
    if (forme.startsWith(entier ? 'e' : 'z')) bornes = [bas, haut];
    else {
      bornes = entier ? [24, 108] : [48, 84];
      bas = Math.min(bas, bornes[0]);
      haut = Math.max(haut, bornes[1]);
      bornes = [bas, haut];
    }
    const cle = `${entier ? 'e' : 'z'}${bornes}|${decalageFm1}`;
    if (cle === forme) return;
    forme = cle;
    const [a, b] = bornes;
    const blanches = [];
    for (let n = a; n <= b; n++) if (!NOIRES.has(n % 12)) blanches.push(n);
    const larg = 100 / blanches.length;
    const liste = [];
    let rang = 0;
    for (let n = a; n <= b; n++) {
      const noire = NOIRES.has(n % 12);
      const t = h('div', {
        class: `cl-touche${noire ? ' noire' : ''}`, role: 'button', 'data-n': n, tabindex: n === 60 ? 0 : -1,
        'aria-label': nomNote(n),
      }, h('i', { class: 'cl-vel', 'aria-hidden': 'true' }), h('span', { 'aria-hidden': 'true' }, n % 12 === 0 ? nomNote(n) : ''));
      t.style.insetInlineStart = `${noire ? rang * larg - larg * 0.31 : rang * larg}%`;
      t.style.inlineSize = `${noire ? larg * 0.62 : larg}%`;
      if (!noire) rang++;
      liste.push(t);
    }
    const trait = h('span', { class: 'cl-plage' }, h('b', {}, `FM-1 : ${NOMS[plage[0] % 12]}${Math.floor(plage[0] / 12) - 1} à ${nomNote(plage[1])}`));
    const i0 = blanches.indexOf(plage[0]);
    const i1 = blanches.indexOf(plage[1]);
    if (i0 >= 0 && i1 >= 0) {
      trait.style.insetInlineStart = `${i0 * larg}%`;
      trait.style.inlineSize = `${(i1 - i0 + 1) * larg}%`;
      liste.push(trait);
    }
    touches.replaceChildren(...liste);
  }

  // Les notes d’une même source se suivent : « C3 E3 (FM-1) · G4 (clavier) ». Trop long : les plus hautes deviennent « +2 ».
  function direJoue(notesJouees) {
    for (let montrees = notesJouees.length; ; montrees--) {
      const groupes = new Map();
      for (const x of notesJouees.slice(0, montrees)) groupes.set(x.sources, [...(groupes.get(x.sources) ?? []), x.nom]);
      const suite = montrees < notesJouees.length ? ` +${notesJouees.length - montrees}` : '';
      joue.textContent = notesJouees.length ? `Joué : ${[...groupes].map(([s, n]) => `${n.join(' ')} (${s})`).join(' · ')}${suite}` : 'Joué : rien';
      if (montrees <= 1 || joue.scrollWidth <= joue.clientWidth) return;
    }
  }

  function rendre() {
    construire();
    direEtats();
    const parNote = new Map();
    for (const t of notes.tenues.values()) {
      if (!parNote.has(t.note)) parNote.set(t.note, []);
      if (!parNote.get(t.note).some((x) => x.source === t.source)) parNote.get(t.note).push(t);      // deux pistes, même note
    }
    for (const t of touches.querySelectorAll('.cl-touche')) {
      const n = Number(t.dataset.n);
      const tenues = parNote.get(n) ?? [];
      const pistes = [0, 1, 2].filter((p) => sequence[p].includes(n));
      t.classList.toggle('jouee', tenues.length > 0);
      for (const s of ['fm1', 'clavier', 'ecran']) t.classList.toggle(s, tenues.some((x) => x.source === s));
      t.classList.toggle('par-seq', pistes.length > 0);
      if (pistes.length) t.style.setProperty('--piste', COULEURS[pistes[0]]);
      const vel = Math.max(0, ...tenues.map((x) => x.vel));
      const barre = t.firstElementChild;
      barre.style.setProperty('--v', vel / 127);
      // Une bande par source tenue, côte à côte.
      const couleurs = tenues.map((x) => `var(--src-${x.source === 'clavier' ? 'midi' : x.source})`);
      barre.style.background = couleurs.length > 1
        ? `linear-gradient(90deg, ${couleurs.map((c, k) => `${c} ${(k * 100) / couleurs.length}% ${((k + 1) * 100) / couleurs.length}%`).join(', ')})`
        : couleurs[0] ?? 'transparent';
      t.setAttribute('aria-pressed', tenues.length > 0);
    }
    const { dites } = lireTouches(ctx);
    const jouees = [...parNote.entries()].toSorted((x, y) => x[0] - y[0]);
    const source = (x) => `${COURTS[x.source]}${x.source === 'fm1' ? dites.get(x.note) ?? '' : ''}`;
    marquesGamme(ctx, touches);
    direJoue(jouees.map(([n, l]) => ({ nom: nomNote(n), sources: l.map((x) => source({ ...x, note: n })).join(', ') })));
    // La vélocité ne se lit que dans la bulle : elle prenait la place des notes.
    const detail = jouees.map(([n, l]) => `${nomNote(n)} (${l.map((x) => `${source({ ...x, note: n })}, force ${x.vel}`).join(' ; ')})`).join(' · ');
    if (detail) court(joue, `Joué : ${detail}`);
    else { delete joue.dataset.bulle; joue.removeAttribute('aria-description'); }
  }
  const bientot = planifier(rendre);
  const largeur = new ResizeObserver(bientot);       // la place change avec les pastilles et la fenêtre
  largeur.observe(joue);
  m.ajouter(() => largeur.disconnect());
  // la gamme marquée sur les touches suit la piste choisie et sa tonalité
  m.ecouter(ctx.choix, 'change', bientot);
  m.ajouter(ctx.karma.sur('change', ({ portee }) => { if (portee === 'param' || portee === 'tout' || portee === 'connexion') bientot(); }));

  m.ajouter(notes.sur((ev) => {
    if (ev.type === 'on' && ev.source === 'fm1' && !ctx.karma.etat.transport.joue) {
      // OCT− / OCT+ sur la machine : la plage des 27 touches suit les notes reçues.
      if (ev.note < PLAGE_FM1[0] + 12 * decalageFm1) decalageFm1 = Math.floor((ev.note - PLAGE_FM1[0]) / 12);
      else if (ev.note > PLAGE_FM1[1] + 12 * decalageFm1) decalageFm1 = Math.ceil((ev.note - PLAGE_FM1[1]) / 12);
    }
    bientot();
  }));
  suivreJumeau(ctx, 'etat', (e) => {
    const suite = [0, 1, 2].map((p) => (e.joue ? e.notes[p] : []));
    if (String(suite) === String(sequence) && suite.every((l, p) => l.length === sequence[p].length)) return;
    sequence = suite;
    bientot();
  }, m);

  /* ---- jouer à la souris ---- */
  const velocite = (t, y) => {
    const r = t.getBoundingClientRect();
    return Math.round(borne(40 + ((y - r.top) / r.height) * 87, 1, 127));
  };
  const sous = (e) => document.elementFromPoint(e.clientX, e.clientY)?.closest('.cl-touche');
  const tenirPointeur = (id, t, y) => {
    const n = t ? Number(t.dataset.n) : null;
    const avant = pointeurs.get(id);
    if (avant !== undefined && (avant?.n ?? null) === n) return;
    const appui = n === null ? null : { n, piste: ctx.choix.piste };
    pointeurs.set(id, appui);
    if (avant) lacherSiLibre(pointeurs, avant);
    if (appui) notes.jouer(n, velocite(t, y), appui.piste);
  };
  // Relâchée sur la piste de l'appui, et seulement si aucun autre doigt (ou touche) ne la tient.
  function lacherSiLibre(tenus, { n, piste }) {
    if (![...tenus.values()].some((x) => x?.n === n && x.piste === piste)) notes.lacher(n, piste);
  }
  const lacherPointeur = (e) => {
    if (!pointeurs.has(e.pointerId)) return;
    const appui = pointeurs.get(e.pointerId);
    pointeurs.delete(e.pointerId);
    if (appui) lacherSiLibre(pointeurs, appui);
  };
  m.ecouter(touches, 'pointerdown', (e) => {
    const t = e.target.closest('.cl-touche');
    if (!t || e.button) return;
    e.preventDefault();
    touches.setPointerCapture(e.pointerId);
    tenirPointeur(e.pointerId, t, e.clientY);
  });
  m.ecouter(touches, 'pointermove', (e) => { if (pointeurs.has(e.pointerId)) { const t = sous(e); tenirPointeur(e.pointerId, t && touches.contains(t) ? t : null, e.clientY); } });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) m.ecouter(touches, type, lacherPointeur);

  /* ---- jouer au clavier : une touche mise au focus, puis le clavier du Mac ---- */
  m.ecouter(touches, 'keydown', (e) => {
    const t = e.target.closest('.cl-touche');
    if (!t) return;
    const n = Number(t.dataset.n);
    if (e.key === ' ' || e.key === 'Enter') {
      e.preventDefault();
      if (!e.repeat) appuyer(e.code, n);
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault();
      const v = touches.querySelector(`[data-n="${n + (e.key === 'ArrowLeft' ? -1 : 1)}"]`);
      if (v) { t.tabIndex = -1; v.tabIndex = 0; v.focus(); }
    }
  });
  m.ecouter(window, 'keydown', (e) => {
    if (!mac.checked || e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.target.closest?.('input:not([type="checkbox"]):not([type="range"]), textarea, select, [contenteditable], dialog[open]')) return;
    const k = CODES[e.code];
    if (k === undefined) return;
    e.preventDefault();
    if (e.repeat || codes.has(e.code)) return;
    appuyer(e.code, 53 + 12 * octave + k);
  });
  function appuyer(code, n) {
    const piste = ctx.choix.piste;
    codes.set(code, { n, piste });
    notes.jouer(n, 100, piste);
  }
  const lacherCode = (code) => {
    const appui = codes.get(code);
    if (!appui) return;
    codes.delete(code);
    lacherSiLibre(codes, appui);
  };
  const lacherCodes = () => [...codes.keys()].forEach(lacherCode);
  const lacherTout = () => { lacherCodes(); for (const x of pointeurs.values()) if (x) notes.lacher(x.n, x.piste); pointeurs.clear(); };
  // macOS n'envoie pas le keyup d'une touche relâchée pendant que ⌘ est tenu : au relâchement de ⌘, tout est lâché.
  m.ecouter(window, 'keyup', (e) => { if (e.key === 'Meta') lacherCodes(); else lacherCode(e.code); });
  m.ecouter(window, 'blur', lacherTout);
  m.ecouter(mac, 'change', () => lacherCodes());
  m.ajouter(ctx.pont.sur('etat', (e) => { if (!e.connecte) { codes.clear(); pointeurs.clear(); decalageFm1 = 0; bientot(); } }));
  rendre();

  return { detruire() { lacherTout(); m.finir(); el.remove(); } };
}
