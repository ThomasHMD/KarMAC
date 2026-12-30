// SPDX-License-Identifier: GPL-3.0-only
// La chanson en WAV sans la jouer (ihm/jumeau/rendu.js) : longueur, blancs et texture, ordre, Mute, hasard, fin. Sous Node,
// avec des chansons bâties ici, sur les deux versions de KARMA.
//   node essais/rendu.mjs
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { setFlagsFromString } from 'node:v8';
import { runInNewContext } from 'node:vm';
import { creerCoeur } from '../ihm/jumeau/coeur.js';
import { TAUX, TRAMES_PAR_BLOC, creerRendu, enBase64, textureDe } from '../ihm/jumeau/rendu.js';
import { CMD, controlerProjet, emballerProjet, lireObjets, lireV14, v14 } from '../ihm/karma.js';
import { chanson } from './chansons.mjs';

setFlagsFromString('--expose-gc');
const vider = runInNewContext('gc');                    // la mémoire vraiment tenue, sans les restes
const tenue = () => { vider(); return process.memoryUsage().arrayBuffers; };

let ok = 0;
let ko = 0;
const verifier = (quoi, vrai, detail = '') => {
  if (vrai) ok++;
  else { ko++; console.log(`✗   ${quoi} ${detail}`); }
};

/* ---- mesurer un son (Int16Array stéréo) : de `a` à `b` secondes ---- */
const tranche = (s, a, b) => s.subarray(2 * Math.round(a * TAUX), 2 * Math.round(b * TAUX));
const dB = (s) => 10 * Math.log10(s.reduce((t, v) => t + v * v, 0) / Math.max(1, s.length) / 2 ** 30 + 1e-12);
const saut = (s) => { let m = 0; for (let i = 2; i < s.length; i++) m = Math.max(m, Math.abs(s[i] - s[i - 2])); return m; };
const passages = (s) => { let n = 0; for (let i = 2; i < s.length; i += 2) if ((s[i] < 0) !== (s[i - 2] < 0)) n++; return n; };
const muet = (s) => s.every((v) => v === 0);
const empreinte = (s) => createHash('sha1').update(new Uint8Array(s.buffer, s.byteOffset, s.byteLength)).digest('hex');
const duree = (s) => s.length / 2 / TAUX;

/* ---- retoucher une boucle (project_t, voir chanson.js) ---- */
const retoucher = (o, faire) => { const d = Uint8Array.from(controlerProjet(o)); faire(d, new DataView(d.buffer)); return emballerProjet(d, o.id); };
const avecTexture = (o, { src = 0, niveau = 100, couleur = 0, mouvement = 0, rythme = 2, quand = 0 }) => retoucher(o, (d, v) => {
  d[74] = (d[74] & 0x40) | 0x80 | src | (quand << 4);       // 0x40 : les envois de la batterie, pas à nous
  d[75] = rythme;
  v.setInt16(56, niveau | ((couleur + 64) << 7), true);
  v.setInt16(38, mouvement, true);
});
const avecParam = (o, piste, id, valeur) => retoucher(o, (d, v) => v.setInt16(76 + piste * 934 + 2 * id, valeur, true));
// ne garde que ces pas-là de ces pistes-là
const seulement = (o, garde) => retoucher(o, (d) => {
  for (let t = 0; t < 4; t++) for (let i = 0; i < 64; i++) if (!garde(t, i)) d.set(t === 3 ? Array(10).fill(0) : [0, 0, 0, 0, 0, 2, 0, 100, 0, 0], 76 + t * 934 + 134 + 10 * i);
});
const partout = (c, faire) => ({ ...c, boucle: { ...c.boucle, objet: faire(c.boucle.objet) }, parties: c.parties.map((p) => p && faire(p)) });
const LETTRE = { A: 0, B: 1, C: 2, D: 3 };

