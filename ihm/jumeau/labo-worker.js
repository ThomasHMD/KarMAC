// SPDX-License-Identifier: GPL-3.0-only
// Le labo hors du fil de la page : {id, wasm} l'ouvre, {id, demande} tire un son. Répond {id, resultat | erreur}.
import { creerLabo } from './labo.js';
import { tirer } from './tirage.js';

let labo = null;
let file = Promise.resolve();
addEventListener('message', ({ data: { id, wasm, demande } }) => {
  file = file.then(async () => {
    try {
      if (wasm) labo = await creerLabo(wasm);
      if (!labo) throw new Error('labo : ce karma.wasm ne donne pas le son');
      postMessage({ id, resultat: demande ? tirer(labo, demande) : true });
    } catch (erreur) { postMessage({ id, erreur: String(erreur?.message ?? erreur) }); }
  });
});
