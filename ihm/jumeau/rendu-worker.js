// SPDX-License-Identifier: GPL-3.0-only
// La chanson en son, hors du fil de la page (rendu.js). Reçoit {wasm, source, options, passes}, puis {suite} après chaque
// message à attendre ; envoie {part} (0 à 1), {trames}, {octets} (un bloc en base64) puis {fini}, ou {erreur}. `passes` : ce que
// chaque fichier garde (rendu.js, blocs) ; tous ont `trames` trames, l'un après l'autre. La page prend les blocs un par un :
// le calcul ne s'entasse pas. Annuler : la page arrête le worker.
import { creerRendu, enBase64 } from './rendu.js';

let suite = Promise.withResolvers();
const attendre = async (message) => {
  suite = Promise.withResolvers();
  postMessage(message);
  await suite.promise;
};
// Le k-ième passage sur n ; une part tous les centièmes à peu près.
const avancement = (k, n) => {
  let dite = 0;
  return (x) => { if (x - dite >= n / 100) { dite = x; postMessage({ part: (k + x) / n }); } };
};

addEventListener('message', async ({ data }) => {
  if (data.suite) { suite.resolve(); return; }
  try {
    const rendu = await creerRendu(data.wasm, data.source, data.options);
    const passes = data.passes ?? [null];
    const { trames } = rendu.mesurer(avancement(0, passes.length + 1));
    await attendre({ trames });
    for (const [i, passe] of passes.entries()) {
      for (const bloc of rendu.blocs(avancement(i + 1, passes.length + 1), passe)) await attendre({ octets: enBase64(bloc) });
    }
    postMessage({ fini: true });
  } catch (erreur) {
    console.info('chanson en WAV', erreur);
    postMessage({ erreur: erreur.message });
  }
});
