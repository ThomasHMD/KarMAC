// SPDX-License-Identifier: GPL-3.0-only
// L'enveloppe dessinée : trois points à tirer (Attack ; Decay et Sustain ; Release). Un tiré = une entrée d'annulation.
import { image } from '../image.js';
import { elt, svg } from './reglage.js';
import { court } from './bulle.js';

const L = 160;
const H = 60;
const SEG = 40;                                  // largeur maximale d'un segment

export function monter(racine, ctx) {
  const { karma, choix, tableau } = ctx;
  const fig = svg('svg', { viewBox: `0 0 ${L} ${H}`, preserveAspectRatio: 'none', class: 'courbe', role: 'group', 'aria-label': 'Forme de l’enveloppe : tire les points (les réglages ci-dessous font la même chose au clavier)' });
  const sol = svg('path', { d: `M0 ${H - 4}H${L}`, class: 'r' });
  const aplat = svg('path', { class: 's' });
  const trait = svg('path', { class: 'f' });
  fig.append(sol, aplat, trait);
  const boite = elt('div', 'graphe env');
  boite.append(fig);
  const points = [1, 2, 4].map((id, k) => {
    const p = elt('button', 'point');
    p.type = 'button';
    p.tabIndex = -1;
    court(p, ['Attack : tirer à droite ou à gauche', 'Decay (horizontal) et Sustain (vertical)', 'Release : tirer à droite ou à gauche'][k]);
    p.setAttribute('aria-hidden', 'true');
    boite.append(p);
    return p;
  });
  racine.append(boite);

  const v = (id) => karma.etat.pistes[choix.piste]?.params[id] ?? [0, 10, 70, 90, 60][id] ?? 64;
  let geo = {};

  function dessiner() {
    const [a, d, s, r] = [v(1), v(2), v(3), v(4)].map((x) => x / 127);
    const haut = 4;
    const bas = H - 4;
    const xa = 4 + a * SEG;
    const xd = xa + d * SEG;
    const xs = Math.max(xd + 12, L - 8 - SEG);
    const xr = xs + r * SEG;
    const ys = bas - s * (bas - haut);
    const chemin = `M4 ${bas} L${xa} ${haut} Q${xa + (xd - xa) * 0.25} ${ys} ${xd} ${ys} L${xs} ${ys} Q${xs + (xr - xs) * 0.25} ${bas} ${xr} ${bas}`;
    trait.setAttribute('d', chemin);
    aplat.setAttribute('d', `${chemin} L4 ${bas} Z`);
    geo = { xa, xd, xs, xr, ys, haut, bas };
    [[xa, haut], [xd, ys], [xr, bas]].forEach(([x, y], k) => {
      points[k].style.left = `${(x / L) * 100}%`;
      points[k].style.top = `clamp(0.4375rem, ${(y / H) * 100}%, 100% - 0.4375rem)`;   // la poignée reste entière dans le cadre
    });
  }

  points.forEach((point, k) => point.addEventListener('pointerdown', async (e) => {
    e.preventDefault();
    const specs = [[1], [2, 3], [4]][k].map((id) => ({ portee: 'piste', piste: choix.piste, id }));
    if (!await tableau.permis(specs[0])) return;
    point.setPointerCapture(e.pointerId);
    const depart = { x: e.clientX, y: e.clientY, vals: specs.map((s) => tableau.valeurDe(s)), l: fig.clientWidth, h: fig.clientHeight };
    const t = tableau.transaction('Enveloppe');
    const bouge = (m) => {
      const fin = m.shiftKey ? 0.2 : 1;
      const dx = ((m.clientX - depart.x) / depart.l) * L / SEG * 127 * fin;
      const dy = ((depart.y - m.clientY) / depart.h) * H / (H - 8) * 127 * fin;
      const borne = (x) => Math.max(0, Math.min(127, Math.round(x)));
      const nouv = [borne(depart.vals[0] + dx)];
      if (specs[1]) nouv.push(borne(depart.vals[1] + dy));
      specs.forEach((s, j) => { if (nouv[j] !== tableau.valeurDe(s)) t.poser(s, nouv[j]); });
      dessiner();
    };
    const lacher = () => {
      point.removeEventListener('pointermove', bouge);
      point.removeEventListener('pointerup', lacher);
      point.removeEventListener('pointercancel', lacher);
      t.fin();
    };
    point.addEventListener('pointermove', bouge);
    point.addEventListener('pointerup', lacher);
    point.addEventListener('pointercancel', lacher);
  }));

  let prevu = false;
  const prevoir = () => { if (!prevu) { prevu = true; image(() => { prevu = false; dessiner(); }); } };
  const fin = karma.sur('change', ({ portee, piste }) => { if (portee !== 'pas' && portee !== 'global' && (portee !== 'param' || piste === choix.piste)) prevoir(); });
  choix.addEventListener('change', prevoir);
  dessiner();
  return { detruire() { fin(); choix.removeEventListener('change', prevoir); boite.remove(); } };
}
