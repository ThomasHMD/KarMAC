// SPDX-License-Identifier: GPL-3.0-only
// L'aide : le modèle, les trois façons de jouer, puis une page dessinée par envie : trois chansons dans
// le FM-1, quatre boucles par chanson, et « ta boucle » où l'on travaille. Une fenêtre qui ne parle jamais à la machine : façade
// dessinée, écrans relevés sur le jumeau (../aide/*.png), texte vrai.
import { feuille, h, menage } from './jeu-commun.js';

/* ============================================================================================================
   TOUS LES TEXTES DE L'AIDE, et rien d'autre : une correction se fait ici. [SAVE] dessine une touche.
   Les phrases sur les gestes du FM-1 sont aussi prouvées sur le jumeau (essais/aide-gestes.mjs) : en changer une
   fait tomber essais/aide.mjs tant que la preuve n'a pas suivi.
   ============================================================================================================ */
const T = {
  fenetre: { bouton: 'Aide', titre: 'Aide', sous: 'En orange : ce que tu touches.', fermer: 'Fermer', onglets: 'Les pages' },
  commun: {
    vide: 'Vide', etape: 'Étape ', surMac: 'Sur le Mac', surFm1: 'Sur le FM-1', resultat: 'À la fin', bouton: 'bouton ', mesures: ' mesures', joue: 'joue ', ouverte: 'Ouverte', ouvrir: 'Ouvrir',
    taBoucle: 'Ta boucle', sauverIci: 'Sauver ici', ajouter: 'Ajouter à la suite', mettre: 'Mettre dans SONG',
    charger: 'CHARGER', sauver: 'SAUVER',
  },
  boucles: { couplet: 'couplet', refrain: 'refrain', pont: 'pont', intro: 'intro', montee: 'montée' },
  chansons: { noel: 'Soleil', dark: 'Orage' },

  chanson: {
    onglet: 'Comment ça marche', titre: 'Trois chansons, quatre boucles dans chacune',
    songs: 'Le FM-1 a trois places. Une seule chanson est ouverte.',
    boucles: 'Les boucles, à placer dans ta chanson. Une boucle, c’est tes 4 pistes ensemble.',
    travail: 'Tu travailles toujours ici.',
    ordre: 'Ta chanson joue ça, dans cet ordre. Une boucle peut y revenir.',
    fin: ['Sauver ici copie ta boucle dans A, B, C ou D.', 'Charger fait l’inverse : A, B, C ou D remplace ta boucle. Envoyer… copie ta boucle dans une autre chanson.'],
  },
  // trois façons de jouer : [le nom, ce que dit la machine, ce que fait PLAY, comment on y va, à savoir, le bouton de KarMAC]
  jouer: {
    onglet: 'Boucle, chanson ou chaîne ?', titre: 'Boucle, chanson ou chaîne ?', sous: 'Trois façons de jouer ce que tu as fait. Dans KarMAC, LOOP et SONG se choisissent à côté de Lecture.',
    sansFin: 'sans fin', stop: 'stop', pasDeBouton: 'Pas de bouton.',
    modes: [
      { nom: 'Ta boucle', mode: 'LOOP MODE', dit: '[PLAY] répète ta boucle, sans fin.', geste: 'Au démarrage, c’est toujours ce mode. Depuis SONG MODE, pour y revenir : [HOME], [SAVE], [OCT−].',
        bouton: '▶ Ta boucle', ecran: 'Écran du FM-1 en lecture : LOOP, en haut.' },
      { nom: 'Toute la chanson', mode: 'SONG MODE', dit: '[PLAY] joue l’ordre une fois, puis s’arrête.', geste: 'Musique arrêtée : [HOME], [SAVE], [OCT−]. L’écran dit SONG MODE. Les mêmes touches reviennent en LOOP MODE, et [REC] aussi.',
        bouton: '▶ Toute la chanson', ecran: 'Écran du FM-1 : SONG MODE, PLAYING.' },
      { nom: 'Une chaîne', mode: 'CHAIN', dit: 'A, B, B jouent en rond. [PLAY] arrête et oublie la chaîne.', geste: 'Pendant que ça joue : garde [SAVE] appuyé, tape A, B, B. Pour la garder, fais une chanson.',
        facade: 'Le FM-1 : SAVE est allumé, et les touches A et B de CHARGER, première et deuxième du bas.' },
    ],
    fin: ['La chanson ne s’arrête jamais ?', '« Recommencer à la fin » est coché, ou c’est le Mac qui donne le tempo (Synchro).'],
  },
  deuxieme: {
    onglet: 'Une deuxième boucle', titre: 'Faire une deuxième boucle', sous: 'Sans perdre la première. B, C et D restent vides tant que tu n’y as rien sauvé.',
    mac: ['Ta boucle te plaît : dans la fenêtre Chanson, sauve-la dans A.', 'Change ce que tu veux. A est à l’abri.', 'La nouvelle te plaît : sauve-la dans B.'],
    fm1: [
      { titre: 'Garde [SAVE] appuyé et tape cette touche.', facade: 'Le FM-1 : SAVE est allumé, et la touche A de SAUVER, cinquième du bas.', ecran: 'Écran du FM-1 : SAVED A.' },
      { titre: 'Change ce que tu veux. A est à l’abri.' },
      { titre: 'Garde [SAVE] appuyé et tape la suivante.', facade: 'Le FM-1 : SAVE est allumé, et la touche B de SAUVER, sixième du bas.', ecran: 'Écran du FM-1 : SAVED B.' },
    ],
    fin: ['L’écran dit AGAIN ? Il y a déjà une boucle ici, rien n’est encore fait.', 'Retape dans les 3 secondes pour la remplacer.'],
  },
  enchainer: {
    onglet: 'Faire une chanson', titre: 'Faire une chanson de bout en bout', sous: 'Couplet, refrain, refrain, couplet : tu écris l’ordre, une fois pour toutes.',
    mac: [{ titre: 'Écris l’ordre : « Ajouter à la suite », A, B, B, A.', boutons: ['[−] [+] combien de mesures'] }, 'Écoute-la en entier.', 'Elle est gardée toute seule, dans sa place et sur le Mac.'],
    fm1: [
      { titre: 'Écris l’ordre. Musique arrêtée : [HOME], puis [SAVE].', boutons: ['[KNOB 4] combien de lignes', '[KNOB 1] quelle ligne', '[KNOB 2] sa boucle', '[KNOB 3] ses mesures'],
        facade: 'Le FM-1 : HOME, SAVE et les quatre KNOB sont allumés.', ecran: 'Écran du FM-1 : SONG, quatre lignes, A, B, B et A.' },
      { titre: 'Écoute-la : [OCT−], l’écran dit SONG MODE, puis [PLAY].', facade: 'Le FM-1 : OCT− et PLAY sont allumés.', ecran: 'Écran du FM-1 : SONG MODE.' },
      { titre: 'Garde-la. Musique arrêtée : [HOME], deux fois [SAVE], [KNOB 1] sur sa place, puis [KNOB 4], deux crans à droite.', facade: 'Le FM-1 : HOME, SAVE, KNOB 1 et KNOB 4 sont allumés.', ecran: 'Écran du FM-1 : SAVED SONG 1.' },
    ],
    fin: ['Pour réentendre seulement ta boucle, refais [HOME], [SAVE], [OCT−].', 'L’écran dit LOOP MODE.'],
  },
  changer: {
    onglet: 'Changer de chanson', titre: 'Changer de chanson', sous: 'La place au cadre blanc est la chanson ouverte.',
    mac: ['Ouvre la fenêtre Chanson.', 'Clique une autre place. Celle que tu quittes est gardée toute seule.'],
    fm1: [
      { titre: 'Musique arrêtée : [HOME], puis deux fois [SAVE].', facade: 'Le FM-1 : HOME et SAVE sont allumés.', ecran: 'Écran du FM-1 : SONGS, les trois places.' },
      { titre: 'Sauve ta chanson : [KNOB 1] sur sa place, puis [KNOB 4], deux crans à droite.', facade: 'Le FM-1 : KNOB 1 et KNOB 4 sont allumés.', ecran: 'Écran du FM-1 : SAVED SONG 1.' },
      { titre: 'Ouvre l’autre : [KNOB 1] sur sa place, puis [KNOB 3], deux crans à droite.', facade: 'Le FM-1 : KNOB 1 et KNOB 3 sont allumés.', ecran: 'Écran du FM-1 : LOADED SONG 2.' },
    ],
    fin: ['Sur le FM-1, ne saute pas l’étape 2 :', 'ouvrir une chanson remplace celle qui est ouverte. Laisse [KNOB 2] tranquille : il efface la place.'],
  },
  mettre: {
    onglet: 'Du Mac au FM-1', titre: 'Mettre une chanson du Mac dans le FM-1', sous: 'Dans SONG 1, 2 ou 3. Un numéro en blanc : elle y est déjà.',
    mac: ['Dans la fenêtre Chanson, trouve-la sous « Sur le Mac ».', 'Clique le numéro de la place.'],
    fm1: [
      { titre: 'Rien à faire. Pour vérifier, musique arrêtée : [HOME], puis deux fois [SAVE].', facade: 'Le FM-1 : HOME et SAVE sont allumés.', ecran: 'Écran du FM-1 : SONGS, deux places prises.' },
    ],
    fin: ['La place est déjà prise ?', 'Ce qui y était est d’abord copié sur le Mac.'],
  },
  avant: {
    onglet: 'Revenir en arrière', titre: 'Revenir en arrière', sous: 'L’appli copie tout le FM-1 sur le Mac, toute seule, après chaque changement.',
    cas: true,
    mac: ['Un clic de trop ? [⌘Z]', 'Ce que tu avais il y a une heure, ou hier ? Ouvre Sauvegardes, choisis l’heure, clique Restaurer.', 'Un moment à ne pas perdre ? Garde une version : elle ne s’efface jamais toute seule.', 'Tu veux éteindre ? Arrête la musique et attends quelques secondes. L’heure de « Gardé à », en haut à droite, est celle de la copie.'],
    fm1: [
      { titre: 'Pour reprendre la boucle A : garde [SAVE] appuyé et tape cette touche.', facade: 'Le FM-1 : SAVE est allumé, et la touche A de CHARGER, première du bas.', ecran: 'Écran du FM-1 : LOADED A.' },
      { titre: 'Appuie sur [PLAY]. Charger ne lance pas la musique.', facade: 'Le FM-1 : PLAY est allumé.', ecran: 'Écran d’accueil du FM-1 en lecture.' },
    ],
    fin: ['Sur le FM-1, charger remplace ta boucle sans rien demander.', 'Tu y tiens ? Sauve-la d’abord dans A, B, C ou D, là où c’est vide.'],
  },
};

