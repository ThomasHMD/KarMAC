// SPDX-License-Identifier: GPL-3.0-only
// La chanson en son, hors du fil de la page (rendu.js). Reçoit {wasm, source, options}, puis {suite} après chaque message à
// attendre ; envoie {part} (0 à 1), {trames}, {octets} (un bloc en base64) puis {fini}, ou {erreur}. La page prend les blocs un
// par un : le calcul ne s'entasse pas. Annuler : la page arrête le worker.
import { creerRendu, enBase64 } from './rendu.js';

let suite = Promise.withResolvers();
const attendre = async (message) => {
  suite = Promise.withResolvers();
  postMessage(message);
  await suite.promise;
};
// Le premier passage compte pour la moitié ; une part tous les centièmes.
const avancement = (de) => {
  let dite = 0;
  return (x) => { if (x - dite >= 0.02) { dite = x; postMessage({ part: de + x / 2 }); } };
};

addEventListener('message', async ({ data }) => {
  if (data.suite) { suite.resolve(); return; }
  try {
    const rendu = await creerRendu(data.wasm, data.source, data.options);
    const { trames } = rendu.mesurer(avancement(0));
    await attendre({ trames });
    for (const bloc of rendu.blocs(avancement(0.5))) await attendre({ octets: enBase64(bloc) });
    postMessage({ fini: true });
  } catch (erreur) {
    console.info('chanson en WAV', erreur);
    postMessage({ erreur: erreur.message });
  }
});
