// SPDX-License-Identifier: GPL-3.0-only
// Le motif du Slicer de la piste choisie : la bande de 16 cases, les 16 motifs à portée de clic, la tête de lecture.
// Il se loge dans le groupe « Slicer » du panneau (mode, vitesse et Depth y sont déjà, en réglages).
import { MOTIFS_SLICER } from '../catalogue.js';
import { noterGeste } from '../histoire.js';
import { COULEURS, dire, feuille, h, menage, planifier, pret, suivreJumeau, surMachine } from './jeu-commun.js';
import { commande } from './bulle.js';

const [SLCR, PAT, RATE, DIV, LEN] = [45, 46, 47, 30, 29];
const NOIRES_DIV = [1, 0.5, 0.25, 0.125, 1 / 3, 1 / 6, 2, 4, 8];
const NOIRES_RATE = [0.5, 0.25, 0.125, 1 / 3, 1 / 6, 1 / 12];
const lire = (motif) => [...motif].map((c) => (c === 'x' ? 'son' : 'trou')).join(', ');

export function monter(racine, ctx) {
  feuille(new URL('./slicer.css', import.meta.url));
  const { karma, choix } = ctx;
  const m = menage();
  let piste = choix.piste;
  let apercu = null;                       // motif survolé

  // Choisir un motif quand le Slicer est coupé le met sur Gate : un seul geste, une seule annulation.
  const regler = (v) => {
    if (!pret(ctx)) return;
    const t = piste;
    const [motif, mode] = [karma.etat.pistes[t].params[PAT], karma.etat.pistes[t].params[SLCR]];
    const voulu = mode || 1;
    if (motif === v && mode === voulu) return;
    const poser = (x, y) => Promise.all([karma.regler(t, PAT, x), karma.regler(t, SLCR, y)]);
    for (const id of [PAT, SLCR]) noterGeste(karma, `p:${t}:${id}`);
    poser(v, voulu).catch(dire(ctx));
    ctx.histoire.ajouter({ libelle: 'Motif du Slicer', annuler: () => poser(motif, mode), refaire: () => poser(v, voulu) });
  };
  const courant = () => karma.etat.pistes[piste]?.params[PAT] ?? 1;

  const bande = h('button', { type: 'button', class: 'sl-bande', onclick: () => regler((courant() % 16) + 1) },
    ...Array.from({ length: 16 }, () => h('i', { 'aria-hidden': 'true' })));
  const motifs = h('div', { class: 'sl-motifs', role: 'radiogroup', 'aria-label': 'Motif du Slicer' },
    ...MOTIFS_SLICER.map((motif, k) => h('button', {
      type: 'button', role: 'radio', class: 'sl-motif', 'data-motif': k + 1, 'aria-label': `Motif ${k + 1} : ${lire(motif)}`, tabindex: k ? -1 : 0,
      onclick: () => regler(k + 1),
      onpointerenter: () => { apercu = k + 1; rendre(); },
      onpointerleave: () => { apercu = null; rendre(); },
    }, String(k + 1))));
  const coupe = h('span', { class: 'sl-coupe', 'aria-hidden': 'true' }, 'Coupé · un motif l’allume');
  const el = h('div', { class: 'sl' }, h('div', { class: 'sl-cadre' }, bande, coupe), motifs);
  racine.append(el);
  for (const zone of [bande, motifs]) {
    commande(zone, () => {
      const e = ctx.cat.param('piste', PAT, undefined, piste);
      return { nom: e?.nomLong ?? 'Motif du Slicer', texte: `${e?.aide ?? ''} Survoler un numéro pour voir son motif, cliquer pour le choisir.`, machine: surMachine(e) };
    });
  }
  m.ecouter(motifs, 'keydown', (e) => {
    const d = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -8, ArrowDown: 8 }[e.key];
    const b = e.target.closest('.sl-motif');
    if (!d || !b) return;
    e.preventDefault();
    const k = (Number(b.dataset.motif) - 1 + d + 16) % 16;
    motifs.children[k].focus();
    regler(k + 1);
  });

  let tete = -1;
  const poserTete = (k) => {
    if (k === tete) return;
    bande.children[tete]?.classList.remove('tete');
    tete = k;
    bande.children[tete]?.classList.add('tete');
  };

  function rendre() {
    el.style.setProperty('--trk', COULEURS[piste]);
    if (!pret(ctx)) return;
    const p = karma.etat.pistes[piste].params;
    const vu = apercu ?? p[PAT];
    const motif = MOTIFS_SLICER[vu - 1] ?? MOTIFS_SLICER[0];
    [...motif].forEach((c, k) => bande.children[k].classList.toggle('on', c === 'x'));
    bande.setAttribute('aria-label', `${p[SLCR] ? '' : 'Slicer coupé. '}Motif ${vu} : ${lire(motif)}. Cliquer pour passer au suivant.`);
    [...motifs.children].forEach((b) => {
      const choisi = Number(b.dataset.motif) === p[PAT];
      b.setAttribute('aria-checked', choisi);
      b.tabIndex = choisi ? 0 : -1;
    });
    el.classList.toggle('coupe', !p[SLCR]);
    coupe.hidden = Boolean(p[SLCR]);
  }
  const bientot = planifier(rendre);

  /* La machine ne dit pas où en est le Slicer : la position est déduite du pas de la séquence (approximative). */
  let repere = null;
  let dernier = null;
  let tours = 0;
  let anim = 0;
  const calme = matchMedia('(prefers-reduced-motion: reduce)');
  const avancer = () => {
    anim = 0;
    const p = karma.etat.pistes[piste]?.params;
    if (!repere || !pret(ctx) || !p?.[SLCR]) { poserTete(-1); return; }
    const pasNoires = NOIRES_DIV[p[DIV]] ?? 0.25;
    const ecoule = calme.matches ? 0 : Math.min(pasNoires * 0.99, ((performance.now() - repere.quand) / 60000) * (karma.etat.transport.bpm || 120));
    poserTete(Math.floor(((tours + repere.pas) * pasNoires + ecoule) / (NOIRES_RATE[p[RATE]] ?? 0.25) + 1e-6) % 16);
    if (!calme.matches) anim = requestAnimationFrame(avancer);
  };
  suivreJumeau(ctx, 'etat', (e) => {
    if (!e.joue) { repere = null; dernier = null; tours = 0; } else if (e.pas[piste] !== dernier) {
      if (dernier !== null && e.pas[piste] < dernier) tours += karma.etat.pistes[piste]?.params[LEN] ?? 16;
      dernier = e.pas[piste];
      repere = { pas: dernier, quand: performance.now() };
    }
    if (!anim) avancer();
  }, m);
  m.ajouter(() => cancelAnimationFrame(anim));

  m.ajouter(karma.sur('change', (c) => { if (c.portee !== 'pas') bientot(); }));
  m.ecouter(choix, 'change', (e) => {
    if (e.detail?.quoi === 'piste') { piste = choix.piste; dernier = null; tours = 0; repere = null; }
    bientot();
  });
  rendre();
  return { detruire() { m.finir(); el.remove(); } };
}
