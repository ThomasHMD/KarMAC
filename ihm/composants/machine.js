// SPDX-License-Identifier: GPL-3.0-only
// La machine dessinée : écran simulé (le jumeau) net, 8 potards, 14 boutons, 27 touches et leurs LED.
import { LARGEUR, HAUTEUR } from '../jumeau/coeur.js';
import { feuille, h, menage, nomNote, notesDe, suivreJumeau } from './jeu-commun.js';
import { commande, lier } from './bulle.js';
import { lireTouches } from './touches-jouees.js';

// [étiquette de la machine, nom complet] ; l'ordre est celui des bits du firmware.
const BOUTONS = [
  ['FX', 'Effets'], ['SEL', 'Gamme'], ['ENV', 'Enveloppe'], ['LFO', 'LFO'], ['EDIT', 'Son'], ['GLO', 'Global'],
  ['HOME', 'Accueil'], ['SAVE', 'Sauvegarde'], ['ARP', 'Arpège'], ['SEQ', 'Séquence'], ['PLAY', 'Lecture'], ['REC', 'Enregistrer'],
  ['OCT-', 'Octave −'], ['OCT+', 'Octave +'],
];
// Comme sur la façade (web/emu de KARMA, disposition « wide ») : à gauche de l'écran MASTER, SELECT / PRESETS,
// ALGORITHM puis OCT ; à droite les potards KNOB 1 à 4 sur deux rangées de six boutons ; les touches en bas.
// [role = indice d'encodeur du firmware, étiquette, nom] ; MASTER est un potentiomètre, sans commande.
const POTARDS_GAUCHE = [[null, 'MASTER', 'Volume'], [0, 'SELECT', 'Sélection'], [2, 'PRESETS', 'Presets'], [1, 'ALGORITHM', 'Algorithme']];
const POTARDS_DROITE = [[3, 'KNOB 1', 'Bouton 1'], [4, 'KNOB 2', 'Bouton 2'], [5, 'KNOB 3', 'Bouton 3'], [6, 'KNOB 4', 'Bouton 4']];
const NOIRES = new Set([1, 3, 6, 8, 10]);
const A_PART = {
  PLAY: 'Lecture de l’application : la machine joue ou s’arrête.',
  REC: 'Inerte sur le dessin : l’enregistrement en jouant se fait sur la machine ; la grille de l’application écrit les pas.',
  SAVE: 'Inerte sur le dessin : enregistrer dans la machine se fait sur elle ou par les boucles A à D ; « Garder » et « Sauvegardes », en haut, gardent tout sur le Mac.',
};

