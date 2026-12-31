// SPDX-License-Identifier: GPL-3.0-only
// Les sons d'usine d'un moteur, et les 96 sons DX7 que PLAITS cache derrière trois d'entre eux : DX BANK A, B et C sont des
// cartouches de 32 sons (MODEL choisit la cartouche, HARM le son), et KARMA n'en dit pas les noms.

// Le nom gravé dans la cartouche (KARMA, firmware/mi/plaits/resources.cc, licence MIT), sans ses espaces de remplissage,
// puis sa catégorie quand le nom la dit. L'ordre est celui de la cartouche ; essais/sons-dx.mjs le relit dans le firmware.
export const CARTOUCHES = {
  A: ['SOLID BASS|BASS', 'Mooger Low', 'LeaderTape', 'MORHOL TB1', 'BASS 3|BASS', 'BILL BASS|BASS', 'BASS 1|BASS', 'ELEC BASS|BASS',
    'S.BAS 27.7', 'RESONANCES', 'SYN-BASS 2|BASS', 'PRC SYNTH1', 'CROMA 2', 'ANALOG 4', 'ANALOG A', 'ANALOG 6',
    'CS 80', 'INSERT 1', 'SPIRAL', 'DX-TROTT', 'GASHAUS', 'RING DING', 'PAPAGAYO', 'WINEGLASS',
    'AMYTAL', 'FAIRLIGHT', '*PPG*Vol.1', '*PPG*Vol.2', '*Fairl. 3', '*Vocoder 2', '*Sequence', 'Bounce 4'],
  B: ['E.PIANO 1|KEYS', 'FENDER 1', 'WINTRHODES|KEYS', 'RS-EP C', '*Mark III', 'CLAV-E.PNO|KEYS', 'SYN-CLAV|KEYS', 'CLAVINET|KEYS',
    'PIANO 5|KEYS', 'GRD PIANO1|KEYS', 'STEINWAY|KEYS', 'GUIT ACOUS|PLUCK', 'SITAR|PLUCK', 'KOTO|PLUCK', 'HARPSICH 1|KEYS', 'CLAV 3|KEYS',
    'XYLOPHONE|PERC', 'MARIMBA|PERC', 'VIBE 1|PERC', 'GLOKENSPL|PERC', 'BELL C|BELL', 'BELLS|BELL', 'TUB BELLS|BELL', 'GONG 2|PERC',
    'KETTLE 6', 'MID DRM 3|PERC', 'ORI DRUM 1|PERC', 'WOOD 6', 'LATN DRM 4|PERC', 'CIMBAL', 'SYNDM 25.8', 'B.DRM-SNAR|PERC'],
  C: ['CLICK 124', '*Hammond 1|ORGAN', 'E.ORGAN 3|ORGAN', '60-S ORGAN|ORGAN', 'OPTIC 28', 'PIPES 1', 'PIPES 3', 'PIPES 2',
    'JX-33-P', 'SOUNDTRACK', 'ICE PAD 2|PAD', 'M1 PADS|PAD', 'CARLOS 2', 'SOFT TOUCH', '*Planets', 'CIRRUS',
    'ENTRIX', 'MAL POLY', 'Textures 6', 'Etherial5a', "'Airy'", 'BORON A', 'VANGELIS 1', 'STRINGS C|STRING',
    'STRINGS 3|STRING', 'STRINGS 2|STRING', 'STRINGS 7|STRING', 'FULL STRIN|STRING', 'SYN-ORCH', 'BRASS 1|BRASS', 'BRASS 6 BC|BRASS', 'BR TRUMPET|BRASS'],
};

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

// Les sons d'usine d'un moteur, dans l'ordre : [{cle, n}], et à la place des trois banques {cle, n, nom, categorie, banque,
// reglages} pour chacun de leurs sons (`reglages` va à karma.choisirSon).
export function sonsUsine(karma, moteur) {
  const c = cartouches(karma, moteur);
  return (karma.etat.sons[moteur]?.presets ?? []).flatMap((brut, n) => {
    const banque = c?.liste.find((x) => x.n === n);
    if (banque) return CARTOUCHES[banque.lettre].map((_, k) => sonDx(karma, moteur, banque, k));
    return brut === '-' ? [] : [{ cle: `f${n}`, n }];
  });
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
