// SPDX-License-Identifier: GPL-3.0-only
// Les versions de KARMA : celles essayées avec l'appli, et ce que chacune apporte, en clair (d'après les notes de la
// version sur GitHub). Une version absente de NOUVEAUTES : on ne montre que le lien vers ses notes.

export const KARMA_ESSAYEES = ['3.1.6', '3.2'];

export const NOUVEAUTES = {
  '3.2': {
    apporte: [
      'Enregistrer un son dans le FM-1, par l’USB ou depuis le téléphone, puis le jouer et le découper.',
      'Un vocodeur : ta voix fait parler le synthé.',
      'Le Bluetooth : écouter le téléphone dans le FM-1, ou jouer sans câble. Éteint tant que tu ne l’allumes pas.',
      'Le FM-1 sert aussi de haut-parleur à l’ordinateur.',
      'Une page MIX pour couper chaque son de la batterie.',
      'Les sons lourds tiennent mieux.',
    ],
    habitudes: [
      'MIDI LEARN : GLO + fa dièse 3, tenu une seconde.',
      'Le visualiseur ne garde que le magnétophone.',
      'Pendant le Bluetooth audio, l’effet STUT est coupé.',
    ],
  },
};

// « FELUCCA KARMA 3.1.6 » ou « v3.2 » -> « 3.1.6 », « 3.2 » ; null sans numéro.
export const numero = (texte) => /\d+(?:\.\d+)+/.exec(texte ?? '')?.[0] ?? null;

// Comparaison par nombres : 3.10 > 3.9, 3.2 > 3.1.6, 3.2 = 3.2.0.
export function comparer(a, b) {
  const [x, y] = [a, b].map((v) => v.split('.').map(Number));
  for (let i = 0; i < Math.max(x.length, y.length); i++) if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) - (y[i] ?? 0);
  return 0;
}