const ID = 'aide-fm1';
// les couleurs de l'écran du FM-1 : A bleu, B vert, C jaune, D orange
const BOUCLES = { A: '#2a80ff', B: '#1fd07a', C: '#ffc61a', D: '#ff6a1a' };
const GESTE = '#ff7a1a';
const SOMBRE = '#17181b';
// lettre blanche sur le bleu et l'orange, sombre sur le vert et le jaune
const ENCRE = { A: '#fff', B: SOMBRE, C: SOMBRE, D: '#fff' };
// le dessin d'une boucle : huit barres et sa couleur
const FORMES = {
  couplet: [[2, 1, 3, 1, 2, 1, 3, 1], '#c9b8ff'], refrain: [[5, 2, 6, 3, 5, 6, 2, 6], '#ff9db5'],
  pont: [[1, 1, 1, 4, 1, 1, 1, 4], '#9ae6e0'],
  intro: [[1, 2, 3, 4, 1, 2, 3, 4], '#a9c7ff'], montee: [[1, 2, 2, 3, 4, 4, 5, 6], '#b6e3a8'],
};

/* ---- la façade : la même disposition que la machine dessinée, mais fixe et annotée ---- */
const POTARDS = [['MASTER', 105, 100, 24], ['SELECT', 215, 100, 24], ['PRESETS', 105, 205, 24], ['ALGORITHM', 215, 205, 24],
  ['KNOB 1', 610, 100, 22], ['KNOB 2', 714, 100, 22], ['KNOB 3', 818, 100, 22], ['KNOB 4', 922, 100, 22]];
