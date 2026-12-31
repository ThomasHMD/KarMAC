// SPDX-License-Identifier: GPL-3.0-only
// Les 96 sons DX7 par leur nom, sans navigateur : node essais/sons-dx.mjs
// La table est comparée aux cartouches du firmware simulé et à ce qu'il joue, puis chaque son est choisi par l'appli.
import { readFile } from 'node:fs/promises';
import { creerCoeur } from '../ihm/jumeau/coeur.js';
import { creerPont } from '../ihm/pont-jumeau.js';
import { creerContexte } from '../ihm/contexte.js';
import { CMD, Karma, lireV14, v14 } from '../ihm/karma.js';
import { sonsDe } from '../ihm/morceaux.js';
import { resumer } from '../ihm/chanson.js';
import { CARTOUCHES, TYPES, cleEnJeu, rangDe, sonsUsine } from '../ihm/sons-dx.js';

// ce que le contexte attend d'un navigateur
Object.assign(globalThis, { requestAnimationFrame: (f) => setTimeout(f, 0), cancelAnimationFrame: clearTimeout });
let [ok, ko] = [0, 0];
const verifier = (vrai, quoi) => { if (vrai) ok++; else { ko++; console.log(`✗   ${quoi}`); } };
const egal = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const wasm = async (nom) => new Uint8Array(await readFile(new URL(`../ihm/jumeau/${nom}`, import.meta.url)));
const [V32, V316] = await Promise.all(['karma-3.2.wasm', 'karma.wasm'].map(wasm));
const LETTRES = Object.keys(CARTOUCHES);
const NOMS = Object.fromEntries(LETTRES.map((l) => [l, CARTOUCHES[l].map((s) => s.split('|')[0])]));
const [PISTE, MODEL, HARM, TIMB] = [2, 63, 64, 65];

/* ---- les noms : octets 118 à 127 de chaque son, dans les cartouches de 32 × 128 octets ---- */
const SON = 128;
const debutDe = (octets, lettre) => Buffer.from(octets).indexOf(NOMS[lettre][0]) - 118;
for (const [version, octets] of [['3.2', V32], ['3.1.6', V316]]) {
  for (const l of LETTRES) {
    const debut = debutDe(octets, l);
    const lus = Array.from({ length: 32 }, (_, k) => Buffer.from(octets.subarray(debut + k * SON + 118, debut + (k + 1) * SON)).toString('latin1').replace(/ +/g, ' ').trim());
    verifier(debut > 0 && egal(lus, NOMS[l]), `${version}, cartouche ${l} : ${lus.map((n, k) => (n === NOMS[l][k] ? '' : `${k} « ${NOMS[l][k]} » au lieu de « ${n} »`)).filter(Boolean).join(', ')}`);
  }
}

/* ---- les plages : la même note jouée aux 128 valeurs de HARM, depuis le même état de la machine ---- */
async function ecouter(octets) {
  const coeur = await creerCoeur(octets);
  coeur.sysex(CMD.TRACK, [PISTE]);
  const plaits = coeur.sysex(CMD.TRACK_DUMP, [PISTE]).reponse[1];
  const neuf = coeur.photo();
  return Object.fromEntries(LETTRES.map((l, i) => {
    coeur.revenir(neuf);                    // rien de la cartouche d'avant dans les effets
    coeur.sysex(CMD.PRESET, [plaits, 34 + i]);
    coeur.son(400);
    const depart = coeur.photo();
    return [l, Array.from({ length: 128 }, (_, v) => {
      coeur.revenir(depart);
      coeur.sysex(CMD.TRACK_PARAM, [PISTE, HARM, ...v14(v)]);
      coeur.son(20);
      coeur.midi([0x90 | PISTE, 57, 100]);
      const s = coeur.son(130);
      return Buffer.from(s.buffer, s.byteOffset, s.byteLength).toString('base64');
    })];
  }));
}
const VALEURS = Array.from({ length: 128 }, (_, v) => v);
const joues = await ecouter(V32);
const premier = (l, k) => joues[l][VALEURS.find((v) => rangDe(v) === k)];
for (const [version, sons] of [['3.2', joues], ['3.1.6', await ecouter(V316)]]) {
  for (const l of LETTRES) {
    const faux = VALEURS.filter((v) => sons[l][v] !== sons[l][VALEURS.find((x) => rangDe(x) === rangDe(v))]);
    verifier(!faux.length, `${version}, cartouche ${l} : même son dans toute la plage (HARM ${faux})`);
  }
  const n = new Set(Object.values(sons).flat()).size;
  verifier(n === 96, `${version} : 96 sons différents (${n})`);
}
// Le son d'un rang est bien celui de ce rang dans la cartouche : on décale A d'un son dans le firmware, B de deux, pas C.
const decale = V32.slice();
const DECALAGES = { A: 1, B: 2, C: 0 };
for (const l of LETTRES) {
  const debut = debutDe(V32, l);
  for (let k = 0; k < 32; k++) decale.set(V32.subarray(debut + Math.max(0, k - DECALAGES[l]) * SON, debut + (Math.max(0, k - DECALAGES[l]) + 1) * SON), debut + k * SON);
}
const joues2 = await ecouter(decale);
for (const l of LETTRES) {
  const faux = VALEURS.filter((v) => joues2[l][v] !== premier(l, Math.max(0, rangDe(v) - DECALAGES[l])));
  verifier(!faux.length, `cartouche ${l} : l’ordre est celui de la cartouche (HARM ${faux})`);
}

