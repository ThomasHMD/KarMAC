// SPDX-License-Identifier: GPL-3.0-only
// Le jumeau hors du fil de la page. La page envoie {id, nom, args}, reçoit {id, resultat} et des {evenement}.
import { creerPilote } from './pilote.js';

let pilote;
const file = [];

const emettre = (evenement) => {
  const transfert = evenement.rgba ? [evenement.rgba.buffer] : [];
  postMessage({ evenement }, transfert);
};
const traiter = ({ id, nom, args }) => {
  try {
    postMessage({ id, resultat: pilote.executer(nom, args) });
  } catch (erreur) {
    postMessage({ id, erreur: String(erreur) });
  }
};

addEventListener('message', async ({ data }) => {
  if (data.nom === 'ouvrir') {
    try {
      pilote?.executer('arreter');
      pilote = null;
      pilote = await creerPilote(data.args.wasm, emettre);
      postMessage({ id: data.id, resultat: true });
      file.splice(0).forEach(traiter);
    } catch (erreur) {
      postMessage({ id: data.id, erreur: String(erreur) });
    }
  } else if (pilote) traiter(data);
  else file.push(data);
});
