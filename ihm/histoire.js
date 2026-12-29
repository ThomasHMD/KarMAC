// SPDX-License-Identifier: GPL-3.0-only
// Annuler sans rien perdre : on ne garde que les clés que L'ACTION a changées, et on ne remet qu'elles. Ce qui a
// été fait depuis, sur la machine ou à l'écran, reste.
//
//   const entree = await transaction(karma, 'Son de la piste 1', () => karma.choisirSon(0, moteur, preset));
//   entree.libelle
//   await entree.annuler();   // -> {remis, sautes}  (clés remises ; clés laissées car changées depuis)
//   await entree.refaire();   // -> {remis, sautes}
//
// Les globaux de branchement (OUT, SYNC, IN, canaux MIDI, KNOBS) ne sont jamais ni gardés ni réécrits.
import { effetGlobal } from './karma.js';

export const GLOBAUX_EXCLUS = Object.freeze([12, 13, 14, 24, 33, 34, 35, 36, 103]);
// Globaux qui montrent la piste choisie (les écrire sur une autre piste écrirait à côté).
export const GLOBAUX_DE_PISTE = Object.freeze([45, 53, 54, 55, 56, 57, 58, 59, 83, 99, 100, 101, 102]);
const HARMONIE = [104, 105];          // KEY, MODE : reflet de ROOT et SCL de la piste 1
const ROOT = 25;
const SCL = 26;

const egal = (a, b) => a === b || JSON.stringify(a) === JSON.stringify(b);
const CORPS = ['notes', 'temps', 'accent', 'glisse', 'velocite', 'niveaux', 'repetitions'];

// `corrige` (clé -> valeur) l'emporte sur l'état lu : les clés qu'un autre geste a déjà changées.
export function photographier(karma, corrige) {
  const { etat } = karma;
  return {
    corrige,
    selection: etat.selection,
    globaux: [...etat.globaux],
    pistes: etat.pistes.map((p) => ({ moteur: p.moteur, preset: p.preset, params: [...p.params], pas: structuredClone(p.pas) })),
  };
}

// Un état à plat : clé -> valeur. Clés : 'g:id', 'son:piste', 'p:piste:id', 's:piste:pas:champ'.
export function aPlat(photo) {
  const m = new Map();
  photo.globaux.forEach((v, id) => { if (!GLOBAUX_EXCLUS.includes(id)) m.set(`g:${id}`, v); });
  photo.pistes.forEach((p, t) => {
    m.set(`son:${t}`, `${p.moteur}/${p.preset}`);
    p.params.forEach((v, id) => m.set(`p:${t}:${id}`, v));
    p.pas.forEach((pas, i) => { if (pas) for (const [cle, v] of clesDuPas(t, i, pas)) m.set(cle, v); });
  });
  for (const [cle, v] of photo.corrige ?? []) if (m.has(cle)) m.set(cle, v);
  return m;
}

export function clesDuPas(t, i, pas) {
  const base = `s:${t}:${i}`;
  return [
    ...(pas.voies ? pas.voies.map((v, k) => [`${base}:voie:${k}`, v]) : [[`${base}:corps`, Object.fromEntries(CORPS.map((c) => [c, pas[c]]))]]),
    [`${base}:decalage`, pas.decalage], [`${base}:condition`, pas.condition], [`${base}:verrous`, pas.verrous],
  ];
}

export function valeurDe(karma, cle) {
  const [sorte, a, b] = cle.split(':');
  if (sorte === 'g') return karma.etat.globaux[a];
  if (sorte === 'p') return karma.etat.pistes[a]?.params[b];
  const pas = karma.etat.pistes[a]?.pas[b];
  return pas && clesDuPas(a, b, pas).find(([c]) => c === cle)?.[1];
}

/* Pendant qu'une entrée se calcule ou se rejoue (la machine met une à trois secondes à tout réécrire), les autres
   gestes continuent. Chacun annonce ses clés avant de les écrire ; l'entrée en cours garde, pour elles, la valeur
   d'avant ce geste, et une annulation en cours les laisse. */
const suivis = new WeakMap();
export function suivre(karma) {
  if (!suivis.has(karma)) suivis.set(karma, new Set());
  const suivi = { touches: new Map(), fin: () => suivis.get(karma).delete(suivi) };
  suivis.get(karma).add(suivi);
  return suivi;
}
export function noterGeste(karma, cle, { valeur, sauf } = {}) {
  for (const s of suivis.get(karma) ?? []) {
    if (s !== sauf && !s.touches.has(cle)) s.touches.set(cle, structuredClone(valeur ?? valeurDe(karma, cle)));
  }
}

