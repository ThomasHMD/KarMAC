// SPDX-License-Identifier: GPL-3.0-only
// Le bouton Random : un son au hasard, mais qui se joue. Un tirage uniforme donne surtout du silence, du bruit ou du
// saturé ; ici :
//   1. la matière vient des sons d'usine du moteur : deux « parents » croisés réglage par réglage, puis écartés un peu ;
//   2. le labo joue le résultat avec les notes et la durée de la piste, et le compare à ses parents : assez fort dès la
//      note, juste comme eux, ni saturé ni strident, éteint après ;
//   3. le Trim du son est calé pour que deux tirages aient le même volume.
// Fonctions pures (pas de DOM), essayées en nombre par essais/hasard.mjs.

const [ATK, DEC, SUS, REL, ENV_FORME, TRIM] = [1, 2, 3, 4, 7, 8];
const [LFO_RATE, LFO_ONDE, LFO_FORME] = [9, 10, 15];
const E0 = 63;
export const LFO = [9, 10, 11, 12, 13, 14, 15, 16, 60, 61, 62];
// Tout ce qu'un tirage peut changer : le moteur, son enveloppe, son LFO, son Trim. Rien d'autre (ni volume, ni mix, ni
// voix, ni arpège, ni gamme, ni séquence).
export const REGLAGES_DU_SON = [ATK, DEC, SUS, REL, 5, 6, ENV_FORME, TRIM, ...LFO, 59, 63, 64, 65, 66, 67, 68, 69, 70];

const NIVEAU = -15;            // dB, le volume médian des sons d'usine au labo
const TRIM_MAX = 30;
// Ce que chaque moteur a de particulier. `modele` : E0 choisit une autre synthèse, on ne croise pas deux modèles.
// `listes` : des choix, pas des quantités. `exclus` : bruits, percussions, voix parlée, accords tout faits (une séquence
// par-dessus sonne faux) ; et FOLD de PLAITS (0) : revenir de FOLD au modèle Plaits d'avant plante KARMA (3.1.6 et 3.2,
// voir compiler.sh), ce qu'un Random suivi de ⌘Z ferait. `serre` : trop lourds pour le FM-1 hors des réglages d'usine.
const MOTEURS = {
  ACID: { listes: { 63: [0, 1] }, ecart: 16 },
  JUNO: { listes: { 63: [0, 1, 2], 70: [0, 1, 2, 3] }, ecart: 14 },
  ELEMENTS: { modele: true, ecart: 14, serre: [4] },
  PLAITS: { modele: true, ecart: 14, exclus: [0, 4, 18, 19, 20, 21, 22, 23], sons: ['GLISS CLOUD', 'GRAIN RAIN'], libres: { 9: [64], 10: [64], 11: [64] } },
};
export const moteurConnu = (nom) => nom in MOTEURS;

const entre = (v, a, b) => Math.max(a, Math.min(b, v));
const moyenne = (l) => l.reduce((s, v) => s + v, 0) / l.length;

