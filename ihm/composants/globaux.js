// SPDX-License-Identifier: GPL-3.0-only
// Les effets et réglages communs aux quatre pistes. Toujours visibles.
import { elt } from './reglage.js';
import { groupe } from './panneau-piste.js';

const BLOCS = [
  [['Delay', 'delay', [[4, 'Time'], [5, 'Feedback'], [6, 'Color'], [7, 'Mix']]],
    ['Reverb et Chorus', 'reverb', [[8, 'Reverb Size'], [9, 'Damping'], [10, 'Chorus Rate'], [11, 'Depth']]],
    ['Master et tempo', 'master', [[27, 'Dust'], [28, 'Duck'], [29, 'Filtre général'], [30, 'Roll'], [0, 'Tempo'], [1, 'Swing'], [2, 'Métronome'], [3, 'Accord général']]]],
  [['Cloud', 'cloud', [[45, 'Envoi'], [46, 'Position'], [47, 'Size'], [48, 'Pitch'], [49, 'Densité'], [50, 'Texture'], [51, 'Feedback'], [52, 'Freeze']]],
    ['Texture', 'texture', [[37, 'Source'], [38, 'Volume'], [39, 'Tone'], [40, 'Mouvement'], [41, 'Rate'], [42, 'Quand'], [43, 'Duck']]]],
  [['MIDI', 'midi', [[13, 'Horloge'], [14, 'MIDI In'], [12, 'MIDI Out'], [103, 'Contrôleur'], [33, 'Canal piste 1'], [34, 'Canal piste 2'], [35, 'Canal piste 3'], [24, 'Canal batterie'], [36, 'Autres canaux'], [44, 'Plage de Bend']]],
    ['Suite d’accords', 'harmo', [[104, 'Tonique générale'], [105, 'Gamme générale'], [106, 'Progression'], [107, 'Mesures']]]],
];

const MODULE = { Delay: 'delay', 'Reverb et Chorus': 'reverb-chorus', 'Master et tempo': 'master', Cloud: 'cloud', Texture: 'texture', MIDI: 'midi', 'Suite d’accords': 'harmonie' };

export function monter(racine, ctx) {
  const tete = elt('div', 'sr');
  tete.append(elt('h2', '', 'Effets et globaux'));
  const cols = elt('div', 'cols');
  for (const colonne of BLOCS) {
    const c = elt('div', 'colonne');
    for (const [titre, icone, liste] of colonne) {
      const g = groupe(titre, icone, MODULE[titre]);
      for (const [id, court] of liste) g.corps.append(ctx.tableau.reglage({ portee: 'global', id, court }));
      c.append(g.el);
    }
    cols.append(c);
  }
  racine.replaceChildren(tete, cols);
  return { detruire() { racine.replaceChildren(); } };
}
