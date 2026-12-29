// SPDX-License-Identifier: GPL-3.0-only
// La tonalité du morceau : un bouton dans la barre, un menu (popover), les marques de la
// gamme sur le clavier. Faits du firmware (seq.c, gen_seq.c, ui_studio.c) : HARMONY KEY / MODE règlent ROOT et SCL
// des trois synthés et l'ACID GEN, puis réécrivent les pistes en générateur, mais n'ont que 5 modes. L'écriture passe
// donc d'abord par le mode le plus proche (générateurs et ACID GEN), puis par ROOT et SCL exacts de chaque piste.
import { CMD, lireV14 } from '../karma.js';
import { poserTexte, refaireSiChange } from '../texte.js';
import { feuille, griser, h, menage, planifier, pret } from './jeu-commun.js';
import { court, lier, repere } from './bulle.js';

const ROOT = 25;
const SCL = 26;
const QNT = 27;
const G_KEY = 104;
const G_MODE = 105;
const PAS_LEN = 29;
const SYNTHS = [0, 1, 2];

// pas : demi-tons depuis la tonique (les masques de seq.c, dans l'ordre de N_SCALE) ; proche : le mode de HARMONY
// (0 mineur, 1 dorien, 2 phrygien, 3 majeur, 4 mixolydien) qui lui ressemble le plus.
export const GAMMES = [
  { v: 0, nom: 'Toutes les notes', pas: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11], proche: 0 },
  { v: 1, nom: 'Majeur', titre: 'majeur', pas: [0, 2, 4, 5, 7, 9, 11], proche: 3 },
  { v: 2, nom: 'Mineur', titre: 'mineur', pas: [0, 2, 3, 5, 7, 8, 10], proche: 0 },
  { v: 3, nom: 'Dorien', titre: 'dorien', pas: [0, 2, 3, 5, 7, 9, 10], proche: 1 },
  { v: 4, nom: 'Mixolydien', titre: 'mixolydien', pas: [0, 2, 4, 5, 7, 9, 10], proche: 4 },
  { v: 5, nom: 'Pentatonique majeure', titre: 'pentatonique majeure', pas: [0, 2, 4, 7, 9], proche: 3 },
  { v: 6, nom: 'Pentatonique mineure', titre: 'pentatonique mineure', pas: [0, 3, 5, 7, 10], proche: 0 },
  { v: 7, nom: 'Mineur harmonique', titre: 'mineur harmonique', pas: [0, 2, 3, 5, 7, 8, 11], proche: 0 },
  { v: 8, nom: 'Phrygien', titre: 'phrygien', pas: [0, 1, 3, 5, 7, 8, 10], proche: 2 },
  { v: 9, nom: 'Lydien', titre: 'lydien', pas: [0, 2, 4, 6, 7, 9, 11], proche: 3 },
  { v: 10, nom: 'Locrien', titre: 'locrien', pas: [0, 1, 3, 5, 6, 8, 10], proche: 2 },
  { v: 11, nom: 'Mineur mélodique', titre: 'mineur mélodique', pas: [0, 2, 3, 5, 7, 9, 11], proche: 1 },
  { v: 12, nom: 'Blues', titre: 'blues', pas: [0, 3, 5, 6, 7, 10], proche: 0 },
  { v: 13, nom: 'Par tons', titre: 'par tons', pas: [0, 2, 4, 6, 8, 10], proche: 4 },
  { v: 14, nom: 'Diminuée demi-ton / ton', titre: 'diminuée demi-ton / ton', pas: [0, 1, 3, 4, 6, 7, 9, 10], proche: 2 },
  { v: 15, nom: 'Diminuée ton / demi-ton', titre: 'diminuée ton / demi-ton', pas: [0, 2, 3, 5, 6, 8, 9, 11], proche: 1 },
];
const COURANTES = [1, 2, 5, 6, 12];
const AUTRES = [3, 4, 8, 9, 10, 7, 11, 13, 14, 15];
const SCL_DE_MODE = [2, 3, 8, 1, 4];
export const TOUCHES = [
  { v: 0, nom: 'Chaque touche joue sa note' },
  { v: 1, nom: 'Seulement les notes de la gamme' },
  { v: 2, nom: 'Touches blanches = la gamme' },
];