/* ---- notes enchaînées (la suivante avant de lâcher) : relancées, au niveau de la première (compiler.sh, seconde retouche) ---- */
{
  const coeur = await creerCoeur(V32);
  coeur.sysex(CMD.TRACK, [PISTE]);
  coeur.sysex(CMD.PRESET, [coeur.sysex(CMD.TRACK_DUMP, [PISTE]).reponse[1], 34]);
  coeur.son(400);
  const depart = coeur.photo();
  const NOTES = [33, 36, 40, 43, 45, 43, 40, 36];
  for (const son of ['ELEC BASS', 'SOLID BASS']) {
    coeur.revenir(depart);
    coeur.sysex(CMD.TRACK_PARAM, [PISTE, HARM, ...v14(VALEURS.find((v) => rangDe(v) === NOMS.A.indexOf(son)) + 2)]);
    coeur.son(300);
    const niveaux = NOTES.map((n, k) => {
      coeur.midi([0x90 | PISTE, n, 100]);
      if (k) { coeur.son(48); coeur.midi([0x80 | PISTE, NOTES[k - 1], 100]); }
      const s = coeur.son(80);
      coeur.son(172);
      return Math.round(10 * Math.log10(s.reduce((t, v) => t + v * v, 0) / s.length + 1e-12));
    });
    verifier(Math.min(...niveaux) > niveaux[0] - 6, `${son}, huit notes enchaînées : ${niveaux.join(', ')} dB`);
  }
}

/* ---- l'appli, contre la machine simulée ---- */
async function monter(octets) {
  const pont = await creerPont({ wasm: octets });
  const karma = new Karma(pont);
  const ctx = creerContexte({ pont, karma });
  const erreurs = [];
  karma.sur('erreur', (e) => erreurs.push(e.erreur.message));
  await karma.connecter();
  await karma.choisirPiste(PISTE);
  await karma.vider();
  const m = {
    pont, karma, ctx, erreurs,
    piste: () => karma.etat.pistes[PISTE],
    liste: () => sonsUsine(karma, m.plaits),
    nom: () => ctx.cat.nomSon('PLAITS', m.piste().preset, m.piste().params),
    // comme ctx.changerSon (app.js)
    choisir: (s) => ctx.transaction('Son de la piste 3', () => karma.choisirSon(PISTE, m.plaits, s.n, s.reglages)),
    lire: async (id) => lireV14(await pont.sysex(CMD.TRACK_PARAM, [PISTE, id]), 2),
    fermer() { karma.fermer(); pont.simuler.arreter(); },
  };
  m.plaits = karma.etat.machine.moteurs.indexOf('PLAITS');
  return m;
}
// La liste d'avant : un son par nom d'usine.
const simple = (karma, moteur) => karma.etat.sons[moteur].presets.map((brut, n) => ({ cle: `f${n}`, n, brut })).filter((s) => s.brut !== '-').map(({ cle, n }) => ({ cle, n }));

