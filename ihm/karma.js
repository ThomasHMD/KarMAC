// SPDX-License-Identifier: GPL-3.0-only
// Le protocole de l'éditeur KARMA (web/EDITOR_PROTOCOL.md) et l'état complet de la machine.
//
//   const karma = new Karma(pont);
//   karma.sur('change', ({portee, piste, id, valeur, origine}) => …);
//   await karma.connecter();          // puis karma.etat dit tout
//
// Une seule question à la fois ; les écritures en attente d'un même paramètre se remplacent (la dernière
// gagne), au plus une toutes les 30 ms par paramètre.

export const CMD = Object.freeze({
  INFO: 1, GET: 2, SET: 3, DUMP: 4, DESC: 5, PRESET: 8, PROJECT: 9, NAMES: 10,
  SMP_INFO: 15, WATCH: 22, CHANGED: 23, RELOAD: 24, PING: 25, STEP_CHANGED: 26,
  TRACK: 27, TRACK_MIX: 28, TRACK_DUMP: 29, TRACK_STEP: 30, TRACK_PARAM: 31, TRACK_CHANGED: 32, DRUM_STEP: 33,
  BK_LIST: 34, BK_GET: 35, BK_PUT: 36, LOCK_GET: 37, LOCK_SET: 38, MICRO_GET: 39, MICRO_SET: 40,
  FILL_GET: 41, FILL_SET: 42, STAT: 90, SONG: 95,
  UP_LIST: 16, UP_GET: 17, UP_PUT: 18, UP_STORE: 19, UP_LOAD: 20, UP_ERASE: 21,
});

export const PISTE_BATTERIE = 3;
export const NB_PISTES = 4;
export const NB_VOIES = 16;
export const VOIES_BATTERIE = Object.freeze([
  ['Kick', 36], ['Kick 2', 35], ['Snare', 38], ['Clap', 39], ['Hi-hat fermé', 42], ['Hi-hat ouvert', 46],
  ['Hi-hat au pied', 44], ['Rimshot', 37], ['Snare 2', 40], ['Tom grave', 43], ['Tom aigu', 48], ['Crash', 49],
  ['Ride', 51], ['Shaker', 70], ['Conga', 63], ['Cowbell', 56],
].map(([nom, note]) => Object.freeze({ nom, note })));
export const TEMPS = Object.freeze(['note', 'liaison', 'silence']);
export const CONDITIONS = Object.freeze(['toujours', 'remplissage seulement', 'hors remplissage']);
export const NIVEAUX = Object.freeze(['normal', 'ghost', 'doux', 'fort']);   // 0..3, comme la machine les code
export const DECALAGE_MIN = -32;
export const DECALAGE_MAX = 31;

const FMT = { INT: 0, PCT: 1, BIPCT: 2, TIME: 3, LFOHZ: 4, CUTOFF: 5, DB: 6, SEMI: 7, ENUM: 8, BPM: 9, NOTE: 10, ONOFF: 11, OCT: 12, STEPS: 13, SWING: 14, FILT: 15 };
const NOTES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const ECRITURE_MIN_MS = 30;
// Deux lectures de la même place SONG : même longueur, même CRC.
export const memeEmpreinte = (a, b) => Boolean(a && b) && a.utilisee === b.utilisee && (!a.utilisee || (a.len === b.len && a.crc === b.crc));
const ECHO_MS = 1500;
const FLUX_MAX_MS = 250;             // un pas réécrit sans arrêt par la machine est relu au moins à ce rythme
const TRIM = 8;                      // P_ED_FX, le niveau du son, par demi-décibel
const TRIM_CREUX = 16;               // de combien reglerSon le baisse : 8 dB
const REL = 4;
const STAT_A_L_ARRET = 60;       // ms entre deux STAT : le départ d'un PLAY appuyé sur la machine est pris à la moitié près
const STAT_EN_LECTURE = 120;
const STAT_EN_ECRITURE = 500;   // pendant une restauration : chaque question prend la place d'un morceau de boucle
const ANNONCE_MS = 100;

/* ---------------------------------------------------------------- codage */

export const v14 = (v) => { const u = Math.max(0, Math.min(16383, Math.round(v) + 8192)); return [u & 127, u >> 7]; };
export const lireV14 = (a, i = 0) => (a[i] | (a[i + 1] << 7)) - 8192;
export const u35 = (v) => [0, 7, 14, 21, 28].map((d) => Math.floor(v / 2 ** d) & 127);
export const lireU35 = (a, i = 0) => [0, 1, 2, 3, 4].reduce((s, k) => s + (a[i + k] & 127) * 2 ** (7 * k), 0);
export function pack7(octets) {
  const out = [];
  for (let i = 0; i < octets.length; i += 7) {
    const groupe = Array.from(octets.slice(i, i + 7));
    out.push(groupe.reduce((m, o, k) => m | ((o >> 7) << k), 0), ...groupe.map((o) => o & 127));
  }
  return out;
}
export function unpack7(a) {
  const out = [];
  for (let i = 0; i < a.length;) {
    const m = a[i++];
    for (let j = 0; j < 7 && i < a.length; j++, i++) out.push(a[i] | (((m >> j) & 1) << 7));
  }
  return Uint8Array.from(out);
}
const TABLE_CRC = Uint32Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
export function crc32(octets) {
  let c = 0xFFFFFFFF;
  for (let i = 0; i < octets.length; i++) c = TABLE_CRC[(c ^ octets[i]) & 255] ^ (c >>> 8);
  return (c ^ 0xFFFFFFFF) >>> 0;
}
const enBase64 = (o) => (o.toBase64 ? o.toBase64() : btoa(Array.from(o, (b) => String.fromCharCode(b)).join('')));
const deBase64 = (t) => (Uint8Array.fromBase64 ? Uint8Array.fromBase64(t) : Uint8Array.from(atob(t), (c) => c.charCodeAt(0)));

function lecteur(a) {
  let i = 0;
  return {
    b: () => a[i++],
    v: () => { const x = lireV14(a, i); i += 2; return x; },
    u: () => { const x = lireU35(a, i); i += 5; return x; },
    s: () => {
      let t = '';
      while (i < a.length && a[i]) t += String.fromCharCode(a[i++]);
      i++;
      return t;
    },
    reste: () => a.length - i,
  };
}

/* La valeur telle que la machine l'écrit (port de fmtValue de l'éditeur officiel) : [texte, unité]. */
export function formater(d, v) {
  if (!d) return [String(v), ''];
  const signe = (x) => (x > 0 ? `+${x}` : String(x));
  const nom = () => d.noms[v - d.min] ?? String(v);
  switch (d.fmt) {
    case FMT.PCT: return [String(d.max > 0 ? Math.trunc((v * 100 + Math.trunc(d.max / 2)) / d.max) : v), '%'];
    case FMT.SWING: return [String(Math.max(0, Math.min(100, v))), ''];
    case FMT.FILT: return !v ? ['OFF', ''] : v < 0 ? [`LP ${Math.trunc((-v * 100 + 32) / 64)}`, '%'] : [`HP ${Math.trunc((v * 100 + 31) / 63)}`, '%'];
    case FMT.BIPCT: return [signe(Math.trunc((v * 100) / 64)), '%'];
    case FMT.TIME: {
      const ms10 = Math.round(10 * 10000 ** ((v & 127) / 127));
      if (ms10 < 100) return [(ms10 / 10).toFixed(1), 'ms'];
      return ms10 < 10000 ? [String(Math.round(ms10 / 10)), 'ms'] : [(ms10 / 10000).toFixed(2), 's'];
    }
    case FMT.LFOHZ: { const h = 0.05 * 800 ** ((v & 127) / 127); return [h < 10 ? h.toFixed(2) : h.toFixed(1), 'Hz']; }
    case FMT.CUTOFF: { const h = 30 * (16000 / 30) ** ((v & 127) / 127); return h < 1000 ? [String(Math.round(h)), 'Hz'] : [(h / 1000).toFixed(1), 'kHz']; }
    case FMT.DB: return v <= 0 ? ['OFF', ''] : [((v - 112) / 2).toFixed(1), 'dB'];
    case FMT.SEMI: return [signe(v), 'st'];
    case FMT.ENUM: return [nom(), d.unite];
    case FMT.BPM: return [String(v), 'BPM'];
    case FMT.NOTE: return [NOTES[((v % 12) + 12) % 12], ''];
    case FMT.ONOFF: return [v ? 'ON' : 'OFF', ''];
    case FMT.STEPS: return [String(v), ''];
    default: return [d.noms[v - d.min] ?? String(v), d.unite];
  }
}

/* ---------------------------------------------------------------- les ACTIONS parmi les globaux */

// SET n'exécute rien pour les boutons « GO » (la machine n'agit qu'au bouton tourné), sauf ENG (change le
// moteur) et les GO lus par la boucle principale (NEW de SEQ > GEN, VARY d'ACID GEN). Aucun n'est un réglage.
export function estAction(d) {
  return !d || d.min === d.max || d.noms[0] === '--' || d.noms[1] === 'GO' || d.label === 'ENG';
}
// Les versions de KARMA dont l'appli connaît les réglages : [version, P_COUNT, G_COUNT]. La 3.2 ajoute ses réglages
// globaux après ceux de la 3.1.6 (vocodeur) : les numéros d'avant ne bougent pas.
const CONNUES = [[/(^|\s)3\.1\.6$/, 71, 108], [/(^|\s)3\.2(\.\d+)?$/, 71, 112]];
// Ids (de ces versions) qui réécrivent aussi des pas (ACID GEN, SEQ > GEN, DRUM GEN, HARMONY) ou le kit (HEX).
const dans = (id, a, b) => id >= a && id <= b;
export const effetGlobal = (id) => (dans(id, 53, 59) || dans(id, 83, 89) || dans(id, 91, 98) || dans(id, 104, 107)
  ? 'pas' : dans(id, 61, 82) ? 'kit' : null);
export const G_NIVEAU_BATTERIE = 25;
// HARMONY KEY et MODE. Page ACID GEN ouverte sur la machine, un changement de tonalité réécrit la ligne de la piste de
// synthé choisie (acid_gen.c, acid_gen_sync), à la main ou non. La batterie choisie, elle n'écrit rien : ces deux
// réglages s'écrivent donc batterie choisie, le temps que la machine les ait vus (deux tours de son écran, avec de la marge).
export const estTonalite = (id) => id === 104 || id === 105;
export const ABRI_MS = 250;
// SEQ > GEN coupé : la machine ne l'applique qu'à la prochaine image de son écran (gen_ui_sync). Rien ne part avant : un
// pas écrit juste après n'est plus réécrit.
const GEN = 83;
const GEN_COUPE_MS = 60;
// Globaux qui montrent la piste choisie (les écrire sur une autre piste écrirait à côté).
export const GLOBAUX_DE_PISTE = Object.freeze([45, 53, 54, 55, 56, 57, 58, 59, 83, 99, 100, 101, 102]);
// Les réglages de branchement (SYNC, IN, canaux des 4 pistes et OTHER, KNOBS) : la machine garde les siens.
export const GLOBAUX_BRANCHEMENT = Object.freeze([13, 14, 24, 33, 34, 35, 36, 103]);

/* ---------------------------------------------------------------- sauvegardes */

export class ErreurSauvegarde extends Error {
  constructor(code, message) { super(message); this.name = 'ErreurSauvegarde'; this.code = code; }
}
const ORDRE_RESTAURATION = [6, 7, 8, 9, 10, 2, 3, 4, 5, 0, 1];
const ECHANTILLONS = [32, 33, 34, 35];
export const nomObjet = (id) => ({
  0: 'Ta boucle', 1: 'Réglages de la machine', 2: 'Boucle A', 3: 'Boucle B', 4: 'Boucle C', 5: 'Boucle D',
  6: 'Sons utilisateur 1 à 16', 7: 'Sons utilisateur 17 à 32', 8: 'Banque FM6 (ancienne)', 9: 'Kits de batterie HEX',
  10: 'Réglages MIDI', 40: 'SONG 1', 41: 'SONG 2', 42: 'SONG 3', 32: 'Échantillons USR1', 33: 'Échantillons USR2', 34: 'Échantillons USR3', 35: 'Échantillons USR4',
}[id] ?? `Objet ${id}`);

function sommeProjet(d) {                    // FNV-1a (project.c proj_sum)
  let h = 0x811C9DC5;
  for (let i = 0; i < d.length - 4; i++) h = Math.imul(h ^ d[i], 16777619) >>> 0;
  return h;
}
function projetAbime(d) {
  const vue = new DataView(d.buffer, d.byteOffset, d.byteLength);
  if (d.length < 16 || d[1] !== 0x4E || d[2] !== 0x55 || d[3] !== 0x46) return 'ce n’est pas un projet';
  const format = d[0] - 0x30;
  if (format > 7) return 'format de projet plus récent que ce que l’appli connaît';
  if (format === 7 && sommeProjet(d) !== vue.getUint32(d.length - 4, true)) return 'somme de contrôle du projet fausse';
  return null;
}

// Un projet seul ({len, crc, data}), du format de ce firmware : ses octets, ou une erreur qui dit pourquoi. Plus strict
// que lireSauvegarde : un projet d'un autre format serait converti par la machine, et ne reviendrait plus identique.
export const TAILLE_PROJET = 3840;
export function controlerProjet(o) {
  let d;
  try { d = deBase64(String(o?.data ?? '').slice(0, 2 * TAILLE_PROJET)); } catch { throw new ErreurSauvegarde('abime', 'Données illisibles.'); }
  const pourquoi = d.length !== o.len || crc32(d) !== (o.crc >>> 0) ? 'longueur ou CRC' : projetAbime(d);
  if (pourquoi) throw new ErreurSauvegarde('abime', `Données abîmées (${pourquoi}).`);
  if (d[0] !== 0x37 || d.length !== TAILLE_PROJET) throw new ErreurSauvegarde('version', 'Autre version de projet.');
  return d;
}
// L'inverse : les octets d'un projet dont un réglage a changé, somme et CRC refaits.
export function emballerProjet(octets, id = 0) {
  const d = Uint8Array.from(octets);
  new DataView(d.buffer).setUint32(d.length - 4, sommeProjet(d), true);
  return { id, len: d.length, crc: crc32(d), data: enBase64(d) };
}