// -> [{cle, avant, apres}] ; un changement de son emporte tous les réglages de sa piste (le son entier).
export function differences(avant, apres) {
  const [a, b] = [aPlat(avant), aPlat(apres)];
  const liste = [];
  for (const [cle, v] of b) if (a.has(cle) && !egal(a.get(cle), v)) liste.push({ cle, avant: a.get(cle), apres: v });
  const sons = new Set(liste.filter((d) => d.cle.startsWith('son:')).map((d) => Number(d.cle.slice(4))));
  if (sons.size) {
    const deja = new Set(liste.map((d) => d.cle));
    for (const t of sons) {
      apres.pistes[t].params.forEach((v, id) => {
        if (!deja.has(`p:${t}:${id}`)) liste.push({ cle: `p:${t}:${id}`, avant: avant.pistes[t].params[id], apres: v });
      });
    }
  }
  // Le kit a changé (copie vers « Mon kit HEX ») : les réglages HEX affichés suivent, on ne les réécrit pas.
  const kitChange = liste.some((d) => d.cle === `p:3:${avant.pistes[3].params.length - 8}`);
  // KEY / MODE ne sont que le reflet d'un ROOT / SCL changé sur la seule piste 1.
  const tonalite = liste.filter((d) => [ROOT, SCL].some((id) => d.cle.endsWith(`:${id}`) && d.cle.startsWith('p:')));
  const reflet = tonalite.length > 0 && tonalite.every((d) => d.cle.startsWith('p:0:'));
  return liste.filter((d) => {
    if (!d.cle.startsWith('g:')) return true;
    const id = Number(d.cle.slice(2));
    if (kitChange && effetGlobal(id) === 'kit') return false;
    if (reflet && HARMONIE.includes(id)) return false;
    return true;
  });
}

const attendre = (travaux) => Promise.all(travaux.map((t) => t.catch(() => {})));

function ecrirePas(karma, piste, i, voulu, travaux, origine) {
  const la = karma.etat.pistes[piste].pas[i];
  if (!la) return;
  const champs = {};
  if (voulu.corps && !egal(voulu.corps, Object.fromEntries(CORPS.map((c) => [c, la[c]])))) Object.assign(champs, voulu.corps);
  if (voulu.decalage !== undefined && voulu.decalage !== la.decalage) champs.decalage = voulu.decalage;
  if (voulu.condition !== undefined && voulu.condition !== la.condition) champs.condition = voulu.condition;
  if (voulu.verrous && !egal(voulu.verrous, la.verrous)) {
    champs.verrous = { ...voulu.verrous };
    for (const id of Object.keys(la.verrous)) if (!(id in voulu.verrous)) champs.verrous[id] = null;
  }
  for (const [k, v] of voulu.voies) if (!egal(v, la.voies?.[k])) travaux.push(karma.reglerPasBatterie(i, k, v, { origine }));
  if (Object.keys(champs).length) travaux.push(karma.reglerPas(piste, i, champs, { origine }));
}

// Un générateur en marche réécrit ses notes à chaque tour (DRIFT, CHAOS) : personne ne les a « changées depuis ».
// Une entrée qui y touche garde donc toutes celles de la ligne, et les remet s'il tourne ou tournait en la quittant.
const GENEREES = [/^s:0:\d+:corps$/, /^s:1:\d+:corps$/, /^s:2:\d+:corps$/, /^s:3:\d+:voie:[024]$/];
const enMarche = (globaux, selection, t) => (t === 3 ? globaux(91) > 0 : t === selection && globaux(83) > 0);
function lignesGenerees(liste, { avant, apres }, selection) {
  const pistes = new Set();
  for (const { cle } of liste) {
    const [sorte, n] = [cle[0], Number(cle.split(':')[1])];
    if (sorte === 's' && GENEREES[n].test(cle)) pistes.add(n);
    else if (sorte === 'g' && n >= 91 && n <= 98) pistes.add(3);
    else if (sorte === 'g' && n >= 83 && n <= 89 && selection < 3) pistes.add(selection);
  }
  if (!pistes.size) return [];
  const cotes = Object.entries({ avant, apres }).map(([nom, photo]) => [nom, aPlat(photo)]);
  return [...pistes].map((t) => ({ t, ...Object.fromEntries(cotes.map(([nom, plat]) => [nom, {
    marche: enMarche((id) => plat.get(`g:${id}`), selection, t), notes: [...plat].filter(([c]) => GENEREES[t].test(c)),
  }])) }));
}

/* Remet l'état `vers` ('avant' ou 'apres') des seules clés de l'action. Une clé qui n'est plus dans l'état où
   l'action (ou son annulation) l'a laissée a été changée depuis : on la saute. Tout ce que la machine réécrit
   d'elle-même pendant ces écritures (harmonie, générateurs, son d'usine) est ensuite rétabli. */