const RANGS = [['FX', 'SEL', 'ENV', 'LFO', 'EDIT', 'GLO'], ['HOME', 'SAVE', 'ARP', 'SEQ', 'PLAY', 'REC']];
const NOIRES = [0, 1, 2, 4, 5, 7, 8, 9, 11, 12, 14];
const PAS_X = 904 / 16;
const toucheX = (i) => 48 + (i + 0.5) * PAS_X;

function rect(x, y, l, haut, fond, rx, plus = '') {
  return `<rect x="${x}" y="${y}" width="${l}" height="${haut}" rx="${rx}" fill="${fond}" ${plus}/>`;
}
function mot(x, y, texte, taille, couleur, plus = '') {
  return `<text x="${x}" y="${y}" font-size="${taille}" font-weight="700" fill="${couleur}" text-anchor="middle" ${plus}>${texte}</text>`;
}
const HALO = 'stroke="#fff" stroke-width="5"';

/** boutons : noms allumés ; touches : { rang de la touche du bas: lettre }. */
function facade({ ecran, alt, boutons = [], touches = {}, potards = [] }) {
  const clavier = Object.keys(touches).length > 0;   // aucune touche en jeu : le haut de la machine suffit
  const o = [rect(4, 4, 992, 616, '#1d1d1f', 40, 'stroke="#3a3a3e" stroke-width="2"')];
  o.push(rect(50, 250, 220, 50, '#161617', 16), rect(568, 160, 400, 140, '#161617', 16), rect(36, 332, 928, 256, '#111112', 16));
  o.push(rect(292, 44, 256, 256, '#0b0b0c', 18), `<image href="aide/${ecran}.png" x="300" y="52" width="240" height="240" />`);
  for (const [nom, cx, cy, r] of POTARDS) {
    const on = potards.includes(nom);
    o.push(`<circle cx="${cx}" cy="${cy}" r="${on ? r + 8 : r}" fill="${on ? GESTE : '#2a2a2d'}" stroke="${on ? '#fff' : '#4a4a50'}" stroke-width="${on ? 5 : 3}"/>`,
      mot(cx, cy - r - 15, nom, 19, on ? GESTE : '#e2e2e5'));
  }
  const bouton = (x, y, l, haut, nom) => {
    const on = boutons.includes(nom);
    const d = on ? 5 : 0;
    o.push(rect(x - d, y - d, l + 2 * d, haut + 2 * d, on ? GESTE : '#2a2a2d', 10, on ? HALO : 'stroke="#4a4a50" stroke-width="1.5"'),
      mot(x + l / 2, y + haut / 2 + 6, nom.replace('-', '−'), on ? 19 : 16, on ? '#fff' : '#e2e2e5'));
  };
  bouton(60, 258, 90, 34, 'OCT-');
  bouton(170, 258, 90, 34, 'OCT+');
  RANGS.forEach((rang, y) => rang.forEach((nom, i) => bouton(582 + i * 63, 174 + y * 62, 54, 48, nom)));
  const l = PAS_X * 0.78;
  const haut = 256 * 0.425;
  const cabochon = (cx, cy, lettre) => {
    const couleur = BOUCLES[lettre];
    o.push(rect(cx - l / 2, cy - haut / 2, l, haut, couleur ?? '#0b0b0c', l / 2, couleur ? HALO : 'stroke="#3a3a3e" stroke-width="1.5"'));
    if (lettre) o.push(mot(cx, cy + 13, lettre, 36, ENCRE[lettre]));
    else o.push(rect(cx - 3, cy - haut / 2 + l * 0.4, 6, haut - l * 0.8, '#55555a', 3));
  };
  for (let i = 0; i < 16; i++) cabochon(toucheX(i), 524, touches[i]);
  for (const q of NOIRES) cabochon(48 + (q + 1) * PAS_X, 396);
  // sous le clavier : quatre touches qui chargent, quatre qui sauvent ; le groupe en jeu est en blanc
  if (clavier) {
    [[0, T.commun.charger], [4, T.commun.sauver]].forEach(([de, nom]) => {
      const c = Object.keys(touches).some((q) => q >= de && q <= de + 3) ? '#fff' : '#6b6e77';
      const [x0, x1] = [toucheX(de) - 22, toucheX(de + 3) + 22];
      o.push(`<path d="M${x0} 628v12H${x1}v-12" fill="none" stroke="${c}" stroke-width="5"/>`, mot((x0 + x1) / 2, 674, nom, 34, c));
    });
  }
  return svg(1000, clavier ? 690 : 326, alt, o.join(''), clavier ? 'ai-facade' : 'ai-facade ai-coupee');
}
function svg(l, haut, alt, contenu, classe) {
  const boite = document.createElement('div');
  boite.innerHTML = `<svg class="${classe}" viewBox="0 0 ${l} ${haut}" role="img">${contenu}</svg>`;
  boite.firstChild.setAttribute('aria-label', alt);
  return boite.firstChild;
}
/* ---- les briques ---- */
const lu = (texte) => h('span', { class: 'ai-lu' }, texte);
const lettre = (l) => h('span', { class: 'ai-lettre', style: `--c:${BOUCLES[l]};color:${ENCRE[l]}` }, l);
// « Garde [SAVE] appuyé » : les crochets deviennent des touches
const phrase = (texte) => texte.split(/\[([^\]]+)\]/).map((p, i) => (i % 2 ? h('kbd', {}, p) : p)).filter(Boolean);
const faux = (texte, classe = '') => h('span', { class: `ai-faux ${classe}` }, texte);      // un bouton de KarMAC, dessiné