// Un fichier « sloop-backup » -> Map id -> octets. Tout est contrôlé (longueur, CRC, projets) avant de rendre.
export function lireSauvegarde(fichier) {
  if (fichier?.format !== 'sloop-backup' || !(fichier.version >= 1) || !Array.isArray(fichier.objects)) {
    throw new ErreurSauvegarde('format', 'Ce fichier n’est pas une sauvegarde KARMA.');
  }
  const objets = new Map();
  for (const o of fichier.objects) {
    let d;
    try { d = deBase64(o.data ?? ''); } catch { throw new ErreurSauvegarde('abime', `Sauvegarde abîmée : ${nomObjet(o.id)} (données illisibles).`); }
    if (![...ORDRE_RESTAURATION, ...ECHANTILLONS].includes(o.id) || d.length !== o.len || crc32(d) !== (o.crc >>> 0)) {
      throw new ErreurSauvegarde('abime', `Sauvegarde abîmée : ${nomObjet(o.id)} (longueur ou CRC).`);
    }
    if (d.length && (o.id === 0 || (o.id >= 2 && o.id <= 5))) {
      const pourquoi = projetAbime(d);
      if (pourquoi) throw new ErreurSauvegarde('abime', `Sauvegarde abîmée : ${nomObjet(o.id)} (${pourquoi}).`);
    }
    objets.set(o.id, d);
  }
  if (!objets.has(0) || !objets.has(1)) throw new ErreurSauvegarde('incomplete', 'Sauvegarde incomplète.');
  return objets;
}

// Ce qu'une sauvegarde complète de la machine contient toujours (10 : seulement si les réglages MIDI ont été changés ;
// 32 à 35 : échantillons).
const OBJETS_ATTENDUS = [0, 1, 2, 3, 4, 5, 6, 7];

// À appeler avant d'annoncer « sauvegardé » et avant de restaurer : objets attendus, identifiants, tailles, CRC.
export function verifierSauvegarde(sauvegarde) {
  const m = lireSauvegarde(sauvegarde);
  const abime = (quoi) => new ErreurSauvegarde('incomplete', `Sauvegarde incomplète : ${quoi}.`);
  if (m.size !== sauvegarde.objects.length) throw abime('un objet y est deux fois');
  const manque = OBJETS_ATTENDUS.filter((id) => !m.has(id));
  if (manque.length) throw abime(`il manque ${manque.map(nomObjet).join(', ')}`);
  if (!m.get(0).length || !m.get(1).length) throw abime('le projet en cours ou les réglages sont vides');
  return m;
}

// Restaurer quelques objets d'une photo prise à l'écran (parties A à D) : on ne contrôle que ceux-là (lireSauvegarde
// vérifie déjà tailles, CRC et projets). Les objets 8 et 10 peuvent manquer.
function verifierObjets(sauvegarde, objets) {
  const m = lireSauvegarde(sauvegarde);
  if (m.size !== sauvegarde.objects.length) throw new ErreurSauvegarde('incomplete', 'Sauvegarde incomplète : un objet y est deux fois.');
  const manque = objets.filter((id) => OBJETS_ATTENDUS.includes(id) && !m.has(id));
  if (manque.length) throw new ErreurSauvegarde('incomplete', `Sauvegarde incomplète : il manque ${manque.map(nomObjet).join(', ')}.`);
  return m;
}

export function comparer(a, b) {
  const plan = (s) => new Map((s?.objects ?? []).map((o) => [o.id, o]));
  const [x, y] = [plan(a), plan(b)];
  const ids = [...new Set([...x.keys(), ...y.keys()])].toSorted((p, q) => p - q);
  return ids
    .filter((id) => (x.get(id)?.len ?? 0) !== (y.get(id)?.len ?? 0) || (x.get(id)?.crc ?? 0) !== (y.get(id)?.crc ?? 0))
    .map((id) => ({ id, nom: nomObjet(id), avant: x.get(id)?.len ?? 0, apres: y.get(id)?.len ?? 0 }));
}

async function joue(sysex) {
  try {
    const a = await sysex(CMD.STAT, []);
    return lireU35(a, 40) !== 0;
  } catch { return false; }            // firmware sans STAT : la machine répondra rc 3
}

// Les octets déjà lus ou écrits, par empreinte (longueur et CRC) : la machine la recalcule sur sa mémoire à chaque BK_LIST,
// un contenu déjà vu n'est donc pas relu, où qu'il soit. Écran de veille allumé, relire une boucle prend une à deux secondes.
export function creerVus(max = 40) {
  const m = new Map();
  const cle = (o) => `${o.len}:${o.crc}`;
  return {
    get: (o) => m.get(cle(o)),
    set(o, data) { m.delete(cle(o)); m.set(cle(o), data); if (m.size > max) m.delete(m.keys().next().value); },
  };
}

// connus : Map id -> {id, len, crc, data} déjà lus. Un objet de même longueur et même CRC n'est pas relu ; chaque
// objet relu et vérifié y est rangé (une reprise ne relit que le reste). vus : voir creerVus.
export async function lireObjets(sysex, { objets: voulus, progres = () => {}, connus, vus } = {}) {
  const L = lecteur(await sysex(CMD.BK_LIST, [], { delai: 5000, reprises: 0 }));
  const rc = L.b();
  if (rc) throw new ErreurSauvegarde('flash', `La machine ne peut pas lire sa mémoire (rc ${rc}).`);
  const annonces = Array.from({ length: L.b() }, () => ({ id: L.b(), len: L.u(), crc: L.u() >>> 0 }));
  if (L.reste() !== 0 || annonces.some((o) => !Number.isInteger(o.id) || !Number.isInteger(o.len))
    || new Set(annonces.map((o) => o.id)).size !== annonces.length) {
    throw new ErreurSauvegarde('lecture', 'La liste de la mémoire de la machine est incomplète.');
  }
  const liste = annonces.filter((o) => !voulus || voulus.includes(o.id));
  const connu = (it) => {
    const c = connus?.get(it.id);
    if (c && c.len === it.len && c.crc === it.crc) return c;
    const data = it.len ? vus?.get(it) : undefined;
    return data === undefined ? null : { id: it.id, len: it.len, crc: it.crc, data };
  };
  const total = liste.reduce((s, o) => s + (connu(o) ? 0 : o.len), 0);
  let fait = 0;
  const rendus = [];
  for (const it of liste) {
    const deja = connu(it);
    if (deja) { connus?.set(it.id, deja); rendus.push(deja); continue; }
    const data = new Uint8Array(it.len);
    for (let off = 0; off < it.len; off += 256) {
      const n = Math.min(256, it.len - off);
      const r = await sysex(CMD.BK_GET, [it.id, ...u35(off), n & 127, n >> 7], { delai: 1500 });
      const morceau = unpack7(r.slice(9));
      if (r[1] || morceau.length !== n) throw new ErreurSauvegarde('lecture', `Lecture de « ${nomObjet(it.id)} » ratée (rc ${r[1]}).`);
      data.set(morceau, off);
      fait += n;
      progres(fait, total);
    }
    if (crc32(data) !== it.crc) throw new ErreurSauvegarde('change', `« ${nomObjet(it.id)} » a changé pendant la lecture.`);
    const objet = { id: it.id, len: it.len, crc: it.crc, data: enBase64(data) };
    connus?.set(it.id, objet);
    if (it.len) vus?.set(objet, objet.data);
    rendus.push(objet);
  }
  return rendus;
}

const pause = (ms) => new Promise((r) => { setTimeout(r, ms); });

// Écrit les objets d'une sauvegarde. -> {ecrits:[id], ignores:[id]}. Les échantillons ne sont jamais touchés.
// avantTravail() : appelé juste avant que le projet en cours soit remplacé, ses octets étant déjà dans la machine.
// avantValider() : appelé juste avant que chaque objet soit validé.
export async function restaurerObjets(sysex, sauvegarde, { objets: voulus, progres = () => {}, avantTravail, avantValider, vus } = {}) {
  const m = lireSauvegarde(sauvegarde);                       // tout contrôlé avant la première écriture
  if (await joue(sysex)) throw new ErreurSauvegarde('lecture-en-cours', 'Arrête la séquence avant de restaurer.');
  // Comme l'éditeur officiel : une sauvegarde sans objet 10 avait les réglages MIDI d'origine.
  const version = /(\d+)\.(\d+)(?:\.(\d+))?/.exec(sauvegarde.firmware ?? '');
  if (!voulus && !m.has(10) && version && (+version[1] > 2 || (+version[1] === 2 && +version[2] >= 6))) {
    const d = new Uint8Array(40);
    d.set([1, 2, 3, 10, 2], 32);
    m.set(10, d);
  }
  const aEcrire = ORDRE_RESTAURATION.filter((id) => m.has(id) && (!voulus || voulus.includes(id))
    && !((id === 8 || id === 9 || id === 10) && !m.get(id).length));
  const total = aEcrire.reduce((s, id) => s + m.get(id).length, 0) || 1;
  let fait = 0;
  const ecrits = [];
  const ignores = ECHANTILLONS.filter((id) => m.get(id)?.length);
  const flash = { delai: 5000, reprises: 0 };
  // Un projet qu'on vient de charger pose un arrêt que la machine n'exécute qu'au bloc audio suivant ; d'ici là elle
  // refuse d'écrire (« 3 », project_restore) sans jouer. Le refus oublie l'envoi : tout est renvoyé.
  const ecrire = async (id, d) => {
    let r = await sysex(CMD.BK_PUT, [0, id, ...u35(d.length), ...u35(crc32(d))], flash);
    for (let off = 0; !r[2] && off < d.length; off += 256) {
      r = await sysex(CMD.BK_PUT, [1, id, ...u35(off), ...pack7(d.subarray(off, off + 256))], flash);
      progres(Math.min(total, fait + off + 256), total);
    }
    return r[2];
  };
  for (const id of aEcrire) {
    const d = m.get(id);
    let rc;
    for (let essai = 0; essai < 5; essai++) {
      rc = await ecrire(id, d);
      if ((rc === 1 || rc === 5) && id >= 8) break;
      if (!rc && id === 0 && !essai && avantTravail) { await avantTravail(); await pause(60); }
      if (!rc) { await avantValider?.(); rc = (await sysex(CMD.BK_PUT, [2, id], flash))[2]; }
      if (rc !== 3 || await joue(sysex)) break;
      await pause(100 * (essai + 1));
    }
    if ((rc === 1 || rc === 5) && id >= 8) { ignores.push(id); continue; }
    if (rc) {
      const pourquoi = { 2: 'refusé par la machine', 3: 'arrête la séquence', 4: 'erreur de la mémoire flash' }[rc] ?? `rc ${rc}`;
      const erreur = new ErreurSauvegarde('ecriture', `« ${nomObjet(id)} » non restauré : ${pourquoi}.`);
      erreur.ecrits = ecrits;
      throw erreur;
    }
    fait += d.length;
    if (d.length) vus?.set({ len: d.length, crc: crc32(d) }, enBase64(d));
    ecrits.push(id);
  }
  return { ecrits, ignores };
}

/* ---------------------------------------------------------------- chaque réponse est-elle la bonne ? */

// [octet de la réponse, octet de la demande] qui doivent être égaux. Une réponse en retard d'une autre question
// de la même commande est refusée et la question est reposée.
const paire = (n) => Array.from({ length: n }, (_, i) => [i, i]);
const ECHOS = {
  [CMD.GET]: paire(2), [CMD.SET]: paire(2), [CMD.DESC]: paire(2), [CMD.PROJECT]: paire(2), [CMD.NAMES]: paire(1),
  [CMD.TRACK_MIX]: paire(1), [CMD.TRACK_DUMP]: paire(1), [CMD.TRACK_STEP]: paire(2), [CMD.TRACK_PARAM]: paire(2),
  [CMD.DRUM_STEP]: paire(1), [CMD.MICRO_GET]: paire(1), [CMD.MICRO_SET]: paire(2), [CMD.FILL_GET]: paire(1),
  [CMD.FILL_SET]: paire(2), [CMD.LOCK_GET]: paire(1), [CMD.LOCK_SET]: paire(3), [CMD.BK_PUT]: paire(2),
  [CMD.BK_GET]: [[0, 0], [2, 1], [3, 2], [4, 3], [5, 4], [6, 5]],
  [CMD.UP_LIST]: paire(1), [CMD.UP_GET]: paire(1), [CMD.UP_PUT]: paire(1), [CMD.UP_STORE]: paire(1),
  [CMD.UP_LOAD]: paire(1), [CMD.UP_ERASE]: paire(1), [CMD.SONG]: paire(2),
};
const bonneReponse = (cmd, args, r) => (ECHOS[cmd] ?? []).every(([i, j]) => j >= args.length || r[i] === args[j]);

async function demanderVerifie(pont, cmd, args, options) {
  for (let essai = 0; essai < 3; essai++) {
    const r = await pont.sysex(cmd, args, options);
    if (bonneReponse(cmd, args, r)) return r;
  }
  throw new Error(`La machine répond à côté (commande ${cmd}).`);
}

/* ---------------------------------------------------------------- les pas tels que la machine les code */

