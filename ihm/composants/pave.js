// SPDX-License-Identifier: GPL-3.0-only
// La carte de grooves du générateur batterie : 25 rythmes posés en damier, avec un fondu entre voisins (gen_seq.c,
// dg_level). Un point à tirer, ou les flèches. Les deux axes n'ont pas de sens musical : l'écran ne les nomme pas.
// Un geste = une entrée d'annulation ; estompée quand le mode est coupé (les valeurs se règlent quand même).
// Ici aussi, ce que l'écran dit du générateur ailleurs : les lignes qu'il écrit, « Garder ce rythme », et la main qui passe avant lui.
import { image } from '../image.js';
import { elt } from './reglage.js';

const [MODE, X, Y] = [91, 92, 93];
const [COUPE, , EUCLIDIEN] = [0, 1, 2];
const SX = { portee: 'global', id: X };
const SY = { portee: 'global', id: Y };
const COTE = 5;                                     // cinq rythmes par côté, tous les 32
const ECART = 32;
const PRES = 0.1;                                   // plus près que ça d'un rythme, c'est lui qu'on entend
const PHRASES = [
  'Mets Mode sur Carte de grooves pour t’en servir.',
  'Chaque point est un rythme\u00a0: glisse de l’un à l’autre.',
  'La carte ne sert pas en mode Euclidien\u00a0: règle les densités et Rotation.',
];
let deja = false;                                   // le premier geste a été fait : la phrase ne revient pas

/* ---- le générateur, vu des grilles ---- */

export const LIGNES = Object.freeze([0, 2, 4]);     // Kick, Snare, Hi-hat fermé (gen_seq.c, DG_LANE)
export const enMarche = (ctx) => ctx.tableau.valeurDe({ portee: 'global', id: MODE }) > COUPE;

// Le générateur s'arrête, ce qu'il a écrit reste. Une entrée d'annulation à part, même juste après la carte.
export function garder(ctx) {
  if (!ctx.karma.etat.connecte || !enMarche(ctx)) return;
  const t = ctx.tableau.transaction('Garder ce rythme', { seule: true });
  t.poser({ portee: 'global', id: MODE }, COUPE);
  t.fin();
  ctx.dire('Rythme gardé, générateur coupé. Tu peux le corriger à la main.', 'ok');
}

// Un pas posé ou retiré à la main là où un générateur écrit serait perdu à la lecture : il est coupé avant que le pas
// parte (karma.js retient le pas jusque-là), et un message le dit. Son entrée d'annulation est à part : ⌘Z retire
// d'abord le pas. Le générateur d'une piste de synthé ne se lit que la piste choisie (global GEN) ; sa Dérive, commune
// aux trois, à zéro : il ne réécrit rien.
const [BATTERIE, GEN_SYNTHE, DERIVE] = [3, 83, 84];
const texteCoupe = (qui) => `Générateur de la ${qui} coupé\u00a0: il aurait effacé ton pas à la lecture.`;
export function reprendre(ctx, piste, voie) {
  const { karma, tableau } = ctx;
  if (!karma.etat.connecte) return;
  const batterie = piste === BATTERIE;
  if (batterie && !LIGNES.includes(voie)) return;
  const lire = (id) => tableau?.valeurDe({ portee: 'global', id }) ?? COUPE;
  if (!batterie && !(lire(DERIVE) > 0)) return;
  if (!batterie && karma.etat.globauxDe !== piste) { reprendreAilleurs(ctx, piste); return; }
  const cible = { portee: 'global', id: batterie ? MODE : GEN_SYNTHE };
  const mode = lire(cible.id);
  if (!(mode > COUPE)) return;
  const poser = (valeur, libelle) => {
    const t = tableau.transaction(libelle, { seule: true });
    t.poser(cible, valeur);
    t.fin();
  };
  poser(COUPE, 'Couper le générateur');
  const texte = texteCoupe(batterie ? 'batterie' : `piste ${piste + 1}`);
  if (batterie) ctx.dire(texte, 'info', { libelle: 'Rallumer et réécrire ses lignes', faire: () => poser(mode, 'Rallumer le générateur') });
  else ctx.dire(texte);
}

