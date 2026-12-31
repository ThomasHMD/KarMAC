// SPDX-License-Identifier: GPL-3.0-only
// Les sons d'usine d'un moteur, et les 96 sons DX7 que PLAITS cache derrière trois d'entre eux : DX BANK A, B et C sont des
// cartouches de 32 sons (MODEL choisit la cartouche, HARM le son), et KARMA n'en dit pas les noms.

// Le nom gravé dans la cartouche (KARMA, firmware/mi/plaits/resources.cc, licence MIT), sans ses espaces de remplissage,
// puis son type : celui que dit le nom, sinon celui qu'on entend (attaque, tenue, brillance, mesurées au simulateur).
// L'ordre est celui de la cartouche ; essais/sons-dx.mjs le relit dans le firmware.
export const CARTOUCHES = {
  A: ['SOLID BASS|BASS', 'Mooger Low|BASS', 'LeaderTape|BASS', 'MORHOL TB1|BASS', 'BASS 3|BASS', 'BILL BASS|BASS', 'BASS 1|BASS', 'ELEC BASS|BASS',
    'S.BAS 27.7|BASS', 'RESONANCES|BASS', 'SYN-BASS 2|BASS', 'PRC SYNTH1|SYNTH', 'CROMA 2|SYNTH', 'ANALOG 4|SYNTH', 'ANALOG A|SYNTH', 'ANALOG 6|SYNTH',
    'CS 80|SYNTH', 'INSERT 1|SYNTH', 'SPIRAL|SYNTH', 'DX-TROTT|SYNTH', 'GASHAUS|PLUCK', 'RING DING|BELL', 'PAPAGAYO|SYNTH', 'WINEGLASS|BELL',
    'AMYTAL|SYNTH', 'FAIRLIGHT|SYNTH', '*PPG*Vol.1|SYNTH', '*PPG*Vol.2|PAD', '*Fairl. 3|PLUCK', '*Vocoder 2|SYNTH', '*Sequence|PLUCK', 'Bounce 4|SYNTH'],
  B: ['E.PIANO 1|KEYS', 'FENDER 1|KEYS', 'WINTRHODES|KEYS', 'RS-EP C|KEYS', '*Mark III|KEYS', 'CLAV-E.PNO|KEYS', 'SYN-CLAV|KEYS', 'CLAVINET|KEYS',
    'PIANO 5|KEYS', 'GRD PIANO1|KEYS', 'STEINWAY|KEYS', 'GUIT ACOUS|PLUCK', 'SITAR|PLUCK', 'KOTO|PLUCK', 'HARPSICH 1|KEYS', 'CLAV 3|KEYS',
    'XYLOPHONE|PERC', 'MARIMBA|PERC', 'VIBE 1|PERC', 'GLOKENSPL|PERC', 'BELL C|BELL', 'BELLS|BELL', 'TUB BELLS|BELL', 'GONG 2|PERC',
    'KETTLE 6|PERC', 'MID DRM 3|PERC', 'ORI DRUM 1|PERC', 'WOOD 6|PERC', 'LATN DRM 4|PERC', 'CIMBAL|PERC', 'SYNDM 25.8|PERC', 'B.DRM-SNAR|PERC'],
  C: ['CLICK 124|ORGAN', '*Hammond 1|ORGAN', 'E.ORGAN 3|ORGAN', '60-S ORGAN|ORGAN', 'OPTIC 28|ORGAN', 'PIPES 1|ORGAN', 'PIPES 3|ORGAN', 'PIPES 2|ORGAN',
    'JX-33-P|PAD', 'SOUNDTRACK|PAD', 'ICE PAD 2|PAD', 'M1 PADS|PAD', 'CARLOS 2|PAD', 'SOFT TOUCH|PAD', '*Planets|PAD', 'CIRRUS|PAD',
    'ENTRIX|PAD', 'MAL POLY|PAD', 'Textures 6|PAD', 'Etherial5a|PAD', "'Airy'|PAD", 'BORON A|PAD', 'VANGELIS 1|PAD', 'STRINGS C|STRING',
    'STRINGS 3|STRING', 'STRINGS 2|STRING', 'STRINGS 7|STRING', 'FULL STRIN|STRING', 'SYN-ORCH|STRING', 'BRASS 1|BRASS', 'BRASS 6 BC|BRASS', 'BR TRUMPET|BRASS'],
};

