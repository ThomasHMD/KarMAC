// SPDX-License-Identifier: GPL-3.0-only
// Les phrases des pages d'aide, prouvées sur le jumeau (jamais la vraie machine) par leur effet : boucles comparées
// octet par octet, ordre relu, une mesure à la fois ; les messages d'écran sont comparés aux images de l'aide.
// Utilisé par aide.mjs ; seul : node essais/aide-gestes.mjs
import { readFile } from 'node:fs/promises';
import { inflateSync } from 'node:zlib';
import { createHash } from 'node:crypto';
import { creerCoeur, BOUTONS } from '../ihm/jumeau/coeur.js';
import { CMD, v14, lireObjets } from '../ihm/karma.js';
import { lireOrdre, resumer } from '../ihm/chanson.js';
const BPM = 0;   // le réglage global « Tempo » (catalogue.js)

const firmware = await readFile(new URL('../ihm/jumeau/karma-3.2.wasm', import.meta.url));
// Les touches du bas, de gauche à droite (rang parmi les 27 touches de la machine).
const BAS = [0, 2, 4, 6, 7, 9, 11, 12, 14, 16, 18, 19, 21, 23, 24, 26];
const [CA, CB, CC, , RA, RB] = BAS;
const [PRESETS, KNOB1, , KNOB3, KNOB4] = [2, 3, 4, 5, 6];

/* ---- la machine d'essai ---- */
async function machine() {
  const c = await creerCoeur(firmware);
  const bit = (n) => 1 << BOUTONS.indexOf(n);
  const T = (ms) => c.avancer(Math.max(1, Math.round(ms / c.DUREE)), true);
  const sx = async (cmd, a) => c.sysex(cmd, a).reponse;
  T(3000);
  // une note dans la piste 1 : une boucle qui n'est pas vide
  c.sysex(CMD.TRACK_STEP, [0, 0, 1, 60, 0, 0, 0, 0, 100, 0]);
  T(500);
  const tap = (n) => { c.boutons(bit(n)); T(80); c.boutons(0); T(400); };
  const touche = (k) => { c.touches(1 << k); T(120); c.touches(0); T(150); };
  const tenir = () => { c.boutons(bit('SAVE')); T(400); };
  const lacher = (apres = 500) => { c.boutons(0); T(apres); };
  const sv = (k, apres) => { tenir(); touche(k); lacher(apres); };
  const tourner = (role, n = 1, apres = 300) => { for (let i = 0; i < Math.abs(n); i++) { c.encodeur(role, Math.sign(n)); T(100); } T(apres); };
  const objet = async (id) => (await lireObjets(sx, { objets: [id] }))[0];
  const corps = async (id) => { const o = await objet(id); return o?.data ? Buffer.from(o.data, 'base64').subarray(76, 3812).toString('hex') : 'VIDE'; };
  const pareils = async (a, b) => await corps(a) === await corps(b);
  const ordre = async () => lireOrdre(await objet(1));
  const tempo = async (v) => { await sx(CMD.SET, [1, BPM, ...v14(v)]); T(500); };
  const resume = async () => resumer(await objet(0));
  // ta boucle : la place (A ou B) qui lui est identique
  const laquelle = async () => (await pareils(0, 2) ? 'A' : await pareils(0, 3) ? 'B' : '?');
  // PRESETS sur l'accueil : un changement dans ta boucle (le son de la piste choisie)
  const changer = (n = 1) => { tap('HOME'); tourner(PRESETS, n, 700); };
  const mesure = async () => (60000 / (await resume()).bpm) * 4;
  // une lettre par mesure, prise au milieu de chacune
  const suite = async (n) => { const d = await mesure(); let s = ''; for (let i = 0; i < n; i++) { T(d); s += await laquelle(); } return s; };
  // A et B différentes, B chargée ; lecture arrêtée
  const deuxBoucles = () => { sv(RA, 2500); changer(); sv(RB, 2500); };
  return { c, T, bit, sx, tap, touche, tenir, lacher, sv, tourner, objet, corps, pareils, ordre, tempo, resume, laquelle, changer, mesure, suite, deuxBoucles };
}