// une boucle (ou une case vide) ; `allume` : la case qui vient de changer
function carte(boucle, allume = false) {
  if (!boucle) return h('span', { class: 'ai-carte ai-vide' }, T.commun.vide);
  const [barres, couleur] = FORMES[boucle];
  return h('span', { class: `ai-carte${allume ? ' ai-allume' : ''}`, style: `--c:${couleur}` },
    h('span', { class: 'ai-barres', 'aria-hidden': 'true' }, ...barres.map((v) => h('i', { style: `--v:${v}` }))),
    h('b', {}, T.boucles[boucle]));
}
// les quatre cases ; `sous` : ce qui se dessine sous chacune
const quatre = (abcd, { allumees = '', sous } = {}) => h('ul', { class: 'ai-places' },
  ...[...'ABCD'].map((l, i) => h('li', {}, lettre(l), carte(abcd[i], allumees.includes(l)), sous?.(l) ?? null)));
// la chanson : des lignes numérotées, à ne pas confondre avec la réserve A à D
const ordre = (blocs) => h('ol', { class: 'ai-ordre' }, ...blocs.map(([l, n], i) => h('li', { style: `--n:${n};--c:${BOUCLES[l]}` }, h('span', { class: 'ai-rang' }, String(i + 1)), lettre(l), h('span', {}, `${T.commun.joue}${n}${T.commun.mesures}`))));
const ABBA = [['A', 4], ['B', 4], ['B', 4], ['A', 4]];
// les trois places : [nom ou null] ; `ouverte` : son rang ; `geste` : celle qu'on clique
const songs = (noms, ouverte, geste = -1) => h('ol', { class: 'ai-songs' }, ...noms.map((nom, i) => h('li', { class: [i === ouverte ? 'ai-ouverte' : '', i === geste ? 'ai-geste' : '', nom ? '' : 'ai-libre'].join(' ') },
  h('span', { class: 'ai-song' }, `SONG ${i + 1}`), h('b', {}, nom ?? T.commun.vide), i === ouverte || i === geste ? h('span', { class: 'ai-etat' }, i === ouverte ? T.commun.ouverte : T.commun.ouvrir) : null)));