for (const [version, fichier] of [['3.2', 'karma-3.2.wasm'], ['3.1.6', 'karma.wasm']]) {
  const wasm = await readFile(new URL(`../ihm/jumeau/${fichier}`, import.meta.url));
  const dire = (quoi, vrai, detail) => verifier(`${version} : ${quoi}`, vrai, detail);
  // un FM-1 à qui l'on parle, pour ses réglages (objets 1, 6 à 10)
  const fm1 = async (gestes = () => {}) => {
    const x = await creerCoeur(wasm);
    x.avancer(200, true);
    const regler = (id, v) => { x.sysex(CMD.SET, [1, id, ...v14(v)]); x.avancer(4, true); };
    gestes(x, regler);
    x.avancer(20, true);
    return { x, objets: (ids) => lireObjets(async (c, a = []) => x.sysex(c, Array.from(a)).reponse, { objets: ids }) };
  };
  const neuf = await (await fm1()).objets([1, 6, 7, 8, 9, 10]);
  const rendre = async (c, options = {}, machine = neuf) => {
    const r = await creerRendu(wasm, { ...c, machine }, { graine: 7, ...options });
    const m = r.mesurer();
    const blocs = [...r.blocs()];
    const son = new Int16Array(blocs.reduce((n, b) => n + b.length, 0));
    blocs.reduce((n, b) => { son.set(b, n); return n + b.length; }, 0);
    return { son, m, blocs };
  };
  const refus = async (f) => { try { await f(); return ''; } catch (e) { return e.message; } };

  const base = chanson('AB', { ordre: 'AB', bpm: 120, mesures: 2 });          // 4 mesures à 120 : 8 s
  const pluie = (quand) => partout(base, (o) => avecTexture(o, { src: 3, quand }));

  /* ---- longueur et blocs ---- */
  const sec = await rendre(base);
  dire('sans blanc : la chanson, puis la fin des effets', Math.abs(sec.m.musique / TAUX - 8) < 0.01 && duree(sec.son) >= 8 && duree(sec.son) < 18.1, `${sec.m.musique / TAUX} ${duree(sec.son)}`);
  dire('la longueur annoncée est celle des blocs, tous pleins sauf le dernier', sec.son.length === 2 * sec.m.trames && sec.blocs.slice(0, -1).every((b) => b.length === 2 * TRAMES_PAR_BLOC));
  for (const [avant, apres] of [[5, 0], [0, 5], [5, 10], [15, 15]]) {
    const { son, m } = await rendre(base, { avant, apres });
    const attendue = avant + 8 + apres;
    dire(`${avant} s avant, ${apres} s après, sans texture : autant de trames qu’annoncé`, son.length === 2 * m.trames);
    dire(`${avant} s avant, ${apres} s après : longueur juste à 0,1 s`, m.musique > 0 && (apres ? Math.abs(duree(son) - attendue) < 0.1 : duree(son) >= attendue && duree(son) < attendue + 10.1), String(duree(son)));
    if (avant) dire(`${avant} s avant, sans texture : rien, puis la première note à sa place`, muet(tranche(son, 0, avant)) && !muet(tranche(son, avant, avant + 0.05)));
  }
  const decale = await rendre(base, { avant: 5 });
  const ecart = tranche(decale.son, 5, 13).map((v, i) => v - sec.son[i]);
  dire('le blanc ne change pas la chanson (aux bruits près, jamais deux fois les mêmes)', dB(ecart) < dB(tranche(sec.son, 0, 8)) - 15, `${dB(ecart)}`);

  /* ---- la texture dans les blancs ---- */
  for (const [nom, quand] of [['PLAY', 0], ['ALWAYS', 1]]) {
    const c = pluie(quand);
    const { son } = await rendre(c, { avant: 5, apres: 5 });
    const [avant, apres] = [dB(tranche(son, 1, 4)), dB(tranche(son, 13.6, 15))];
    dire(`${nom} : la pluie s'entend avant et après, au même niveau`, avant > -55 && Math.abs(avant - apres) < 3, `${avant} ${apres}`);
    dire(`${nom} : longueur exacte`, Math.abs(duree(son) - 18) < 0.1, String(duree(son)));
    dire(`${nom} : début et fin en fondu`, dB(tranche(son, 0, 0.05)) < avant - 12 && dB(tranche(son, 17.9, 18)) < avant - 20 && Math.abs(son.at(-1)) <= 2, `${dB(tranche(son, 0, 0.05))} ${dB(tranche(son, 17.9, 18))}`);
    const court = await rendre(c);
    if (quand) dire('ALWAYS sans blanc : finit en fondu, jamais net', Math.abs(duree(court.son) - 12) < 0.05 && dB(tranche(court.son, 9, 9.4)) > -55 && dB(tranche(court.son, 11.95, 12)) < -75, `${duree(court.son)} ${dB(tranche(court.son, 11.95, 12))}`);
    else dire('PLAY sans blanc : la pluie s’arrête avec la chanson, puis silence', Math.abs(court.son.at(-1)) <= 2 && Math.abs(court.son.at(-2)) <= 2 && dB(tranche(court.son, duree(court.son) - 0.1, duree(court.son))) < -70, `${dB(tranche(court.son, duree(court.son) - 0.1, duree(court.son)))}`);
  }
  // Ta boucle seule a la pluie : c'est elle qu'on entend à l'arrêt, donc dans les blancs.
  const taPluie = { ...base, boucle: { ...base.boucle, objet: avecTexture(base.boucle.objet, { src: 3 }) } };
  dire('la texture du moment s’entend même si les boucles jouées n’en ont pas', dB(tranche((await rendre(taPluie, { avant: 5 })).son, 1, 4)) > -55);
  const autres = { ...base, parties: base.parties.map((p) => p && avecTexture(p, { src: 4 })) };
  dire('sans texture du moment : celle des boucles jouées', dB(tranche((await rendre(autres, { apres: 5 })).son, 8.6, 10)) > -55);

  /* ---- les jonctions : une chanson qui commence et finit par du silence, sous la pluie ---- */
  const creuse = partout(pluie(0), (o) => seulement(o, (t, i) => t === 0 && i === 8));
  const j = await rendre(creuse, { avant: 5, apres: 5 });
  const calme = saut(tranche(j.son, 1, 4.5));
  dire('pas de clic au départ ni à la fin de la chanson', saut(tranche(j.son, 4.95, 5.2)) < 1.4 * calme && saut(tranche(j.son, 12.95, 13.2)) < 1.4 * calme, `${saut(tranche(j.son, 4.95, 5.2))} ${saut(tranche(j.son, 12.95, 13.2))} contre ${calme}`);
  const niveaux = [4.8, 5].map((a) => dB(tranche(j.son, a, a + 0.2)));
  dire('la pluie ne saute pas de niveau au départ', Math.abs(niveaux[0] - niveaux[1]) < 1.5, niveaux.join());
  const respire = partout(creuse, (o) => avecTexture(o, { src: 3, mouvement: 127, rythme: 2 }));
  const r = await rendre(respire, { avant: 5 });
  const autour = [4.7, 5].map((a) => dB(tranche(r.son, a, a + 0.3)));
  dire('même quand elle respire à fond', Math.abs(autour[0] - autour[1]) < 1.5, autour.join());

  /* ---- l'ordre, recommencer, une boucle vide, Mute ---- */
  // A : la basse seule. B : l'aigu seul. Une mesure dure 2 s ; l'aigu passe bien plus souvent par zéro.
  const deux = chanson('AB', { ordre: 'ABBA', bpm: 120, mesures: 1 });
  deux.parties = deux.parties.map((p, n) => p && seulement(p, (t) => t === (n === LETTRE.A ? 0 : 2)));
  const mesures = async (c) => { const { son } = await rendre(c); return [0, 1, 2, 3].map((k) => (passages(tranche(son, 2 * k + 0.3, 2 * k + 1.9)) > 5000 ? 'B' : 'A')).join(''); };
  dire('l’ordre est celui de la chanson', await mesures(deux) === 'ABBA');
  dire('l’ordre changé aussi', await mesures({ ...deux, ordre: { recommencer: false, blocs: [2, 1, 1, 2].map((partie) => ({ partie, mesures: 1 })) } }) === 'BAAB');
  const encore = await rendre({ ...base, ordre: { ...base.ordre, recommencer: true } });
  dire('« recommencer » : s’arrête à la fin de l’ordre', encore.m.musique === sec.m.musique && encore.son.length === sec.son.length);
  dire('un bloc sans nombre de mesures joue un tour', Math.abs((await rendre({ ...base, ordre: { recommencer: false, blocs: [{ partie: 1, mesures: 0 }] } })).m.musique / TAUX - 2) < 0.01);
  dire('une boucle vide est refusée, par son nom', await refus(() => rendre({ ...base, parties: [base.parties[0], null, null, null] })) === 'B est vide.');
  dire('deux boucles vides aussi', await refus(() => rendre({ ...chanson('A', { ordre: 'ABD' }) })) === 'B et D sont vides.');
  const basse = partout(base, (o) => seulement(o, (t) => t === 0));
  const coupee = partout(basse, (o) => avecParam(o, 0, 40, 1));
  dire('Mute : la piste coupée ne joue pas', dB(tranche((await rendre(basse)).son, 0, 8)) > -40 && muet((await rendre(coupee, { apres: 5 })).son));

  const tic = await rendre(partout(base, (o) => retoucher(o, (d, v) => v.setInt16(8 + 2 * 2, 2, true))));
  dire('le métronome n’y est jamais', empreinte(tic.son) === empreinte(sec.son));

  /* ---- le hasard ---- */
  const hasard = structuredClone(base);
  hasard.boucle.globaux.pistes[0][100] = 40;                     // SEQ > PLAY : une note sur trois environ
  const tirages = [];
  for (const graine of [7, 7, 8]) tirages.push(empreinte((await rendre(hasard, { graine })).son));
  dire('même graine, même fichier ; une autre, un autre tirage', tirages[0] === tirages[1] && tirages[0] !== tirages[2]);

  /* ---- les trois ensemble : réglages et sons du FM-1, chanson, réglages hors chanson ---- */
  const { x, objets } = await fm1((m, regler) => {
    m.sysex(CMD.TRACK, [3]);
    m.avancer(4, true);
    m.sysex(CMD.TRACK_PARAM, [3, 63, ...v14(0)]);                // un kit d'usine HEX, dont un son est changé : KARMA en fait « MY HEX 1 »
    m.avancer(4, true);
    regler(63, 24);                                              // sa hauteur
    regler(13, 1);                                               // Synchro cochée : la copie bat quand même seule
    m.avancer(600, true);
  });
  const kit = lireV14(x.sysex(CMD.TRACK_DUMP, [3]).reponse, 3 + 2 * 63);
  const avecKit = await objets([1, 6, 7, 8, 9, 10]);
  const tout = partout(base, (o) => retoucher(o, (d, v) => v.setInt16(76 + 3 * 934 + 106, kit, true)));
  tout.boucle.globaux.pistes[0][99] = 1;                         // une piste à l'envers
  tout.boucle.globaux.communs[84] = 77;
  const complet = await rendre(tout, { avant: 5 }, avecKit);
  const sansKit = await rendre(tout, { avant: 5 });
  const endroit = structuredClone(tout);
  endroit.boucle.globaux.pistes[0][99] = 0;
  dire('le kit de l’utilisateur est là', avecKit.find((o) => o.id === 9)?.len > 0 && empreinte(complet.son) !== empreinte(sansKit.son), `kit ${kit}, ${avecKit.map((o) => `${o.id}:${o.len}`)}`);
  dire('les réglages hors chanson aussi, en même temps', empreinte((await rendre(endroit, { avant: 5 }, avecKit)).son) !== empreinte(complet.son));
  dire('Synchro cochée ne change pas la longueur', Math.abs(complet.m.musique / TAUX - 8) < 0.01, String(complet.m.musique / TAUX));
  const lue = avecTexture(base.boucle.objet, { src: 5, niveau: 33, couleur: -20, mouvement: 12, rythme: 4, quand: 1 });
  dire('la texture d’une boucle se lit', JSON.stringify(textureDe(lue)) === JSON.stringify({ 37: 5, 38: 33, 39: -20, 40: 12, 41: 4, 42: 1, 43: 0 }), JSON.stringify(textureDe(lue)));

  /* ---- une longue chanson : la mémoire ne grandit pas avec elle ---- */
  const longue = await creerRendu(wasm, { ...chanson('AB', { ordre: 'ABABABAB', bpm: 120, mesures: 16 }), machine: neuf }, { apres: 5 });
  const depart = performance.now();
  let part = 0;
  const { trames } = longue.mesurer((p) => { part = p; });
  let n = 0;
  for (const b of longue.blocs()) n += b.length / 2;
  console.log(`${version} : 4 min 21 de chanson en ${((performance.now() - depart) / 1000).toFixed(1)} s`);
  dire('quatre minutes : longueur juste', Math.abs(trames / TAUX - 261) < 0.1 && n === trames && part > 0.95, `${trames / TAUX} s, part ${part}`);
  const avant = tenue();
  let pic = 0;
  for (const b of longue.blocs()) if (b.length) pic = Math.max(pic, tenue() - avant);
  dire('la mémoire ne grandit pas avec elle : deux blocs au plus', pic < 2.1 * 4 * TRAMES_PAR_BLOC, `${Math.round(pic / 1024)} Ko`);
}

const bloc = Int16Array.from([0, 1, -1, 32767, -32768, 258]);
verifier('un bloc en base64 : entiers 16 bits petit-boutistes', enBase64(bloc) === Buffer.from([0, 0, 1, 0, 255, 255, 255, 127, 0, 128, 2, 1]).toString('base64'), enBase64(bloc));

console.log(`rendu : ${ok} / ${ok + ko}`);
if (ko) process.exitCode = 1;
