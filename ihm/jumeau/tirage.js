// SPDX-License-Identifier: GPL-3.0-only
// Le bouton Random : un son au hasard, mais qui se joue. Un tirage uniforme donne surtout du silence, du bruit ou du
// saturé ; ici :
//   1. la matière vient des sons d'usine du moteur : deux « parents » croisés réglage par réglage, puis écartés un peu ;
//   2. le labo joue le résultat avec les notes et la durée de la piste, et le compare à ses parents : assez fort dès la
//      note, juste comme eux, ni saturé ni strident, éteint après ;
//   3. le Trim du son est calé pour que deux tirages aient le même volume.
//   4. la voix (Poly, Mono, Legato, Unisson, glide) suit le son, comme dans les sons d'usine, dans ce que la piste permet.
// Fonctions pures (pas de DOM), essayées en nombre par essais/hasard.mjs.

const [ATK, DEC, SUS, REL, ENV_FORME, TRIM] = [1, 2, 3, 4, 7, 8];
const [LFO_RATE, LFO_ONDE, LFO_FORME] = [9, 10, 15];
const [VOIX, GLIDE, GLIDE_MODE, DETUNE] = [37, 38, 41, 44];
const [POLY, MONO, LEGATO, UNISSON] = [0, 1, 2, 3];
const E0 = 63;
export const LFO = [9, 10, 11, 12, 13, 14, 15, 16, 60, 61, 62];
// Tout ce qu'un tirage peut changer : le moteur, son enveloppe, son LFO, son Trim, sa voix. Rien d'autre (ni volume, ni
// mix, ni arpège, ni gamme, ni séquence).
export const REGLAGES_DU_SON = [ATK, DEC, SUS, REL, 5, 6, ENV_FORME, TRIM, ...LFO, VOIX, GLIDE, GLIDE_MODE, DETUNE, 59, 63, 64, 65, 66, 67, 68, 69, 70];

const NIVEAU = -15;            // dB, le volume médian des sons d'usine au labo
const TRIM_MAX = 30;
// Ce que chaque moteur a de particulier. `modele` : E0 choisit une autre synthèse, on ne croise pas deux modèles.
// `listes` : des choix, pas des quantités. `exclus` : bruits, percussions, voix parlée, accords tout faits (une séquence
// par-dessus sonne faux) ; et FOLD de PLAITS (0) : revenir de FOLD au modèle Plaits d'avant plante KARMA (3.1.6 et 3.2,
// voir compiler.sh), ce qu'un Random suivi de ⌘Z ferait. `serre` : trop lourds pour le FM-1 hors des réglages d'usine.
// `unisson` : permis là où six voix empilées ne coûtent pas trop au FM-1. `cordes` : STRING et MODAL, que KARMA ne pince
// pas sur une voix qui sonne encore (SPEC « Notes perdues ») : Poly et Release court. `uneVoix` : ses slides suffisent,
// pas de glide en Legato.
const MOTEURS = {
  ACID: { listes: { 63: [0, 1] }, ecart: 16, uneVoix: true },
  JUNO: { listes: { 63: [0, 1, 2], 70: [0, 1, 2, 3] }, ecart: 14, unisson: true },
  ELEMENTS: { modele: true, ecart: 14, serre: [4] },
  PLAITS: { modele: true, ecart: 14, cordes: [16, 17], exclus: [0, 4, 18, 19, 20, 21, 22, 23], sons: ['GLISS CLOUD', 'GRAIN RAIN'], libres: { 9: [64], 10: [64], 11: [64] } },
};
export const moteurConnu = (nom) => nom in MOTEURS;

const entre = (v, a, b) => Math.max(a, Math.min(b, v));
const moyenne = (l) => l.reduce((s, v) => s + v, 0) / l.length;