// le FM-1 et son écran en grand
const dessin = (t, image, boutons, touches, potards) => h('div', { class: 'ai-dessin' },
  facade({ ecran: image, alt: t.facade, boutons, touches, potards }),
  h('img', { class: 'ai-ecran', src: `aide/${image}.png`, width: 240, height: 240, alt: t.ecran }));
const etape = (n, titre, boutons, contenu) => h('li', { class: 'ai-etape' }, n ? h('span', { class: 'ai-num', 'aria-hidden': 'true' }, String(n)) : null,
  h('div', { class: 'ai-dit' }, h('p', {}, n ? lu(`${T.commun.etape}${n} : `) : null, ...phrase(titre)),
    boutons ? h('ul', { class: 'ai-boutons' }, ...boutons.map((b) => h('li', {}, ...phrase(b)))) : null), contenu ?? null);
// une colonne : `dessins`, un par étape (ou rien) ; une seule étape, ou des cas au choix, se passent de numéro
const colonne = (cote, titre, etapes, dessins, numeros = etapes.length > 1) => h('section', { class: `ai-colonne ai-${cote}` }, h('h4', {}, titre),
  h(numeros ? 'ol' : 'ul', { class: `ai-etapes${numeros ? '' : ' ai-seule'}` }, ...etapes.map((e, i) => etape(numeros && i + 1, e.titre ?? e, e.boutons, dessins[i]))));
