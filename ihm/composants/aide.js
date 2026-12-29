// SPDX-License-Identifier: GPL-3.0-only
// L'aide : les gestes sur le FM-1, en huit pages dessinées. Une fenêtre qui ne parle jamais à la
// machine : façade dessinée, écrans relevés sur le jumeau (../aide/*.png), texte vrai.
import { feuille, h, menage } from './jeu-commun.js';

/* ============================================================================================================
   TOUS LES TEXTES DE L'AIDE, et rien d'autre : une correction se fait ici.
   Les phrases sur les gestes du FM-1 sont aussi prouvées sur le jumeau (essais/aide-gestes.mjs) : en changer une
   fait tomber essais/aide.mjs tant que la preuve n'a pas suivi.
   ============================================================================================================ */
const T = {
  fenetre: { bouton: 'Aide', titre: 'Aide', sous: 'Les gestes sur le FM-1.', fermer: 'Fermer', onglets: 'Les pages' },
  commun: {
    entends: 'Tu entends', prete: 'Prête, mais ne joue pas', vide: 'vide', allume: 'vient de changer',
    dansFm1: 'Dans le FM-1', surMac: 'Sur le Mac', rien: 'rien', bouton: 'Bouton : ', etape: 'Étape ', suite: '…',
    charger: 'CHARGER', sauver: 'SAUVER', charger4: 'CHARGER : les quatre premières touches du bas', sauver4: 'SAUVER : les quatre suivantes',
  },
  boucles: { couplet: 'couplet', refrain: 'refrain', pont: 'pont', fin: 'fin', intro: 'intro', montee: 'montée' },
  chansons: { noel: 'Soleil', dark: 'Orage' },

  chanson: {
    onglet: 'Une chanson', titre: 'Une chanson, quatre boucles', sous: 'A, B, C, D : à quoi ça sert.',
    fin: ['A, B, C et D sont les boucles d’UNE chanson.', 'Une autre chanson a son A, son B, son C et son D à elle.'],
  },
  touches: {
    onglet: 'Huit touches', titre: 'Huit touches à connaître', sous: 'Garde SAVE appuyé, et tape une touche du bas.',
    facade: 'Le FM-1 : SAVE est allumé. Les quatre premières touches du bas, A B C D, chargent ; les quatre suivantes, A B C D, sauvent.',
    gestes: [
      ['SAUVER dans A', 'SAVED A', 'Ta boucle est copiée dans A.', 'Ensuite A est à l’abri : elle ne bouge plus.'],
      ['CHARGER A', 'LOADED A', 'A remplace ta boucle. Appuie sur PLAY pour l’entendre.', 'Ensuite tu es dans A : tant que ça joue, tes changements vont dans A.'],
    ],
    fin: ['Charger remplace ta boucle sans rien demander.', 'Tu y tiens ? Sauve-la d’abord.'],
  },
  deuxieme: {
    onglet: 'Une deuxième boucle', titre: 'J’ai une boucle, j’en veux une deuxième', sous: 'Sans perdre la première.',
    cases: [
      { titre: 'Ta boucle te plaît : sauve-la dans A', sous: 'Garde SAVE appuyé et tape cette touche.', legende: 'SAVED A : c’est fait',
        facade: 'Le FM-1 : SAVE est allumé, et la touche A de SAUVER, cinquième du bas.', ecran: 'Écran du FM-1 : SAVED A.' },
      { titre: 'Change ce que tu veux', sous: 'Les notes, les sons, la batterie. A est à l’abri.' },
      { titre: 'La nouvelle te plaît : sauve-la dans B', sous: 'Garde SAVE appuyé et tape cette touche.', legende: 'SAVED B : c’est fait',
        facade: 'Le FM-1 : SAVE est allumé, et la touche B de SAUVER, sixième du bas.', ecran: 'Écran du FM-1 : SAVED B.' },
    ],
    fin: ['L’écran dit AGAIN ? La place est déjà prise, rien n’est encore fait.', 'Tape encore dans les 3 secondes pour remplacer, ou choisis une autre lettre.'],
  },
  revenir: {
    onglet: 'Revenir', titre: 'Je veux revenir au couplet', sous: 'Il est dans A. Là, tu travailles le refrain.',
    cases: [
      { titre: 'Sauve ton refrain dans B', sous: 'Sinon il est perdu. L’écran dit AGAIN ? B est prise : retape, ou prends C.', legende: 'Il faut lire SAVED B',
        facade: 'Le FM-1 : SAVE est allumé, et la touche B de SAUVER, sixième du bas.', ecran: 'Écran du FM-1 : SAVED B.' },
      { titre: 'Arrête avec PLAY, puis charge A', sous: 'Garde SAVE appuyé et tape cette touche, tout à gauche.', legende: 'LOADED A',
        facade: 'Le FM-1 : SAVE est allumé, et la touche A de CHARGER, première du bas.', ecran: 'Écran du FM-1 : LOADED A.' },
      { titre: 'Appuie sur PLAY', sous: 'Charger ne lance pas la musique.',
        facade: 'Le FM-1 : PLAY est allumé.', ecran: 'Écran d’accueil du FM-1 en lecture.' },
    ],
    fin: ['Tu es dans A : elle n’est plus à l’abri, tes changements vont dedans.', 'Pour une variante : sauve-la d’abord dans C (SAVED C), puis change.'],
  },
  enchainer: {
    onglet: 'Enchaîner', titre: 'Je veux les enchaîner', sous: 'Couplet, refrain, refrain, et ça recommence.',
    cases: [
      { titre: 'Sauve ta boucle, et fais jouer', sous: 'L’enchaînement va la remplacer. Rien ne joue ? Appuie sur PLAY.',
        facade: 'Le FM-1 : PLAY est allumé.', ecran: 'Écran d’accueil du FM-1 en lecture.' },
      { titre: 'Garde SAVE appuyé, tape A, puis B, puis B', sous: 'Ne lâche SAVE qu’après la dernière.', legende: 'CHAIN A B B',
        facade: 'Le FM-1 : SAVE est allumé, et les touches A et B de CHARGER, les deux premières du bas.', ecran: 'Écran du FM-1 : CHAIN A B B.' },
      { titre: 'Lâche SAVE : à la mesure suivante, tu entends' },
    ],
    fin: ['Musique arrêtée, chaque touche charge, sans rien enchaîner.', 'PLAY arrête et oublie l’enchaînement. Le refaire : PLAY, puis SAVE + A, B, B.'],
  },
  songs: {
    onglet: 'SONG 1 à 3', titre: 'Garder une chanson dans le FM-1', sous: 'Trois places : SONG 1, SONG 2, SONG 3.',
    cases: [
      { titre: 'Musique arrêtée, appuie deux fois sur SAVE', sous: 'KNOB 1 choisit la place : une vide (EMPTY), ou la sienne.', legende: 'SONGS',
        facade: 'Le FM-1 : SAVE et KNOB 1 sont allumés.', ecran: 'Écran du FM-1 : SONGS, les trois places.' },
      { titre: 'Garde ta chanson : KNOB 4', sous: 'Deux crans à droite, coup sur coup.', legende: 'SAVED SONG 1',
        facade: 'Le FM-1 : KNOB 4 est allumé.', ecran: 'Écran du FM-1 : SAVED SONG 1.' },
      { titre: 'Reprends-la plus tard : KNOB 3', sous: 'Deux crans à droite, coup sur coup.', legende: 'LOADED SONG 1',
        facade: 'Le FM-1 : KNOB 3 est allumé.', ecran: 'Écran du FM-1 : LOADED SONG 1.' },
    ],
    fin: ['Reprendre une chanson remplace celle en cours : garde-la d’abord.', 'KNOB 2 efface une place. N’y touche pas.'],
  },
  autre: {
    onglet: 'Une autre chanson', titre: 'Je veux commencer une autre chanson', sous: 'Sur le Mac, dans KarMAC : le bouton Chanson.',
    cases: [
      { titre: 'Garde celle que tu as', sous: 'Écris son nom, Soleil, puis clique.', bouton: 'Garder la chanson' },
      { titre: 'Repars de zéro', sous: 'Ta boucle, A, B, C et D se vident. Soleil est sur le Mac.', bouton: 'Nouvelle chanson' },
      { titre: 'Pour retrouver Soleil', sous: 'Garde Orage d’abord. Puis Charger, à côté de Soleil.', bouton: 'Charger' },
    ],
    fin: ['Charger remplace ta boucle, A, B, C et D dans le FM-1.', 'Un clic de trop ? ⌘Z remet la chanson d’avant.'],
  },
  ecran: {
    onglet: 'L’écran dit…', titre: 'L’écran dit…', sous: 'Ce que ça veut dire, et quoi faire.',
    messages: [
      ['SAVED A', 'Ta boucle est copiée dans A.', 'Rien à faire.'],
      ['AGAIN: A', 'A est déjà prise. Rien n’est fait.', 'Tape encore dans les 3 secondes pour la remplacer.'],
      ['LOADED A', 'A est chargée, mais ne joue pas.', 'Appuie sur PLAY.'],
      ['NEXT: B', 'Ça jouait : B arrive à la mesure suivante.', 'Rien à faire. Seul le tempo reste celui d’avant.'],
      ['EMPTY C', 'C est vide. Rien ne change.', 'Sauve d’abord une boucle dans C.'],
      ['STOP FIRST', 'Il faut arrêter la musique.', 'Appuie sur PLAY, puis recommence.'],
      ['SONG PLAYS', 'Une chanson entière est en train de jouer.', 'Appuie sur PLAY pour l’arrêter, puis recommence.'],
    ],
    fin: ['Avant d’éteindre : sauve ta boucle, arrête la musique, attends 5 secondes.', 'Si tu éteins pendant que ça joue, tes derniers SAVED sont perdus.'],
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
  pont: [[1, 1, 1, 4, 1, 1, 1, 4], '#9ae6e0'], fin: [[6, 5, 4, 3, 3, 2, 1, 1], '#f3d9a0'],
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
function facade({ ecran, alt, boutons = [], touches = {}, potards = [], gros = false }) {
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
  const groupes = !potards.length;
  if (groupes) {
    [[0, T.commun.charger], [4, T.commun.sauver]].forEach(([de, nom]) => {
      const c = gros || Object.keys(touches).some((q) => q >= de && q <= de + 3) ? '#fff' : '#6b6e77';
      const [x0, x1] = [toucheX(de) - 22, toucheX(de + 3) + 22];
      o.push(`<path d="M${x0} 628v12H${x1}v-12" fill="none" stroke="${c}" stroke-width="5"/>`, mot((x0 + x1) / 2, gros ? 680 : 672, nom, gros ? 38 : 32, c));
    });
  }
  return svg(1000, groupes ? 690 : 624, alt, o.join(''), 'ai-facade');
}
function svg(l, haut, alt, contenu, classe) {
  const boite = document.createElement('div');
  boite.innerHTML = `<svg class="${classe}" viewBox="0 0 ${l} ${haut}" role="img">${contenu}</svg>`;
  boite.firstChild.setAttribute('aria-label', alt);
  return boite.firstChild;
}
/* ---- les briques ---- */
const lu = (texte) => h('span', { class: 'ai-lu' }, texte);
const ecran = (nom, alt) => h('img', { class: 'ai-ecran', src: `aide/${nom}.png`, width: 240, height: 240, alt });
const lettre = (l) => h('span', { class: 'ai-lettre', style: `--c:${BOUCLES[l]};color:${ENCRE[l]}` }, l);

// une boucle (ou une place vide) ; `allume` : ce que la case vient de changer
function carte(boucle, allume = false) {
  if (!boucle) return h('span', { class: `ai-carte ai-vide${allume ? ' ai-allume' : ''}` }, T.commun.vide, allume ? lu(`, ${T.commun.allume}`) : null);
  const [barres, couleur] = FORMES[boucle];
  return h('span', { class: `ai-carte${allume ? ' ai-allume' : ''}`, style: `--c:${couleur}` },
    h('span', { class: 'ai-barres', 'aria-hidden': 'true' }, ...barres.map((v) => h('i', { style: `--v:${v}` }))),
    h('b', {}, T.boucles[boucle]), allume ? lu(`, ${T.commun.allume}`) : null);
}
// les quatre places ; `allumees` : les lettres qui viennent de changer
const places = (abcd, allumees = '') => h('ul', { class: 'ai-places' }, ...[...'ABCD'].map((l, i) => h('li', {}, lettre(l), carte(abcd[i], allumees.includes(l)))));
// la bande du bas d'une case : ce que tu entends, et A à D ; `change` : « E » pour ce que tu entends, ou une lettre
const bande = (entend, abcd, change = '', joue = true) => h('div', { class: 'ai-bande' },
  h('div', { class: `ai-entends${joue ? '' : ' ai-muette'}` }, h('p', {}, joue ? T.commun.entends : T.commun.prete), carte(entend, change.includes('E'))),
  places(abcd, change));
// le FM-1 et son écran en grand
const dessin = (t, image, boutons, touches, potards) => h('div', { class: 'ai-dessin' },
  facade({ ecran: image, alt: t.facade, boutons, touches, potards }),
  h('figure', {}, ecran(image, t.ecran), t.legende ? h('figcaption', {}, t.legende) : null));
// une case numérotée : titre, sous-titre, dessin, bande (trois rangs, alignés d'une case à l'autre)
const caseNumerotee = (n, t, milieu, bas) => h('li', { class: 'ai-case' },
  h('header', {}, h('span', { class: 'ai-num', 'aria-hidden': 'true' }, String(n)), h('h4', {}, lu(`${T.commun.etape}${n} : `), t.titre), t.sous ? h('p', {}, t.sous) : null),
  h('div', { class: 'ai-milieu' }, milieu ?? null),
  h('div', { class: 'ai-bas' }, bas ?? null));
const cases = (...liste) => h('ol', { class: 'ai-cases' }, ...liste);
const encart = ([fort, suite]) => h('div', { class: 'ai-encart' }, h('p', {}, h('b', {}, fort)), h('p', {}, suite));

/* ---- les huit pages ---- */
const _ = null;   // une place vide
const DEUX = ['couplet', 'refrain', _, _];

function chanson() {
  const boite = (nom, abcd) => h('section', { class: 'ai-chanson' }, h('h4', {}, nom), places(abcd));
  return [
    boite(T.chansons.noel, ['couplet', 'refrain', 'pont', 'fin']),
    boite(T.chansons.dark, ['intro', 'montee', _, _]),
  ];
}

function touches(t) {
  return [
    h('div', { class: 'ai-huit' }, facade({ ecran: 'range', alt: t.facade, boutons: ['SAVE'], gros: true, touches: Object.fromEntries([...'ABCDABCD'].map((l, i) => [i, l])) })),
    h('div', { class: 'ai-gestes' }, ...t.gestes.map(([titre, message, a, b]) => h('section', {}, h('h4', {}, titre), h('p', { class: 'ai-message' }, message), h('p', {}, a), h('p', {}, b)))),
  ];
}

function deuxieme(t) {
  const [un, deux, trois] = t.cases;
  return [cases(
    caseNumerotee(1, un, dessin(un, 'range', ['SAVE'], { 4: 'A' }), bande('couplet', ['couplet', _, _, _], 'A')),
    caseNumerotee(2, deux, _, bande('refrain', ['couplet', _, _, _], 'E')),
    caseNumerotee(3, trois, dessin(trois, 'range-b', ['SAVE'], { 5: 'B' }), bande('refrain', DEUX, 'B')))];
}

function revenir(t) {
  const [un, deux, trois] = t.cases;
  return [cases(
    caseNumerotee(1, un, dessin(un, 'range-b', ['SAVE'], { 5: 'B' }), bande('refrain', DEUX, 'B')),
    caseNumerotee(2, deux, dessin(deux, 'charge', ['SAVE'], { 0: 'A' }), bande('couplet', DEUX, 'E', false)),
    caseNumerotee(3, trois, dessin(trois, 'play', ['PLAY'], {}), bande('couplet', DEUX)))];
}

function enchainer(t) {
  const [un, deux, trois] = t.cases;
  const suite = h('ol', { class: 'ai-tour' },
    ...['couplet', 'refrain', 'refrain', 'couplet', 'refrain'].map((b) => h('li', {}, carte(b))),
    h('li', { class: 'ai-points' }, T.commun.suite));
  return [cases(
    caseNumerotee(1, un, dessin(un, 'play', ['PLAY'], {}), bande('couplet', DEUX)),
    caseNumerotee(2, deux, dessin(deux, 'chaine', ['SAVE'], { 0: 'A', 1: 'B' })),
    caseNumerotee(3, trois, suite))];
}

function songs(t) {
  const [un, deux, trois] = t.cases;
  return [cases(
    caseNumerotee(1, un, dessin(un, 'songs', ['SAVE'], {}, ['KNOB 1'])),
    caseNumerotee(2, deux, dessin(deux, 'song-gardee', [], {}, ['KNOB 4'])),
    caseNumerotee(3, trois, dessin(trois, 'song-reprise', [], {}, ['KNOB 3'])))];
}

function autre(t) {
  const { noel, dark } = T.chansons;
  const etat = (n, abcd, mac, { macAllume = '', fmAllume = '' } = {}) => {
    const c = t.cases[n];
    return caseNumerotee(n + 1, c,
      h('p', { class: 'ai-faux-bouton' }, lu(T.commun.bouton), c.bouton),
      h('div', { class: 'ai-machines' },
        h('section', {}, h('h5', {}, T.commun.dansFm1), places(abcd, fmAllume)),
        h('section', {}, h('h5', {}, T.commun.surMac), h('ul', { class: 'ai-mac' },
          ...mac.map((m) => h('li', { class: m === macAllume ? 'ai-allume' : '' }, m, m === macAllume ? lu(`, ${T.commun.allume}`) : null))))));
  };
  const quatre = ['couplet', 'refrain', 'pont', 'fin'];
  return [cases(
    etat(0, quatre, [noel], { macAllume: noel }),
    etat(1, [_, _, _, _], [noel], { fmAllume: 'ABCD' }),
    etat(2, quatre, [noel, dark], { fmAllume: 'ABCD' }))];
}

function messages(t) {
  return [h('dl', { class: 'ai-messages' }, ...t.messages.map(([message, sens, faire]) => h('div', {},
    h('dt', {}, message), h('dd', {}, h('b', {}, sens), h('span', {}, faire)))))];
}

// la clé sert au lien de « Chanson » (data-fiche) et au menu Aide du Mac (aide:<clé>)
const FICHES = [
  ['chanson', chanson],
  ['touches', touches],
  ['deuxieme', deuxieme],
  ['revenir', revenir],
  ['enchainer', enchainer],
  ['songs', songs],
  ['autre', autre],
  ['ecran', messages],
];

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
      h('header', { class: 'ai-tete' }, h('h3', {}, T[cle].titre), h('p', {}, T[cle].sous)), ...faire(T[cle]), encart(T[cle].fin)));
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
    choisir(Math.max(0, FICHES.findIndex(([cle]) => cle === (b.dataset.fiche ?? 'chanson'))));
  });
  // Ouverte par-dessus « Chanson », le navigateur ne rend pas le focus lui-même, et WebKit n'en donne pas à un bouton
  // cliqué : si le focus était dans l'aide à la fermeture, on le rend à ce qui l'a ouverte.
  let retour = null;
  let dedans = false;
  m.ecouter(boite, 'beforetoggle', (e) => { if (e.newState === 'closed') dedans = boite.contains(document.activeElement); });
  m.ecouter(boite, 'toggle', (e) => { if (e.newState === 'closed' && dedans) retour?.focus({ preventScroll: true }); });

  function ouvrir(cle) {
    if (document.querySelector('dialog:modal')) return;            // une question attend sa réponse
    if (cle) choisir(Math.max(0, FICHES.findIndex(([c]) => c === cle)));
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