export function tirer(labo, { piste, moteur, nom, presets, params, notes, duree, evite = [] }, alea = Math.random) {
  const M = MOTEURS[nom];
  const hasard = (l) => l[Math.floor(alea() * l.length)];
  const gauss = (sigma) => sigma * Math.sqrt(-2 * Math.log(1 - alea())) * Math.cos(2 * Math.PI * alea());
  const usine = labo.sonsUsine(piste, moteur, presets.length, REGLAGES_DU_SON)
    .filter((p, n) => presets[n] !== '-' && !M.exclus?.includes(p[E0]) && !M.sons?.includes(presets[n]));
  // La voix (mono, poly, glide) et la transposition de la piste : le tirage les entend, il ne les touche pas.
  const fixe = Object.fromEntries([28, 37, 38, 41, 42, 43, 44].map((id) => [id, params[id]]));
  const jouer = (p) => labo.ecouter(piste, moteur, { ...fixe, ...p }, { notes, duree, transpose: params[28] });
  const modeles = M.modele ? [...new Set(usine.map((p) => p[E0]))] : [null];
  const frais = modeles.filter((m) => !evite.includes(m));

  function candidat() {
    const modele = hasard(frais.length ? frais : modeles);
    const famille = modele === null ? usine : usine.filter((p) => p[E0] === modele);
    const [a, b] = [hasard(famille), hasard(famille)];
    const son = {};
    for (let id = E0; id < E0 + 8; id++) {
      if (M.modele && id === E0) { son[id] = modele; continue; }
      if (M.listes?.[id]) { son[id] = hasard(M.listes[id]); continue; }
      if (M.libres?.[modele]?.includes(id)) { son[id] = Math.floor(alea() * 128); continue; }       // DX : le numéro du patch
      const valeurs = famille.map((p) => p[id]);
      const [bas, haut] = [Math.min(...valeurs), Math.max(...valeurs)];
      if (!haut && usine.every((p) => !p[id])) { son[id] = 0; continue; }                            // réglage sans emploi
      const marge = M.serre?.includes(modele) ? 0 : famille.length > 1 ? 18 : 30;
      const g = alea();
      const v = g < 0.45 ? a[id] : g < 0.9 ? b[id] : (a[id] + b[id]) / 2;
      son[id] = Math.round(entre(v + gauss(M.ecart), Math.max(0, bas - marge), Math.min(127, haut + marge)));
    }
    // L'enveloppe : celle d'un son de la même sorte. Les modèles qui s'éteignent seuls gardent la leur (Sustain au fond).
    const seul = (p) => p[SUS] === 127;
    const e = hasard(usine.filter((p) => seul(p) === seul(a) && (!M.serre?.includes(modele) || p[E0] === modele)));
    for (const [id, max] of [[ATK, 90], [DEC, 127], [SUS, 127], [REL, 100]]) {
      son[id] = id === SUS && seul(a) ? 127 : Math.round(entre(e[id] + (e[id] ? gauss(8) : 0), 0, max));
    }
    son[5] = 0;
    son[6] = 0;
    son[59] = 0;
    son[ENV_FORME] = alea() < 0.25 ? Math.round((alea() < 0.5 ? -1 : 1) * (8 + alea() * 26)) : 0;
    for (const id of LFO) son[id] = b[id];
    if (!LFO.some((id) => id >= 13 && id <= 16 && b[id]) && alea() < 0.25) {
      son[LFO_ONDE] = hasard([0, 1]);
      son[LFO_RATE] = Math.round(14 + alea() * 46);
      son[LFO_FORME] = Math.round((alea() < 0.5 ? -1 : 1) * (12 + alea() * 34));
    }
    son[TRIM] = a[TRIM];
    return { son, parents: [a, b] };
  }

  const caler = (son) => {
    let ecoute = jouer(son);
    for (let k = 0; k < 2; k++) {
      const trop = Math.max(...ecoute.map((x) => x.sature));
      const manque = NIVEAU - moyenne(ecoute.map((x) => x.niveau));
      const v = Math.round(entre(son[TRIM] + (trop > 0.004 ? Math.min(manque * 2, -5) : manque * 2), -50, TRIM_MAX));
      if (Math.abs(v - son[TRIM]) < 2) break;
      son[TRIM] = v;
      ecoute = jouer(son);
    }
    return ecoute;
  };
  const memoire = new Map();
  const reference = (p) => {
    if (!memoire.has(p)) memoire.set(p, jouer(p));
    return memoire.get(p);
  };

  // Pourquoi un son ne va pas ; null s'il se joue.
  function defaut(son, ecoute, parents) {
    const refs = parents.map(reference);
    const niveaux = ecoute.map((x) => x.niveau);
    if (Math.min(...niveaux) < NIVEAU - 7.5) return 'trop faible';
    if (Math.max(...niveaux) > NIVEAU + 7) return 'trop fort';
    if (Math.max(...ecoute.map((x) => x.sature)) > 0.002) return 'saturé';
    if (ecoute.some((x) => x.queue > x.niveau - 17)) return 'ne s’éteint pas';
    const juste = Math.min(0.9, Math.max(...refs.map((r) => Math.min(...r.map((x) => x.justesse)))) - 0.12);
    if (Math.min(...ecoute.map((x) => x.justesse)) < juste) return 'faux';
    const aigu = Math.max(2500, ...refs.map((r) => Math.max(...r.map((x) => x.brillance)))) * 1.3;
    if (Math.max(...ecoute.map((x) => x.brillance)) > Math.min(6500, aigu)) return 'strident';
    const ici = Array.from({ length: 8 }, (_, k) => (son[E0 + k] - params[E0 + k]) / 127);
    if (son[E0] === params[E0] && Math.hypot(...ici) < 0.3) return 'pareil';
    return null;
  }

  const refus = [];
  for (let essai = 1; essai <= 30; essai++) {
    const { son, parents } = candidat();
    const ecoute = caler(son);
    let raison = defaut(son, ecoute, parents);
    // Un archet ou un rebond ne part jamais deux fois pareil : le son retenu est rejoué quatre fois.
    for (let k = 0; !raison && k < 4; k++) raison = defaut(son, jouer(son), parents);
    if (!raison) return { son, modele: M.modele ? son[E0] : null, essais: essai, refus, ecoute };
    refus.push(raison);
  }
  // Rien de bon en trente essais (jamais vu) : un son d'usine tel quel.
  const son = { ...hasard(usine) };
  return { son, modele: M.modele ? son[E0] : null, essais: 31, refus, ecoute: jouer(son) };
}