// Dans la liste, un type après l'autre.
export const TYPES = ['BASS', 'KEYS', 'ORGAN', 'PLUCK', 'BELL', 'PERC', 'STRING', 'BRASS', 'PAD', 'SYNTH'];

// Le calcul de KARMA (six_op_engine.cc) : HARM / 127 × 1,02 × 32, arrondi en dessous.
export const rangDe = (harm) => Math.min(31, Math.floor((harm * 32.64) / 127));
// Au milieu de la plage de chaque son : au bord, KARMA peut garder le voisin d'où il vient.
const HARMS = Array.from({ length: 32 }, (_, k) => {
  const plage = Array.from({ length: 128 }, (__, v) => v).filter((v) => rangDe(v) === k);
  return plage[plage.length >> 1];
});

// Où sont les trois cartouches, d'après ce que la machine annonce ; null : ce KARMA ne les a pas, ou les règle autrement.
// `modele` et `harm` manquent tant que le moteur n'a pas joué : la machine ne décrit que les moteurs en place.
function cartouches({ etat }, moteur) {
  const presets = etat.sons[moteur]?.presets ?? [];
  const desc = etat.desc.moteurs[moteur];
  const [modele, harm] = ['MODEL', 'HARM'].map((label) => desc?.find((d) => d.label === label));
  const liste = Object.keys(CARTOUCHES).map((lettre) => ({ lettre, n: presets.indexOf(`DX BANK ${lettre}`), valeur: modele?.noms.indexOf(`6OP ${lettre}`) ?? -1 }));
  if (liste.some((c) => c.n < 0) || (desc && !(harm?.min === 0 && harm.max === 127 && liste.every((c) => c.valeur >= 0)))) return null;
  return { liste, modele: modele?.id, harm: harm?.id };
}

function sonDx(karma, moteur, { lettre, n }, k) {
  const [nom, categorie] = CARTOUCHES[lettre][k].split('|');
  // une fois la banque chargée, donc décrite
  const reglages = () => {
    const c = cartouches(karma, moteur);
    return c ? [[c.modele, c.liste.find((x) => x.lettre === lettre).valeur], [c.harm, HARMS[k]]] : [];
  };
  return { cle: `f${n}.${k}`, n, nom, categorie, banque: lettre, reglages };
}

// Les sons d'usine d'un moteur, dans l'ordre de la machine : [{cle, n}]. Les trois banques en sortent, et leurs sons suivent,
// par type : {cle, n, nom, categorie, banque, reglages} (`reglages` va à karma.choisirSon).
export function sonsUsine(karma, moteur) {
  const c = cartouches(karma, moteur);
  const usine = (karma.etat.sons[moteur]?.presets ?? []).flatMap((brut, n) => (brut === '-' || c?.liste.some((x) => x.n === n) ? [] : [{ cle: `f${n}`, n }]));
  const dx = (c?.liste ?? []).flatMap((banque) => CARTOUCHES[banque.lettre].map((_, k) => sonDx(karma, moteur, banque, k)));
  return [...usine, ...TYPES.flatMap((t) => dx.filter((s) => s.categorie === t))];
}

// Le son DX7 que ces réglages jouent, ou null. MODEL fait foi : tourné de 6OP A à 6OP B, c'est la cartouche B qui joue.
export function sonDxEnJeu(karma, moteur, preset, params) {
  const c = params && cartouches(karma, moteur);
  if (!c?.liste.some((x) => x.n === preset)) return null;
  const banque = c.liste.find((x) => x.valeur === params[c.modele]);
  return banque ? sonDx(karma, moteur, banque, rangDe(params[c.harm])) : null;
}

// La `cle` du son d'une piste ; celle d'une banque, absente de la liste, quand le modèle n'est plus un DX7.
export const cleEnJeu = (karma, { moteur, preset, params }) => sonDxEnJeu(karma, moteur, preset, params)?.cle ?? `f${preset}`;
