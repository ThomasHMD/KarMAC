// SPDX-License-Identifier: GPL-3.0-only
// Les phrases des pages d'aide, prouvées sur le jumeau (jamais la vraie machine) par leur effet : boucles comparées
// octet par octet, ordre relu, une mesure à la fois ; les messages d'écran sont comparés aux images de l'aide.
// Utilisé par aide.mjs ; seul : node essais/aide-gestes.mjs ; --images refait les écrans de ihm/aide/
import { readFile } from 'node:fs/promises';
import { crc32, deflateSync, inflateSync } from 'node:zlib';
import { createHash } from 'node:crypto';
import { creerCoeur, BOUTONS } from '../ihm/jumeau/coeur.js';
import { CMD, v14, u35, pack7, crc32 as crcObjet, lireObjets } from '../ihm/karma.js';
import { avecOrdre, lireOrdre, resumer } from '../ihm/chanson.js';
const [BPM, SYNC] = [0, 13];   // les réglages globaux « Tempo » et « Horloge MIDI » (catalogue.js)

const firmware = await readFile(new URL('../ihm/jumeau/karma-3.2.wasm', import.meta.url));
// Les touches du bas, de gauche à droite (rang parmi les 27 touches de la machine).
const BAS = [0, 2, 4, 6, 7, 9, 11, 12, 14, 16, 18, 19, 21, 23, 24, 26];
const [CA, CB, , , RA, RB, RC] = BAS;
const [PRESETS, KNOB1, KNOB2, KNOB3, KNOB4] = [2, 3, 4, 5, 6];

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
  const tap = (n, apres = 400) => { c.boutons(bit(n)); T(80); c.boutons(0); T(apres); };
  const touche = (k) => { c.touches(1 << k); T(120); c.touches(0); T(150); };
  const tenir = () => { c.boutons(bit('SAVE')); T(400); };
  const lacher = (apres = 500) => { c.boutons(0); T(apres); };
  const sv = (k, apres) => { tenir(); touche(k); lacher(apres); };
  const tourner = (role, n = 1, apres = 300) => { for (let i = 0; i < Math.abs(n); i++) { c.encodeur(role, Math.sign(n)); T(100); } T(apres); };
  const objet = async (id) => (await lireObjets(sx, { objets: [id] }))[0];
  const corps = async (id) => { const o = await objet(id); return o?.data ? Buffer.from(o.data, 'base64').subarray(76, 3812).toString('hex') : 'VIDE'; };
  const pareils = async (a, b) => await corps(a) === await corps(b);
  const ordre = async () => lireOrdre(await objet(1));
  // « Recommencer à la fin », écrit comme l'appli (objet 1, jumeau seulement)
  const recommencer = async (oui) => {
    const d = Buffer.from(avecOrdre(await objet(1), { ...(await ordre()), recommencer: oui }).data, 'base64');
    await sx(CMD.BK_PUT, [0, 1, ...u35(d.length), ...u35(crcObjet(d))]);
    for (let i = 0; i < d.length; i += 256) await sx(CMD.BK_PUT, [1, 1, ...u35(i), ...pack7(d.subarray(i, i + 256))]);
    await sx(CMD.BK_PUT, [2, 1]);
    T(500);
    return (await ordre()).recommencer === oui;
  };
  // l'horloge MIDI du Mac : 24 coups par temps pendant n mesures, une lettre par mesure
  const horloge = async (n) => {
    const coup = (await mesure()) / 96;
    let [s, du] = ['', 0];
    for (let i = 1; i <= n * 96; i++) {
      c.midi([0xF8]);
      for (du += coup; du >= c.DUREE; du -= c.DUREE) c.avancer(1, true);
      if (i % 96 === 48) s += c.joue() ? await laquelle() : '-';
    }
    return s;
  };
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
  return { c, T, bit, sx, tap, touche, tenir, lacher, sv, tourner, objet, corps, pareils, ordre, recommencer, horloge, tempo, resume, laquelle, changer, mesure, suite, deuxBoucles };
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
const MESSAGES = { 'AGAIN: A': 'b1a735e6017d', 'LOOP MODE': '39426142932c' };
const MODE = [40, 0, 85, 16];         // LOOP ou SONG, en haut de l'accueil
const LIGNES = [0, 42, 240, 180];    // les lignes de SONG et de SONGS