for (const [version, octets] of [['3.2', V32], ['3.1.6', V316]]) {
  const m = await monter(octets);
  const { karma, ctx } = m;
  const liste = m.liste();
  const dx = liste.filter((s) => s.banque);
  const nomme = (nom) => dx.find((s) => s.nom === nom);
  verifier(liste.length === 55 + 96 && dx.length === 96 && liste.indexOf(dx[0]) === 55 && egal(dx.map((s) => s.nom).sort(), LETTRES.flatMap((l) => NOMS[l]).sort()), `${version} : 96 sons à la place des trois banques, après les autres (${liste.length})`);
  const rangs = dx.map((s) => TYPES.indexOf(s.categorie));
  verifier(rangs.every((r, i) => r >= 0 && r >= (rangs[i - 1] ?? 0)) && new Set(rangs).size === TYPES.length, `${version} : chaque son a son type, et les types se suivent`);
  verifier(new Set(liste.map((s) => s.cle)).size === liste.length, `${version} : chaque son a sa clé`);

  const rates = [];
  for (const s of dx) {
    await karma.choisirSon(PISTE, m.plaits, s.n, s.reglages);
    const [lettre, k] = [s.banque, NOMS[s.banque].indexOf(s.nom)];
    const [preset, modele, harm] = [(await m.pont.sysex(CMD.TRACK_DUMP, [PISTE]))[2], await m.lire(MODEL), await m.lire(HARM)];
    const plage = VALEURS.filter((v) => rangDe(v) === k);
    const bon = preset === s.n && modele === 9 + LETTRES.indexOf(lettre) && joues[lettre][harm] === premier(lettre, k)
      && harm > plage[0] && harm < plage.at(-1) && cleEnJeu(karma, m.piste()) === s.cle && m.nom() === s.nom;
    if (!bon) rates.push(`${s.nom} : ${preset}, modèle ${modele}, HARM ${harm}, ${m.nom()}`);
  }
  verifier(!rates.length, `${version} : chaque son choisi met la bonne banque et le bon HARM (${rates})`);

  // Ce que l'écran affiche au changement de son : jamais le nom de la banque, même un instant (lu une fois le tour fini, comme il peint).
  await karma.choisirSon(PISTE, m.plaits, 0);
  await karma.vider();
  const lus = [];
  const taire = karma.sur('change', () => queueMicrotask(() => lus.push(m.nom())));
  await karma.choisirSon(PISTE, m.plaits, nomme('BILL BASS').n, nomme('BILL BASS').reglages);
  taire();
  verifier(lus.length && lus.every((n) => n === 'BILL BASS'), `${version} : le bon nom dès le premier affichage (${[...new Set(lus)]})`);

  // ⌘Z : tout revient d'un coup, depuis un autre son comme dans la même banque
  await karma.choisirSon(PISTE, m.plaits, 0);
  await karma.regler(PISTE, TIMB, 99);
  await karma.vider();
  const etat = () => [m.piste().preset, [...m.piste().params]];
  const avant = etat();
  await m.choisir(nomme(NOMS.B[5]));
  const [un, nomUn] = [etat(), m.nom()];
  await m.choisir(nomme(NOMS.B[8]));
  verifier(nomUn === NOMS.B[5] && m.nom() === NOMS.B[8], `${version} : deux sons choisis (${nomUn}, ${m.nom()})`);
  await ctx.histoire.annuler();
  verifier(egal(etat(), un) && await m.lire(HARM) === un[1][HARM], `${version} : ⌘Z dans la même banque`);
  await ctx.histoire.annuler();
  await karma.relire({ pas: false });
  verifier(egal(etat(), avant) && !ctx.histoire.peutAnnuler, `${version} : un seul ⌘Z par son, tout est revenu`);
  await ctx.histoire.refaire();
  await karma.relire({ pas: false });
  verifier(egal(etat(), un) && m.nom() === nomUn, `${version} : rétabli`);

  // HARM tourné sur le FM-1 (page EDIT, KNOB 2)
  const tourner = async (role, n) => { await m.pont.jumeau.encodeur(role, n); await m.pont.jumeau.avancer(6); await new Promise((r) => setTimeout(r, 60)); await karma.vider(); };
  for (const b of [1 << 4, 0]) { await m.pont.jumeau.boutons(b); await m.pont.jumeau.avancer(6); }
  const vus = [];
  for (let i = 0; i < 6 && new Set(vus).size < 3; i++) {
    await tourner(4, 3);
    vus.push(m.nom());
    verifier(m.nom() === NOMS.B[rangDe(await m.lire(HARM))], `${version} : HARM tourné sur le FM-1, le nom suit (${m.nom()})`);
  }
  verifier(new Set(vus).size >= 3, `${version} : plusieurs sons parcourus (${vus})`);
  // l'autre cartouche se nomme ; un modèle qui n'est plus DX7 rend le nom d'usine, et aucune ligne n'est la bonne
  const harm = m.piste().params[HARM];
  await karma.regler(PISTE, MODEL, 11);
  verifier(m.nom() === NOMS.C[rangDe(harm)] && cleEnJeu(karma, m.piste()) === `f36.${rangDe(harm)}`, `${version} : MODEL sur 6OP C (${m.nom()})`);
  await karma.regler(PISTE, MODEL, 12);
  verifier(m.nom() === 'Dx Bank B' && !m.liste().some((s) => s.cle === cleEnJeu(karma, m.piste())), `${version} : modèle Grain, nom d’avant (${m.nom()})`);
  // un autre son d'usine dont le modèle est tourné sur 6OP garde son nom
  await karma.choisirSon(PISTE, m.plaits, 1);
  await karma.regler(PISTE, MODEL, 9);
  verifier(m.nom() === 'Fold Bass' && cleEnJeu(karma, m.piste()) === 'f1', `${version} : Fold Bass reste Fold Bass (${m.nom()})`);

  // une boucle enregistrée : la fenêtre Chanson
  await karma.choisirSon(PISTE, m.plaits, nomme('PIPES 3').n, nomme('PIPES 3').reglages);
  await karma.vider();
  const [objet] = await karma.lireObjets({ objets: [0] });
  for (const [quoi, s] of [['fichier', sonsDe(objet)[PISTE]], ['résumé', resumer(objet).pistes[PISTE]]]) {
    verifier(ctx.cat.nomSon('PLAITS', s.preset, s.params) === 'PIPES 3', `${version}, ${quoi} : ${ctx.cat.nomSon('PLAITS', s.preset, s.params)}`);
  }
  verifier(ctx.cat.nomSon('PLAITS', 34) === 'Dx Bank A', `${version} : sans les réglages, le nom d’usine`);

  // SAMPLE en place à la connexion : PLAITS n'est pas encore décrit, ses sons se choisissent quand même
  if (version === '3.2') {
    await karma.choisirSon(PISTE, karma.etat.machine.moteurs.indexOf('SAMPLE'), 0);
    await karma.connecter();
    verifier(!karma.etat.desc.moteurs[m.plaits] && m.liste().length === liste.length, 'sur SAMPLE : la liste a ses 96 sons');
    await m.choisir(m.liste().find((s) => s.nom === 'STRINGS 3'));
    verifier(m.nom() === 'STRINGS 3' && rangDe(await m.lire(HARM)) === 24 && await m.lire(MODEL) === 11, `depuis SAMPLE : ${m.nom()}`);
  }
  verifier(!m.erreurs.length, `${version} : ${m.erreurs}`);
  m.fermer();
}

/* ---- un KARMA sans ces banques, ou qui les règle autrement : la liste d'avant, les noms d'avant ---- */
for (const [quoi, de, vers] of [['pas de banque', 'DX BANK ', 'EP BANK '], ['pas de modèle 6OP', '6OP B', '6OQ B'], ['HARM a changé de nom', 'HARM\0', 'WARM\0']]) {
  const octets = Buffer.from(V32);
  for (let i = octets.indexOf(de); i >= 0; i = octets.indexOf(de, i + 1)) octets.write(vers, i, 'latin1');
  const m = await monter(new Uint8Array(octets));
  verifier(egal(m.liste(), simple(m.karma, m.plaits)), `${quoi} : la liste d’avant`);
  await m.karma.choisirSon(PISTE, m.plaits, 34);
  verifier(m.nom() === 'Dx Bank A' && cleEnJeu(m.karma, m.piste()) === 'f34', `${quoi} : ${m.nom()}`);
  m.fermer();
}

console.log(`sons-dx : ${ok} réussis, ${ko} ratés`);
process.exit(ko ? 1 : 0);