const DIESES = ['Do', 'Do♯', 'Ré', 'Ré♯', 'Mi', 'Fa', 'Fa♯', 'Sol', 'Sol♯', 'La', 'La♯', 'Si'];
const BEMOLS = ['Do', 'Ré♭', 'Ré', 'Mi♭', 'Mi', 'Fa', 'Sol♭', 'Sol', 'La♭', 'La', 'Si♭', 'Si'];
const LETTRES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const NOIRES = new Set([1, 3, 6, 8, 10]);
// Demi-tons entre la tonique et la majeure dont la gamme emprunte l'armure.
const RELATIVE = { 1: 0, 2: 3, 3: 10, 4: 5, 5: 0, 6: 3, 7: 3, 8: 8, 9: 7, 10: 1, 11: 3, 12: 3 };

// Dièses ou bémols : comme on l'écrit d'habitude pour cette tonalité (Si♭ majeur, Do♯ mineur).
function avecBemols(root, v) {
  if (!(v in RELATIVE)) return [1, 3, 8, 10].includes(root);
  const armure = (root + RELATIVE[v]) % 12;
  if (armure === 6) return root === 3;
  return [1, 3, 5, 8, 10].includes(armure);
}
export const nomNoteFr = (note, root, v) => (avecBemols(root, v) ? BEMOLS : DIESES)[((note % 12) + 12) % 12];
export const nomTonique = (root, v) => nomNoteFr(root, root, v);
export const nomTonalite = (root, v) => (v === 0 ? `${nomTonique(root, v)}, toutes les notes` : `${nomTonique(root, v)} ${GAMMES[v].titre}`);
export const notesDeGamme = (root, v) => GAMMES[v].pas.map((p) => (root + p) % 12);
export const dansGamme = (note, root, v) => GAMMES[v].pas.includes((((note - root) % 12) + 12) % 12);

// L'écart au plus court, de −5 à +6 demi-tons.
export function ecartAuPlusCourt(de, vers) {
  const d = (((vers - de) % 12) + 12) % 12;
  return d > 6 ? d - 12 : d;
}
// Toute la piste se replie d'une octave si une note sortait de 0..127.
export function ecartReplie(notes, d) {
  if (notes.some((n) => n + d > 127)) return d - 12;
  if (notes.some((n) => n + d < 0)) return d + 12;
  return d;
}

const pause = (ms) => new Promise((r) => setTimeout(r, ms));
const lireParam = async (karma, t, id) => lireV14(await karma.sysex(CMD.TRACK_PARAM, [t, id]), 2);
const lireGlobal = async (karma, id) => lireV14(await karma.sysex(CMD.GET, [1, id]), 2);

async function attendrePistes(karma, root, scl) {
  for (let essai = 0; essai < 100; essai++) {
    const lus = await Promise.all(SYNTHS.flatMap((t) => [lireParam(karma, t, ROOT), lireParam(karma, t, SCL)]));
    if (lus.every((v, k) => v === (k % 2 ? scl : root))) return;
    await pause(20);
  }
  throw new Error('Le FM-1 n’a pas appliqué la tonalité.');
}

// La tonalité du morceau : les trois synthés, leurs générateurs et l'ACID GEN, pour les 16 gammes.
export async function poserTonalite(karma, root, scl) {
  await karma.vider();
  const ref = karma.etat.pistes[0].params;
  const mode = GAMMES[scl].proche;
  if (ref[ROOT] !== root || GAMMES[ref[SCL]].proche !== mode) {
    const [k, m] = [await lireGlobal(karma, G_KEY), await lireGlobal(karma, G_MODE)];
    // Déjà ces valeurs (reflet de la piste 1) : la machine n'y verrait aucun changement ; un autre mode d'abord.
    if (k === root && m === mode) {
      const autre = (mode + 1) % 5;
      await karma.reglerGlobal(G_MODE, autre);
      await attendrePistes(karma, root, SCL_DE_MODE[autre]);
    }
    await Promise.all([karma.reglerGlobal(G_KEY, root), karma.reglerGlobal(G_MODE, mode)]);
    await attendrePistes(karma, root, SCL_DE_MODE[mode]);
  }
  await Promise.all(SYNTHS.flatMap((t) => [karma.regler(t, ROOT, root), karma.regler(t, SCL, scl)]));
  await karma.vider();
}