const deux = (t, mac, fm1) => h('div', { class: 'ai-deux' }, colonne('mac', T.commun.surMac, t.mac, mac, !t.cas && t.mac.length > 1), colonne('fm1', T.commun.surFm1, t.fm1, fm1));
const encart = ([fort, suite]) => h('p', { class: 'ai-encart' }, h('b', {}, ...phrase(fort)), ' ', ...phrase(suite));

/* ---- les pages ---- */
const _ = null;   // une case vide

function chanson(t) {
  const { noel, dark } = T.chansons;
  return [h('div', { class: 'ai-plan' },
    h('section', {}, h('h4', {}, t.songs), songs([noel, dark, _], 0)),
    h('div', { class: 'ai-dedans' },
      h('section', {}, h('h4', {}, t.boucles),
        h('div', { class: 'ai-atelier' },
          h('div', { class: 'ai-travail' }, h('b', {}, T.commun.taBoucle), carte('refrain'), h('p', {}, t.travail)),
          h('div', { class: 'ai-fleches' }, h('span', { class: 'ai-aller' }, T.commun.sauver), h('span', { class: 'ai-retour' }, T.commun.charger)),
          quatre(['couplet', 'refrain', _, _]))),
      h('section', { class: 'ai-piste' }, h('h4', {}, t.ordre), ordre(ABBA))))];
}

function jouer(t) {
  const bout = (signe, mot) => h('li', { class: 'ai-bout' }, h('span', { 'aria-hidden': 'true' }, signe), h('b', {}, mot));
  const dessins = [
    [[carte('refrain')], bout('↻', t.sansFin)],
    [[['A', 'couplet'], ['B', 'refrain'], ['B', 'refrain'], ['A', 'couplet']], bout('■', t.stop)],
    [[['A', 'couplet'], ['B', 'refrain'], ['B', 'refrain']], bout('↻', t.sansFin)],
  ];
  const vues = [h('img', { class: 'ai-ecran', src: 'aide/play.png', width: 240, height: 240, alt: t.modes[0].ecran }),
    h('img', { class: 'ai-ecran', src: 'aide/play-chanson.png', width: 240, height: 240, alt: t.modes[1].ecran }),
    facade({ ecran: 'chaine', alt: t.modes[2].facade, boutons: ['SAVE'], touches: { 0: 'A', 1: 'B' } })];
  return [h('ul', { class: 'ai-modes' }, ...t.modes.map((m, i) => h('li', {},
    h('header', {}, h('h4', {}, m.nom), h('span', { class: 'ai-mode' }, m.mode)),
    h('ol', { class: `ai-ruban${i === 2 ? ' ai-passage' : ''}` }, ...dessins[i][0].map((b) => h('li', {}, ...(Array.isArray(b) ? [lettre(b[0]), carte(b[1])] : [b]))), dessins[i][1]),
    h('p', { class: 'ai-fait' }, ...phrase(m.dit)),
    h('div', { class: 'ai-ou' }, h('h5', {}, T.commun.surMac), m.bouton ? faux(m.bouton, 'ai-geste') : h('p', {}, t.pasDeBouton)),
    h('div', { class: 'ai-ou' }, h('h5', {}, T.commun.surFm1), h('p', {}, ...phrase(m.geste))),
    vues[i])))];
}

const sousCase = (visee) => (l) => (l === visee ? faux(T.commun.sauverIci, 'ai-geste') : null);
function deuxieme(t) {
  return [deux(t,
    [quatre(['couplet', _, _, _], { sous: sousCase('A') }), _, quatre(['couplet', 'refrain', _, _], { sous: sousCase('B') })],
    [dessin(t.fm1[0], 'sauve-a', ['SAVE'], { 4: 'A' }), _, dessin(t.fm1[2], 'sauve-b', ['SAVE'], { 5: 'B' })])];
}