/* ---- les images de l'aide, refaites depuis le jumeau : node essais/aide-gestes.mjs --images ---- */
function png(px) {
  const l = Buffer.alloc(240 * 721);
  for (let y = 0; y < 240; y++) for (let x = 0; x < 240; x++) for (let k = 0; k < 3; k++) l[y * 721 + 1 + x * 3 + k] = px[(y * 240 + x) * 4 + k];
  const bloc = (type, d) => {
    const b = Buffer.alloc(12 + d.length);
    b.writeUInt32BE(d.length, 0); b.write(type, 4, 'latin1'); d.copy(b, 8); b.writeUInt32BE(crc32(b.subarray(4, 8 + d.length)), 8 + d.length);
    return b;
  };
  const tete = Buffer.alloc(13);
  tete.writeUInt32BE(240, 0); tete.writeUInt32BE(240, 4); tete[8] = 8; tete[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), bloc('IHDR', tete), bloc('IDAT', deflateSync(l, { level: 9 })), bloc('IEND', Buffer.alloc(0))]);
}

/* ---- les preuves : phrase de l'aide -> { ok, mesure } ---- */
export async function prouver({ releve, images } = {}) {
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
    return releve || images ? true : e === MESSAGES[nom];
  };
  // l'écran du jumeau est celui que l'aide montre (ou il le devient, avec --images)
  const comme = async (m, nom, zone) => {
    if (images) { await images(nom, png(m.c.ecran())); return true; }
    return montre(m, nom, zone);
  };

  /* ---- une deuxième boucle ---- */
  let m = await machine();
  const avant = await m.corps(0);
  const vide = await m.corps(2);
  m.tenir(); m.touche(RA);
  const saved = await comme(m, 'sauve-a', TITRE);
  m.lacher(2500);
  const autres = await Promise.all([3, 4, 5].map((i) => m.corps(i)));
  dit('Garde SAVE appuyé et tape cette touche.', saved && vide === 'VIDE' && await m.corps(2) === avant, '5e touche du bas SAVE tenu : SAVED A, A = ta boucle');
  dit('B, C et D restent vides tant que tu n’y as rien sauvé.', autres.every((x) => x === 'VIDE'), 'A sauvée : B, C et D vides');
  dit('Sauver ici copie ta boucle dans A, B, C ou D.', await m.corps(2) === avant && await m.corps(0) === avant, 'les deux identiques');
  // les sons, puis les notes, à l'arrêt ; les sons en jouant
  m.changer();
  const son = await m.corps(0);
  m.c.sysex(CMD.TRACK_STEP, [0, 4, 1, 67, 0, 0, 0, 0, 100, 0]); m.T(500);
  const note = await m.corps(0);
  m.tap('PLAY'); m.T(1500); m.changer(); m.T(4000); m.tap('PLAY'); m.T(2000);
  dit('Change ce que tu veux. A est à l’abri.', son !== avant && note !== son && await m.corps(0) !== note && await m.corps(2) === avant, 'son, note, son en jouant : A inchangée');
  m.tenir(); m.touche(RB);
  const savedB = await comme(m, 'sauve-b', TITRE);
  m.lacher(2500);
  dit('Garde SAVE appuyé et tape la suivante.', savedB && await m.pareils(0, 3) && await m.corps(2) === avant, '6e touche : SAVED B, B = ta boucle, A intacte');
  m.changer();
  const nouvelle = await m.corps(0);
  m.tenir(); m.touche(RA);
  const again = message(m, 'AGAIN: A');
  m.lacher(3500);
  dit('L’écran dit AGAIN ? Il y a déjà une boucle ici, rien n’est encore fait.', again && await m.corps(2) === avant, 'un appui sur une case prise : A inchangée, AGAIN: A');
  m.sv(RA, 3500);
  dit('Retape dans les 3 secondes pour la remplacer.', await m.corps(2) === avant, 'deux appuis séparés de plus de 3 s : A inchangée');
  m.tenir(); m.touche(RA); m.touche(RA); m.lacher(3000);
  dit('Retape dans les 3 secondes pour la remplacer.', await m.corps(2) === nouvelle, 'deux appuis rapprochés : A = ta boucle');

  /* ---- reprendre une boucle ---- */
  m = await machine();
  m.deuxBoucles();
  m.changer(2);
  const perdue = await m.corps(0);
  m.tenir(); m.touche(CA);
  const loaded = await comme(m, 'charge-a', TITRE);
  m.lacher(1500);
  const partout = await Promise.all([0, 2, 3, 4, 5].map((i) => m.corps(i)));
  dit('Pour reprendre la boucle A : garde SAVE appuyé et tape cette touche.', loaded && await m.pareils(0, 2), '1re touche : LOADED A, ta boucle = A');
  dit('Charger fait l’inverse : A, B, C ou D remplace ta boucle.', await m.pareils(0, 2), 'même mesure');
  dit('Sur le FM-1, charger remplace ta boucle sans rien demander.', !partout.includes(perdue) && await m.pareils(0, 2), 'charger A sans sauver : la boucle n’est plus nulle part');
  const muette = !m.c.joue();
  m.tap('PLAY'); m.T(1200);
  dit('Appuie sur PLAY. Charger ne lance pas la musique.', muette && m.c.joue(), 'arrêtée après LOADED A, PLAY la lance');
  dit('Au démarrage, c’est toujours ce mode.', await comme(m, 'play', MODE), 'machine qui vient de démarrer : LOOP en haut de l’accueil');
  m.tap('PLAY'); m.T(800);
  m.changer(3);
  const tenu = await m.corps(0);
  m.sv(RC, 2500); m.sv(CA, 1500);
  dit('Tu y tiens ? Sauve-la d’abord dans A, B, C ou D, là où c’est vide.', await m.corps(4) === tenu && await m.pareils(0, 2), 'sauvée dans C, puis A chargée : C la garde');

  /* ---- l'ordre de la chanson ---- */
  m = await machine();
  m.deuxBoucles();
  m.tap('HOME'); m.tap('SAVE');
  m.tourner(KNOB4, -4); m.tourner(KNOB4, 3);                                   // quatre lignes
  m.tourner(KNOB1, 2); m.tourner(KNOB2, -1);                                   // la troisième joue B
  m.tourner(KNOB1, 1); m.tourner(KNOB2, -3);                                   // la quatrième, A
  const pose = await m.ordre();
  const blocs = (o) => o.blocs.map((x) => `${'?ABCD'[x.partie]}${x.mesures}`).join(' ');
  const vu = await comme(m, 'ordre', LIGNES);
  m.tourner(KNOB3, 1);
  const allonge = await m.ordre();
  m.tourner(KNOB3, -1);
  dit('Écris l’ordre. Musique arrêtée : HOME, puis SAVE.', vu, 'écran SONG identique à ordre.png');
  const quatre = blocs(pose) === 'A4 B4 B4 A4' && blocs(allonge) === 'A4 B4 B4 A5';
  for (const quoi of ['KNOB 4 combien de lignes', 'KNOB 1 quelle ligne', 'KNOB 2 sa boucle', 'KNOB 3 ses mesures']) dit(quoi, quatre, `${blocs(pose)}, puis un cran de KNOB 3 : ${blocs(allonge)}`);
  m.tap('OCT-', 200);
  const enSongMode = await comme(m, 'song-mode', [0, 0, 240, 212]);
  m.T(2500);
  m.tap('PLAY');
  const enChanson = await comme(m, 'play-chanson', [0, 0, 150, 36]);
  const entendu = await m.suite(18);
  dit('Écoute-la : OCT−, l’écran dit SONG MODE, puis PLAY.', enSongMode && enChanson && /^A{3,4}B{8}A{4}/.test(entendu) && !m.c.joue(), `une lettre par mesure : ${entendu}, arrêtée à la fin`);
  dit('PLAY joue l’ordre une fois, puis s’arrête.', enChanson && /^A{3,4}B{8}A{4}/.test(entendu) && !m.c.joue(), 'PLAY sur la machine, sans horloge du Mac : arrêtée à la fin');
  // PLAY au milieu l'arrête aussi
  m.T(800); m.tap('PLAY'); m.T(3000);
  const partie = m.c.joue();
  m.tap('PLAY'); m.T(800);
  dit('PLAY joue l’ordre une fois, puis s’arrête.', partie && !m.c.joue(), 'PLAY au milieu : arrêtée');
  // les deux façons de ne jamais s'arrêter
  const coche = await m.recommencer(true);
  m.tap('PLAY');
  const sansFin = await m.suite(24);
  const encore = m.c.joue();
  m.tap('PLAY'); m.T(800);
  const pourquoi = '« Recommencer à la fin » est coché, ou c’est le Mac qui donne le tempo (Synchro).';
  dit(pourquoi, coche && encore && /^A{3,4}B{8}A{8}B/.test(sansFin), `coché : ${sansFin}`);
  const decoche = await m.recommencer(false);
  await m.sx(CMD.SET, [1, SYNC, ...v14(1)]); m.T(300);
  await m.horloge(1); m.c.midi([0xFA]);
  const parMac = await m.horloge(24);
  dit(pourquoi, decoche && /^A{4}B{8}A{8}B/.test(parMac), `décoché, départ MIDI et horloge du Mac : ${parMac}`);
  m.c.midi([0xFC]); await m.horloge(1);
  m.tap('PLAY', 0);
  const melange = await m.horloge(24);
  dit(pourquoi, !melange.includes('-') && /B{7,8}A{8}B/.test(melange), `PLAY sur la machine, horloge du Mac qui bat : ${melange}`);
  m.tap('PLAY'); m.T(800);
  await m.sx(CMD.SET, [1, SYNC, ...v14(0)]); m.T(500);
  dit('La chanson ne s’arrête jamais ?', true, 'les trois mesures ci-dessus');
  dit('Couplet, refrain, refrain, couplet : tu écris l’ordre, une fois pour toutes.', /^A{3,4}B{8}A{4}/.test(entendu), 'même mesure');
  dit('Une boucle peut y revenir.', blocs(pose) === 'A4 B4 B4 A4' && /^A{3,4}B{8}A{4}/.test(entendu), 'A et B, deux fois chacune');
  m.T(800);
  m.tap('HOME'); m.tap('SAVE'); m.tap('OCT-', 200);
  const loop = message(m, 'LOOP MODE');
  m.T(2500);
  const b0 = await m.laquelle();
  m.tap('PLAY');
  const seule = await m.suite(10);
  dit('Pour réentendre seulement ta boucle, refais HOME, SAVE, OCT−.', loop && new Set(seule).size === 1 && seule[0] === b0 && m.c.joue(), `ta boucle ${b0}, dix mesures : ${seule}`);
  dit('L’écran dit LOOP MODE.', loop, 'message relevé');
  dit('PLAY répète ta boucle, sans fin.', new Set(seule).size === 1 && seule[0] === b0 && m.c.joue(), `dix mesures, puis elle joue encore : ${seule}`);
  dit('Depuis SONG MODE, pour y revenir : HOME, SAVE, OCT−.', loop && new Set(seule).size === 1, 'depuis SONG MODE');
  m.tap('PLAY'); m.T(800);

  // la garder : HOME, deux fois SAVE, KNOB 1, KNOB 4 ; une autre la remplace, elle revient avec son ordre
  m.tap('HOME'); m.tap('SAVE'); m.tap('SAVE');
  m.tourner(KNOB1, -3); m.tourner(KNOB4, 1, 500); m.tourner(KNOB4, 1, 150);
  const gardee = await montre(m, 'songs-sauve', BANDEAU);
  m.T(3000);
  m.tap('HOME'); m.tap('SAVE'); m.tourner(KNOB1, 0); m.tourner(KNOB2, 1);
  const abimee = blocs(await m.ordre());
  m.tap('HOME'); m.tap('SAVE'); m.tap('SAVE'); m.tourner(KNOB3, 1, 500); m.tourner(KNOB3, 1, 3000);
  const rendue = blocs(await m.ordre());
  dit('Garde-la. Musique arrêtée : HOME, deux fois SAVE, KNOB 1 sur sa place, puis KNOB 4, deux crans à droite.', gardee && abimee !== rendue && rendue === 'A4 B4 B4 A4', `SAVED SONG 1 ; ordre changé en ${abimee}, repris : ${rendue}`);
  // REC fait quitter SONG MODE
  m.tap('HOME'); m.tap('SAVE'); m.tap('OCT-', 200);
  const chansonMode = await montre(m, 'song-mode', [74, 17, 150, 35]);
  m.T(2500); m.tap('HOME'); m.tap('REC'); m.touche(CA); m.T(2000);
  const prise = m.c.joue();
  m.tap('PLAY'); m.T(1500); m.tap('HOME'); m.tap('SAVE');
  const apresRec = prise && await montre(m, 'ordre', [74, 17, 150, 35]);
  dit('Musique arrêtée : HOME, SAVE, OCT−.', chansonMode, 'SONG MODE à l’écran');
  dit('Les mêmes touches reviennent en LOOP MODE, et REC aussi.', loop && apresRec, 'le même geste deux fois ; après une prise : LOOP MODE sur l’écran SONG');

  /* ---- une chaîne ---- */
  m = await machine();
  m.deuxBoucles();
  const objets = async () => Promise.all([1, 2, 3, 4, 5].map(async (i) => (await m.objet(i))?.data ?? ''));
  const avantChaine = await objets();
  m.tap('PLAY'); m.T(1000);
  m.tenir(); m.touche(CA); m.touche(CB); m.touche(CB); m.T(200);
  const chaine = await comme(m, 'chaine', TITRE);
  m.lacher(0);
  const tourne = await m.suite(13);
  dit('Pendant que ça joue : garde SAVE appuyé, tape A, B, B.', chaine && /ABBABBABB/.test(tourne), `CHAIN A B B à l’écran ; une lettre par mesure : ${tourne}`);
  m.tap('PLAY'); m.T(1500);
  const finie = !m.c.joue();
  m.tap('PLAY');
  const oublie = await m.suite(7);
  m.tap('PLAY'); m.T(800);
  dit('A, B, B jouent en rond. PLAY arrête et oublie la chaîne.', /ABBABBABB/.test(tourne) && finie && new Set(oublie).size === 1, `arrêtée par PLAY, relancée : ${oublie}`);
  dit('Pour la garder, fais une chanson.', (await objets()).every((d, i) => d === avantChaine[i]), 'rien d’écrit par la chaîne : l’ordre et A à D pareils, octet par octet');

  /* ---- SONG 1 à 3 ---- */
  m = await machine();
  m.deuxBoucles();
  const tout = async () => (await Promise.all([0, 2, 3, 4, 5].map((i) => m.corps(i)))).join('|');
  const ouvrirSongs = () => { m.tap('HOME'); m.tap('SAVE'); m.tap('SAVE'); };
  const deuxCrans = (k, apres = 3000) => { m.tourner(k, 1, 500); m.tourner(k, 1, apres); };
  // une deuxième chanson dans SONG 2, puis la première, ouverte, pas encore gardée
  const noel = await tout();
  ouvrirSongs(); deuxCrans(KNOB4);                                             // Soleil dans SONG 1, pour y revenir
  m.changer(2); m.tenir(); m.touche(RA); m.touche(RA); m.lacher(2500);
  const dark = await tout();
  ouvrirSongs(); m.tourner(KNOB1, 1); deuxCrans(KNOB4);                        // Orage dans SONG 2
  m.tourner(KNOB1, -1); deuxCrans(KNOB3);
  const revenue = await tout() === noel;
  m.changer(1);
  const retouchee = await tout();
  ouvrirSongs();
  dit('Musique arrêtée : HOME, puis deux fois SAVE.', revenue && await comme(m, 'songs', LIGNES), 'écran SONGS identique à songs.png');
  dit('Pour vérifier, musique arrêtée : HOME, puis deux fois SAVE.', await comme(m, 'songs', LIGNES), 'même écran');
  m.tourner(KNOB4, 1, 500); m.tourner(KNOB4, 1, 150);
  const garde = await comme(m, 'songs-sauve', BANDEAU);
  m.T(3000);
  m.tourner(KNOB1, 1); m.tourner(KNOB3, 1, 500); m.tourner(KNOB3, 1, 150);
  const charge = await comme(m, 'songs-charge', BANDEAU);
  m.T(3000);
  const autre = await tout();
  ouvrirSongs(); m.tourner(KNOB1, -3); deuxCrans(KNOB3);
  const retour = await tout();
  dit('Sauve ta chanson : KNOB 1 sur sa place, puis KNOB 4, deux crans à droite.', garde && retour === retouchee, 'SAVED SONG 1 ; ce qui a été gardé ressort à l’identique');
  dit('Ouvre l’autre : KNOB 1 sur sa place, puis KNOB 3, deux crans à droite.', charge && autre === dark, 'LOADED SONG 2 ; ta boucle et A à D sont celles de l’autre chanson');
  m.changer(1);
  const oubliee = await tout();
  ouvrirSongs(); m.tourner(KNOB1, 1); deuxCrans(KNOB3); ouvrirSongs(); m.tourner(KNOB1, -3); deuxCrans(KNOB3);
  dit('ouvrir une chanson remplace celle qui est ouverte. Laisse KNOB 2 tranquille : il efface la place.', await tout() === retouchee && oubliee !== retouchee, 'sans la garder : le dernier changement a disparu');
  // KNOB 2 : la place vidée ne se charge plus, la chanson ouverte ne bouge pas
  ouvrirSongs(); m.tourner(KNOB1, 2); deuxCrans(KNOB4);
  const troisieme = await tout();
  m.changer(2);
  const avantVide = await tout();
  ouvrirSongs(); m.tourner(KNOB1, 2); m.tourner(KNOB2, 1, 500); m.tourner(KNOB2, 1, 3000); deuxCrans(KNOB3);
  dit('Laisse KNOB 2 tranquille : il efface la place.', troisieme !== avantVide && await tout() === avantVide, 'SONG 3 sauvée, puis KNOB 2 de deux crans : elle ne se charge plus');
  // trois places, trois contenus
  m.changer(3);
  const s3 = await tout();
  ouvrirSongs(); m.tourner(KNOB1, 2); deuxCrans(KNOB4);
  const sortir = async (n) => { ouvrirSongs(); m.tourner(KNOB1, -3); m.tourner(KNOB1, n - 1); deuxCrans(KNOB3); return tout(); };
  const [r1, r2, r3] = [await sortir(1), await sortir(2), await sortir(3)];
  dit('Trois chansons, quatre boucles dans chacune', r1 === retouchee && r2 === dark && r3 === s3 && new Set([r1, r2, r3]).size === 3, 'trois contenus gardés puis repris, chacun à sa place');

  return { preuves, vues };
}

if (process.argv[1]?.endsWith('aide-gestes.mjs')) {
  const ecrans = process.argv.indexOf('--ecrans');
  const images = process.argv.includes('--images') && (async (nom, octets) => { const { writeFile } = await import('node:fs/promises'); await writeFile(new URL(`../ihm/aide/${nom}.png`, import.meta.url), octets); });
  const { preuves, vues } = await prouver({ releve: ecrans > 0, images });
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