/* ---- les images de l'aide : PNG RVB ou RVBA, 8 bits ---- */
async function image(nom) {
  const b = await readFile(new URL(`../ihm/aide/${nom}.png`, import.meta.url));
  let i = 8;
  let canaux = 4;
  const donnees = [];
  while (i < b.length) {
    const n = b.readUInt32BE(i);
    const type = b.toString('latin1', i + 4, i + 8);
    if (type === 'IHDR') canaux = b[i + 17] === 2 ? 3 : 4;
    if (type === 'IDAT') donnees.push(b.subarray(i + 8, i + 8 + n));
    i += 12 + n;
  }
  const brut = inflateSync(Buffer.concat(donnees));
  const l = 240 * canaux;
  const px = Buffer.alloc(l * 240);
  for (let y = 0; y < 240; y++) {
    const f = brut[y * (l + 1)];
    for (let x = 0; x < l; x++) {
      const g = x >= canaux ? px[y * l + x - canaux] : 0;
      const h = y ? px[(y - 1) * l + x] : 0;
      const d = y && x >= canaux ? px[(y - 1) * l + x - canaux] : 0;
      const p = g + h - d;
      const paeth = Math.abs(p - g) <= Math.abs(p - h) && Math.abs(p - g) <= Math.abs(p - d) ? g : Math.abs(p - h) <= Math.abs(p - d) ? h : d;
      px[y * l + x] = brut[y * (l + 1) + 1 + x] + [0, g, h, (g + h) >> 1, paeth][f];
    }
  }
  return (x, y) => [px[y * l + x * canaux], px[y * l + x * canaux + 1], px[y * l + x * canaux + 2]];
}
// Le message à côté de « SONG ».
const TITRE = [74, 17, 200, 35];
const BANDEAU = [0, 194, 240, 212];
function empreinte(m, [x0, y0, x1, y1]) {
  const p = m.c.ecran();
  const h = createHash('sha1');
  for (let y = y0; y < y1; y++) h.update(p.subarray((y * 240 + x0) * 4, (y * 240 + x1) * 4));
  return h.digest('hex').slice(0, 12);
}
async function montre(m, nom, [x0, y0, x1, y1]) {
  const p = m.c.ecran();
  const i = await image(nom);
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) if (i(x, y).some((v, k) => Math.abs(v - p[(y * 240 + x) * 4 + k]) > 2)) return false;
  }
  return true;
}
// Messages sans image dans l'aide : empreinte de la zone, relevée sur l'écran relu à l'œil (--ecrans les écrit).
const MESSAGES = { 'EMPTY C': '45bf3f99e8c5', 'SONG PLAYS': '76e666c955eb', 'AGAIN: A': 'b1a735e6017d', 'NEXT: B': 'e7f754f5d55a' };