function enchainer(t) {
  const ajouter = h('p', { class: 'ai-ajouter' }, T.commun.ajouter, ...[...'ABCD'].map((l) => h('span', { class: `ai-lettre${l < 'C' ? ' ai-geste' : ' ai-eteinte'}`, style: `--c:${BOUCLES[l]};color:${ENCRE[l]}` }, l)));
  return [deux(t,
    [h('div', { class: 'ai-ordonner' }, ajouter, ordre(ABBA)), faux(T.jouer.modes[1].bouton, 'ai-geste'), songs([T.chansons.noel, T.chansons.dark, _], 0)],
    [dessin(t.fm1[0], 'ordre', ['HOME', 'SAVE'], {}, ['KNOB 1', 'KNOB 2', 'KNOB 3', 'KNOB 4']), dessin(t.fm1[1], 'song-mode', ['OCT-', 'PLAY'], {}), dessin(t.fm1[2], 'songs-sauve', ['HOME', 'SAVE'], {}, ['KNOB 1', 'KNOB 4'])])];
}

function changer(t) {
  const { noel, dark } = T.chansons;
  return [deux(t,
    [faux('Chanson', 'ai-geste'), songs([noel, dark, _], 0, 1)],
    [dessin(t.fm1[0], 'songs', ['HOME', 'SAVE'], {}), dessin(t.fm1[1], 'songs-sauve', [], {}, ['KNOB 1', 'KNOB 4']), dessin(t.fm1[2], 'songs-charge', [], {}, ['KNOB 1', 'KNOB 3'])])];
}

function mettre(t) {
  const { noel, dark } = T.chansons;
  const ligne = (nom, vise, dedans) => h('li', {}, h('b', {}, nom), h('span', {}, T.commun.mettre), ...[1, 2, 3].map((n) => faux(String(n), n === vise ? 'ai-geste' : n === dedans ? 'ai-plein' : '')));
  return [deux(t,
    [_, h('div', { class: 'ai-envoi' }, h('ul', { class: 'ai-liste' }, ligne(noel, 0, 1), ligne(dark, 2)), songs([noel, dark, _], 0))],
    [dessin(t.fm1[0], 'songs', ['HOME', 'SAVE'], {})])];
}

function avant(t) {
  return [deux(t,
    [_, faux('Sauvegardes', 'ai-geste'), faux('Garder une version', 'ai-geste')],
    [dessin(t.fm1[0], 'charge-a', ['SAVE'], { 0: 'A' }), dessin(t.fm1[1], 'play', ['PLAY'], {})])];
}

// la clé sert au lien de « Chanson » (data-fiche) et au menu Aide du Mac (aide:<clé>)
const FICHES = [
  ['chanson', chanson],
  ['jouer', jouer],
  ['deuxieme', deuxieme],
  ['enchainer', enchainer],
  ['changer', changer],
  ['mettre', mettre],
  ['avant', avant],
];
// les pages d'avant, encore nommées par un lien ou un menu plus ancien
const ANCIENNES = { touches: 'deuxieme', revenir: 'avant', songs: 'chanson', autre: 'changer', ecran: 'chanson' };
const rangDe = (cle) => Math.max(0, FICHES.findIndex(([c]) => c === (ANCIENNES[cle] ?? cle)));

