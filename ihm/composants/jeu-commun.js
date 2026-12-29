// SPDX-License-Identifier: GPL-3.0-only
// Ce que partagent les composants de jeu (séquence, batterie, slicer, clavier, machine, sauvegardes, sons) :
// petit DOM, réglages de séquence, pas annulables, notes tenues (une seule vérité pour le clavier et la machine).

import { clesDuPas, noterGeste } from '../histoire.js';
import { image } from '../image.js';
import { creerTableau } from './reglage.js';

export const NOMS = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
export const nomNote = (m) => `${NOMS[m % 12]}${Math.floor(m / 12) - 1}`;
export const borne = (v, a, b) => Math.max(a, Math.min(b, v));
export const egal = (a, b) => JSON.stringify(a) === JSON.stringify(b);
export const COULEURS = ['var(--t1)', 'var(--t2)', 'var(--t3)', 'var(--t4)'];
export const NOMS_SOURCES = { fm1: 'Touches du FM-1', clavier: 'Clavier MIDI', ecran: 'Écran', sequence: 'Séquence' };

export function feuille(url) {
  const href = new URL(url).href;
  if ([...document.styleSheets].some((s) => s.href === href)) return;
  if ([...document.querySelectorAll('link[rel="stylesheet"]')].some((l) => l.href === href)) return;
  const l = document.createElement('link');
  l.rel = 'stylesheet';
  l.href = href;
  document.head.append(l);
}

// h('button', {class: 'x', 'aria-label': '…', onclick: f}, 'texte', autreNoeud) : textes par textContent seulement.
export function h(balise, attrs = {}, ...enfants) {
  const e = document.createElement(balise);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === null || v === undefined || v === false) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'class') e.className = v;
    else e.setAttribute(k, v === true ? '' : v);
  }
  e.append(...enfants.filter((x) => x !== null && x !== undefined && x !== false));
  return e;
}

// Grisé, mais pas muet : le bouton reste atteignable et survolable, sa bulle dit `pourquoi` (vide : actif). Un bouton
// `disabled` ne reçoit plus la souris dans WebKit. L'action vérifie de son côté.
export function griser(b, pourquoi) {
  if (pourquoi) b.setAttribute('aria-disabled', 'true'); else b.removeAttribute('aria-disabled');
}

// Un popover (ouvert ou fermé selon `visible`) posé au-dessus de `grille`, centré sur `ancre` : il ne mange jamais la grille.
export function popoverAncre(bulle, visible, ancre, grille) {
  if (!visible || !ancre || !bulle.isConnected) { if (bulle.matches(':popover-open')) bulle.hidePopover(); return; }
  if (!bulle.matches(':popover-open')) bulle.showPopover();
  const a = ancre.getBoundingClientRect();
  const g = grille.getBoundingClientRect();
  const l = bulle.offsetWidth;
  bulle.style.insetInlineStart = `${Math.max(8, Math.min(a.x + a.width / 2 - l / 2, innerWidth - l - 8))}px`;
  // Au-dessus de la grille ; faute de place, dessous : le pas et sa ligne restent toujours visibles.
  const dessus = g.y - bulle.offsetHeight - 6;
  bulle.style.insetBlockStart = `${dessus >= 8 ? dessus : g.bottom + 6}px`;
}

export function menage() {
  const fins = [];
  return {
    ajouter: (f) => { if (f) fins.push(f); },
    ecouter(cible, type, f, options) {
      cible.addEventListener(type, f, options);
      fins.push(() => cible.removeEventListener(type, f, options));
    },
    finir: () => fins.splice(0).forEach((f) => f()),
  };
}

// Au plus un rendu par image.
export function planifier(f) {
  let prevu = false;
  return () => {
    if (prevu) return;
    prevu = true;
    image(() => { prevu = false; f(); });
  };
}

export const dire = (ctx) => (erreur) => { if (erreur?.message !== 'déconnecté') ctx.dire(erreur?.message ?? String(erreur), 'erreur'); };

export const surMachine = (entree) => (entree ? `Sur la machine : ${entree.page} (${entree.etiquette})` : '');

// Le jumeau peut naître après le composant : on s'y abonne dès qu'il est là.
export function suivreJumeau(ctx, type, f, m) {
  let fin = null;
  let minuterie;
  const essayer = () => {
    if (ctx.jumeau) fin = ctx.jumeau.sur(type, f);
    else minuterie = setTimeout(essayer, 300);
  };
  essayer();
  m.ajouter(() => { clearTimeout(minuterie); fin?.(); });
}

export const pret = (ctx) => ctx.karma.etat.connecte && ctx.karma.etat.pistes.length === 4;