export function decoderPas(a) {   // n, note0..3, time, flags, vel, lvl, hi, rat
  const [n, n0, n1, n2, n3, time, flags, velocite, lvl, hi, rat] = a;
  const niveaux = lvl | ((hi & 1) << 7);
  const rats = rat | (((hi >> 1) & 1) << 7);
  return {
    notes: [n0, n1, n2, n3].slice(0, n),
    temps: TEMPS[time] ?? 'silence',
    accent: Boolean(flags & 1),
    glisse: Boolean(flags & 2),
    velocite,
    niveaux: [0, 1, 2, 3].map((k) => (niveaux >> (2 * k)) & 3),
    repetitions: [0, 1, 2, 3].map((k) => (rats >> (2 * k)) & 3),
  };
}

export function decoderBatterie(a) {   // on(3), lvl(5), rat(5)
  const on = a[0] | (a[1] << 7) | (a[2] << 14);
  const lvl = lireU35(a, 3);
  const rat = lireU35(a, 8);
  return {
    voies: Array.from({ length: NB_VOIES }, (_, k) => ({
      actif: Boolean(on & (1 << k)),
      niveau: Math.floor(lvl / 4 ** k) & 3,
      repetitions: Math.floor(rat / 4 ** k) & 3,
    })),
  };
}

// Les mêmes pas, pris dans un projet (l'objet 0) : project.c, proj_trk_t, et core.h, step_t et dstep_t. -> une liste par piste.
const PROJET = { pistes: 76, taille: 934, pas: 134, mf: 774, verrous: 838, nbPas: 64, nbVerrous: 24 };
export function pasDuProjet(objet) {
  const d = controlerProjet(objet);
  const vue = new DataView(d.buffer, d.byteOffset, d.byteLength);
  return Array.from({ length: NB_PISTES }, (_, t) => {
    const a = PROJET.pistes + t * PROJET.taille;
    const pas = Array.from({ length: PROJET.nbPas }, (__, i) => {
      const o = d.subarray(a + PROJET.pas + 10 * i, a + PROJET.pas + 10 * i + 10);
      const mf = d[a + PROJET.mf + i];
      const deux = (de, k) => (o[de + (k >> 2)] >> (2 * (k & 3))) & 3;
      const champs = t === PISTE_BATTERIE
        ? { voies: Array.from({ length: NB_VOIES }, (___, k) => ({ actif: Boolean(o[k >> 3] & (1 << (k & 7))), niveau: deux(2, k), repetitions: deux(6, k) })) }
        : {
          notes: Array.from(o.subarray(0, Math.min(o[4], 4))), temps: TEMPS[o[5]] ?? 'silence', accent: Boolean(o[6] & 1), glisse: Boolean(o[6] & 2), velocite: o[7],
          niveaux: [0, 1, 2, 3].map((k) => deux(8, k)), repetitions: [0, 1, 2, 3].map((k) => deux(9, k)),
        };
      return { ...champs, decalage: (mf & 63) >= 32 ? (mf & 63) - 64 : mf & 63, condition: mf >> 6, verrous: {} };
    });
    for (let k = 0; k < PROJET.nbVerrous; k++) {
      const v = a + PROJET.verrous + 4 * k;
      if (d[v] < PROJET.nbPas) pas[d[v]].verrous[d[v + 1]] = vue.getInt16(v + 2, true);
    }
    return pas;
  });
}

/* ---------------------------------------------------------------- la machine */

// Surcharge : le FM-1 n'arrive plus à calculer tous les sons. Ce qui s'entend n'est pas la même chose des deux côtés : au
// casque, un demi-tampon perdu (STAT, octet 200) ; par le Mac, un paquet USB trop court (octet 95), qu'une réserve peut
// éviter. Un accroc isolé (une sauvegarde de la machine) ne compte pas : vraie quand trois des cinq dernières secondes
// sont mauvaises, elle retombe après quatre bonnes de suite.
// `suivre(t en ms, réponse de STAT, par le Mac ?)` -> null | {cpu (1 = 100 %), perdus (par seconde), piste (0..3, la plus lourde)}
const TROUS = 4;               // paquets courts par seconde : en dessous, ça ne s'entend guère
export function creerSurcharge() {
  let debut = null;           // {t, n, mac} : le début de la seconde en cours
  let secondes = [];          // les accrocs des cinq dernières secondes, 0 pour une bonne
  let etat = null;
  return (t, a, mac = false) => {
    if (a.length < 205) return etat;                       // vieux KARMA : pas de compteur
    const n = lireU35(a, mac ? 95 : 200);
    if (!debut || debut.mac !== mac || n < debut.n || t - debut.t > 3000) {     // premier STAT, casque ou Mac, machine redémarrée, long silence
      debut = { t, n, mac }; secondes = []; etat = null;
      return etat;
    }
    if (t - debut.t < 1000) return etat;
    const parSeconde = ((n - debut.n) * 1000) / (t - debut.t);
    secondes = [...secondes, mac && parSeconde < TROUS ? 0 : parSeconde].slice(-5);
    debut = { t, n, mac };
    if (secondes.length >= 4 && secondes.slice(-4).every((x) => !x)) etat = null;
    else if (etat || secondes.filter(Boolean).length >= 3) {
      const couts = [70, 75, 80, 85].map((i) => lireU35(a, i));
      const moyenne = secondes.reduce((s, x) => s + x, 0) / secondes.length;
      etat = { cpu: lireU35(a, 25) / 256, perdus: Math.max(1, Math.round(moyenne)), piste: couts.indexOf(Math.max(...couts)) };
    }
    return etat;
  };
}

export class Karma {
  #pont;
  #abonnes = new Map();
  #hautes = [];                 // questions pressées
  #basses = [];                 // lectures de fond (les pas)
  #fond = [];                   // la copie en direct : après tout le reste, et vider() ne l'attend pas
  #fondEnVol = false;
  #restaurations = 0;
  #ecritJusqua = 0;             // un « tout relire » qui arrive avant répond à ce que l'appli vient d'écrire, s'il ne change rien
  #nonRelu = false;             // l'appli a remplacé ta boucle, et ne l'a pas encore relue
  #aRelire = null;              // le FM-1 a demandé de tout relire pendant une restauration
  #ecritures = new Map();       // clé -> {cmd, args, appliquer, attentes, options}
  #envoyees = new Map();        // clé -> heure du dernier envoi
  #enVol = null;                // clé de l'écriture partie, sans réponse encore
  #tour = 0;                    // compte les écritures finies
  #finies = new Map();          // clé -> #tour de sa dernière écriture finie
  #blocs = false;               // un bloc de chanson ou de chaîne a été vu depuis le départ de la lecture
  #global = -1e9;               // heure de la dernière écriture d'un global qui vaut pour la piste choisie
  #occupe = false;
  #ailleurs = null;             // la piste que la machine montre le temps d'un bloc, quand ce n'est pas la choisie
  #minuterie;
  #session = 0;
  #veille;
  #differes = new Map();        // clé -> {minuterie, flux, depuis, lancee}
  #parLeMac = false;            // le son passe par le Mac (et pas seulement au casque)
  #creux = new Map();           // piste -> {moteur, bas, trim, rel} : reglerSon en route, à remettre si le FM-1 se débranche
  #desabonner = [];
  #connexion;
  #dejaConnecte = false;
  #vus = creerVus();
  #sansPlaces = false;                  // ce KARMA ne connaît pas la commande 95
  #memoire = Promise.resolve();         // une seule opération de sauvegarde à la fois (l'instantané de BK_LIST)
  #present = false;                     // ce que le pont dit du FM-1
  #echecs = 0;
  #reprise;                             // {minuterie, attente} : la prochaine tentative de connexion

  constructor(pont, { suivreTransport } = {}) {
    this.#pont = pont;
    this.periode = suivreTransport;
    this.etat = this.#etatVide();
    this.#desabonner = [
      pont.sur('push', (p) => this.#push(p)),
      pont.sur('etat', (e) => this.#etatPont(e)),
    ];
  }

  #etatVide() {
    return {
      connecte: false, pret: false, machine: null, selection: 0,
      globauxDe: null,                       // la piste dont `globaux` montre GEN, ACID GEN et PLAY ; null : pas encore relus
      generateurs: [null, null, null],       // GEN de chaque synthé, vu la dernière fois que sa piste était choisie ; null : jamais
      transport: { joue: false, bpm: 0 },
      surcharge: null,                       // voir creerSurcharge
      // La boucle en cours a été remplacée pendant la lecture (chanson ou enchaînement) : ce n'est plus « ta boucle »,
      // jusqu'à l'arrêt. `enchainements` les compte, pour qui veut savoir s'il y en a eu un entre deux instants.
      enchaine: false, enchainements: 0,
      // Le FM-1 jouait déjà à la connexion : ce qui s'y lit n'est pas sûr d'être ta boucle, jusqu'au premier arrêt.
      douteux: false,
      pistes: [], globaux: [],
      desc: { communs: [], globaux: [], moteurs: {} },
      sons: {}, projets: [false, false, false, false],
      remplacements: 0,                      // une autre boucle ou chanson chargée sur le FM-1 (au moins deux pistes changées d'un coup)
      modeChanson: null,                     // PLAY joue toute la chanson (SONG MODE) ; null : ce KARMA ne le dit pas
    };
  }

  sur(type, fn) {
    if (!this.#abonnes.has(type)) this.#abonnes.set(type, new Set());
    this.#abonnes.get(type).add(fn);
    return () => this.#abonnes.get(type).delete(fn);
  }

  #emettre(type, detail) {
    for (const fn of this.#abonnes.get(type) ?? []) {
      try { fn(detail); } catch (erreur) { console.error(erreur); }
    }
  }

  #change(portee, detail = {}) { this.#emettre('change', { portee, origine: 'machine', ...detail }); }

  fermer() {
    this.#present = false;
    this.#abandonnerReprise();
    this.#couper();
    this.#desabonner.forEach((f) => f());
  }

  /* ---- la file : une question à la fois ---- */

  #demander(cmd, args = [], { basse = false, fond = false, ...options } = {}) {
    const attente = Promise.withResolvers();
    (fond ? this.#fond : basse ? this.#basses : this.#hautes).push({ cmd, args, options, fond, attentes: [attente], session: this.#session });
    this.#pomper();
    return attente.promise;
  }