export function tirer(labo, { piste, moteur, nom, presets, params, notes, duree, accords = false, slides = false, evite = [] }, alea = Math.random) {
  const M = MOTEURS[nom];
  const hasard = (l) => l[Math.floor(alea() * l.length)];
  const gauss = (sigma) => sigma * Math.sqrt(-2 * Math.log(1 - alea())) * Math.cos(2 * Math.PI * alea());
  const usine = labo.sonsUsine(piste, moteur, presets.length, REGLAGES_DU_SON)
    .filter((p, n) => presets[n] !== '-' && !M.exclus?.includes(p[E0]) && !M.sons?.includes(presets[n]));
  // La transposition, la priorité et l'attribution des voix de la piste : le tirage les entend, il ne les touche pas.
  const fixe = Object.fromEntries([28, 42, 43].map((id) => [id, params[id]]));
  const jouer = (p) => labo.ecouter(piste, moteur, { ...fixe, ...p }, { notes, duree, transpose: params[28] });
  const modeles = M.modele ? [...new Set(usine.map((p) => p[E0]))].filter((m) => !(slides && M.cordes?.includes(m))) : [null];
  const frais = modeles.filter((m) => !evite.includes(m));

  // La voix part de celle du son d'usine. Des accords écrits (ou le mode Accord) : Poly, sinon des notes se perdent. Des
  // slides : jamais Poly, qui ne les joue pas. Glide : court, une fois sur trois ; Mono glisse à chaque note.
  function voixDe(parent, modele) {
    const chances = accords || M.cordes?.includes(modele) ? { [POLY]: 1 } : parent[VOIX] === POLY
      ? { [POLY]: slides ? 0 : 65, [LEGATO]: 15, [MONO]: 10, [UNISSON]: M.unisson ? 15 : 0 }
      : { [LEGATO]: 50, [MONO]: 35, [UNISSON]: M.unisson ? 15 : 0 };
    let reste = alea() * Object.values(chances).reduce((s, v) => s + v, 0);
    const voix = Number(Object.keys(chances).find((v) => (reste -= chances[v]) < 0));
    const glisse = voix === MONO || (voix !== POLY && !M.uneVoix);
    return {
      [VOIX]: voix,
      [GLIDE]: glisse && alea() < 0.35 ? Math.round(8 + alea() * 20) : voix === POLY ? 0 : parent[GLIDE],
      [GLIDE_MODE]: 0,
      [DETUNE]: voix === UNISSON ? Math.round(16 + alea() * 40) : 40,
    };
  }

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
    Object.assign(son, voixDe(a, modele));
    if (M.cordes?.includes(modele)) son[REL] = Math.min(son[REL], 20);
    return { son, parents: [a, b] };
  }

  // L'Unisson bat : ses pics changent d'une note à l'autre, il vise 3 dB plus bas.
  const caler = (son) => {
    const cible = son[VOIX] === UNISSON ? NIVEAU - 3 : NIVEAU;
    let ecoute = jouer(son);
    for (let k = 0; k < 2; k++) {
      const trop = Math.max(...ecoute.map((x) => x.sature));
      const manque = cible - moyenne(ecoute.map((x) => x.niveau));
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
    if (!raison) {
      jouer(son);
      if (labo.perdues({ piste, note: notes[0], duree: Math.min(duree, 150) }) > 2) raison = 'notes perdues';
    }
    if (!raison) return { son, modele: M.modele ? son[E0] : null, essais: essai, refus, ecoute };
    refus.push(raison);
  }
  // Rien de bon en trente essais (un tirage sur mille) : un son d'usine, au même volume, le premier qui se joue.
  let repli;
  for (let reste = usine.filter((p) => !M.modele || (frais.length ? frais : modeles).includes(p[E0])); reste.length;) {
    const parent = hasard(reste);
    reste = reste.filter((p) => p !== parent);
    const son = { ...parent, ...voixDe(parent, parent[E0]) };
    if (M.cordes?.includes(son[E0])) son[REL] = Math.min(son[REL], 20);
    repli = { son, modele: M.modele ? son[E0] : null, essais: 31, refus, ecoute: caler(son) };
    if ([null, 'pareil'].includes(defaut(son, repli.ecoute, [parent]))) break;
  }
  return repli;
}