export function monter(racine, ctx) {
  feuille(new URL('./aide.css', import.meta.url));
  const m = menage();
  // Le bouton de la ligne du bas ; le lien de la popup « Chanson » porte le même popovertarget et son data-fiche.
  const bouton = h('button', { type: 'button', class: 'ai-bouton', popovertarget: ID, popovertargetaction: 'show' }, T.fenetre.bouton);
  racine.append(bouton);

  const onglets = FICHES.map(([cle], i) => h('button', {
    type: 'button', role: 'tab', id: `ai-o-${cle}`, class: 'ai-onglet', 'aria-selected': String(i === 0), tabindex: i ? -1 : 0, 'data-onglet': cle,
    onclick: () => choisir(i),
  }, T[cle].onglet));
  // construites à la première ouverture : leurs images ne pèsent pas sur le démarrage
  const panneaux = FICHES.map(([cle], i) => h('div', { role: 'tabpanel', class: `ai-fiche ai-f-${cle}`, id: `ai-p-${cle}`, 'aria-labelledby': `ai-o-${cle}`, tabindex: 0, hidden: i > 0 }));
  let rang = 0;
  let construites = false;
  function construire() {
    if (construites) return;
    construites = true;
    FICHES.forEach(([cle, faire], i) => panneaux[i].append(
      h('header', { class: 'ai-tete' }, h('h3', {}, T[cle].titre), T[cle].sous ? h('p', {}, T[cle].sous) : null), ...faire(T[cle]), encart(T[cle].fin)));
  }
  function choisir(i, focus = false) {
    construire();
    rang = (i + FICHES.length) % FICHES.length;
    onglets.forEach((o, k) => {
      o.setAttribute('aria-selected', String(k === rang));
      o.tabIndex = k === rang ? 0 : -1;
      o.toggleAttribute('autofocus', k === rang);
      panneaux[k].hidden = k !== rang;
    });
    panneaux[rang].scrollTop = 0;
    if (focus) onglets[rang].focus();
  }

  const boite = h('dialog', { id: ID, class: 'ai-fenetre', popover: 'auto', 'aria-labelledby': 'ai-titre' },
    h('header', {}, h('h2', { id: 'ai-titre' }, T.fenetre.titre), h('p', {}, T.fenetre.sous),
      h('button', { type: 'button', class: 'btn mini ai-fermer', popovertarget: ID, popovertargetaction: 'hide', 'aria-label': T.fenetre.fermer }, '×')),
    h('div', { class: 'ai-corps' },
      h('div', { class: 'ai-onglets', role: 'tablist', 'aria-orientation': 'vertical', 'aria-label': T.fenetre.onglets }, ...onglets),
      h('div', { class: 'ai-panneaux' }, ...panneaux)));
  document.body.append(boite);

  // Flèches : d'une page à l'autre. Haut et bas restent au défilement quand le focus est dans la page.
  m.ecouter(boite, 'keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const liste = e.target.closest('[role="tablist"]');
    const d = e.key === 'ArrowRight' || (liste && e.key === 'ArrowDown') ? 1
      : e.key === 'ArrowLeft' || (liste && e.key === 'ArrowUp') ? -1 : 0;
    if (d) choisir(rang + d, true);
    else if (liste && (e.key === 'Home' || e.key === 'End')) choisir(e.key === 'Home' ? 0 : FICHES.length - 1, true);
    else return;
    e.preventDefault();
  });
  // Avant que le navigateur n'ouvre la fenêtre : la bonne page.
  m.ecouter(document, 'click', (e) => {
    const b = e.target.closest?.(`[popovertarget="${ID}"][popovertargetaction="show"]`);
    if (!b) return;
    retour = b;
    choisir(rangDe(b.dataset.fiche ?? 'chanson'));
  });
  // Ouverte par-dessus « Chanson », le navigateur ne rend pas le focus lui-même, et WebKit n'en donne pas à un bouton
  // cliqué : si le focus était dans l'aide à la fermeture, on le rend à ce qui l'a ouverte.
  let retour = null;
  let dedans = false;
  m.ecouter(boite, 'beforetoggle', (e) => { if (e.newState === 'closed') dedans = boite.contains(document.activeElement); });
  m.ecouter(boite, 'toggle', (e) => { if (e.newState === 'closed' && dedans) retour?.focus({ preventScroll: true }); });

  function ouvrir(cle) {
    if (document.querySelector('dialog:modal')) return;            // une question attend sa réponse
    if (cle) choisir(rangDe(cle));
    else choisir(rang);
    if (boite.matches(':popover-open')) { onglets[rang].focus(); return; }
    retour = document.activeElement;
    // ouverte par le menu du Mac par-dessus « Chanson » : `source` garde la popup ouverte dessous
    const source = document.querySelector('.mx-menu:popover-open .mx-fermer');
    boite.showPopover(source ? { source } : undefined);
  }
  m.ajouter(ctx.pont.sur('menu', ({ action }) => {
    if (action === 'aide') ouvrir();
    else if (action.startsWith('aide:')) ouvrir(action.slice(5));
  }));

  return { ouvrir, detruire() { m.finir(); boite.remove(); bouton.remove(); } };
}