  // piste : l'écriture ne vaut que pour cette piste, tant qu'elle est choisie.
  #ecrire(cle, cmd, args, appliquer, { abri = false, pause = 0, piste, ...options } = {}) {
    const attente = Promise.withResolvers();
    const e = this.#ecritures.get(cle);
    if (e) {
      Object.assign(e, { cmd, args, appliquer, pause, piste });
      e.attentes.push(attente);
    } else {
      this.#ecritures.set(cle, { cmd, args, appliquer, options, abri, pause, piste, attentes: [attente], session: this.#session });
    }
    this.#pomper();
    return attente.promise;
  }

  // Une écriture attend, ou n'a pas eu sa réponse (`depuis` : ou l'a eue après ce #tour) : ce qu'on vient de lire peut
  // dater d'avant le geste. La réponse de l'écriture dira la vraie valeur.
  #ecrite(cle, depuis = this.#tour) {
    return this.#enAttente(cle) || this.#enVol === cle || (this.#finies.get(cle) ?? 0) > depuis;
  }
  #enAttente(cle) { return this.#ecritures.has(cle) || this.#hautes.some((q) => q.cle === cle); }

  // Avant un changement de piste : les globaux qui valent pour la piste choisie partent d'abord, sinon ils iraient à la suivante.
  #devancer() {
    for (const [cle, e] of this.#ecritures) {
      if (e.piste === undefined) continue;
      this.#ecritures.delete(cle);
      this.#envoyees.set(cle, performance.now());
      this.#hautes.push({ ...e, cle });
    }
  }

  #suivante() {
    if (this.#hautes.length) return this.#hautes.shift();
    let attendre = Infinity;
    for (const [cle, e] of this.#ecritures) {
      const reste = (this.#envoyees.get(cle) ?? -1e9) + ECRITURE_MIN_MS - performance.now();
      if (reste <= 0) {
        this.#ecritures.delete(cle);
        this.#envoyees.set(cle, performance.now());
        return { ...e, cle };
      }
      attendre = Math.min(attendre, reste);
    }
    if (this.#basses.length) return this.#basses.shift();
    if (this.#fond.length) return this.#fond.shift();
    if (attendre < Infinity) {
      clearTimeout(this.#minuterie);
      this.#minuterie = setTimeout(() => this.#pomper(), Math.ceil(attendre));
    }
    return null;
  }

  async #pomper() {
    if (this.#occupe) return;
    this.#occupe = true;
    for (let q = this.#suivante(); q; q = this.#suivante()) {
      this.#fondEnVol = Boolean(q.fond);
      this.#enVol = q.cle ?? null;
      try {
        // La machine a changé de piste avant que ce global parte : il irait à une autre.
        if (q.piste !== undefined && q.piste !== this.etat.selection) throw new Error('La piste a changé pendant le geste.');
        const r = await (q.bloc ? q.bloc() : q.abri ? this.#alAbri(q) : demanderVerifie(this.#pont, q.cmd, q.args, q.options));
        if (q.pause) await new Promise((f) => setTimeout(f, q.pause));
        if (q.session !== this.#session) throw new Error('déconnecté');
        if (q.piste !== undefined) this.#global = performance.now();
        if (q.cle) this.#finies.set(q.cle, ++this.#tour);
        // Une valeur plus récente attend : la réponse de l'ancienne ne l'écrase pas.
        if (q.appliquer && !this.#enAttente(q.cle)) q.appliquer(r);
        q.attentes.forEach((a) => a.resolve(r));
      } catch (erreur) {
        q.attentes.forEach((a) => a.reject(erreur));
        if (q.appliquer && q.session === this.#session) this.#emettre('erreur', { erreur, cle: q.cle });
      }
      this.#enVol = null;
    }
    this.#occupe = false;
  }

  // Plusieurs commandes d'un bloc : rien d'autre ne part entre elles, et les écritures suivantes attendent.
  #bloc(faire) {
    const attente = Promise.withResolvers();
    this.#hautes.push({ bloc: faire, attentes: [attente], session: this.#session });
    this.#pomper();
    return attente.promise;
  }

  // La machine n'applique un global de piste (générateur) qu'à la prochaine image de son écran, à la piste choisie alors :
  // on n'en change pas avant.
  async #globalPris() {
    const reste = this.#global + ABRI_MS - performance.now();
    if (reste > 0) await new Promise((f) => setTimeout(f, reste));
  }

  // Batterie choisie pendant l'écriture, puis la piste d'avant ; d'un bloc, rien ne passe entre les deux.
  async #alAbri(q) {
    const dire = (cmd, args) => demanderVerifie(this.#pont, cmd, args);
    await this.#globalPris();
    // la piste que la machine dit, pas etat.selection : un clic sur une autre piste, juste avant, n'y est pas encore
    const piste = (await dire(CMD.TRACK, []))[0];
    if (piste === PISTE_BATTERIE) return dire(q.cmd, q.args);
    await dire(CMD.TRACK, [PISTE_BATTERIE]);
    try {
      const r = await dire(q.cmd, q.args);
      await new Promise((f) => setTimeout(f, ABRI_MS));
      return r;
    } finally {
      // piste non rendue (réponse perdue) : on relit où en est la machine au lieu de croire l'ancienne
      await dire(CMD.TRACK, [piste]).catch(() => this.#differer('relire', 60, () => this.relire()));
    }
  }

  // Pour le code qui parle lui-même à la machine (sauvegardes) : passe par la même file.
  sysex = (cmd, args, options) => this.#demander(cmd, Array.from(args ?? []), options);

  // Attend que tout ce qui est en file soit parti. Pas ce que la machine change d'elle-même après l'appel : un générateur
  // réécrit ses pas sans arrêt, l'attente ne finirait jamais.
  async vider() {
    const debut = performance.now();
    const attendus = () => [...this.#differes.values()].some((d) => !d.flux || d.depuis <= debut);
    while ((this.#occupe && !this.#fondEnVol) || this.#ecritures.size || this.#hautes.length || this.#basses.length || attendus()) {
      await new Promise((r) => setTimeout(r, 10));
    }
  }

  /* ---- connexion ---- */

  #etatPont(e) {
    this.#present = Boolean(e.connecte);
    this.#parLeMac = Boolean(e.relais?.marche);
    if (!e.connecte) { this.#abandonnerReprise(); this.#echecs = 0; }
    if (!e.connecte && this.etat.connecte) {
      this.#couper();
      this.etat.connecte = false;
      this.etat.pret = false;
      this.#change('connexion', { valeur: false });
    } else if (e.connecte && !this.etat.connecte && this.#dejaConnecte && !this.#connexion && !this.#reprise) {
      this.connecter().catch((erreur) => this.#emettre('erreur', { erreur }));
    }
    if (e.tempo && !e.connecte) this.etat.transport.joue = false;
  }

  #couper() {
    this.#session++;
    this.#connexion = null;
    clearTimeout(this.#minuterie);
    clearTimeout(this.#veille);
    for (const d of this.#differes.values()) clearTimeout(d.minuterie);
    this.#differes.clear();
    const perdues = [...this.#hautes, ...this.#basses, ...this.#fond, ...this.#ecritures.values()];
    this.#hautes = [];
    this.#basses = [];
    this.#fond = [];
    this.#ecritures.clear();
    for (const q of perdues) q.attentes.forEach((a) => a.reject(new Error('déconnecté')));
  }

  // Une tentative à la fois. Ratée en route : nouvelles tentatives à 1, 2 puis 5 s tant que le FM-1 est là, et
  // connecter() rend alors la prochaine (inutile d'insister).
  connecter() {
    if (this.#reprise) return this.#reprise.attente.promise;
    return this.#tenter();
  }

  #tenter() {
    if (!this.#connexion) {
      const tentative = this.#seConnecter().then((etat) => {
        this.#echecs = 0;
        return etat;
      }, (erreur) => {
        if (this.#connexion === tentative) this.#rater();
        throw erreur;
      }).finally(() => { if (this.#connexion === tentative) this.#connexion = null; });
      this.#connexion = tentative;
    }
    return this.#connexion;
  }

  #rater() {
    this.#connexion = null;
    this.#couper();
    const etait = this.etat.connecte;
    this.etat.connecte = false;
    this.etat.pret = false;
    if (etait) this.#change('connexion', { valeur: false });
    if (!this.#present) return;
    const delai = [1000, 2000, 5000][Math.min(this.#echecs++, 2)];
    const attente = Promise.withResolvers();
    attente.promise.catch(() => {});
    const minuterie = setTimeout(() => {
      this.#reprise = null;
      this.#tenter().then(attente.resolve, (erreur) => { attente.reject(erreur); });
    }, delai);
    this.#reprise = { minuterie, attente };
  }

  // Débranché pendant reglerSon : le FM-1 a gardé les valeurs provisoires. Seulement si ce sont bien elles.
  async #finirCreux() {
    for (const [piste, { moteur, bas, trim, rel }] of this.#creux) {
      const p = this.etat.pistes[piste];
      if (p.moteur === moteur) {
        if (p.params[TRIM] === bas) await this.regler(piste, TRIM, trim);
        if (p.params[REL] === 0) await this.regler(piste, REL, rel);
      }
      this.#creux.delete(piste);
    }
  }

  #abandonnerReprise() {
    if (!this.#reprise) return;
    clearTimeout(this.#reprise.minuterie);
    this.#reprise.attente.reject(new Error('déconnecté'));
    this.#reprise = null;
  }

  async #seConnecter() {
    this.#couper();
    this.#sansPlaces = false;
    this.#nonRelu = false;
    this.etat.modeChanson = null;
    const session = this.#session;
    const etat = this.#etatVide();
    const { enchainements, enchaine, douteux } = this.etat;
    etat.enchainements = enchainements;
    this.#blocs = false;
    this.etat = etat;
    // ce que la connexion d'avant retenait ne vaut plus : la suite le redira
    if (enchaine || douteux) this.#emettre('enchaine', false);
    const progres = (etape, fait, total) => this.#emettre('progres', { etape, fait, total });
    progres('machine', 0, 1);

    const info = lecteur(await this.#demander(CMD.INFO));
    const version = info.s();
    const [nMoteurs, pCount, gCount, nstep, pE0] = [info.b(), info.b(), info.b(), info.b(), info.b()];
    const moteurs = Array.from({ length: nMoteurs }, () => info.s());
    const ntrk = info.reste() ? info.b() : 1;
    const protocole = info.reste() ? info.b() : 0;
    etat.machine = {
      version, pCount, gCount, nstep, pE0, moteurs, ntrk, protocole,
      compatible: CONNUES.some(([v, p, g]) => v.test(version) && p === pCount && g === gCount),
    };
    if (ntrk !== NB_PISTES || protocole < 9) throw new Error(`Firmware non pris en charge : ${version}`);
    etat.connecte = true;
    this.#dejaConnecte = true;
    await this.#demander(CMD.WATCH, [3]);
    etat.douteux = await joue(this.sysex);

    await this.#lirePistes();
    for (let id = 0; id < pE0; id++) etat.desc.communs[id] = await this.#lireDesc(0, id);
    for (let id = 0; id < gCount; id++) {
      etat.desc.globaux[id] = await this.#lireDesc(1, id);
      progres('réglages', id + 1, gCount);
    }
    await this.#lireDescMoteurs();
    for (let m = 0; m < nMoteurs; m++) if (moteurs[m] !== '-') etat.sons[m] = await this.#lireNoms(m);
    await this.#lireParams();
    await this.#finirCreux();
    await this.#lireProjets();
    this.#change('tout');
    this.#surveiller(session);
    await this.#lireTousLesPas((f, t) => progres('pas', f, t));
    if (session !== this.#session) throw new Error('déconnecté');
    etat.pret = true;
    this.#change('connexion', { valeur: true });
    return etat;
  }

  async #lireDesc(portee, id) {
    const l = lecteur(await this.#demander(CMD.DESC, [portee, id]));
    l.b();
    l.b();
    const d = { id, fmt: l.b(), min: l.v(), max: l.v(), def: l.v(), label: l.s(), unite: l.s(), noms: [] };
    while (l.reste() > 0) d.noms.push(l.s());
    if (portee === 1) d.action = estAction(d);
    return d;
  }

  async #lireNoms(moteur) {
    const presets = [];
    let titres = [];
    for (let debut = 0, total = 1; debut < total;) {
      const l = lecteur(await this.#demander(CMD.NAMES, [moteur, debut]));
      l.b();
      total = l.b();
      l.b();
      const n = l.b();
      for (let i = 0; i < n; i++) presets.push(l.s());
      debut += n;
      if (debut >= total) titres = [l.s(), l.s()];
      else if (!n) break;
    }
    return { presets, titres };
  }

  async #lirePistes() {
    const l = lecteur(await this.#demander(CMD.TRACK));
    this.etat.selection = l.b();
    const n = l.b();
    for (let i = 0; i < n; i++) {
      const moteur = l.b();
      const preset = l.b();
      const niveau = l.v();
      const muet = l.b() === 1;
      const arme = l.b() === 1;
      const p = (this.etat.pistes[i] ??= { index: i, batterie: i === PISTE_BATTERIE, params: [], pas: [] });
      // Niveau et Mute s'écrivent par le mélangeur, par le réglage de la piste ou par le global de la batterie.
      const garder = (id) => p.niveau !== undefined && (this.#ecrite(`mix${i}`) || this.#ecrite(`p${i}.${id}`));
      Object.assign(p, { moteur, preset, arme });
      if (!garder(0) && !(p.batterie && this.#ecrite(`g${G_NIVEAU_BATTERIE}`))) p.niveau = niveau;
      if (!garder(this.#muteId())) p.muet = muet;
    }
    const solo = l.reste() ? l.b() : 0;
    this.etat.pistes.forEach((p, i) => {
      p.solo = Boolean(solo & (1 << i));
      p.nomMoteur = p.batterie ? 'DRUMS' : this.etat.machine.moteurs[p.moteur];
      p.moteursPermis = this.#moteursPermis(i);
    });
  }

  // KARMA 3.1.6 : piste 1 ACID ou JUNO, piste 2 ELEMENTS, piste 3 PLAITS ; 3.2 : SAMPLE en plus sur les trois.
  #moteursPermis(piste) {
    const { moteurs, compatible } = this.etat.machine;
    if (piste === PISTE_BATTERIE) return [];
    const noms = compatible ? [['ACID', 'JUNO', 'SAMPLE'], ['ELEMENTS', 'SAMPLE'], ['PLAITS', 'SAMPLE']][piste] : null;
    return moteurs.map((nom, i) => [nom, i]).filter(([nom]) => (noms ? noms.includes(nom) : nom !== '-')).map(([, i]) => i);
  }

  // GEN ne change que sur la piste choisie : ce qu'il montrait en la quittant reste vrai.
  #quitterPiste() {
    const { etat } = this;
    if (etat.globauxDe < 3 && etat.globauxDe !== null) etat.generateurs[etat.globauxDe] = etat.globaux[83];
    etat.globauxDe = null;
  }
  async #choisirBrut(piste) {
    const { etat } = this;
    this.#quitterPiste();
    this.#devancer();
    await this.#bloc(async () => {
      await this.#globalPris();
      await demanderVerifie(this.#pont, CMD.TRACK, [piste]);
      etat.selection = piste;            // avant l'écriture suivante, qui vérifie sa piste
    });
  }

  // Les réglages du moteur (P_E0..E7) ne se décrivent que sur la piste choisie : on les lit une fois par moteur,
  // puis la sélection d'avant est remise.
  async #lireDescMoteurs() {
    const { etat } = this;
    const { pE0, moteurs } = etat.machine;
    const avant = etat.selection;
    for (const p of etat.pistes) {
      const cle = p.batterie ? moteurs.length : p.moteur;
      if (etat.desc.moteurs[cle]) continue;
      if (etat.selection !== p.index) await this.#choisirBrut(p.index);
      const liste = [];
      for (let k = 0; k < 8; k++) liste.push(await this.#lireDesc(0, pE0 + k));
      etat.desc.moteurs[cle] = liste;
    }
    if (etat.selection !== avant) await this.#choisirBrut(avant);
  }

  // La description du paramètre `id` de la piste `piste`.
  desc(piste, id) {
    const { machine, desc, pistes } = this.etat;
    if (id < machine.pE0) return desc.communs[id];
    const p = pistes[piste];
    return desc.moteurs[p.batterie ? machine.moteurs.length : p.moteur]?.[id - machine.pE0];
  }

  descGlobal(id) { return this.etat.desc.globaux[id]; }

  texte(piste, id) { return formater(this.desc(piste, id), this.etat.pistes[piste].params[id]); }

  texteGlobal(id) { return formater(this.descGlobal(id), this.etat.globaux[id]); }

  async #lireParams() {
    const { etat } = this;
    const { pCount, gCount } = etat.machine;
    for (let t = 0; t < NB_PISTES; t++) {
      const l = lecteur(await this.#demander(CMD.TRACK_DUMP, [t]));
      l.b();
      const moteur = l.b();
      const preset = l.b();
      const params = Array.from({ length: pCount }, () => l.v());
      // Une écriture en attente vaut plus que ce qu'on vient de lire.
      const la = etat.pistes[t].params;
      const creux = this.#creux.has(t) && la.length;      // reglerSon en route : Trim et Release sont provisoires sur la machine
      for (let id = 0; id < pCount; id++) if (this.#ecrite(`p${t}.${id}`) || (creux && (id === TRIM || id === REL))) params[id] = la[id];
      Object.assign(etat.pistes[t], { moteur, preset, params });
    }
    await this.#lireGlobaux(false);
    if (etat.globaux.length !== gCount) throw new Error('DUMP incomplet');
  }

  async #lireGlobaux(signaler = true) {
    const { etat } = this;
    const { selection } = etat;
    const l = lecteur(await this.#demander(CMD.DUMP));
    if (etat.selection === selection) etat.globauxDe = selection;
    l.b();
    l.b();
    for (let i = 0; i < etat.machine.pCount; i++) l.v();
    for (let id = 0; id < etat.machine.gCount; id++) {
      const v = l.v();
      if (etat.globaux[id] === v || this.#ecrite(`g${id}`)) continue;
      etat.globaux[id] = v;
      if (signaler) this.#change('global', { id, valeur: v });
    }
  }

  async #lireProjets() {
    for (let k = 0; k < 4; k++) {
      const r = await this.#demander(CMD.PROJECT, [2, k]);
      this.etat.projets[k] = r[2] === 1;
    }
  }

  /* ---- les pas ---- */

  #poserPas(piste, i, champs) {
    const pas = this.etat.pistes[piste].pas;
    const avant = pas[i] ?? { decalage: 0, condition: 0, verrous: {} };
    const apres = { ...avant, ...champs };
    const change = JSON.stringify(avant) !== JSON.stringify(apres) || !pas[i];
    pas[i] = apres;
    return change;
  }

  async #lireUnPas(piste, i, basse = true) {
    const batterie = piste === PISTE_BATTERIE;
    const cle = `pas${piste}.${i}`;
    const r = batterie
      ? await this.#demander(CMD.DRUM_STEP, [i], { basse })
      : await this.#demander(CMD.TRACK_STEP, [piste, i], { basse });
    if (this.#ecrite(cle)) return false;
    return this.#poserPas(piste, i, batterie ? decoderBatterie(r.slice(1)) : decoderPas(r.slice(2)));
  }

  // Décalages, conditions et verrous d'une piste.
  async #lireAnnexes(piste, basse = true) {
    const n = this.etat.machine.nstep;
    const depuis = this.#tour;
    const micro = await this.#demander(CMD.MICRO_GET, [piste], { basse });
    const fill = unpack7((await this.#demander(CMD.FILL_GET, [piste], { basse })).slice(1));
    const l = lecteur(await this.#demander(CMD.LOCK_GET, [piste], { basse }));
    l.b();
    const verrous = Array.from({ length: l.b() }, () => ({ pas: l.b(), id: l.b(), valeur: l.v() }));
    const changes = [];
    for (let i = 0; i < n; i++) {
      const champs = { verrous: Object.fromEntries(verrous.filter((v) => v.pas === i).map((v) => [v.id, v.valeur])) };
      if (!this.#ecrite(`micro${piste}.${i}`, depuis)) champs.decalage = micro[1 + i] - 64;
      if (!this.#ecrite(`fill${piste}.${i}`, depuis)) champs.condition = (fill[i >> 2] >> (2 * (i & 3))) & 3;
      if (this.#poserPas(piste, i, champs)) changes.push(i);
    }
    return changes;
  }

  // À l'arrêt, les pas se lisent d'un coup dans le projet en cours : une vingtaine de questions au lieu de 268, une seule si
  // on le connaît déjà. Un pas à la fois, KARMA met plus de vingt secondes quand son écran de veille tourne.
  // -> false : à lire un par un (il joue, ou un vieux KARMA).
  async #lirePasDuProjet(progres) {
    const n = this.etat.machine.nstep;
    const total = n * NB_PISTES;
    if (n !== PROJET.nbPas || await joue(this.sysex)) return false;
    const depuis = this.#tour;
    let pas;
    try {
      const [objet] = await this.lireObjets({ objets: [0], progres: (f, t) => progres(Math.round((f / t) * total), total) });
      pas = pasDuProjet(objet);
    } catch (erreur) {
      if (erreur.message === 'déconnecté' || !this.#present) throw erreur;
      return false;
    }
    for (let piste = 0; piste < NB_PISTES; piste++) {
      for (let i = 0; i < n; i++) {
        const { decalage, condition, ...champs } = pas[piste][i];
        if (this.#ecrite(`pas${piste}.${i}`, depuis)) for (const cle of Object.keys(champs)) if (cle !== 'verrous') delete champs[cle];
        // un verrou posé ou effacé pendant la lecture reste tel quel (#lireAnnexes, elle, lit les verrous en dernier)
        const { verrous } = this.etat.pistes[piste].pas[i] ?? { verrous: {} };
        for (const id of Object.keys({ ...verrous, ...champs.verrous })) {
          if (!this.#ecrite(`lock${piste}.${i}.${id}`, depuis)) continue;
          if (id in verrous) champs.verrous[id] = verrous[id]; else delete champs.verrous[id];
        }
        if (!this.#ecrite(`micro${piste}.${i}`, depuis)) champs.decalage = decalage;
        if (!this.#ecrite(`fill${piste}.${i}`, depuis)) champs.condition = condition;
        if (this.#poserPas(piste, i, champs)) this.#change('pas', { piste, id: i });
      }
    }
    progres(total, total);
    return true;
  }

  async #lireTousLesPas(progres = () => {}) {
    if (await this.#lirePasDuProjet(progres)) return;
    const n = this.etat.machine.nstep;
    const ordre = [this.etat.selection, ...[0, 1, 2, 3].filter((t) => t !== this.etat.selection)];
    let fait = 0;
    for (const t of ordre) {
      for (let i = 0; i < n; i++) {
        if (await this.#lireUnPas(t, i)) this.#change('pas', { piste: t, id: i });
        progres(++fait, n * NB_PISTES);
      }
      for (const i of await this.#lireAnnexes(t)) this.#change('pas', { piste: t, id: i });
    }
  }

  /* ---- ce que la machine dit d'elle-même ---- */

  // flux : redemandé sans arrêt par la machine, il part quand même au bout de FLUX_MAX_MS.
  #differer(cle, ms, fn, flux = false) {
    const la = this.#differes.get(cle);
    clearTimeout(la?.minuterie);
    const d = { flux, depuis: la && !la.lancee ? la.depuis : performance.now(), lancee: false };
    d.minuterie = setTimeout(async () => {
      d.lancee = true;
      try { await fn(); } catch (erreur) { if (erreur.message !== 'déconnecté') this.#emettre('erreur', { erreur }); }
      finally { if (this.#differes.get(cle) === d) this.#differes.delete(cle); }      // redemandé entre-temps : pas encore fini
    }, flux ? Math.max(0, Math.min(ms, d.depuis + FLUX_MAX_MS - performance.now())) : ms);
    this.#differes.set(cle, d);
  }

  #push({ cmd, octets }) {
    const { etat } = this;
    if (!etat.connecte || !etat.pistes.length) return;
    if (cmd === CMD.CHANGED) {
      const [portee, id] = octets;
      const valeur = lireV14(octets, 2);
      if (portee === 1) {
        if (this.#ecrite(`g${id}`) || this.#ailleurs !== null) return;      // la machine montre une autre piste un instant : ce n'est pas la valeur de la choisie
        etat.globaux[id] = valeur;
        this.#change('global', { id, valeur });
      } else {
        this.#recevoirParam(this.#ailleurs ?? etat.selection, id, valeur);
      }
    } else if (cmd === CMD.TRACK_CHANGED) {
      this.#recevoirParam(octets[0], octets[1], lireV14(octets, 2));
    } else if (cmd === CMD.STEP_CHANGED) {
      const [i, piste] = octets;
      this.#differer(`pas${piste}.${i}`, 20, async () => {
        if (await this.#lireUnPas(piste, i, false)) this.#change('pas', { piste, id: i });
      }, true);
      this.#differer(`annexes${piste}`, 80, async () => {
        for (const k of await this.#lireAnnexes(piste, false)) this.#change('pas', { piste, id: k });
      }, true);
    } else if (cmd === CMD.RELOAD) {
      const dit = { quand: Date.now(), delAppli: this.#restaurations > 0 || performance.now() < this.#ecritJusqua, memePiste: (octets[2] ?? etat.selection) === etat.selection };
      if (!dit.memePiste) this.#quitterPiste();
      etat.selection = octets[2] ?? etat.selection;
      // en pleine restauration : relu une fois, à la fin (restaurer)
      if (this.#restaurations) this.#aRelire = dit;
      else this.#differer('relire', 60, () => this.#relireEtJuger(dit));
    }
  }

  /* KARMA ne dit pas qu'il enchaîne : il demande de tout relire. Au moins deux pistes changées (pas ou son) pendant la
     lecture : une autre boucle a pris la place ; une seule, c'est une retouche (deux boucles qui ne diffèrent que sur une
     piste passent sans être vues : sans danger, le reste est identique et la copie juste suit à l'arrêt).
     'bloc' : un bloc vient de repartir au premier pas, à `quand`, ce que la tête de lecture suit sans attendre `enchaine`.
     Une retouche à la main ne touche que la piste choisie : une autre piste changée seule est un bloc. Après un premier
     bloc, tout message qui ne change pas de piste choisie en est un (la même boucle deux fois de suite).
     `delAppli` : ce message peut être l'écho d'une écriture de l'appli, ou une chanson chargée à la main au même moment.
     L'appli a déjà relu ce qu'elle a écrit : un écho ne change rien, et ce qui change vient du FM-1. */
  async #relireEtJuger({ quand, memePiste, delAppli }) {
    const photo = () => this.etat.pistes.map((p) => [JSON.stringify(p.pas), JSON.stringify([p.moteur, p.preset, p.params])]);
    const avant = photo();
    const rattrape = delAppli && this.#nonRelu;               // relecture ratée : ce qui change est ce que l'appli a écrit
    await this.relire();
    const apres = photo();
    const changees = apres.flatMap((p, i) => (p[0] === avant[i]?.[0] && p[1] === avant[i]?.[1] ? [] : [i]));
    const autre = changees.length >= 2;
    const bloc = autre || (changees.length === 1 && changees[0] !== this.etat.selection) || (this.#blocs && memePiste);
    if (autre && !rattrape) this.etat.remplacements++;
    if (changees.length || (!delAppli && memePiste)) this.#emettre('recharge');      // un son, une boucle ou une chanson chargés sur le FM-1
    if (!bloc || !await joue(this.sysex)) return;
    this.#blocs = true;
    if (autre) {
      this.etat.enchaine = true;
      this.etat.enchainements++;
      this.#emettre('enchaine', true);
    }
    this.#emettre('bloc', quand);
  }

  // Lève si ce qu'on lirait comme « ta boucle » ne l'est pas, ou a changé depuis `depuis` (etat.enchainements).
  verifierTaBoucle(depuis = this.etat.enchainements) {
    if (!this.etat.enchaine && !this.etat.douteux && this.etat.enchainements === depuis) return;
    throw new ErreurSauvegarde('lecture-en-cours', this.etat.douteux ? 'Le FM-1 jouait à l’ouverture : arrête la lecture, puis recommence.'
      : 'La boucle a changé sur le FM-1 en pleine lecture : arrête-la, puis recommence.');
  }

  #recevoirParam(piste, id, valeur) {
    const p = this.etat.pistes[piste];
    if (!p || this.#ecrite(`p${piste}.${id}`)) return;
    p.params[id] = valeur;
    const d = this.desc(piste, id);
    if (d?.label === 'MUTE') p.muet = valeur !== 0;
    if (id === 0 && !p.batterie) p.niveau = valeur;
    this.#change('param', { piste, id, valeur });
  }

  // Tout relire (après un chargement, un changement de son, une restauration).
  async relire({ pas = true } = {}) {
    const session = this.#session;
    await this.#lirePistes();
    await this.#lireDescMoteurs();
    await this.#lireParams();
    await this.#lireProjets();
    if (session !== this.#session) return;
    this.#change('tout');
    if (pas) await this.#lireTousLesPas();
    this.#nonRelu = false;
  }

  #surveiller(session) {
    // STAT existe depuis la 3.0.4. Une réponse perdue ne condamne rien : il faut cinq échecs de suite pour passer
    // en PING, et STAT est retenté ensuite.
    const v = /(\d+)\.(\d+)\.?(\d+)?/.exec(this.etat.machine.version);
    const connu = !v || +v[1] > 3 || (+v[1] === 3 && (+v[2] > 0 || +(v[3] ?? 0) >= 4));
    let echecs = 0;
    let tours = 0;
    const surcharge = creerSurcharge();
    const signaler = (valeur) => {
      if (JSON.stringify(valeur) === JSON.stringify(this.etat.surcharge)) return;
      this.etat.surcharge = valeur;
      this.#emettre('surcharge', valeur);        // pas un 'change' : rien n'a été modifié
    };
    const tour = async () => {
      if (session !== this.#session) return;
      try {
        if (connu && (echecs < 5 || ++tours % 20 === 0)) {
          const depart = Date.now();
          const a = await this.#demander(CMD.STAT, [], { delai: 300, reprises: 0 });
          const trajet = Date.now() - depart;
          echecs = 0;
          const joueMaintenant = lireU35(a, 40) !== 0;
          const bpm = lireU35(a, 45);
          const { transport } = this.etat;
          this.etat.cpu = lireU35(a, 25) / 256;
          signaler(surcharge(depart + trajet / 2, a, this.#parLeMac));
          this.#emettre('stat', { joue: joueMaintenant, bpm, ms: lireU35(a, 0), quand: depart + trajet / 2, trajet });
          if (!joueMaintenant) this.#blocs = false;
          if (!joueMaintenant && (this.etat.enchaine || this.etat.douteux)) {
            this.etat.enchaine = this.etat.douteux = false;
            this.#emettre('enchaine', false);
          }
          if (transport.joue !== joueMaintenant || transport.bpm !== bpm) {
            this.etat.transport = { joue: joueMaintenant, bpm };
            this.#change('transport', { valeur: this.etat.transport });
          }
        } else {
          await this.#demander(CMD.PING);
        }
      } catch (erreur) {
        if (erreur.message === 'déconnecté') return;
        if (++echecs >= 5) signaler(null);
      }
      if (session === this.#session) this.#veille = setTimeout(tour, this.#restaurations ? STAT_EN_ECRITURE : this.periode ?? (this.etat.transport.joue ? STAT_EN_LECTURE : STAT_A_L_ARRET));
    };
    tour();
  }

  /* ---- régler ---- */

  #pret() {
    if (!this.etat.connecte) throw new Error('déconnecté');
  }

  #borner(d, v) { return Math.max(d.min, Math.min(d.max, Math.round(v))); }

  regler(piste, id, valeur, { origine = 'ecran' } = {}) {
    this.#pret();
    const d = this.desc(piste, id);
    if (!d) return Promise.reject(new RangeError(`paramètre ${id} inconnu`));
    if (d.min === d.max) return Promise.resolve(this.etat.pistes[piste].params[id]);
    const v = this.#borner(d, valeur);
    const poser = (x, o) => {
      const p = this.etat.pistes[piste];
      if (p.params[id] === x) return;
      p.params[id] = x;
      if (d.label === 'MUTE') p.muet = x !== 0;
      if (id === 0 && !p.batterie) p.niveau = x;
      this.#change('param', { piste, id, valeur: x, origine: o });
    };
    poser(v, origine);
    return this.#ecrire(`p${piste}.${id}`, CMD.TRACK_PARAM, [piste, id, ...v14(v)], (r) => poser(lireV14(r, 2), 'machine'))
      .then((r) => lireV14(r, 2));
  }

  /* Tout un son d'un coup : [[id, valeur], …]. Les réglages partent un par un, et entre l'ancien son et le nouveau, des
     mélanges bien plus forts que les deux s'entendaient saturer une fraction de seconde (jusqu'à une seconde et demie sous l'écran de
     veille de la 3.2). Le Trim baisse donc d'abord, et ne prend sa valeur qu'une fois le reste posé. Le Release passe par
     zéro : une voix encore en train de s'éteindre ne déclenche pas les modèles DX, STRING et MODAL.
     Un Trim ou un Release tourné pendant l'envoi garde sa nouvelle valeur ; un débranchement est rattrapé à la reconnexion. */
  async reglerSon(piste, liste, { origine = 'ecran' } = {}) {
    this.#pret();
    const p = this.etat.pistes[piste];
    const poser = ([id, v]) => this.regler(piste, id, v, { origine });
    if (p.batterie || liste.filter(([id]) => id >= this.etat.machine.pE0).length < 3) return Promise.all(liste.map(poser));
    const [trim, rel] = [TRIM, REL].map((id) => liste.find((x) => x[0] === id)?.[1] ?? p.params[id]);
    const enDouce = (id, v) => this.#ecrire(`p${piste}.${id}`, CMD.TRACK_PARAM, [piste, id, ...v14(this.#borner(this.desc(piste, id), v))], null);
    const avant = { [TRIM]: p.params[TRIM], [REL]: p.params[REL] };
    const voulu = (id, v) => (p.params[id] === avant[id] ? v : p.params[id]);
    const bas = this.#borner(this.desc(piste, TRIM), Math.min(trim, p.params[TRIM]) - TRIM_CREUX);
    const creux = { moteur: p.moteur, bas, trim, rel };
    this.#creux.set(piste, creux);
    try {
      await Promise.all([enDouce(TRIM, bas), enDouce(REL, 0)]);       // l'écran n'en montre rien
      return await Promise.all(liste.filter(([id]) => id !== TRIM && id !== REL).map(poser));
    } finally {
      await poser([REL, voulu(REL, rel)]);
      await poser([TRIM, voulu(TRIM, trim)]);
      if (this.#creux.get(piste) === creux) this.#creux.delete(piste);
    }
  }

  // piste : pour un global qui suit la piste choisie, celle où le geste a commencé ; si elle n'est plus choisie,
  // rien n'est écrit. (Les réglages de piste, eux, nomment toujours leur piste : regler(piste, id, v).)
  reglerGlobal(id, valeur, { origine = 'ecran', piste } = {}) {
    this.#pret();
    if (piste !== undefined && piste !== this.etat.selection) return Promise.reject(new Error('La piste a changé pendant le geste.'));
    const d = this.descGlobal(id);
    if (estAction(d)) return Promise.reject(new RangeError(`${d?.label ?? id} est une action, pas un réglage`));
    const v = this.#borner(d, valeur);
    const poser = (x, o) => {
      if (this.etat.globaux[id] === x) return;
      this.etat.globaux[id] = x;
      if (id === G_NIVEAU_BATTERIE) this.etat.pistes[PISTE_BATTERIE].niveau = x;
      this.#change('global', { id, valeur: x, origine: o });
    };
    poser(v, origine);
    const suite = () => {                       // réglages qui réécrivent aussi des pas ou le kit
      const effet = this.etat.machine.compatible && effetGlobal(id);
      if (effet === 'pas') this.#differer('effet', 400, async () => { await this.#lireGlobaux(); await this.#lireParams(); await this.#lireTousLesPas(); this.#change('tout'); });
      else if (effet === 'kit') this.#differer('effet', 150, async () => { await this.#lireGlobaux(); await this.#lireParams(); this.#change('tout'); });
    };
    return this.#ecrire(`g${id}`, CMD.SET, [1, id, ...v14(v)], (r) => { poser(lireV14(r, 2), 'machine'); suite(); }, { abri: estTonalite(id), pause: id === GEN && v === 0 ? GEN_COUPE_MS : 0, piste: GLOBAUX_DE_PISTE.includes(id) ? this.etat.selection : undefined })
      .then((r) => lireV14(r, 2));
  }

  // Niveau (0..127) et mute d'une piste, batterie comprise.
  mixer(piste, { niveau, muet } = {}, { origine = 'ecran' } = {}) {
    this.#pret();
    const p = this.etat.pistes[piste];
    if (niveau !== undefined) p.niveau = Math.max(0, Math.min(127, Math.round(niveau)));
    if (muet !== undefined) p.muet = Boolean(muet);
    const voulu = { niveau: p.niveau, muet: p.muet };
    this.#change('mix', { piste, valeur: voulu, origine });
    return this.#ecrire(`mix${piste}`, CMD.TRACK_MIX, [piste, ...v14(p.niveau), p.muet ? 1 : 0], (r) => {
      p.niveau = lireV14(r, 1);
      p.muet = r[3] === 1;
      if (piste === PISTE_BATTERIE) this.etat.globaux[G_NIVEAU_BATTERIE] = p.niveau;
      else p.params[0] = p.niveau;
      const muteId = this.#muteId();
      if (muteId >= 0) p.params[muteId] = p.muet ? 1 : 0;
      if (p.niveau !== voulu.niveau || p.muet !== voulu.muet) this.#change('mix', { piste, valeur: { niveau: p.niveau, muet: p.muet } });
    });
  }
  #muteId() { return this.etat.desc.communs.findIndex((d) => d.label === 'MUTE'); }

  async choisirPiste(piste) {
    this.#pret();
    await this.#choisirBrut(piste);
    this.#change('selection', { piste, valeur: piste, origine: 'ecran' });
    this.#differer('vues', 80, () => this.#lireGlobaux());   // les globaux qui suivent la piste choisie
  }

  // La séquence tourne-t-elle, demandé à la machine maintenant ?
  enLecture() { this.#pret(); return joue(this.sysex); }

  /* Coupe le générateur d'une piste de synthé, choisie ou non. Il ne se lit et ne s'écrit que la piste choisie : la machine
     montre cette piste un instant, puis revient à la sienne. D'un bloc : l'appli n'a pas changé de piste, et le pas qu'on
     vient de poser part après, générateur déjà arrêté. -> true s'il tournait. */
  async couperGenerateur(piste) {
    this.#pret();
    const dire = (cmd, args) => demanderVerifie(this.#pont, cmd, args);
    const ici = async () => (await dire(CMD.TRACK, []))[0];
    const montrer = () => new Promise((f) => setTimeout(f, ABRI_MS));
    const allume = await this.#bloc(async () => {
      await this.#globalPris();
      const depart = await ici();
      if (depart !== piste) this.#ailleurs = piste;
      try {
        if (depart !== piste) await dire(CMD.TRACK, [piste]);
        await montrer();
        if (await ici() !== piste) return null;                   // une piste choisie sur la machine entre-temps : on n'y touche pas
        const tourne = lireV14(await dire(CMD.GET, [1, GEN]), 2) > 0;
        if (tourne) { await dire(CMD.SET, [1, GEN, ...v14(0)]); await montrer(); }
        return tourne;
      } finally {
        // piste non rendue (réponse perdue) : on relit où en est la machine
        if (depart !== piste) {
          await (async () => {
            if (await ici() !== piste) return;
            await dire(CMD.TRACK, [depart]);
            await new Promise((f) => setTimeout(f, GEN_COUPE_MS));        // ses vues sont de nouveau celles de la piste choisie
          })()
            .catch(() => this.#differer('relire', 60, () => this.relire()));
        }
        this.#ailleurs = null;
      }
    });
    if (allume !== null) this.etat.generateurs[piste] = 0;
    if (allume && piste === this.etat.selection) await this.#lireGlobaux();
    return allume === true;
  }

  /* Certains globaux (ACID GEN, GEN, PLAY) montrent la piste choisie sur la machine. `faire(piste, lire, ecrire)` est
     appelé avec chacune choisie, une fois que la machine les montre ; lire() rend tous les globaux, ecrire([[id, v]])
     attend que la machine les ait pris. La piste choisie d'abord, puis les autres ; elle revient à la fin. */
  async tourDesPistes(faire, pistes = [0, 1, 2, 3]) {
    this.#pret();
    await this.vider();
    const montrer = () => new Promise((f) => setTimeout(f, ABRI_MS));
    const depart = (await this.#demander(CMD.TRACK))[0];
    const affiches = [...this.etat.globaux];
    let la = depart;
    const aller = async (t) => { if (t !== la) { await this.#choisirBrut(t); la = t; await montrer(); } };
    const lire = async () => { await this.#lireGlobaux(false); return [...this.etat.globaux]; };
    const ecrire = async (paires) => {
      for (const [id, v] of paires) await this.#demander(CMD.SET, [1, id, ...v14(v)]);
      await montrer();
    };
    try {
      for (const t of pistes.toSorted((a, b) => Number(b === depart) - Number(a === depart))) { await aller(t); await faire(t, lire, ecrire); }
    } finally {
      if (this.etat.connecte) {
        await aller(depart);
        await this.#lireGlobaux(false);
        this.etat.globaux.forEach((valeur, id) => { if (valeur !== affiches[id]) this.#change('global', { id, valeur }); });
      }
    }
  }

  // Après un projet remplacé : les globaux de la piste choisie, une fois que la machine les montre.
  async relireGlobaux() {
    await new Promise((f) => setTimeout(f, ABRI_MS));
    await this.#lireGlobaux();
  }

  // Moteur et son d'usine d'une piste de synthé (la séquence, le mix et la tonalité restent). `reglages` rend ceux à poser
  // aussitôt, [[id, valeur], …], une fois le moteur décrit (sons-dx.js) : sans attendre, une note jouerait le son sans eux.
  async choisirSon(piste, moteur, preset, reglages) {
    this.#pret();
    if (piste === PISTE_BATTERIE) throw new RangeError('la batterie se change par son kit');
    if (this.etat.selection !== piste) await this.#choisirBrut(piste);
    const r = await this.#demander(CMD.PRESET, [moteur, preset]);
    Object.assign(this.etat.pistes[piste], { moteur: r[0], preset: r[1] });
    await this.#lirePistes();
    await this.#lireDescMoteurs();
    this.#change('son', { piste, valeur: { moteur: r[0], preset: r[1] }, origine: 'ecran' });
    if (reglages) await Promise.all(reglages().map(([id, v]) => this.regler(piste, id, v)));
    await this.#lireParams();
    this.#change('tout', { piste });
  }

  nomSon(piste) {
    const p = this.etat.pistes[piste];
    return p.batterie ? this.texte(piste, this.etat.machine.pE0)[0] : this.etat.sons[p.moteur]?.presets[p.preset] ?? '';
  }

  /* reglerPas(piste, i, {notes, temps, accent, glisse, velocite, niveaux, repetitions, decalage, condition,
     verrous: {id: valeur | null}}) : seuls les champs donnés changent. La batterie n'a que les trois derniers
     (ses frappes : reglerPasBatterie). */
  reglerPas(piste, i, changements, { origine = 'ecran' } = {}) {
    this.#pret();
    const { nstep } = this.etat.machine;
    if (!(i >= 0 && i < nstep)) return Promise.reject(new RangeError(`pas ${i}`));
    const { decalage, condition, verrous, ...corps } = changements;
    const avant = this.etat.pistes[piste].pas[i];
    const travaux = [];
    // la machine a pris autre chose que ce que l'écran montre : on le dit
    const repondu = (lire) => (r) => { if (this.#poserPas(piste, i, lire(r))) this.#change('pas', { piste, id: i }); };
    if (Object.keys(corps).length && piste !== PISTE_BATTERIE) {
      const s = { ...avant, ...corps };
      s.notes = s.notes.slice(0, 4).map((n) => Math.max(0, Math.min(127, n)));
      if (corps.notes && !corps.temps) s.temps = s.notes.length ? 'note' : 'silence';
      if (corps.notes?.length && !s.velocite && corps.velocite === undefined) s.velocite = 100;   // donnée : gardée (générateur : 0)
      const quad = (t) => [0, 1, 2, 3].reduce((m, k) => m | (((t?.[k] ?? 0) & 3) << (2 * k)), 0);
      const lvl = quad(s.niveaux);
      const rat = quad(s.repetitions);
      const octets = [s.notes.length, ...[0, 1, 2, 3].map((k) => s.notes[k] ?? 0), TEMPS.indexOf(s.temps),
        (s.accent ? 1 : 0) | (s.glisse ? 2 : 0), s.velocite & 127, lvl & 127, (lvl >> 7) | ((rat >> 7) << 1), rat & 127];
      this.#poserPas(piste, i, decoderPas(octets));
      travaux.push(this.#ecrire(`pas${piste}.${i}`, CMD.TRACK_STEP, [piste, i, ...octets],
        repondu((r) => decoderPas(r.slice(2)))));
    }
    if (decalage !== undefined) {
      const d = Math.max(DECALAGE_MIN, Math.min(DECALAGE_MAX, Math.round(decalage)));
      this.#poserPas(piste, i, { decalage: d });
      travaux.push(this.#ecrire(`micro${piste}.${i}`, CMD.MICRO_SET, [piste, i, d + 64],
        repondu((r) => ({ decalage: r[2] - 64 }))));
    }
    if (condition !== undefined) {
      const c = [0, 1, 2].includes(condition) ? condition : 0;
      this.#poserPas(piste, i, { condition: c });
      travaux.push(this.#ecrire(`fill${piste}.${i}`, CMD.FILL_SET, [piste, i, c],
        repondu((r) => ({ condition: r[2] }))));
    }
    for (const [cle, valeur] of Object.entries(verrous ?? {})) {
      const id = Number(cle);
      const supprimer = valeur === null;
      travaux.push(this.#ecrire(`lock${piste}.${i}.${id}`, CMD.LOCK_SET,
        supprimer ? [piste, i, id] : [piste, i, id, ...v14(valeur)], (r) => {
          const liste = { ...this.etat.pistes[piste].pas[i].verrous };
          if (r[4]) liste[id] = lireV14(r, 5); else delete liste[id];
          this.#poserPas(piste, i, { verrous: liste });
          this.#change('pas', { piste, id: i });
        }).then((r) => {
        if (r[3]) throw new RangeError({ 1: 'pas ou paramètre inconnu', 2: 'ce paramètre ne se verrouille pas', 3: 'plus de verrou libre (24 par piste)' }[r[3]]);
      }));
    }
    this.#change('pas', { piste, id: i, origine });
    return Promise.all(travaux).then(() => this.etat.pistes[piste].pas[i]);
  }

  // reglerPasBatterie(i, voie, {actif, niveau, repetitions})
  reglerPasBatterie(i, voie, changements, { origine = 'ecran' } = {}) {
    this.#pret();
    const pas = this.etat.pistes[PISTE_BATTERIE].pas[i];
    if (!pas || !(voie >= 0 && voie < NB_VOIES)) return Promise.reject(new RangeError(`pas ${i}, voie ${voie}`));
    const voies = pas.voies.map((v, k) => (k === voie ? { ...v, ...changements } : v));
    let on = 0;
    let lvl = 0;
    let rat = 0;
    voies.forEach((v, k) => {
      if (!v.actif) return;
      on |= 1 << k;
      lvl += (v.niveau & 3) * 4 ** k;
      rat += (v.repetitions & 3) * 4 ** k;
    });
    const octets = [on & 127, (on >> 7) & 127, (on >> 14) & 3, ...u35(lvl), ...u35(rat)];
    this.#poserPas(PISTE_BATTERIE, i, decoderBatterie(octets));
    this.#change('pas', { piste: PISTE_BATTERIE, id: i, voie, origine });
    return this.#ecrire(`pas${PISTE_BATTERIE}.${i}`, CMD.DRUM_STEP, [i, ...octets],
      (r) => { if (this.#poserPas(PISTE_BATTERIE, i, decoderBatterie(r.slice(1)))) this.#change('pas', { piste: PISTE_BATTERIE, id: i }); })
      .then(() => this.etat.pistes[PISTE_BATTERIE].pas[i]);
  }

  /* ---- projets 1 à 4 ---- */

  async #projet(op, numero) {
    this.#pret();
    if (!(numero >= 1 && numero <= 4)) throw new RangeError('projet 1 à 4');
    const r = await this.#demander(CMD.PROJECT, [op, numero - 1], { delai: 3000, reprises: 0 });
    if (r[3] === 1) throw new Error('Arrête la séquence avant de charger ou d’enregistrer un projet.');
    this.etat.projets[numero - 1] = r[2] === 1;
    if (op === 1) this.#change('projets', { id: numero, valeur: r[2] === 1, origine: 'ecran' });      // charger n'y change rien
    return r[2] === 1;
  }

  async chargerProjet(numero) {
    if (!this.etat.projets[numero - 1]) throw new Error(`Le projet ${numero} est vide.`);
    this.#restaurations++;                                     // l'écho se juge une fois relu
    try {
      await this.#projet(0, numero);
      this.#nonRelu = true;
      await this.relire();
    } finally { this.#finirEcriture(); }
  }

  enregistrerProjet(numero) { return this.#projet(1, numero); }   // écrit dans la flash de la machine

  /* ---- sauvegardes ---- */

  #exclusif(fn) {
    const suite = this.#memoire.then(fn);
    this.#memoire = suite.catch(() => {});
    return suite;
  }

  // Les objets de la mémoire ({id, len, crc, data}), tous ou ceux de la liste. `connus` : voir lireObjets.
  lireObjets({ objets, progres, connus } = {}) {
    const lire = () => lireObjets(this.sysex, { objets, progres, connus, vus: this.#vus });
    return this.#exclusif(() => lire().catch((e) => { if (e.code === 'change' || e.code === 'lecture') return lire(); throw e; }));
  }

  get restaurationEnCours() { return this.#restaurations > 0; }

  // Les mêmes objets, pour la copie en direct : seuls ceux qui ont changé sont relus (connus, voir lireObjets), et
  // leurs trames passent après tout le reste. Une restauration qui commence l'arrête (code 'interrompue').
  // `mesure(ms)` : durée de BK_LIST, où la machine recalcule tout d'un bloc (rien d'autre ne passe pendant ce temps).
  // `frais` : relire aussi ce qu'on a déjà vu ailleurs (creerVus).
  lireDifference(connus, { mesure = () => {}, frais = false } = {}) {
    this.#pret();
    const arret = () => {
      if (this.#restaurations) throw new ErreurSauvegarde('interrompue', 'Copie arrêtée par une restauration.');
    };
    const sysex = async (cmd, args, options) => {
      arret();
      const depart = performance.now();
      const r = await this.#demander(cmd, Array.from(args), { ...options, fond: true });
      if (cmd === CMD.BK_LIST) mesure(performance.now() - depart);
      return r;
    };
    const lire = () => lireObjets(sysex, { connus, vus: frais ? undefined : this.#vus });
    return this.#exclusif(() => {
      arret();
      return lire().catch((e) => { if (e.code === 'change' || e.code === 'lecture') return lire(); throw e; });
    });
  }

  // Au format de l'éditeur officiel, plus le champ fm1 {nom, note, automatique}.
  async sauvegardeComplete(progres, fm1 = {}) {
    this.#pret();
    const depuis = this.etat.enchainements;
    await this.vider();
    this.verifierTaBoucle(depuis);
    const objects = await this.lireObjets({ progres });
    await this.vider();
    this.verifierTaBoucle(depuis);
    const sauvegarde = {
      format: 'sloop-backup', version: 1, firmware: this.etat.machine.version, date: new Date().toISOString(),
      objects, fm1: { nom: '', note: '', automatique: false, ...fm1 },
    };
    verifierSauvegarde(sauvegarde);
    return sauvegarde;
  }

  verifierSauvegarde(sauvegarde) { return verifierSauvegarde(sauvegarde); }

  comparer(a, b) { return comparer(a, b); }

  /* objets : la liste des numéros à restaurer (tous par défaut, sauf les échantillons).
     avant(sauvegarde) : reçoit la sauvegarde de l'état actuel, prise juste avant d'écrire.
     branchement : true reprend aussi du fichier SYNC, IN, les canaux MIDI et KNOBS ; sinon ceux de la machine
     sont gardés.
     texte : ce que l'appli dit si on veut la fermer pendant l'écriture (sans `avant`).
     -> {ecrits, ignores, conserves:[ids de globaux], nonRestaure:[{nom, raison}]} */
  async restaurer(sauvegarde, options, progres) {
    this.#restaurations++;
    try { return await this.#restaurer(sauvegarde, options, progres); } finally {
      this.#finirEcriture();
    }
  }

  // Ce que le FM-1 a demandé de relire pendant l'écriture se juge maintenant ; la relecture de l'appli, ratée, se refait.
  #finirEcriture() {
    this.#restaurations--;
    this.#ecritJusqua = performance.now() + ECHO_MS;
    const dit = this.#aRelire ?? (this.#nonRelu && this.etat.connecte ? { quand: Date.now(), delAppli: true, memePiste: false } : null);
    if (dit && !this.#restaurations) { this.#aRelire = null; this.#differer('relire', 60, () => this.#relireEtJuger(dit)); }
  }

  /* La machine range d'elle-même les retouches dans la dernière partie rappelée SUR ELLE (SAVE + touche ; « edits
     stick », arranger_scene.c), et remplacer le projet en cours par USB ne le lui fait pas oublier : au premier bouton
     tourné en lecture, cette partie serait écrasée par le projet qu'on vient d'écrire. Charger une partie par l'éditeur,
     lui, le fait oublier (project_load) : fait juste avant, rien n'en reste. */
  async #detacher() {
    for (let k = 0; k < 4; k++) {
      const r = await this.#demander(CMD.PROJECT, [2, k]);
      if (r[2] !== 1) continue;
      // Relisible sans risque : une réponse perdue (vu une fois sur le FM-1) laissait la remise à moitié faite.
      await this.#demander(CMD.PROJECT, [0, k], { delai: 1500, reprises: 2 });
      return;
    }
  }

  async #restaurer(sauvegarde, { objets, avant, branchement = false, texte = 'Remise d’un projet sur la machine' } = {}, progres) {
    this.#pret();
    const contenu = objets ? verifierObjets(sauvegarde, objets) : verifierSauvegarde(sauvegarde);
    await this.vider();
    if (await joue(this.sysex)) throw new ErreurSauvegarde('lecture-en-cours', 'Arrête la séquence avant de restaurer.');
    if (avant) await avant(await this.sauvegardeComplete(undefined, { nom: 'Avant restauration', automatique: true }));
    const garder = !branchement && (!objets || objets.includes(1) || objets.includes(10));
    // L'ordre de la chanson seul (objet 1) : OUT (12) est gardé aussi, et les valeurs sont lues juste avant la validation.
    const ordreSeul = objets?.join() === '1';
    let gardes = [];
    const retenir = async () => {
      await this.#lireGlobaux();
      gardes = (ordreSeul ? [12, ...GLOBAUX_BRANCHEMENT] : GLOBAUX_BRANCHEMENT).map((id) => [id, this.etat.globaux[id]]);
    };
    if (garder && !ordreSeul) await retenir();
    const conserves = [];
    let nonVerifie = false;
    let bilan;
    // Sans `avant`, c'est l'écran qui remet un projet (annuler) : l'appli retient sa fermeture pendant l'écriture.
    // Avec, l'appelant annonce lui-même.
    const occupe = async (args) => { if (!avant) await this.#pont.appeler?.('occupe', args)?.catch?.(() => {}); };
    await occupe({ oui: true, texte });
    this.#nonRelu = true;
    try {
      bilan = await this.#exclusif(() => restaurerObjets(this.sysex, sauvegarde, {
        objets, progres, vus: this.#vus, avantTravail: () => this.#detacher(), ...(garder && ordreSeul && { avantValider: retenir }),
      }));
    } finally {
      // Même après un échec : les objets 1 et 10 ont pu être écrits.
      try {
        if (gardes.length) {
          await this.#lireGlobaux(false);
          for (const [id, v] of gardes) {
            if (this.etat.globaux[id] === v) continue;
            await this.#demander(CMD.SET, [1, id, ...v14(v)]);
            conserves.push(id);
          }
        }
        await pause(ANNONCE_MS);                 // le FM-1 demande de tout relire à sa prochaine image
        this.#aRelire = null;
        await this.relire({ pas: objets?.join() !== '1' });     // l’ordre de la chanson seul : aucun pas ne change
      } catch (erreur) {
        nonVerifie = gardes.length > 0;
        this.#emettre('erreur', { erreur });
      }
      if (!bilan) await occupe({ oui: false, ok: false });
    }
    await occupe({ oui: false, ok: true });
    for (const id of bilan.ecrits) if (id >= 2 && id <= 5) this.#change('projets', { id: id - 1, valeur: this.etat.projets[id - 2], origine: 'ecran' });
    const nonRestaure = [
      ...ECHANTILLONS.filter((id) => contenu.get(id)?.length).map((id) => ({ id, nom: nomObjet(id), raison: 'les échantillons ne sont jamais réécrits (éditeur officiel)' })),
      ...bilan.ignores.filter((id) => !ECHANTILLONS.includes(id)).map((id) => ({ id, nom: nomObjet(id), raison: 'la machine n’en veut pas' })),
      ...(objets ?? []).filter((id) => !contenu.has(id)).map((id) => ({ id, nom: nomObjet(id), raison: 'absent du fichier' })),
      ...conserves.map((id) => ({ global: id, nom: this.descGlobal(id)?.label ?? String(id), raison: 'réglage de branchement de la machine gardé' })),
      ...(nonVerifie ? [{ nom: 'SYNC, IN, canaux MIDI, KNOBS', raison: 'connexion perdue avant de pouvoir les vérifier : à contrôler sur la machine' }] : []),
    ];
    return { ...bilan, conserves, nonRestaure };
  }

  /* ---- les trois places SONG (commande 95 ; contenu : objets 40 à 42) ---- */

  // -> null si ce KARMA ne les ouvre pas à l'appli, sinon {places: [{utilisee, parties: [oui ou non × 4], len, crc}]}.
  // Au passage, etat.modeChanson.
  async #arretee() {
    if (this.etat.transport.joue || await joue(this.sysex)) throw new ErreurSauvegarde('en-lecture', 'Le FM-1 joue : les places SONG ne se lisent qu’à l’arrêt.');
  }

  // Jamais pendant que ça joue : KARMA relit sa mémoire flash pour répondre, et le son peut accrocher.
  async lirePlaces() {
    this.#pret();
    if (this.#sansPlaces) return null;
    await this.#arretee();
    let places = null;
    const connue = this.etat.modeChanson !== null;          // SONG a déjà répondu depuis la connexion
    try { places = await this.#exclusif(() => this.#listerPlaces()); } catch (erreur) {
      if (!this.etat.connecte) throw erreur;
      if (!connue) await this.#demander(CMD.PING);          // le FM-1 répond encore : c'est la commande qu'il ne connaît pas
    }
    if (!places && connue) throw new ErreurSauvegarde('lecture', 'Le FM-1 n’a pas donné la liste de ses places SONG. Recommence.');
    if (!places) { this.#sansPlaces = true; return null; }
    return { places };
  }

  // -> null si la réponse n'est pas une liste de places (un KARMA qui répond à côté).
  async #listerPlaces() {
    const r = await this.#demander(CMD.SONG, [], { delai: 700, reprises: 1 });
    if (r[0] !== 1 || r[3] !== 3 || r.length !== 40) return null;
    this.#noterMode(r[2] === 1);
    return Array.from({ length: r[3] }, (_, k) => {
      const i = 4 + 12 * k;
      return { utilisee: r[i] === 1, parties: [0, 1, 2, 3].map((b) => Boolean(r[i + 1] & (1 << b))), len: lireU35(r, i + 2), crc: lireU35(r, i + 7) >>> 0 };
    });
  }

  // Juste avant la première trame d'écriture dans la place `k` : elle porte encore exactement ce que le geste y a lu, ou
  // ce que l'appli y a mis (`attendue`, son empreinte). Sinon rien ne part. Tout ce qui écrit une place passe par ici.
  async #encoreElle(k, attendue) {
    const non = (code, message) => { throw Object.assign(new ErreurSauvegarde(code, message), { avantEcriture: true }); };
    if (this.etat.transport.joue || await joue(this.sysex)) non('lecture-en-cours', 'Arrête la séquence, puis recommence.');
    const la = (await this.#listerPlaces())?.[k];
    if (!la || !memeEmpreinte(la, attendue)) non('place-changee', `SONG ${k + 1} a changé sur le FM-1 entre-temps : rien n’y est écrit.`);
  }

  // Le contenu de la place `k`, tel que KARMA le range. Un contenu déjà lu n'est pas relu.
  async lireOctetsPlace(k) {
    this.#pret();
    const p = (await this.lirePlaces())?.places[k];
    if (!p?.utilisee) throw new ErreurSauvegarde('vide', `SONG ${k + 1} est vide.`);
    const deja = this.#vus.get(p);
    if (deja) return deBase64(deja);
    return this.#exclusif(async () => {
      const d = new Uint8Array(p.len);
      for (let off = 0; off < p.len; off += 256) {
        if (this.etat.transport.joue) await this.#arretee();
        const n = Math.min(256, p.len - off);
        const r = await this.#demander(CMD.BK_GET, [40 + k, ...u35(off), n & 127, n >> 7], { delai: 1500 });
        if (r[1]) throw new ErreurSauvegarde('lecture', `Lecture de SONG ${k + 1} ratée (rc ${r[1]}).`);
        d.set(unpack7(r.slice(9)), off);
      }
      if (crc32(d) !== p.crc) throw new ErreurSauvegarde('change', `SONG ${k + 1} a changé pendant la lecture.`);
      this.#vus.set(p, enBase64(d));
      return d;
    });
  }

  // Écrit ce contenu (vide : la place est vidée) sans toucher à la chanson ouverte. attendue : voir #encoreElle.
  ecrireOctetsPlace(k, d, attendue) {
    return this.#ecritureSong(`Écriture de SONG ${k + 1}`, async () => {
      const flash = { delai: 5000, reprises: 0 };
      const id = 40 + k;
      let rc = 0;
      for (let essai = 0; essai < 5; essai++) {
        await this.#encoreElle(k, attendue);
        rc = (await this.#demander(CMD.BK_PUT, [0, id, ...u35(d.length), ...u35(crc32(d))], flash))[2];
        for (let off = 0; !rc && off < d.length; off += 256) {
          rc = (await this.#demander(CMD.BK_PUT, [1, id, ...u35(off), ...pack7(d.subarray(off, off + 256))], flash))[2];
        }
        if (!rc) rc = (await this.#demander(CMD.BK_PUT, [2, id], flash))[2];
        if (rc !== 3 || await joue(this.sysex)) break;
        await pause(100 * (essai + 1));
      }
      // ici, 5 : le FM-1 a abandonné l'écriture en route (une sauvegarde ou un chargement fait sur la machine)
      if (rc === 5) throw new ErreurSauvegarde('interrompue', 'Une sauvegarde ou un chargement fait sur le FM-1 a interrompu l’écriture.');
      this.#direSong(rc, k);
      if (d.length) this.#vus.set({ len: d.length, crc: crc32(d) }, enBase64(d));
    });
  }

  // La place `k` devient la chanson en cours : ta boucle, A à D et l'ordre.
  chargerPlace(k) {
    return this.#ecritureSong(`Ouverture de SONG ${k + 1}`, async () => {
      this.#nonRelu = true;
      const r = await this.#demander(CMD.SONG, [1, k], { delai: 5000, reprises: 0 });
      this.#nonRelu = !r[2];                                   // refusée : rien n'a changé
      this.#direSong(r[2], k);
    }, async () => {
      await pause(ANNONCE_MS);
      this.#aRelire = null;
      await this.relire();
    });
  }

  // La chanson en cours, sauvée dans la place `k`. attendue : voir #encoreElle.
  sauverPlace(k, attendue) {
    return this.#ecritureSong(`Sauvegarde dans SONG ${k + 1}`, async () => {
      await this.#encoreElle(k, attendue);
      this.#direSong((await this.#demander(CMD.SONG, [2, k], { delai: 5000, reprises: 0 }))[2], k);
    });
  }

  // PLAY joue toute la chanson, ou ta boucle.
  async jouerChanson(oui) {
    this.#pret();
    this.#direSong((await this.#exclusif(() => this.#demander(CMD.SONG, [3, oui ? 1 : 0])))[2]);
    this.#noterMode(Boolean(oui));
  }
  #noterMode(oui) {
    if (this.etat.modeChanson === oui) return;
    this.etat.modeChanson = oui;
    this.#change('mode', { valeur: oui });
  }

  // La touche PLAY du FM-1 : lui seul bat la mesure, et une chanson s'arrête à sa fin. -> false s'il ne le permet pas d'ici,
  // null si sa réponse s'est perdue : pris ou non, etat.transport le dira. Jamais redemandé ici : un départ repartirait du début.
  async appuyerPlay(oui = true) {
    this.#pret();
    if (this.etat.modeChanson === null) return false;
    let rc;
    try { rc = (await this.#demander(CMD.SONG, [4, oui ? 1 : 0], { reprises: 0 }))[2]; } catch (erreur) {
      if (this.etat.connecte && /pas de réponse|répond à côté/.test(erreur.message)) return null;
      throw erreur;
    }
    if (rc === 1) return false;
    if (rc === 2) throw new ErreurSauvegarde('vide', 'L’ordre joue une boucle vide.');
    return true;                                              // 3 : il jouait déjà
  }

  #direSong(rc, k) {
    if (!rc) return;
    const pourquoi = {
      2: ['vide', `SONG ${k + 1} est vide ou illisible.`], 3: ['lecture-en-cours', 'Arrête la séquence, puis recommence.'],
      4: ['ecriture', 'La mémoire du FM-1 n’a pas pris l’écriture.'], 5: ['trop-gros', 'Cette chanson est trop grande pour une place du FM-1.'],
    }[rc] ?? ['ecriture', `Le FM-1 refuse (rc ${rc}).`];
    throw new ErreurSauvegarde(...pourquoi);
  }

  // Une à la fois avec les sauvegardes ; la copie en direct attend, et l'appli retient sa fermeture.
  async #ecritureSong(texte, faire, ensuite) {
    this.#pret();
    this.#restaurations++;
    let ok = false;
    try {
      await this.vider();
      await this.#pont.appeler?.('occupe', { oui: true, texte })?.catch?.(() => {});
      const r = await this.#exclusif(faire);
      ok = true;
      await ensuite?.();
      return r;
    } finally {
      await this.#pont.appeler?.('occupe', { oui: false, ok })?.catch?.(() => {});
      this.#finirEcriture();
    }
  }

  /* ---- sons utilisateur rangés dans la machine (32 emplacements, U01 à U32) ---- */

  // -> [{emplacement, utilise, moteur, nom}]
  async listerUtilisateur() {
    this.#pret();
    const liste = [];
    for (let debut = 0, total = 32; debut < total; debut += 16) {
      const l = lecteur(await this.#demander(CMD.UP_LIST, [debut, 16]));
      l.b();
      const n = l.b();
      total = l.b();
      for (let i = 0; i < n; i++) {
        const utilise = l.b() === 1;
        liste.push({ emplacement: debut + i, utilise, moteur: l.b(), nom: l.s() });
      }
      if (!n) break;
    }
    return liste;
  }

  // L'emplacement tel quel, pour pouvoir le remettre (remettreUtilisateur).
  lireUtilisateur(emplacement) { this.#pret(); return this.#demander(CMD.UP_GET, [emplacement]); }

  #ecritureSon(cmd, args) {
    return this.#demander(cmd, args, { delai: 3000, reprises: 0 }).then((r) => {
      if (r[1]) throw new Error({ 2: 'Erreur de la mémoire de la machine.', 3: 'Arrête la séquence avant de ranger un son.' }[r[1]] ?? 'La machine refuse ce son.');
    });
  }

  async remettreUtilisateur(brut) {
    this.#pret();
    await (brut[1] ? this.#ecritureSon(CMD.UP_PUT, [brut[0], ...brut.slice(2)]) : this.#ecritureSon(CMD.UP_ERASE, [brut[0]]));
  }

  // Le son de la piste (et ses 16 premiers pas) dans l'emplacement ; nom : 12 caractères ASCII, '' = nom automatique.
  async rangerUtilisateur(piste, emplacement, nom = '') {
    this.#pret();
    if (piste === PISTE_BATTERIE) throw new RangeError('la batterie ne se range pas dans les sons utilisateur');
    const octets = Array.from(nom.normalize('NFD').replace(/[^\x20-\x7E]/g, '').trim().slice(0, 12), (c) => c.charCodeAt(0));
    await this.vider();
    if (this.etat.selection !== piste) await this.#choisirBrut(piste);
    await this.#ecritureSon(CMD.UP_STORE, [emplacement, ...octets, 0]);
  }

  async effacerUtilisateur(emplacement) {
    this.#pret();
    await this.#ecritureSon(CMD.UP_ERASE, [emplacement]);
  }

  async chargerUtilisateur(piste, emplacement) {
    this.#pret();
    if (piste === PISTE_BATTERIE) throw new RangeError('la batterie se change par son kit');
    await this.vider();
    if (this.etat.selection !== piste) await this.#choisirBrut(piste);
    const r = await this.#demander(CMD.UP_LOAD, [emplacement]);
    if (r[1]) throw new Error('Emplacement vide, ou son d’un moteur que cette piste ne joue pas.');
    await this.relire({ pas: false });
  }

  /* ---- le son d'une piste seul (.fm1son.json) ---- */

  exporterSon(piste) {
    const p = this.etat.pistes[piste];
    return {
      format: 'fm1-son', version: 1, firmware: this.etat.machine.version, date: new Date().toISOString(),
      moteur: p.batterie ? 'DRUMS' : p.nomMoteur, preset: p.preset, nom: this.nomSon(piste), params: [...p.params],
    };
  }

  async importerSon(piste, son) {
    this.#pret();
    const { machine } = this.etat;
    const abime = (quoi) => new Error(`Fichier de son abîmé (${quoi}) : rien n’a été changé.`);
    if (son?.format !== 'fm1-son' || !Array.isArray(son.params) || son.params.length !== machine.pCount) throw new Error('Ce fichier n’est pas un son pour ce firmware.');
    const p = this.etat.pistes[piste];
    if (p.batterie !== (son.moteur === 'DRUMS')) throw new Error('Un son de batterie ne va que sur la piste de batterie.');
    let moteur = null;
    if (!p.batterie) {
      moteur = machine.moteurs.indexOf(son.moteur);
      if (!p.moteursPermis.includes(moteur)) throw new Error(`Cette piste n’accepte pas le moteur ${son.moteur}.`);
      if (!Number.isInteger(son.preset) || son.preset < 0 || son.preset >= (this.etat.sons[moteur]?.presets.length ?? 0)) throw abime('numéro de son');
    }
    // Tout est contrôlé avant la première écriture. Les réglages d'un moteur pas encore décrit : bornes larges.
    const descMoteur = this.etat.desc.moteurs[p.batterie ? machine.moteurs.length : moteur];
    son.params.forEach((v, id) => {
      const d = id < machine.pE0 ? this.etat.desc.communs[id] : descMoteur?.[id - machine.pE0];
      const [min, max] = d ? [d.min, d.max] : [-128, 127];
      if (!Number.isInteger(v) || (min < max && (v < min || v > max))) throw abime(`réglage ${d?.label ?? id}`);
    });
    if (!p.batterie) await this.choisirSon(piste, moteur, son.preset);
    await this.reglerSon(piste, son.params.map((v, id) => [id, v]));
  }
}