async function rejouer(karma, liste, vers, selection, lignes) {
  const de = vers === 'avant' ? 'apres' : 'avant';
  await karma.vider();
  if (selection !== karma.etat.selection && liste.some((d) => GLOBAUX_DE_PISTE.includes(Number(d.cle.startsWith('g:') && d.cle.slice(2))))) {
    await karma.choisirPiste(selection);
    await karma.vider();
  }
  const suivi = suivre(karma);
  const initial = aPlat(photographier(karma));
  const cible = new Map(initial);
  const sautes = [];
  let remis = 0;
  const forcees = new Map(lignes.filter((l) => l[de].marche || enMarche((id) => karma.etat.globaux[id], karma.etat.selection, l.t)).flatMap((l) => l[vers].notes));
  for (const [cle, v] of forcees) cible.set(cle, v);
  for (const d of liste) {
    if (forcees.has(d.cle)) { remis++; continue; }
    const la = initial.get(d.cle);
    if (egal(la, d[vers])) continue;
    if (egal(la, d[de])) { cible.set(d.cle, d[vers]); remis++; } else sautes.push(d.cle);
  }
  try { await appliquer(karma, cible, initial, { origine: 'histoire', touches: suivi.touches }); } finally { suivi.fin(); }
  return { remis, sautes };
}

/* Amène la machine aux valeurs de `cible` (clé -> valeur) pour les clés qui diffèrent d'`initial`. Avec
   `retablir`, tout ce que les écritures réécrivent au passage (son d'usine, harmonie) est remis aussi.
   origine 'jumeau' : la machine dessinée a déjà ces valeurs ; 'ecran' : elle doit les recevoir ; 'histoire' : de même,
   et ce n'est pas un geste. `touches` : les clés qu'un geste change pendant ce temps, laissées telles quelles. */
export async function appliquer(karma, cible, initial, { retablir = true, origine = 'ecran', touches = new Map() } = {}) {
  const selection = karma.etat.selection;
  const voulu = (cle) => cible.get(cle);
  const change = (cle) => !touches.has(cle) && !egal(initial.get(cle), voulu(cle));

  // 1. les sons (un son d'usine remet tous les réglages de sa piste)
  for (let t = 0; t < 3; t++) {
    if (!change(`son:${t}`)) continue;
    const [moteur, preset] = voulu(`son:${t}`).split('/').map(Number);
    await karma.choisirSon(t, moteur, preset);
  }
  // 2. les globaux (certains réécrivent des pas)
  // KEY et MODE d'abord : ils réécrivent d'autres globaux.
  const globaux = [...cible.keys()].filter((c) => c.startsWith('g:') && change(c))
    .sort((a, b) => Number(HARMONIE.includes(Number(b.slice(2)))) - Number(HARMONIE.includes(Number(a.slice(2)))));
  await attendre(globaux.map((c) => karma.reglerGlobal(Number(c.slice(2)), voulu(c), { origine })));
  await karma.vider();
  // Ce qu'une écriture en a réécrit une autre : second passage sur les globaux touchés.
  await attendre(globaux.filter((c) => !touches.has(c) && karma.etat.globaux[c.slice(2)] !== voulu(c)).map((c) => karma.reglerGlobal(Number(c.slice(2)), voulu(c), { origine })));
  await karma.vider();
  // 3. les réglages de piste, puis les pas : tout ce qui diffère de la cible, y compris ce qui vient d'être réécrit
  for (let tour = 0; tour < 2; tour++) {
    const travaux = [];
    const pas = new Map();
    for (const [cle, v] of cible) {
      if (touches.has(cle) || (!retablir && !change(cle))) continue;
      const [sorte, t, i, champ, voie] = cle.split(':');
      if (sorte === 'p') {
        const la = karma.etat.pistes[t].params[i];
        const d = karma.desc(Number(t), Number(i));
        if (la !== v && d && d.min !== d.max) travaux.push(karma.regler(Number(t), Number(i), v, { origine }));
      } else if (sorte === 's') {
        const k = `${t}:${i}`;
        const e = pas.get(k) ?? { voies: [] };
        if (champ === 'voie') e.voies.push([Number(voie), v]);
        else e[champ] = v;
        pas.set(k, e);
      }
    }
    await attendre(travaux);
    await karma.vider();
    const ecritures = [];
    for (const [k, e] of pas) {
      const [t, i] = k.split(':').map(Number);
      ecrirePas(karma, t, i, e, ecritures, origine);
    }
    await attendre(ecritures);
    await karma.vider();
    if (!travaux.length && !ecritures.length) break;
  }
  // Changer de son choisit la piste : on revient à celle d'avant.
  if (karma.etat.selection !== selection) await karma.choisirPiste(selection);
}

// L'entrée d'annulation d'une liste de différences ; `photos` : {avant, apres}, quand la séquence a pu être réécrite.
export function entreeDe(karma, libelle, liste, selection, photos) {
  const lignes = photos ? lignesGenerees(liste, photos, selection) : [];
  let file = Promise.resolve();
  const enFile = (vers) => {
    const suite = file.then(() => rejouer(karma, liste, vers, selection, lignes));
    file = suite.catch(() => {});
    return suite;
  };
  return { libelle, changements: liste.length, annuler: () => enFile('avant'), refaire: () => enFile('apres') };
}

export async function transaction(karma, libelle, faire) {
  await karma.vider();
  const suivi = suivre(karma);
  const avant = photographier(karma);
  try {
    await faire();
    await karma.vider();
  } finally { suivi.fin(); }
  const apres = photographier(karma, suivi.touches);
  return entreeDe(karma, libelle, differences(avant, apres), apres.selection, { avant, apres });
}