// Une piste que la machine ne montre pas (les bandes du séquenceur), ou choisie à l'instant : on va lire et couper son
// générateur, une seule fois s'il est éteint ; la piste choisie ne change pas. ⌘Z retire le pas ; le générateur, lui,
// reste coupé (le rallumer écrirait une autre boucle).
const attendues = new Set();
async function reprendreAilleurs(ctx, piste) {
  const { karma } = ctx;
  const connu = karma.etat.generateurs[piste];
  if (attendues.has(piste) || connu === 0) return;
  if (ctx.enregistrement && piste !== karma.etat.selection) {        // montrer une autre piste perdrait les notes qu'il enregistre
    if (connu) ctx.dire(`Le générateur de la piste ${piste + 1} est allumé\u00a0: il peut réécrire ton pas.`);
    return;
  }
  attendues.add(piste);
  try {
    if (await karma.couperGenerateur(piste)) ctx.dire(texteCoupe(`piste ${piste + 1}`));
  } catch (e) {
    if (e.message !== 'déconnecté') ctx.dire(e.message, 'erreur');
  } finally { attendues.delete(piste); }
}

/* ---- la carte ---- */

// Le poids de chaque rythme le long d'un axe : 1 sur lui, 0 au suivant.
const poids = (v, k) => Math.max(0, 1 - Math.abs(v / ECART - k));
// Numérotés comme on lit : de gauche à droite, de haut en bas.
const numero = (i, j) => (COTE - 1 - j) * COTE + i + 1;

export function ouEstOn(x, y) {
  const pres = (v) => Array.from({ length: COTE }, (_, k) => k).filter((k) => poids(v, k) > PRES);
  const n = pres(y).flatMap((j) => pres(x).map((i) => numero(i, j))).toSorted((a, b) => a - b);
  if (n.length === 1) return `rythme ${n[0]}`;
  if (n.length === 2) return `entre le rythme ${n[0]} et le rythme ${n[1]}`;
  return `entre les rythmes ${n.slice(0, -1).join(', ')} et ${n.at(-1)}`;
}

