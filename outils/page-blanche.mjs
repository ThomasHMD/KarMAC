// SPDX-License-Identifier: GPL-3.0-only
// Engendre ihm/page-blanche.js : le projet vierge et les réglages que SAVE > TOOLS > NEW remet à zéro sans que le
// projet les contienne. Rien n'est écrit de mémoire : tout est mesuré sur le firmware du jumeau (jamais la machine).
//   node outils/page-blanche.mjs              écrit le fichier
//   node outils/page-blanche.mjs --controle   le refait et compare (code 1 s'il n'est plus à jour)
// Refait et comparé aussi par `node essais/composants.mjs morceaux`.
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { creerCoeur, BOUTONS } from '../ihm/jumeau/coeur.js';
import { CMD, GLOBAUX_BRANCHEMENT, effetGlobal, estAction, lireObjets, lireV14, restaurerObjets, v14 } from '../ihm/karma.js';

const IHM = new URL('../ihm/', import.meta.url);
const FICHIER = fileURLToPath(new URL('page-blanche.js', IHM));
export const PISTES = [0, 1, 2, 3];
const TOUR = 30;                 // trames : l'écran de la machine a montré la piste choisie

export async function machineNeuve(wasm) {
  const c = await creerCoeur(wasm);
  c.avancer(200, true);
  const journal = [];              // ce qui a été écrit, et le temps passé : à rejouer sur une autre machine (essais)
  const dire = (cmd, args = []) => {
    if (![CMD.GET, CMD.DESC].includes(cmd)) journal.push([cmd, Array.from(args)]);
    return c.sysex(cmd, Array.from(args)).reponse;
  };
  const avancer = (n) => { journal.push(n); c.avancer(n, true); };
  const m = {
    coeur: c, journal, avancer,
    sysex: async (cmd, args) => dire(cmd, args),
    global: (id) => lireV14(dire(CMD.GET, [1, id]), 2),
    regler: (id, v) => dire(CMD.SET, [1, id, ...v14(v)]),
    desc: (id) => {
      const o = dire(CMD.DESC, [1, id]);
      const textes = String.fromCharCode(...o.slice(9)).split('\0');
      return { min: lireV14(o, 3), max: lireV14(o, 5), def: lireV14(o, 7), label: textes[0], noms: textes.slice(2) };
    },
    piste: (t) => { dire(CMD.TRACK, [t]); avancer(TOUR); },
    // Tous les globaux, vus avec chaque piste choisie.
    vues(nombre) { return PISTES.map((t) => { m.piste(t); return Array.from({ length: nombre }, (_, id) => m.global(id)); }); },
    objets: (ids) => lireObjets(m.sysex, { objets: ids }),
    params: () => PISTES.map((t) => Array.from(dire(CMD.TRACK_DUMP, [t]))),
    // SAVE > TOOLS > NEW, par ses boutons.
    nouveau() {
      const appui = (nom) => { c.boutons(1 << BOUTONS.indexOf(nom)); c.avancer(8); c.boutons(0); c.avancer(200); };
      appui('ENV');
      appui('SAVE');
      c.encodeur(0, 2);
      c.avancer(TOUR);
      c.encodeur(6, 1);
      c.avancer(20);
      c.encodeur(6, 1);
      c.avancer(200);
    },
  };
  return m;
}

// Générateurs allumés, ou tonalité changée : NEW lui-même laisse alors des notes (gen_ui_sync, ui_studio.c, réécrit les
// pistes en générateur quand il remet les accords à zéro). Écartés, NEW rend le projet d'un FM-1 neuf.
export const SANS_GENERATEUR = { globaux: [83, 104, 105], params: [25, 26] };