/* ---- les preuves : phrase de l'aide -> { ok, mesure } ---- */
export async function prouver({ releve } = {}) {
  const preuves = new Map();
  const vues = {};
  // une phrase peut demander plusieurs mesures : toutes doivent passer
  const dit = (phrase, ok, mesure) => {
    const avant = preuves.get(phrase);
    preuves.set(phrase, { ok: (avant?.ok ?? true) && Boolean(ok), mesure: avant ? `${avant.mesure} ; ${mesure}` : mesure });
  };
  const message = (m, nom) => {
    const e = empreinte(m, TITRE);
    vues[nom] = { empreinte: e, ecran: m.c.ecran() };
    return releve ? true : e === MESSAGES[nom];
  };

  /* ---- une deuxième boucle ---- */
  let m = await machine();
  const avant = await m.corps(0);
  const vide = await m.corps(2);
  m.tenir(); m.touche(RA);
  const saved = await montre(m, 'range', TITRE);
  m.lacher(2500);
  dit('Garde SAVE appuyé et tape cette touche.', vide === 'VIDE' && await m.corps(2) === avant, '5e touche du bas SAVE tenu : A = ta boucle');
  dit('SAVED A : c’est fait', saved && await m.corps(2) === avant, 'message identique à range.png');
  dit('Ta boucle est copiée dans A.', await m.corps(2) === avant && await m.corps(0) === avant, 'les deux identiques');
  // les sons, puis les notes, à l'arrêt ; les sons en jouant
  m.changer();
  const son = await m.corps(0);
  m.c.sysex(CMD.TRACK_STEP, [0, 4, 1, 67, 0, 0, 0, 0, 100, 0]); m.T(500);
  const note = await m.corps(0);
  m.tap('PLAY'); m.T(1500); m.changer(); m.T(4000); m.tap('PLAY'); m.T(2000);
  dit('Les notes, les sons, la batterie. A est à l’abri.', son !== avant && note !== son && await m.corps(0) !== note && await m.corps(2) === avant, 'son, note, son en jouant : A inchangée');
  m.tenir(); m.touche(RB);
  const savedB = await montre(m, 'range-b', TITRE);
  m.lacher(2500);
  dit('Garde SAVE appuyé et tape cette touche.', await m.pareils(0, 3) && await m.corps(2) === avant, '6e touche : B = ta boucle, A intacte');
  dit('SAVED B : c’est fait', savedB, 'message identique à range-b.png');
  m.changer();
  const nouvelle = await m.corps(0);
  m.tenir(); m.touche(RA);
  const again = message(m, 'AGAIN: A');
  m.lacher(3500);
  dit('L’écran dit AGAIN ? La place est déjà prise, rien n’est encore fait.', again && await m.corps(2) === avant, 'un appui sur une place prise : A inchangée, AGAIN: A');
  dit('A est déjà prise. Rien n’est fait.', again && await m.corps(2) === avant, 'même mesure');
  m.sv(RA, 3500);
  dit('Tape encore dans les 3 secondes pour la remplacer.', await m.corps(2) === avant, 'deux appuis séparés de plus de 3 s : A inchangée');
  m.tenir(); m.touche(RA); m.touche(RA); m.lacher(3000);
  dit('Tape encore dans les 3 secondes pour la remplacer.', await m.corps(2) === nouvelle, 'deux appuis rapprochés : A = ta boucle');
  dit('Tape encore dans les 3 secondes pour remplacer, ou choisis une autre lettre.', await m.corps(2) === nouvelle, 'remplacée');
  m.changer();
  m.tenir(); m.touche(RA); m.touche(BAS[6]); m.lacher(2500);
  dit('Tape encore dans les 3 secondes pour remplacer, ou choisis une autre lettre.', await m.corps(2) === nouvelle && await m.pareils(0, 4), 'AGAIN sur A, puis C : sauvée dans C, A intacte');

  /* ---- revenir à une boucle ---- */
  m = await machine();
  m.deuxBoucles();
  m.changer(2);
  const perdue = await m.corps(0);
  m.tenir(); m.touche(CA);
  const loaded = await montre(m, 'charge', TITRE);
  m.lacher(1500);
  const partout = await Promise.all([0, 2, 3, 4, 5].map((i) => m.corps(i)));
  dit('Sinon il est perdu.', !partout.includes(perdue) && await m.pareils(0, 2), 'charger A sans sauver : la boucle n’est plus nulle part');
  dit('Garde SAVE appuyé et tape cette touche, tout à gauche.', await m.pareils(0, 2), '1re touche : ta boucle = A');
  dit('LOADED A', loaded, 'message identique à charge.png');
  dit('Charger ne lance pas la musique.', !m.c.joue(), 'lecture toujours arrêtée');
  dit('Prête, mais ne joue pas', !m.c.joue(), 'même mesure');
  dit('A est chargée, mais ne joue pas.', !m.c.joue(), 'même mesure');
  m.tap('PLAY');
  dit('Appuie sur PLAY', m.c.joue(), 'PLAY : la machine joue');
  dit('Appuie sur PLAY.', m.c.joue(), 'même mesure');
  const a0 = await m.corps(2);
  m.T(1500); m.changer(); m.T(6000);
  dit('Tu es dans A : elle n’est plus à l’abri, tes changements vont dedans.', await m.corps(2) !== a0 && await m.pareils(0, 2), 'changer en jouant : A suit ta boucle');
  dit('Ensuite tu es dans A : tant que ça joue, tes changements vont dans A.', await m.corps(2) !== a0 && await m.pareils(0, 2), 'même mesure');

  /* NEXT: B, au tempo d'avant */
  m = await machine();
  await m.tempo(90);
  m.sv(RA, 2500); m.changer();
  await m.tempo(140);
  m.sv(RB, 2500); m.sv(CA, 2000);
  const lent = (await m.resume()).bpm;
  m.tap('PLAY');
  const d = await m.mesure();
  m.T(d * 1.3);
  m.tenir(); m.touche(CB);
  const next = message(m, 'NEXT: B');
  const tout_de_suite = await m.laquelle();
  m.lacher(0);
  let attente = 0;
  while (attente < d * 1.2) { m.T(100); attente += 100; }
  const apres = await m.resume();
  const b = resumer(await m.objet(3));
  dit('Ça jouait : B arrive à la mesure suivante.', next && m.c.joue() && tout_de_suite === 'A' && JSON.stringify(apres.pistes) === JSON.stringify(b.pistes), `encore A à l’appui, B au plus ${Math.round(d * 1.2)} ms après`);
  dit('Rien à faire. Seul le tempo reste celui d’avant.', lent === 90 && b.bpm === 140 && apres.bpm === 90, `A à ${lent}, B sauvée à ${b.bpm}, B chargée en jouant : ${apres.bpm}`);

  /* place vide */
  m = await machine();
  m.sv(RA, 2500);
  const p0 = await m.corps(0);
  m.tenir(); m.touche(CC);
  const videC = message(m, 'EMPTY C');
  m.lacher(1000);
  dit('C est vide. Rien ne change.', videC && await m.corps(0) === p0 && !m.c.joue(), 'EMPTY C, ta boucle inchangée');
  m.changer();
  m.sv(BAS[6], 2500); m.changer(); m.sv(CC, 2000);
  dit('Sauve d’abord une boucle dans C.', await m.pareils(0, 4), 'C remplie puis chargée');

  /* ---- enchaîner ---- */
  m = await machine();
  m.deuxBoucles();
  m.tenir(); m.touche(CA);
  const un = await m.laquelle();
  m.touche(CB);
  const deux = await m.laquelle();
  m.touche(CB); m.lacher(1000);
  const calme = !m.c.joue();
  m.tap('PLAY');
  const sansChaine = await m.suite(5);
  m.tap('PLAY'); m.T(800);
  dit('Musique arrêtée, chaque touche charge, sans rien enchaîner.', calme && un === 'A' && deux === 'B' && sansChaine === 'BBBBB', `à l’arrêt A puis B chargées, rien ne joue ; ensuite PLAY : ${sansChaine}`);
  m.sv(CA, 1500);
  m.tap('PLAY');
  m.tenir(); m.touche(CA); m.touche(CB); m.touche(CB);
  const chaine = await montre(m, 'chaine', TITRE);
  m.lacher(0);
  const entendu = await m.suite(14);
  const forme = chaine && 'ABB'.repeat(8).includes(entendu.slice(1));
  dit('Ne lâche SAVE qu’après la dernière.', forme, `CHAIN A B B, puis ${entendu}`);
  dit('Garde SAVE appuyé, tape A, puis B, puis B', forme, 'même mesure');
  dit('CHAIN A B B', chaine, 'message identique à chaine.png');
  dit('Lâche SAVE : à la mesure suivante, tu entends', /ABBABB/.test(entendu), entendu);
  dit('Couplet, refrain, refrain, et ça recommence.', /ABBABBABB/.test(entendu), 'trois tours mesurés');
  m.tap('PLAY');
  const arret = !m.c.joue();
  m.T(800); m.tap('PLAY');
  const ensuite = await m.suite(6);
  dit('PLAY arrête et oublie l’enchaînement.', arret && new Set(ensuite).size === 1, `arrêt, relance : ${ensuite}`);
  m.tap('PLAY'); m.T(800);
  m.sv(CA, 1500); m.tap('PLAY');
  m.tenir(); m.touche(CA); m.touche(CB); m.touche(CB); m.lacher(0);
  const refait = await m.suite(10);
  dit('Le refaire : PLAY, puis SAVE + A, B, B.', 'ABB'.repeat(5).includes(refait.slice(1)), refait);

  /* ---- une chanson entière joue ---- */
  m = await machine();
  m.deuxBoucles();
  m.tap('HOME'); m.tap('SAVE'); m.tourner(KNOB4, -2); m.tap('OCT-'); m.tap('PLAY'); m.T(300);
  const enChanson = m.c.joue() && (await m.ordre()).blocs.length === 2;
  m.tenir(); m.touche(CB);
  const plays = message(m, 'SONG PLAYS');
  m.lacher(300);
  const refusee = await m.laquelle() === 'A';
  m.tap('PLAY');
  dit('Une chanson entière est en train de jouer.', enChanson && plays && refusee, 'SAVE + touche refusée : SONG PLAYS');
  const arretee = !m.c.joue();
  m.T(500); m.sv(CB, 1500);
  dit('Appuie sur PLAY pour l’arrêter, puis recommence.', arretee && await m.pareils(0, 3), 'PLAY arrête ; le même geste passe ensuite');

  /* ---- SONG 1 à 3 ---- */
  m = await machine();
  m.deuxBoucles();
  const tout = async () => (await Promise.all([0, 2, 3, 4, 5].map((i) => m.corps(i)))).join('|');
  const garde = await tout();
  const ouvrirSongs = () => { m.tap('HOME'); m.tap('SAVE'); m.tap('SAVE'); };
  ouvrirSongs();
  dit('Musique arrêtée, appuie deux fois sur SAVE', await montre(m, 'songs', [0, 0, 240, 40]), 'écran SONGS identique à songs.png');
  m.tourner(KNOB4, 1, 500); m.tourner(KNOB4, 1, 0);
  let gardeDit = false;          // le bandeau passe : on le guette
  for (let i = 0; i < 40 && !gardeDit; i++) { m.T(50); gardeDit = await montre(m, 'song-gardee', BANDEAU); }
  dit('SAVED SONG 1', gardeDit, 'bandeau identique à song-gardee.png');
  m.T(3000);
  m.changer(2); m.tenir(); m.touche(RA); m.touche(RA); m.lacher(2500);
  const change = await tout();
  ouvrirSongs();
  m.tourner(KNOB3, 1, 500); m.tourner(KNOB3, 1, 1500);
  const rendu = await tout();
  const revenu = rendu === garde && change !== garde;
  dit('Garde ta chanson : KNOB 4', gardeDit && revenu, 'ce qui a été gardé ressort à l’identique');
  dit('Reprends-la plus tard : KNOB 3', revenu, 'ta boucle et A à D identiques à ce qui était gardé');
  dit('Deux crans à droite, coup sur coup.', gardeDit && revenu, 'deux crans pour garder, deux pour reprendre');
  dit('Reprendre une chanson remplace celle en cours', revenu, 'ce qui avait été changé a disparu');
  const garder = async (place) => { ouvrirSongs(); m.tourner(KNOB1, -3); m.tourner(KNOB1, place - 1); m.tourner(KNOB4, 1, 500); m.tourner(KNOB4, 1, 3000); return tout(); };
  const sortir = async (place) => { ouvrirSongs(); m.tourner(KNOB1, -3); m.tourner(KNOB1, place - 1); m.tourner(KNOB3, 1, 500); m.tourner(KNOB3, 1, 3000); return tout(); };
  m.T(3000); m.changer(2);
  const s2 = await garder(2);
  m.changer(2);
  const s3 = await garder(3);
  const [r1, r2, r3] = [await sortir(1), await sortir(2), await sortir(3)];
  const places = r1 === garde && r2 === s2 && r3 === s3 && new Set([garde, s2, s3]).size === 3;
  dit('Trois places : SONG 1, SONG 2, SONG 3.', places, 'trois contenus gardés puis repris, chacun à sa place');
  dit('KNOB 1 choisit la place : une vide (EMPTY), ou la sienne.', places, 'même mesure');

  return { preuves, vues };
}

if (process.argv[1]?.endsWith('aide-gestes.mjs')) {
  const ecrans = process.argv.indexOf('--ecrans');
  const { preuves, vues } = await prouver({ releve: ecrans > 0 });
  let rates = 0;
  for (const [phrase, p] of preuves) { if (!p.ok) rates++; console.log(`${p.ok ? 'ok' : 'KO'}  ${phrase}  ::  ${p.mesure}`); }
  console.log(`\n${preuves.size - rates} phrases prouvées, ${rates} ratées`);
  if (ecrans > 0) {
    const { writeFile } = await import('node:fs/promises');
    for (const [n, v] of Object.entries(vues)) {
      console.log(n, v.empreinte);
      await writeFile(`${process.argv[ecrans + 1]}/${n.replace(/ /g, '-')}.rgba`, v.ecran);
    }
  }
  process.exitCode = rates ? 1 : 0;
}