export function monter(racine, ctx) {
  feuille(new URL('./machine.css', import.meta.url));
  const m = menage();
  const notes = notesDe(ctx);
  const tenus = new Map();        // source -> bit de bouton (pointeur ou clavier)
  let verrouilles = 0;
  let boutonsEnvoyes = 0;
  const touches = new Map();      // pointerId -> touche (0..26)
  let leds = { boutons: 0, boutonsFaibles: 0, touches: 0, touchesFaibles: 0 };
  let prevenu = false;

  const avec = (f) => { if (ctx.jumeau) f(ctx.jumeau)?.catch?.(() => {}); };
  // Boutons et touches partent un par un, 40 ms au moins entre deux états : un clic instantané est vu par le
  // firmware, et le relâchement ne double pas l'appui (le miroir photographie avant de transmettre le premier geste).
  let file = Promise.resolve();
  const presser = (f) => {
    if (ctx.jumeau) file = file.then(() => f(ctx.jumeau)).catch(() => {}).then(() => new Promise((r) => setTimeout(r, 40)));
  };

  const toile = h('canvas', { width: LARGEUR, height: HAUTEUR, role: 'img', 'aria-label': 'Écran simulé de la machine' });
  const dessin = toile.getContext('2d');
  const voile = h('p', { class: 'mc-voile', hidden: Boolean(ctx.jumeau) }, ctx.jumeau ? '' : 'Écran simulé indisponible');
  const ecran = h('div', { class: 'mc-ecran' }, toile, voile);
  const etiquetteEcran = h('p', { class: 'mc-etiquette' }, 'Écran simulé');
  const quoi = lier(etiquetteEcran, 'ecran');
  if (quoi) etiquetteEcran.append(quoi);
  let image = null;            // la dernière image : le jumeau n'en renvoie une que si un pixel change
  let branche = true;
  const peindre = () => {
    if (!branche) dessin.clearRect(0, 0, LARGEUR, HAUTEUR);
    else if (image) dessin.putImageData(image, 0, 0);
    voile.hidden = branche && Boolean(ctx.jumeau);
    if (!branche) voile.textContent = 'Débranché';
  };

  /* ---- ce que le dessin fait à la vraie machine (miroir.js) ---- */
  // Chaque geste suivi s'annule ; ce qui n'a pas pu suivre est dit.
  if (ctx.miroir?.sur) {
    m.ajouter(ctx.miroir.sur('suivi', ({ entree }) => ctx.histoire.ajouter(entree)));
    m.ajouter(ctx.miroir.sur('recale', ({ texte }) => ctx.dire(texte)));
  }
  // La Lecture du dessin est celle de l'application : la machine et l'écran simulé partent ensemble.
  async function lecture() {
    if (ctx.karma.etat.pret) await ctx.lecture.basculer();
  }

  /* ---- potards ---- */
  const potard = ([role, etiquette, nom]) => {
    const aiguille = h('i', { 'aria-hidden': 'true' });
    const court = etiquette.startsWith('KNOB') ? etiquette.slice(-1) : nom;
    const b = h('button', {
      type: 'button', class: 'mc-potard', 'data-role': role ?? 'master', 'aria-disabled': role === null ? 'true' : null,
      'aria-label': role === null ? 'Volume général : se règle sur la machine' : `${nom} : tourner avec les flèches`,
    }, h('span', { class: 'mc-rond' }, aiguille), h('span', { class: 'mc-nom' }, court), h('span', { class: 'mc-marque' }, etiquette));
    let angle = 0;
    let glisse = null;
    let reste = 0;
    const tourner = (n) => {
      if (!n || !ctx.jumeau || role === null) return;
      angle += n * 18;
      aiguille.style.rotate = `${angle}deg`;
      avec((j) => j.encodeur(role, n));
    };
    b.addEventListener('pointerdown', (e) => { if (e.button) return; e.preventDefault(); b.focus(); b.setPointerCapture(e.pointerId); glisse = e.clientY; reste = 0; });
    b.addEventListener('pointermove', (e) => {
      if (glisse === null) return;
      reste += glisse - e.clientY;
      glisse = e.clientY;
      const n = Math.trunc(reste / 8);
      reste -= n * 8;
      tourner(n);
    });
    const fin = () => { glisse = null; };
    b.addEventListener('pointerup', fin);
    b.addEventListener('pointercancel', fin);
    b.addEventListener('lostpointercapture', fin);
    let molette = 0;
    b.addEventListener('wheel', (e) => {
      e.preventDefault();
      molette -= e.deltaY;
      const n = Math.abs(e.deltaY) >= 50 ? -Math.sign(e.deltaY) : Math.trunc(molette / 25);
      if (n) { molette = 0; tourner(n); }
    }, { passive: false });
    b.addEventListener('keydown', (e) => {
      const d = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1 }[e.key];
      if (!d) return;
      e.preventDefault();
      tourner(d);
    });
    commande(b, {
      nom: role === null ? 'Volume général' : nom,
      texte: role === null ? 'Le potentiomètre de volume n’a pas de commande par USB : il se règle sur la machine.'
        : 'Glisser vers le haut ou le bas, molette ou flèches. Ce que le geste change part à la machine et s’annule (Cmd+Z).',
      machine: `Sur la machine : potard ${etiquette}`,
    });
    return b;
  };

  /* ---- boutons ---- */
  const masque = () => [...tenus.values()].reduce((s, b) => s | (1 << b), verrouilles) >>> 0;
  const majBoutons = () => {
    const v = masque();
    if (v !== boutonsEnvoyes) { boutonsEnvoyes = v; presser((j) => j.boutons(v)); }
    for (const b of boutons) {
      const bit = 1 << Number(b.dataset.bit);
      b.classList.toggle('tenu', Boolean(v & bit));
      b.classList.toggle('verrou', Boolean(verrouilles & bit));
      b.setAttribute('aria-pressed', Boolean(v & bit));
    }
  };
  const bouton = (bit) => {
    const [etiquette, nom] = BOUTONS[bit];
    const b = h('button', { type: 'button', class: `mc-bouton mc-b${bit}`, 'data-bit': bit, 'aria-pressed': 'false' },
      h('span', { class: 'mc-nom' }, nom), h('span', { class: 'mc-marque' }, etiquette));
    const verrouiller = () => { verrouilles ^= 1 << bit; tenus.clear(); majBoutons(); };
    commande(b, {
      nom,
      texte: A_PART[etiquette] ?? 'Maintenir pour le calque, comme sur la machine ; Maj-clic ou clic droit : garder le bouton enfoncé (Maj-Entrée au clavier).',
      machine: `Sur la machine : bouton ${etiquette}`,
    });
    // PLAY, REC et SAVE ne vont jamais à l'écran simulé : il jouerait ou enregistrerait tout seul.
    if (A_PART[etiquette]) {
      if (etiquette === 'PLAY') b.addEventListener('click', lecture);
      else {
        b.setAttribute('aria-disabled', 'true');
        b.addEventListener('click', () => ctx.dire(A_PART[etiquette]));
      }
      return b;
    }
    b.addEventListener('pointerdown', (e) => {
      if (e.button === 2 || e.shiftKey) { e.preventDefault(); verrouiller(); return; }
      if (e.button) return;
      e.preventDefault();
      if (verrouilles & (1 << bit)) { verrouiller(); return; }
      b.setPointerCapture(e.pointerId);
      tenus.set(`p${e.pointerId}`, bit);
      majBoutons();
    });
    const fin = (e) => { if (tenus.delete(`p${e.pointerId}`)) majBoutons(); };
    b.addEventListener('pointerup', fin);
    b.addEventListener('pointercancel', fin);
    b.addEventListener('lostpointercapture', fin);
    b.addEventListener('contextmenu', (e) => e.preventDefault());
    b.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      e.preventDefault();
      if (e.repeat) return;
      if (e.shiftKey) { verrouiller(); return; }
      tenus.set(`k${bit}`, bit);
      majBoutons();
    });
    b.addEventListener('keyup', () => { if (tenus.delete(`k${bit}`)) majBoutons(); });
    return b;
  };
  const boutons = Array.from(BOUTONS.keys(), bouton);

  /* ---- les 27 touches : k = 0 est le F3 ---- */
  const majTouches = () => {
    const v = [...touches.values()].reduce((s, k) => (k === null ? s : s | (1 << k)), 0) >>> 0;
    presser((j) => j.touches(v));
    eclairer();
  };
  const clavier = h('div', { class: 'mc-touches', role: 'group', 'aria-label': 'Les 27 touches' });
  const blanches = Array.from({ length: 27 }, (_, k) => k).filter((k) => !NOIRES.has((53 + k) % 12));
  const larg = 100 / blanches.length;
  let rang = 0;
  const liste = Array.from({ length: 27 }, (_, k) => {
    const n = 53 + k;
    const noire = NOIRES.has(n % 12);
    const t = h('button', { type: 'button', class: `mc-touche${noire ? ' noire' : ''}`, 'data-k': k, 'aria-label': `Touche ${nomNote(n)}`, tabindex: k ? -1 : 0 }, h('i', { 'aria-hidden': 'true' }));
    t.style.insetInlineStart = `${noire ? rang * larg - larg * 0.35 : rang * larg}%`;
    t.style.inlineSize = `${noire ? larg * 0.7 : larg}%`;
    if (!noire) rang++;
    return t;
  });
  clavier.append(...liste);
  const pistesAppui = new Map();
  const enfoncer = (id, k) => {
    touches.set(id, k);
    pistesAppui.set(id, ctx.choix.piste);              // relâchée là où elle a sonné, même si la piste a changé
    majTouches();
    // Sans bouton maintenu, la touche sonne aussi sur la vraie machine ; avec, elle ne sert qu'au calque.
    if (!masque()) notes.jouer(53 + k, 100, pistesAppui.get(id));
  };
  const relacher = (id) => {
    if (!touches.has(id)) return;
    const k = touches.get(id);
    touches.delete(id);
    majTouches();
    notes.lacher(53 + k, pistesAppui.get(id));
    pistesAppui.delete(id);
  };
  m.ecouter(clavier, 'pointerdown', (e) => {
    const t = e.target.closest('.mc-touche');
    if (!t || e.button) return;
    e.preventDefault();
    t.setPointerCapture(e.pointerId);
    enfoncer(e.pointerId, Number(t.dataset.k));
  });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) m.ecouter(clavier, type, (e) => relacher(e.pointerId));
  m.ecouter(clavier, 'keydown', (e) => {
    const t = e.target.closest('.mc-touche');
    if (!t) return;
    const k = Number(t.dataset.k);
    if (e.key === ' ' || e.key === 'Enter') {
      e.preventDefault();
      if (!e.repeat) enfoncer(`k${k}`, k);
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault();
      const v = liste[k + (e.key === 'ArrowLeft' ? -1 : 1)];
      if (v) { t.tabIndex = -1; v.tabIndex = 0; v.focus(); }
    }
  });
  m.ecouter(clavier, 'keyup', (e) => { const t = e.target.closest('.mc-touche'); if (t) relacher(`k${t.dataset.k}`); });
  // Relâchée pendant que ⌘ est tenu, une touche n'a pas de keyup sur macOS : au relâchement de ⌘, celles du clavier du Mac sont lâchées.
  m.ecouter(window, 'keyup', (e) => { if (e.key === 'Meta') [...touches.keys()].filter((id) => typeof id === 'string').forEach(relacher); });

  /* ---- lumières ---- */
  // La touche pressée (pleine, ou hachurée si le FM-1 ne permet pas de trancher) et la note qui sonne (cerclée) ne
  // sont pas toujours la même : Calage, Accord et Transpose passent entre les deux. Une touche tenue à la souris sur ce
  // dessin est certaine ; le clavier MIDI et l'écran ne pressent aucune touche du FM-1.
  const eclairer = () => {
    for (const b of boutons) {
      const bit = 1 << Number(b.dataset.bit);
      b.classList.toggle('allume', branche && Boolean(leds.boutons & bit));
      b.classList.toggle('faible', branche && Boolean(leds.boutonsFaibles & bit));
    }
    const { marques } = lireTouches(ctx);
    const tenues = new Set(touches.values());
    liste.forEach((t, k) => {
      t.classList.toggle('allume', branche && Boolean(leds.touches & (1 << k)));
      t.classList.toggle('faible', branche && Boolean(leds.touchesFaibles & (1 << k)));
      const { pleine = tenues.has(k) ? 'ecran' : undefined, doute, sonne } = marques.get(k) ?? {};
      t.classList.toggle('jouee', Boolean(pleine));
      t.classList.toggle('doute', !pleine && Boolean(doute));
      t.classList.toggle('sonne', !pleine && Boolean(sonne));
      const couleur = (source) => `var(--src-${source === 'clavier' ? 'midi' : source})`;
      if (pleine || doute) t.style.setProperty('--source', couleur(pleine ?? doute));
      if (sonne) t.style.setProperty('--sonne', couleur(sonne));
    });
  };
  m.ajouter(notes.sur(eclairer));
  suivreJumeau(ctx, 'led', (l) => { leds = l; eclairer(); }, m);
  suivreJumeau(ctx, 'ecran', ({ largeur, hauteur, rgba }) => {
    if (rgba.byteLength !== largeur * hauteur * 4) return;
    image = new ImageData(new Uint8ClampedArray(rgba), largeur, hauteur);
    peindre();
  }, m);

  const relacherTout = () => {
    tenus.clear();
    verrouilles = 0;
    majBoutons();
    for (const id of [...touches.keys()]) relacher(id);
  };
  m.ecouter(window, 'blur', relacherTout);
  const boutonsDe = (bits) => bits.map((bit) => boutons[bit]);
  const corps = h('div', { class: 'mc-corps' },
    h('div', { class: 'mc-gauche' },
      h('div', { class: 'mc-potards mc-carre' }, ...POTARDS_GAUCHE.map(potard)),
      h('div', { class: 'mc-octaves' }, ...boutonsDe([12, 13])),
      etiquetteEcran),
    ecran,
    h('div', { class: 'mc-droite' },
      h('p', { class: 'mc-commun', 'aria-hidden': 'true' }, 'Boutons'),
      h('div', { class: 'mc-potards mc-quatre' }, ...POTARDS_DROITE.map(potard)),
      h('div', { class: 'mc-boutons' }, ...boutonsDe([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]))),
    clavier);
  const el = h('div', { class: 'mc' }, corps);
  racine.append(el);

  m.ajouter(ctx.pont.sur('etat', (e) => {
    if (e.connecte === branche) return;
    branche = e.connecte;
    if (!branche) relacherTout();
    el.classList.toggle('eteinte', !branche);
    peindre();
    eclairer();
  }));

  // Écran en pixels nets : un nombre entier de pixels du Mac par pixel de la machine.
  const ajuster = () => {
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height) return;
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
    const d = window.devicePixelRatio || 1;
    const entier = (place) => (Math.floor((place * d) / LARGEUR + 0.001) * LARGEUR) / d;
    // Deux dispositions : compacte (touches à droite de l'écran) ou façade complète (touches dessous). On prend la
    // façade complète seulement si elle ne coûte rien à l'écran.
    const compacte = Math.min(r.height - 2, r.width - 17.5 * rem);
    const complete = Math.min(r.height - 2 - 4 * rem, r.width - 24 * rem);
    const large = r.width >= 40 * rem && entier(complete) >= entier(compacte);
    const place = Math.max(96, large ? complete : compacte);
    // Sous 180 px, un multiple entier serait illisible : on prend alors toute la place.
    const cote = entier(place) >= 180 ? entier(place) : place;
    el.classList.toggle('large', large);
    el.classList.toggle('grand', cote >= 400);
    el.style.setProperty('--ecran', `${cote}px`);
  };
  const taille = new ResizeObserver(ajuster);
  taille.observe(el);
  m.ajouter(() => taille.disconnect());

  return { detruire() { relacherTout(); clearTimeout(minuterie); m.finir(); el.remove(); } };
}