// Canal MIDI (0..15) d'une piste, ou null si coupé.
export function canalPiste(ctx, piste) {
  const v = ctx.karma.etat.globaux[piste === 3 ? 24 : 33 + piste];
  if (v === undefined) return piste === 3 ? 9 : piste;
  return v > 0 ? v - 1 : null;
}

/* ---------------------------------------------------------------- notes tenues */

const partages = new WeakMap();

export function notesDe(ctx) {
  let n = partages.get(ctx);
  if (n) return n;
  const tenues = new Map();         // 'source:canal:note' -> {source, note, vel, canal}
  const miennes = new Map();        // 'canal:note' -> {canal, note, piste} envoyées d'ici (à relâcher coûte que coûte)
  const abonnes = new Set();
  const emettre = (ev) => abonnes.forEach((f) => { try { f(ev); } catch (e) { console.error(e); } });
  const poser = (source, note, vel, canal) => {
    const cle = `${source}:${canal}:${note}`;
    if (vel > 0) {
      if (tenues.has(cle)) return;
      tenues.set(cle, { source, note, vel, canal });
      emettre({ type: 'on', source, note, vel, canal });
    } else if (tenues.delete(cle)) emettre({ type: 'off', source, note, canal });
  };
  const envoyer = (canal, note, velocite) => ctx.pont.appeler('note', { canal, note, velocite }).catch(dire(ctx));
  const rendre = (cle) => {
    const { canal, note } = miennes.get(cle);
    miennes.delete(cle);
    envoyer(canal, note, 0);
    poser('ecran', note, 0, canal);
  };
  n = {
    tenues,
    sur(f) { abonnes.add(f); return () => abonnes.delete(f); },
    jouer(note, velocite, piste = ctx.choix.piste) {
      if (note < 0 || note > 127 || !ctx.karma.etat.connecte) return;
      const canal = canalPiste(ctx, piste);
      if (canal === null) { ctx.dire(`Le canal MIDI de la piste ${piste + 1} est coupé : impossible de la jouer d’ici.`, 'erreur'); return; }
      const cle = `${canal}:${note}`;
      if (miennes.has(cle)) return;
      miennes.set(cle, { canal, note, piste });
      poser('ecran', note, velocite, canal);
      envoyer(canal, note, velocite);
    },
    // `piste` : celle de l'appui. Le canal est celui noté à l'appui, même s'il a changé depuis.
    lacher(note, piste = ctx.choix.piste) {
      for (const [cle, x] of miennes) if (x.note === note && x.piste === piste) rendre(cle);
    },
    lacherMiennes() { [...miennes.keys()].forEach(rendre); },
    oublier() {
      miennes.clear();
      for (const t of [...tenues.values()]) poser(t.source, t.note, 0, t.canal);
    },
  };
  ctx.pont.sur('midi', ({ source, octets: [statut, d1, d2] }) => {
    const type = statut & 0xF0;
    const canal = statut & 0x0F;
    if (type === 0x90) poser(source, d1, d2, canal);
    else if (type === 0x80) poser(source, d1, 0, canal);
    else if (type === 0xB0 && (d1 === 120 || d1 === 123)) {
      for (const t of [...tenues.values()]) if (t.source === source) poser(source, t.note, 0, t.canal);
    }
  });
  ctx.pont.sur('etat', (e) => { if (!e.connecte) n.oublier(); });
  addEventListener('blur', () => n.lacherMiennes());
  addEventListener('pagehide', () => n.lacherMiennes());
  document.addEventListener('visibilitychange', () => { if (document.hidden) n.lacherMiennes(); });
  partages.set(ctx, n);
  return n;
}

/* ---------------------------------------------------------------- pas annulables */

export const ANNULE = { origine: 'histoire' };          // une annulation écrit, ce n'est pas un geste
export const copiePas = (ctx, piste, i) => structuredClone(ctx.karma.etat.pistes[piste].pas[i]);

export function appliquerPas(ctx, piste, i, cible) {
  const { karma } = ctx;
  const la = karma.etat.pistes[piste]?.pas[i];
  if (!la || !cible) return [];
  const { decalage, condition, verrous, voies, ...corps } = cible;
  const { decalage: d0, condition: c0, verrous: v0, voies: voies0, ...corps0 } = la;
  const travaux = [];
  const changements = !voies && !egal(corps, corps0) ? { ...corps } : {};
  if (decalage !== d0) changements.decalage = decalage;
  if (condition !== c0) changements.condition = condition;
  const diff = {};
  for (const id of new Set([...Object.keys(verrous ?? {}), ...Object.keys(v0 ?? {})])) {
    if (verrous?.[id] !== v0?.[id]) diff[id] = verrous?.[id] ?? null;
  }
  if (Object.keys(diff).length) changements.verrous = diff;
  if (Object.keys(changements).length) travaux.push(karma.reglerPas(piste, i, changements, ANNULE));
  if (voies) {
    voies.forEach((v, k) => { if (!egal(v, voies0[k])) travaux.push(karma.reglerPasBatterie(i, k, v, ANNULE)); });
  }
  return travaux;
}