// Connecté et tout lu : pendant la connexion, les pistes existent avant leurs réglages.
const lue = (ctx) => Boolean(ctx.karma.etat.pret) && pret(ctx);

/* ---------------------------------------------------------------- marques du clavier */

// Les notes de la gamme (point) et sa tonique (carré) sur le clavier de l'écran, piste choisie.
export function marquesGamme(ctx, touches) {
  const { karma, choix } = ctx;
  const p = lue(ctx) && choix.piste < 3 ? karma.etat.pistes[choix.piste].params : null;
  for (const t of touches.querySelectorAll('.cl-touche')) {
    const n = Number(t.dataset.n);
    const tonique = Boolean(p) && n % 12 === p[ROOT];
    t.classList.toggle('cl-tonique', tonique);
    t.classList.toggle('cl-gamme', Boolean(p) && !tonique && p[SCL] !== 0 && dansGamme(n, p[ROOT], p[SCL]));
  }
}

/* ---------------------------------------------------------------- le menu */

const signe = (d) => (d > 0 ? `+ ${d}` : `− ${-d}`);
const demiTons = (d) => `${signe(d)} demi-ton${Math.abs(d) > 1 ? 's' : ''}`;
const pluriel = (n, mot) => `${n} ${mot}${n > 1 ? 's' : ''}`;