// Tout sali, sur les quatre pistes : globaux (sauf les boutons « GO »), réglages de piste, notes, frappes.
export async function salir(m, nombre, sauf = { globaux: [], params: [] }) {
  for (const t of PISTES) {
    m.piste(t);
    for (let id = 0; id < nombre; id++) {
      const d = m.desc(id);
      if (estAction(d) || sauf.globaux.includes(id)) continue;
      // jamais la valeur d'origine, et différente d'une piste à l'autre quand l'étendue le permet
      const n = d.max - d.min;
      const v = d.min + ((id + t) % Math.min(n, 7));
      m.regler(id, v >= d.def ? v + 1 : v);
    }
    m.avancer(TOUR);
    for (let id = 1; id < 60; id++) {
      if (sauf.params.includes(id)) continue;
      const v = lireV14(await m.sysex(CMD.TRACK_PARAM, [t, id]), 2);
      await m.sysex(CMD.TRACK_PARAM, [t, id, ...v14(v > 3 ? v - 1 : v + 1)]);
    }
    if (t < 3) await m.sysex(CMD.TRACK_STEP, [t, 3 + t, 1, 50 + t, 0, 0, 0, 0, 0, 100, 0, 0, 0]);
    else await m.sysex(CMD.DRUM_STEP, [5, 3, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
  }
  m.piste(0);
  m.avancer(100);
}

export async function mesurer(wasm) {
  const neuve = await machineNeuve(wasm);
  const info = await neuve.sysex(CMD.INFO, []);
  const fin = info.indexOf(0);
  const version = String.fromCharCode(...info.slice(0, fin));
  const nombre = info[fin + 3];
  const [projet] = await neuve.objets([0]);
  const depart = neuve.vues(nombre);
  const desc = Array.from({ length: nombre }, (_, id) => neuve.desc(id));

  // NEW, après avoir tout sali, la piste t choisie : il ne remet que les réglages de cette piste-là.
  const apresNew = [];
  for (const t of PISTES) {
    const m = await machineNeuve(wasm);
    await salir(m, nombre);
    m.piste(t);
    m.nouveau();
    apresNew.push(Array.from({ length: nombre }, (_, id) => m.global(id)));
  }
  // Le projet vierge seul.
  const seul = await machineNeuve(wasm);
  await salir(seul, nombre);
  const sales = seul.vues(nombre);
  seul.piste(0);
  const restesNeufs = desc.map((_, id) => id).filter((id) => !estAction(desc[id]) && PISTES.every((t) => sales[t][id] === depart[t][id]));
  if (restesNeufs.length) throw new Error(`réglages pas salis, donc pas mesurés : ${restesNeufs.map((id) => `${id} ${desc[id].label}`).join(', ')}`);
  const reglages = await seul.objets([1]);
  await restaurerObjets(seul.sysex, { format: 'sloop-backup', version: 1, firmware: version, objects: [projet, ...reglages] }, { objets: [0] });
  seul.coeur.avancer(200, true);
  const apresProjet = seul.vues(nombre);

  // Remis par NEW, pas par le projet. Écartés : les boutons « GO », les réglages de la machine (KNOBS), et les vues
  // du kit HEX (61 à 82), dont l'écriture irait dans le kit que l'on s'est fait.
  const ecarte = (id) => estAction(desc[id]) ? 'bouton GO' : GLOBAUX_BRANCHEMENT.includes(id) ? 'réglage de la machine' : effetGlobal(id) === 'kit' ? 'kit HEX' : null;
  const manquants = desc.map((_, id) => id).filter((id) => PISTES.some((t) => apresNew[t][id] === depart[t][id] && apresProjet[t][id] !== depart[t][id]));
  const liste = manquants.filter((id) => !ecarte(id));

  // Par piste, ou communs : une valeur posée sur une piste se voit-elle depuis une autre ?
  const aPart = (id, t) => async () => {
    const m = await machineNeuve(wasm);
    const d = desc[id];
    const autre = t === 0 ? 1 : 0;
    m.piste(autre);
    const avant = m.global(id);
    m.piste(t);
    m.regler(id, m.global(id) === d.max ? d.min : d.max);
    m.coeur.avancer(TOUR, true);
    const pose = m.global(id);
    m.piste(autre);
    const la = m.global(id);
    m.piste(t);
    return la === avant && m.global(id) === pose && pose !== depart[t][id];
  };
  const communs = {};
  const pistes = PISTES.map(() => ({}));
  const bornes = {};
  for (const id of liste) {
    bornes[id] = [desc[id].min, desc[id].max];
    const siennes = [];
    for (const t of PISTES) if (await aPart(id, t)()) siennes.push(t);
    if (siennes.length) for (const t of siennes) pistes[t][id] = depart[t][id];
    else communs[id] = depart[0][id];
  }
  return {
    page: { firmware: version, objet: projet, globaux: { communs, pistes }, bornes },
    ecartes: manquants.filter(ecarte).map((id) => ({ id, label: desc[id].label, pourquoi: ecarte(id) })),
  };
}

export const ecrire = (page) => `// SPDX-License-Identifier: GPL-3.0-only
// Engendré par outils/page-blanche.mjs à partir du firmware du jumeau : ne pas modifier à la main.
// objet : le projet d'un FM-1 neuf. globaux : les réglages que ce projet ne contient pas et que NEW remet à zéro
// (générateurs, suite d'accords, sens de lecture), communs ou propres à chaque piste. bornes : leur étendue.
export const PAGE_BLANCHE = ${JSON.stringify(page, null, 1).replace(/\[\s+(-?\d+),\s+(-?\d+)\s+\]/g, '[$1, $2]')};
`;

export async function engendrer() {
  const { page, ecartes } = await mesurer(await readFile(process.env.KARMA_WASM || new URL('jumeau/karma.wasm', IHM)));
  return { texte: ecrire(page), page, ecartes };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { texte, page, ecartes } = await engendrer();
  console.log(`${page.firmware} : projet de ${page.objet.len} octets, CRC ${page.objet.crc}`);
  console.log(`communs : ${Object.keys(page.globaux.communs).join(' ')}`);
  page.globaux.pistes.forEach((p, t) => console.log(`piste ${t + 1} : ${Object.keys(p).join(' ')}`));
  console.log(`laissés : ${ecartes.map((e) => `${e.id} ${e.label} (${e.pourquoi})`).join(', ')}`);
  if (process.argv.includes('--controle')) {
    const pareil = (await readFile(FICHIER, 'utf8')) === texte;
    console.log(pareil ? 'ihm/page-blanche.js est à jour' : 'ihm/page-blanche.js n’est PAS à jour : relancer sans --controle');
    process.exitCode = pareil ? 0 : 1;
  } else {
    await writeFile(FICHIER, texte);
    console.log('ihm/page-blanche.js écrit');
  }
}