// const t = transaction(ctx, 'Poser le pas 3', 0, [2]); …écrire… ; t.finir();
export function transaction(ctx, libelle, piste, indices) {
  const { karma } = ctx;
  const avant = new Map(indices.map((i) => [i, copiePas(ctx, piste, i)]));
  const touches = new Map();        // pas -> les sons écrits par le geste ; '*' : le corps du pas
  const suivi = karma.sur('change', ({ portee, piste: t, id: i, voie = '*', origine }) => {
    if (portee !== 'pas' || t !== piste || !avant.get(i)) return;
    const [a, la] = [avant.get(i), karma.etat.pistes[piste].pas[i]];
    if (origine === 'ecran') {
      if (!touches.has(i)) touches.set(i, new Set());
      if (touches.get(i).has(voie)) return;
      touches.get(i).add(voie);
      const maintenant = new Map(clesDuPas(piste, i, la));
      for (const [cle, valeur] of clesDuPas(piste, i, a)) if (!egal(valeur, maintenant.get(cle))) noterGeste(karma, cle, { valeur });
      return;
    }
    // la machine a réécrit ce pas (générateur) pendant le geste : ce qu'il n'a pas touché n'est pas à lui
    const siens = touches.get(i) ?? new Set();
    avant.set(i, { ...structuredClone(siens.has('*') ? a : la), ...(la.voies && { voies: la.voies.map((v, k) => ({ ...(siens.has(k) ? a.voies[k] : v) })) }) });
  });
  return {
    avant,
    // attente : la promesse des écritures, quand l'état ne change qu'à la réponse (les verrous).
    finir(attente) {
      if (attente) { attente.then(() => this.finir(), () => this.finir()); return; }
      suivi();
      const changes = indices.filter((i) => !egal(avant.get(i), ctx.karma.etat.pistes[piste]?.pas[i]));
      if (!changes.length) return;
      const apres = new Map(changes.map((i) => [i, copiePas(ctx, piste, i)]));
      // batterie : seuls les sons changés par ce geste ; une frappe enregistrée depuis sur le même pas reste
      const voulu = (photo, i) => {
        const [a, b, la, p] = [avant.get(i), apres.get(i), ctx.karma.etat.pistes[piste]?.pas[i], photo.get(i)];
        return p?.voies && la?.voies ? { ...p, voies: p.voies.map((v, k) => (egal(a.voies[k], b.voies[k]) ? la.voies[k] : v)) } : p;
      };
      // Une piste a 24 verrous : les neufs partent après tous les retraits, sinon la machine les refuse.
      const remettre = (photo) => {
        const neufs = [];
        const travaux = changes.flatMap((i) => {
          const cible = voulu(photo, i);
          const la = ctx.karma.etat.pistes[piste]?.pas[i]?.verrous ?? {};
          const tous = Object.entries(cible?.verrous ?? {});
          const ajouts = tous.filter(([id]) => !(id in la));
          if (ajouts.length) neufs.push([i, Object.fromEntries(ajouts)]);
          return appliquerPas(ctx, piste, i, cible && { ...cible, verrous: Object.fromEntries(tous.filter(([id]) => id in la)) });
        });
        return Promise.all([...travaux, ...neufs.map(([i, verrous]) => ctx.karma.reglerPas(piste, i, { verrous }, ANNULE))]);
      };
      ctx.histoire.ajouter({ libelle, annuler: () => remettre(avant), refaire: () => remettre(apres) });
    },
  };
}

/* ---------------------------------------------------------------- réglages (composant partagé) */

// Les réglages de séquence et de lecture, avec le composant `reglage` de l'écran. Ils se cachent quand un autre
// endroit de la page les montre déjà : jamais deux fois le même réglage.
export function reglagesSequence(ctx, piste, liste, hote) {
  const tableau = ctx.tableau ?? (ctx.tableau = creerTableau(ctx));
  const zone = h('div', { class: 'sq-reglages' }, ...liste.map(([portee, id]) => tableau.reglage({ portee, piste, id })));
  const ajuster = planifier(() => {
    zone.hidden = [...document.querySelectorAll('[data-cle="piste.PATTERN.LEN"]')].some((x) => !hote.contains(x));
  });
  return { zone, ajuster };
}
