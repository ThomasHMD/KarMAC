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

  /* ---- piste par piste : ta boucle, en LOOP ---- */
  const separer = async (c, impulsions, passes, { graine = 7 } = {}) => {
    const r = await creerRendu(wasm, { ...c, machine: neuf }, { graine, impulsions });
    const m = r.mesurer();
    const sons = passes.map((passe) => {
      const s = new Int16Array(2 * m.trames);
      let k = 0;
      for (const b of r.blocs(undefined, passe)) { s.set(b, k); k += b.length; }
      dire('chaque fichier a la longueur annoncée', k === s.length, `${k} ${s.length}`);
      return s;
    });
    return { m, sons };
  };
  const seule = (t) => ({ seules: [t] });
  const FOND = { seules: [], fond: true };
  const TOUTES = [null, seule(0), seule(1), seule(2), seule(3), FOND];
  const ajouter = (sons) => Float64Array.from(sons[0], (_, i) => sons.reduce((a, s) => a + s[i], 0));
  const pareils = (a, b) => { let [ab, aa, bb] = [0, 0, 0]; for (let i = 0; i < a.length; i++) { ab += a[i] * b[i]; aa += a[i] ** 2; bb += b[i] ** 2; } return ab / Math.sqrt(aa * bb || 1); };
  const ecartAu = (mix, sons) => dB(mix.map((v, i) => v - sons.reduce((a, s) => a + s[i], 0)));
  // où une charley part : 20 ms calmes avant
  const attaques = (s) => { const l = []; let dernier = -TAUX; for (let i = 0; i < s.length / 2; i++) if (Math.abs(s[2 * i]) > 300) { if (i - dernier > 900) l.push(i); dernier = i; } return l; };
  const ta = (c, faire) => ({ ...c, boucle: { ...c.boucle, objet: faire(c.boucle.objet) } });
  const avecGlobal = (o, id, valeur) => retoucher(o, (d, v) => v.setInt16(8 + 2 * id, valeur, true));
  const [G_DUST, G_DUCK] = [27, 28];
  // 16 doubles croches : 96 impulsions, 2 s. Les synthés assez bas pour que le limiteur du MASTER ne travaille pas.
  const douce = (c) => ta(c, (o) => [0, 1, 2].reduce((x, t) => avecParam(x, t, 0, 60), o));
  const enSolo = douce(chanson('A', { bpm: 120, mesures: 1 }));

  const deuxTours = await separer({ ...enSolo, ordre: { recommencer: true, blocs: [{ partie: 4, mesures: 4 }] } }, 192, TOUTES);
  dire('deux tours : 4 s de musique, puis la fin des effets ; l’ordre de la chanson ne compte pas', Math.abs(deuxTours.m.musique / TAUX - 4) < 0.002 && deuxTours.m.trames > deuxTours.m.musique && deuxTours.m.trames < deuxTours.m.musique + 10.1 * TAUX, `${deuxTours.m.musique / TAUX}`);
  dire('les pistes et le fond superposés redonnent le mix', pareils(deuxTours.sons[0], ajouter(deuxTours.sons.slice(1))) > 0.97, String(pareils(deuxTours.sons[0], ajouter(deuxTours.sons.slice(1)))));
  const synthes = (await separer(enSolo, 192, [{ seules: [0, 1, 2] }, seule(0), seule(1), seule(2)])).sons;
  dire('… à l’arrondi près tant que le limiteur dort', ecartAu(synthes[0], synthes.slice(1)) < -70, String(ecartAu(synthes[0], synthes.slice(1))));
  dire('sans texture ni DUST : le fond est muet', dB(deuxTours.sons[5]) < -90, String(dB(deuxTours.sons[5])));

  // Le hasard et le DUCK : la piste seule est celle du mix.
  const vivante = structuredClone(enSolo);
  for (const t of [0, 2]) Object.assign(vivante.boucle.globaux.pistes[t], { 99: 4, 100: 40 });      // SEQ > PLAY : au hasard
  for (const graine of [7, 8, 9]) {
    const { sons } = await separer(vivante, 384, [{ seules: [0, 1, 2] }, seule(0), seule(1), seule(2)], { graine });
    dire(`notes tirées au sort (${graine}) : les mêmes dans la piste et dans le mix`, ecartAu(sons[0], sons.slice(1)) < -70, String(ecartAu(sons[0], sons.slice(1))));
  }
  const [sansTirage, avecTirage] = [(await separer(enSolo, 384, [seule(2)])).sons[0], (await separer(vivante, 384, [seule(2)])).sons[0]];
  dire('… et le tirage change bien la piste', empreinte(avecTirage) !== empreinte(sansTirage));
  const grosse = ta(enSolo, (o) => avecGlobal(seulement(o, (t) => t === 0 || t === 3), G_DUCK, 127));
  const [creusee, pleine] = [(await separer(grosse, 192, [seule(0)])).sons[0], (await separer(ta(enSolo, (o) => seulement(o, (t) => t === 0)), 192, [seule(0)])).sons[0]];
  dire('le DUCK de la batterie s’entend dans la piste seule', dB(creusee) < dB(pleine) - 0.5, `${dB(creusee)} ${dB(pleine)}`);

  // Rien des autres dans un fichier, ni en direct ni dans les effets ; la piste garde les siens.
  const aBasse = ta(enSolo, (o) => seulement(o, (t) => t === 0));
  const seulTout = await separer(aBasse, 192, [null, seule(0), seule(1), seule(3), FOND]);
  dire('une seule piste joue : son fichier est le mix', empreinte(seulTout.sons[0]) === empreinte(seulTout.sons[1]));
  dire('… et les autres sont muets, effets compris', seulTout.sons.slice(2).every(muet));
  const coupeeIci = await separer(ta(enSolo, (o) => avecParam(o, 0, 40, 1)), 192, [seule(0), null]);
  dire('une piste en Mute le reste', muet(coupeeIci.sons[0]) && !muet(coupeeIci.sons[1]));

  // Tous les effets et tous les découpages : une piste sans note a un fichier vide, et la somme (batterie et fond compris) est
  // le mix. Le son assez bas pour que le limiteur dorme. id 53 et plus : un octet, pas un mot.
  const poser = (o, piste, liste) => retoucher(o, (d, v) => { for (const [id, x] of Object.entries(liste)) if (id < 53) v.setInt16(76 + piste * 934 + 2 * id, x, true); else d[76 + piste * 934 + 122 + Number(id) - 53] = x; });
  const bas = ta(enSolo, (o) => avecGlobal([0, 1, 2].reduce((x, t) => poser(x, t, { 0: 30, 34: 60, 35: 70, 36: 80, 39: [-40, 30, 50][t] }), o), 25, 20));       // envois et PAN
  const chargees = {
    'chorus, delay, reverb, PAN': (o) => o,
    SLICER: (o) => poser(poser(o, 0, { 45: 1, 48: 127 }), 3, { 45: 2, 48: 127 }),
    'INSERT et DIST': (o) => poser(poser(poser(o, 0, { 53: 4, 57: 100, 33: 80 }), 1, { 53: 7, 57: 100 }), 3, { 53: 5, 57: 100 }),
    'filtres de piste et filtre général': (o) => avecGlobal(poser(poser(o, 3, { 50: -30 }), 2, { 50: 30 }), 29, -30),
    'longueurs et divisions différentes, SWING': (o) => avecGlobal(poser(poser(poser(poser(o, 0, { 29: 12 }), 1, { 30: 4, 29: 9 }), 2, { 29: 5, 31: 40 }), 3, { 29: 14 }), 1, 35),
    'pluie, avec DUCK': (o) => avecTexture(avecGlobal(o, G_DUCK, 100), { src: 3, niveau: 35, quand: 1 }),
  };
  for (const [nom, faire] of Object.entries(chargees)) {
    const c = ta(bas, faire);
    const { sons } = await separer(c, 192, TOUTES);
    dire(`${nom} : la somme est le mix`, ecartAu(sons[0], sons.slice(1)) < dB(sons[0]) - 35 && dB(sons[0]) > -40, `${ecartAu(sons[0], sons.slice(1))} ${dB(sons[0])}`);
    for (const t of [0, 1, 2, 3]) dire(`${nom} : sans ses notes, le fichier de la piste ${t + 1} est vide`, muet((await separer(ta(c, (o) => seulement(o, (p) => p !== t)), 192, [seule(t)])).sons[0]));
  }

  // La texture et le bruit de DUST : dans le mix et dans leur fichier, pas dans les pistes.
  const mouillee = ta(aBasse, (o) => avecTexture(o, { src: 3, niveau: 35, quand: 1 }));
  const pluieSeule = await separer(mouillee, 192, [null, seule(0), seule(1), FOND]);
  dire('la pluie a son fichier', dB(tranche(pluieSeule.sons[3], 1, 4)) > -55 && muet(pluieSeule.sons[2]), `${dB(tranche(pluieSeule.sons[3], 1, 4))} ${dB(pluieSeule.sons[2])}`);
  dire('… et les deux redonnent le mix', ecartAu(pluieSeule.sons[0], [pluieSeule.sons[1], pluieSeule.sons[3]]) < -60, String(ecartAu(pluieSeule.sons[0], [pluieSeule.sons[1], pluieSeule.sons[3]])));
  const poussiere = await separer(ta(aBasse, (o) => avecGlobal(o, G_DUST, 100)), 192, [null, seule(0), seule(1), FOND]);
  dire('le bruit de DUST n’est que dans le fichier du fond', dB(poussiere.sons[3]) > -60 && dB(poussiere.sons[2]) < dB(poussiere.sons[3]) - 30, `${dB(poussiere.sons[3])} ${dB(poussiere.sons[2])}`);

  // L'arrêt : à tous les tempos, le premier temps du tour d'après ne sonne jamais, le dernier pas sonne en entier.
  const bords = (bpm) => ta(chanson('A', { bpm, mesures: 1 }), (o) => retoucher(seulement(o, () => false), (d) => { for (const i of [0, 15]) d[76 + 3 * 934 + 134 + 10 * i] = 16; }));
  const rates = [];
  for (const bpm of [40, 61, 77, 95, 101, 119, 120, 133, 147, 174, 199, 240]) {
    for (const tours of [1, 2, 3]) {
      const { sons, m } = await separer(bords(bpm), 96 * tours, [seule(3)]);
      const t = (96 * tours * 60 * TAUX) / (24 * bpm);
      const la = attaques(sons[0]);
      const pas = t / tours / 16;
      const attendues = Array.from({ length: tours }, (_, k) => [16 * k * pas, (16 * k + 15) * pas]).flat();
      if (Math.abs(m.musique - t) > 33 || la.length !== attendues.length || la.some((x, k) => Math.abs(x - attendues[k]) > 0.02 * TAUX)) rates.push(`${bpm}×${tours} : ${la.map((x) => (x / TAUX).toFixed(3))} contre ${attendues.map((x) => (x / TAUX).toFixed(3))}, ${m.musique - t}`);
    }
  }
  dire('arrêt au bon moment, de 40 à 240 BPM', rates.length === 0, rates.slice(0, 4).join(' ; '));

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