export function monter(racine, ctx) {
  const { karma, tableau } = ctx;
  const pave = elt('div', 'pave');
  pave.setAttribute('role', 'slider');
  pave.setAttribute('aria-label', 'Carte de grooves');
  pave.setAttribute('aria-valuemin', 1);
  pave.setAttribute('aria-valuemax', COTE * COTE);
  const carte = elt('div', 'pave-carte');           // en retrait du bord : les rythmes des bords restent entiers
  const rythmes = [];
  for (let j = 0; j < COTE; j++) {
    for (let i = 0; i < COTE; i++) {
      const e = elt('i', 'pave-rythme');
      e.style.setProperty('--x', Math.min(1, (i * ECART) / 127));
      e.style.setProperty('--y', Math.min(1, (j * ECART) / 127));
      rythmes.push({ e, i, j });
    }
  }
  const point = elt('i', 'pave-point');
  carte.append(...rythmes.map((r) => r.e), point);
  const phrase = elt('p', 'pave-phrase');
  for (const e of [carte, phrase]) e.setAttribute('aria-hidden', 'true');
  pave.append(carte, phrase);
  racine.append(pave);

  const bornes = (s) => tableau.bornes(s, tableau.entreeDe(s));
  const valeur = (s) => tableau.valeurDe(s);
  const part = (s) => {
    const { min, max } = bornes(s);
    return max === min ? 0 : ((valeur(s) ?? min) - min) / (max - min);
  };
  const borne = (s, v) => { const { min, max } = bornes(s); return Math.max(min, Math.min(max, Math.round(v))); };
  const mode = () => tableau.valeurDe({ portee: 'global', id: MODE }) ?? COUPE;
  const utile = () => mode() !== EUCLIDIEN;

  function dessiner() {
    const [m, x, y] = [mode(), valeur(SX) ?? 0, valeur(SY) ?? 0];
    pave.style.setProperty('--x', part(SX).toFixed(4));
    pave.style.setProperty('--y', part(SY).toFixed(4));
    for (const r of rythmes) r.e.style.setProperty('--pres', (poids(x, r.i) * poids(y, r.j)).toFixed(3));
    pave.classList.toggle('coupe', m === COUPE);
    pave.classList.toggle('sans-objet', !utile());
    phrase.textContent = PHRASES[m] ?? PHRASES[1];
    phrase.classList.toggle('efface', m === 1 && deja);
    const proche = (v) => Math.min(COTE - 1, Math.round(v / ECART));
    pave.setAttribute('aria-valuenow', numero(proche(x), proche(y)));
    pave.setAttribute('aria-valuetext', utile() ? ouEstOn(x, y) : PHRASES[EUCLIDIEN]);
    pave.setAttribute('aria-description', m === COUPE ? PHRASES[COUPE] : utile() ? 'Les flèches passent d’un rythme à l’autre, plus vite avec Maj.' : '');
    pave.setAttribute('aria-disabled', String(!karma.etat.connecte || !utile()));
    pave.tabIndex = utile() ? 0 : -1;
  }

  const poser = (t, vx, vy) => {
    for (const [s, v] of [[SX, vx], [SY, vy]]) if (v !== valeur(s)) t.poser(s, v);
    if (mode() !== COUPE) deja = true;
    dessiner();
  };

  pave.addEventListener('pointerdown', async (e) => {
    if (e.button || !utile()) return;
    e.preventDefault();
    pave.focus({ preventScroll: true });
    finir();
    let lache = false;
    const noter = () => { lache = true; };
    addEventListener('pointerup', noter, { once: true, capture: true });
    const accord = await tableau.permis(SX);
    removeEventListener('pointerup', noter, { capture: true });
    // une question posée en route : le bouton est relâché, le geste est à refaire
    if (!accord || lache) return;
    pave.setPointerCapture(e.pointerId);
    const t = tableau.transaction('Carte de grooves');
    const aller = (m) => {
      const r = carte.getBoundingClientRect();
      const de = (s, p) => { const { min, max } = bornes(s); return borne(s, min + p * (max - min)); };
      poser(t, de(SX, (m.clientX - r.left) / r.width), de(SY, (r.bottom - m.clientY) / r.height));
    };
    const fin = () => {
      pave.removeEventListener('pointermove', aller);
      pave.removeEventListener('pointerup', fin);
      pave.removeEventListener('pointercancel', fin);
      t.fin();
    };
    pave.addEventListener('pointermove', aller);
    pave.addEventListener('pointerup', fin);
    pave.addEventListener('pointercancel', fin);
    aller(e);
  });

  // les flèches d'une même rafale font une seule entrée d'annulation
  let geste = null;
  let minuterie;
  function finir() { clearTimeout(minuterie); geste?.fin(); geste = null; }
  pave.addEventListener('keydown', async (k) => {
    if (k.metaKey || k.ctrlKey || !utile()) return;
    const pas = k.shiftKey ? 10 : 1;
    const d = { ArrowLeft: [-pas, 0], ArrowRight: [pas, 0], ArrowDown: [0, -pas], ArrowUp: [0, pas], PageDown: [0, -10], PageUp: [0, 10], Home: [-999, 0], End: [999, 0] }[k.key];
    if (!d) return;
    k.preventDefault();
    if (!await tableau.permis(SX)) return;
    geste ??= tableau.transaction('Carte de grooves');
    poser(geste, borne(SX, valeur(SX) + d[0]), borne(SY, valeur(SY) + d[1]));
    clearTimeout(minuterie);
    minuterie = setTimeout(finir, 600);
  });
  pave.addEventListener('blur', finir);

  let prevu = false;
  const prevoir = () => { if (!prevu) { prevu = true; image(() => { prevu = false; dessiner(); }); } };
  const fin = karma.sur('change', ({ portee }) => { if (portee !== 'pas' && portee !== 'param') prevoir(); });
  dessiner();
  return { detruire() { finir(); fin(); pave.remove(); } };
}