export function monter(racine, ctx) {
  feuille(new URL('./tonalite.css', import.meta.url));
  const { karma, choix } = ctx;
  const m = menage();
  let file = Promise.resolve();
  // Pour chaque synthé : la tonique dans laquelle ses notes ont été écrites (selon la suite de notes).
  const memo = SYNTHS.map(() => new Map());
  let ecrites = [null, null, null];

  const nomBarre = h('span', { class: 'tn-nom' }, 'Tonalité');
  const aPart = h('span', { class: 'tn-apart' });
  const aPartCourt = h('span', { class: 'tn-apart-court', 'aria-hidden': 'true' });
  const bouton = h('button', { type: 'button', class: 'btn tn-bouton', popovertarget: 'tn-menu' }, nomBarre, aPart, aPartCourt);
  lier(bouton, 'tonalite', { bouton: false });
  racine.append(bouton);

  const titre = h('b', { class: 'tn-titre-nom' });
  const fermer = h('button', { type: 'button', class: 'btn mini tn-fermer', popovertarget: 'tn-menu', popovertargetaction: 'hide', 'aria-label': 'Fermer' }, '×');
  const piano = h('div', { class: 'tn-piano', role: 'group', 'aria-label': 'Tonique' });
  const touches = [];
  let blanches = 0;
  for (let n = 0; n < 12; n++) {
    const noire = NOIRES.has(n);
    const b = h('button', { type: 'button', class: `tn-touche ${noire ? 'noire' : 'blanche'}`, 'data-root': n, onclick: () => changer({ root: n }) },
      h('b', {}, noire ? `${DIESES[n]} ${BEMOLS[n]}` : DIESES[n]), h('small', {}, LETTRES[n]));
    b.style.setProperty('--rang', noire ? blanches : blanches++);
    touches[n] = b;
    piano.append(b);
  }
  const boutonGamme = (v) => h('button', { type: 'button', class: 'btn tn-gamme', 'data-scl': v, onclick: () => changer({ scl: v }) }, GAMMES[v].nom);
  const groupeGammes = (nom, liste) => h('div', { class: 'tn-rangee', role: 'group', 'aria-label': nom }, h('h4', {}, nom), h('div', { class: 'tn-liste' }, ...liste.map(boutonGamme)));
  const phrase = h('p', { class: 'tn-phrase' });
  const aparts = h('div', { class: 'tn-aparts' });
  const hors = h('div', { class: 'tn-hors' });
  const transposer = h('button', { type: 'button', class: 'btn tn-transposer', onclick: () => transposerNotes() }, 'Transposer aussi mes séquences');
  const aPartSection = h('section', { class: 'tn-pistes', hidden: true }, h('h3', {}, 'Pistes à part'), aparts);
  // grisé : la raison est dans sa bulle, et dite au clic
  let pourquoi = '';
  const bloquer = (raison) => {
    pourquoi = raison;
    griser(transposer, raison);
    transposer.classList.toggle('pri', !raison);
    if (raison) court(transposer, raison); else { delete transposer.dataset.bulle; transposer.removeAttribute('aria-description'); }
  };
  const annonce = h('p', { class: 'tn-ecart' });
  const jeu = h('div', { class: 'tn-jeu', role: 'group', 'aria-label': 'Ce que jouent les touches du FM-1' },
    ...TOUCHES.map((t) => h('button', { type: 'button', class: 'btn tn-jeu-choix', 'data-qnt': t.v, onclick: () => jouer(t.v) }, t.nom)));
  const selonPiste = h('p', { class: 'tn-selon' });
  const hors_branchement = h('p', { class: 'tn-debranche', role: 'status' }, 'Branche le FM-1 pour changer la tonalité.');
  const tete = h('header', {}, h('h2', {}, 'Tonalité du morceau'), titre, repere('tonalite'), fermer);
  const menu = h('div', { id: 'tn-menu', class: 'tn-menu', popover: 'auto', role: 'dialog', 'aria-label': 'Tonalité du morceau' },
    tete, hors_branchement,
    h('div', { class: 'tn-corps' },
      h('div', { class: 'tn-col' },
        h('h3', {}, 'Note de base (tonique)'), piano,
        h('h3', {}, 'Gamme'),
        groupeGammes('Les plus courantes', COURANTES), groupeGammes('Les autres', AUTRES), groupeGammes('Sans gamme', [0]),
        phrase),
      h('div', { class: 'tn-col' },
        aPartSection,
        h('section', {}, h('h3', {}, 'Tes séquences'), hors,
          h('div', { class: 'tn-transpo' }, transposer, annonce)),
        h('section', {}, h('h3', {}, 'Ce que jouent les touches'), jeu, selonPiste,
          h('p', { class: 'tn-note' }, 'Cela ne vaut que pour les touches du FM-1, pas pour le clavier à l’écran ni un clavier MIDI.')))));
  document.body.append(menu);

  /* ---- état ---- */
  const params = (t) => karma.etat.pistes[t].params;
  const pas = (t) => karma.etat.pistes[t].pas;
  const complet = () => lue(ctx) && SYNTHS.every((t) => pas(t).length && pas(t).every(Boolean));
  const signature = (t) => pas(t).map((p) => p.notes?.join(',') ?? '').join(';');
  // Une suite de notes déjà vue (annulation) retrouve sa tonique ; une nouvelle est écrite dans celle d'à présent.
  function observer() {
    if (!complet()) return;
    for (const t of SYNTHS) {
      const s = signature(t);
      if (!memo[t].has(s)) memo[t].set(s, params(t)[ROOT]);
      ecrites[t] = memo[t].get(s);
    }
  }
  const toutesNotes = (t) => pas(t).flatMap((p) => p.notes ?? []);
  // Ce que « Transposer aussi mes séquences » ferait : [{t, d, pas: [[i, pas]]}]
  function plan() {
    if (!complet()) return [];
    return SYNTHS.flatMap((t) => {
      const notes = toutesNotes(t);
      const depuis = ecrites[t];
      if (!notes.length || depuis === null) return [];
      const d = ecartAuPlusCourt(depuis, params(t)[ROOT]);
      if (!d) return [];
      return [{ t, d: ecartReplie(notes, d), pas: pas(t).map((p, i) => [i, p]).filter(([, p]) => p.notes?.length) }];
    });
  }

  /* ---- gestes ---- */
  function geste(libelle, faire) {
    if (!lue(ctx)) { ctx.dire('Branche le FM-1.'); return Promise.resolve(); }
    file = file.then(async () => {
      try { await ctx.transaction(libelle, faire); } catch (e) { ctx.dire(e.message, 'erreur'); }
      observer();
      dessiner();
    });
    return file;
  }
  // Le FM-1 met une à quatre secondes à tout réécrire : l'écran montre tout de suite ce qui est demandé, et un second
  // clic (la gamme après la note) part de là, pas de ce que la machine dit encore.
  let demandee = null;
  function changer({ root, scl }) {
    if (!lue(ctx)) return geste('Tonalité', () => {});
    const [r0, s0] = demandee ?? [params(0)[ROOT], params(0)[SCL]];
    const r = root ?? r0;
    const s = scl ?? s0;
    if (demandee ? r === r0 && s === s0 : SYNTHS.every((t) => params(t)[ROOT] === r && params(t)[SCL] === s)) return Promise.resolve();
    observer();
    const celle = [r, s];
    demandee = celle;
    dessiner();
    return geste(`Tonalité : ${nomTonalite(r, s)}`, () => poserTonalite(karma, r, s)).finally(() => {
      if (demandee === celle) { demandee = null; dessiner(); }
    });
  }
  const aligner = (t) => {
    const [r, s] = [params(0)[ROOT], params(0)[SCL]];
    observer();
    return geste(`Aligner la piste ${t + 1}`, () => Promise.all([karma.regler(t, ROOT, r), karma.regler(t, SCL, s)]));
  };
  const jouer = (v) => geste(`Touches du FM-1 : ${TOUCHES[v].nom}`, () => Promise.all(SYNTHS.map((t) => karma.regler(t, QNT, v))));
  function transposerNotes() {
    if (pourquoi) { ctx.dire(pourquoi); return Promise.resolve(); }
    if (!plan().length) return Promise.resolve();
    return geste('Transposer les séquences', async () => {
      const liste = plan();              // relu à son tour : un geste d'avant a pu le changer
      await Promise.all(liste.flatMap(({ t, d, pas: l }) => l.map(([i, p]) => karma.reglerPas(t, i, { notes: p.notes.map((n) => n + d), temps: p.temps, velocite: p.velocite }))));
      await karma.vider();
      for (const { t } of liste) { memo[t].set(signature(t), params(t)[ROOT]); }
    });
  }

  /* ---- affichage ---- */
  function dessiner() {
    const ok = lue(ctx);
    hors_branchement.hidden = ok;
    menu.classList.toggle('debranche', !ok);
    for (const b of menu.querySelectorAll('.tn-touche, .tn-gamme, .tn-jeu-choix')) b.disabled = !ok;
    if (!ok) {
      poserTexte(nomBarre, 'Tonalité');
      poserTexte(aPart, '');
      poserTexte(aPartCourt, '');
      titre.textContent = '';
      phrase.textContent = '';
      selonPiste.textContent = '';
      refaireSiChange(aparts, [], () => []);
      hors.replaceChildren();
      aPartSection.hidden = true;
      bloquer('Branche le FM-1.');
      annonce.textContent = '';
      bouton.setAttribute('aria-label', 'Tonalité du morceau');
      return;
    }
    const [root, scl] = demandee ?? [params(0)[ROOT], params(0)[SCL]];
    const nom = nomTonalite(root, scl);
    const differentes = demandee ? [] : [1, 2].filter((t) => params(t)[ROOT] !== root || params(t)[SCL] !== scl);
    poserTexte(nomBarre, nom);
    poserTexte(aPart, differentes.length ? `+ ${pluriel(differentes.length, 'piste')} à part` : '');
    poserTexte(aPartCourt, differentes.length ? `${differentes.length} à part` : '');
    bouton.classList.toggle('tn-long', nom.length > 14);       // nom long : « 2 à part », pour que tout tienne
    bouton.setAttribute('aria-label', `Tonalité du morceau : ${nom}${differentes.length ? ` + ${pluriel(differentes.length, 'piste')} à part` : ''}`);
    titre.textContent = nom;
    const dedans = notesDeGamme(root, scl);
    for (const [n, b] of touches.entries()) {
      b.setAttribute('aria-pressed', String(n === root));
      b.classList.toggle('dans', dedans.includes(n) && scl !== 0);
    }
    for (const b of menu.querySelectorAll('.tn-gamme')) b.setAttribute('aria-pressed', String(Number(b.dataset.scl) === scl));
    const liste = GAMMES[scl].pas.map((p) => nomNoteFr(root + p, root, scl)).join(', ');
    phrase.textContent = `${scl === 0 ? 'Les douze notes sont permises.' : `Notes : ${liste}.`} Les trois synthés jouent en ${nom}. Les notes déjà écrites dans tes séquences ne bougent pas, sauf les parties en générateur, réécrites dans la nouvelle tonalité.`;

    const ecartees = differentes.map((t) => [t, `Piste ${t + 1} : ${nomTonalite(params(t)[ROOT], params(t)[SCL])}`]);
    aPartSection.hidden = !ecartees.length;
    refaireSiChange(aparts, [nom, ecartees], () => ecartees.map(([t, dit]) => h('div', { class: 'tn-a-part' },
      h('span', {}, dit),
      h('button', { type: 'button', class: 'btn mini tn-aligner', 'data-piste': t, onclick: () => aligner(t) }, `Aligner sur ${nom}`))));

    const lignes = [];
    let horsModes = false;
    if (complet()) {
      for (const t of SYNTHS) {
        const long = params(t)[PAS_LEN] || 64;
        const [r, s] = [params(t)[ROOT], params(t)[SCL]];
        const n = pas(t).slice(0, long).flatMap((p) => p.notes ?? []).filter((x) => !dansGamme(x, r, s)).length;
        if (n) { lignes.push(h('p', {}, `Piste ${t + 1} : ${pluriel(n, 'note')} hors de la gamme`)); horsModes ||= ![0, 1, 2, 3, 4, 8].includes(s); }
      }
    }
    if (horsModes) lignes.push(h('p', { class: 'tn-note' }, 'Le générateur du FM-1 ne connaît que cinq gammes : il s’approche de celle-ci.'));
    hors.replaceChildren(...lignes);

    const aFaire = plan();
    bloquer(aFaire.length ? '' : complet() ? 'Tes notes suivent déjà la note de base.' : 'Je lis encore tes notes sur le FM-1.');
    const ecarts = new Set(aFaire.map((x) => x.d));
    annonce.textContent = !aFaire.length ? 'Rien à transposer.'
      : ecarts.size === 1 ? `${demiTons(aFaire[0].d)}, ${pluriel(aFaire.length, 'piste')} (la batterie ne bouge pas)`
        : aFaire.map((x) => `Piste ${x.t + 1} : ${demiTons(x.d)}`).join(' · ');

    const q = SYNTHS.map((t) => params(t)[QNT]);
    const commun = q.every((v) => v === q[0]) ? q[0] : null;
    for (const b of jeu.children) b.setAttribute('aria-pressed', String(Number(b.dataset.qnt) === commun));
    selonPiste.textContent = commun === null ? SYNTHS.map((t) => `Piste ${t + 1}\u00a0: ${TOUCHES[q[t]].nom.toLowerCase()}`).join(' · ') : '';
  }
  const bientot = planifier(dessiner);

  m.ajouter(karma.sur('change', ({ portee, valeur, id }) => {
    if (portee === 'connexion' && !valeur) { memo.forEach((x) => x.clear()); ecrites = [null, null, null]; bientot(); return; }
    if (portee === 'pas' || portee === 'tout' || portee === 'connexion' || (portee === 'param' && id === ROOT)) observer();
    if (portee !== 'global' || id === G_KEY || id === G_MODE) bientot();
  }));
  m.ajouter(ctx.pont.sur('etat', bientot));
  m.ecouter(choix, 'change', bientot);
  m.ecouter(menu, 'toggle', (e) => { if (e.newState === 'open') { observer(); dessiner(); } });
  observer();
  dessiner();

  return {
    ouvrir() { observer(); dessiner(); menu.showPopover(); },
    detruire() { m.finir(); menu.remove(); bouton.remove(); },
  };
}
