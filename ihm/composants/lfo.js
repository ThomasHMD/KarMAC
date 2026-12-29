// SPDX-License-Identifier: GPL-3.0-only
// Le LFO dessiné : la forme choisie, sa vitesse (ou sa synchro), sa phase et son entrée progressive.
// Tirer : horizontal = Rate, vertical = phase.
import { image } from '../image.js';
import { elt, svg } from './reglage.js';

const L = 160;
const H = 60;

export function monter(racine, ctx) {
  const { karma, choix, tableau, cat } = ctx;
  const boite = elt('div', 'graphe lfo');
  const fig = svg('svg', { viewBox: `0 0 ${L} ${H}`, preserveAspectRatio: 'none', class: 'courbe', role: 'img', 'aria-label': 'Forme du LFO : tirer pour le Rate (horizontal) et la phase (vertical)' });
  const trait = svg('path', { class: 'f' });
  fig.append(svg('path', { d: `M0 ${H / 2}H${L}`, class: 'r' }), trait);
  const texte = elt('span', 'legende-courbe');
  boite.append(fig, texte);
  racine.append(boite);
  const v = (id, defaut) => karma.etat.pistes[choix.piste]?.params[id] ?? defaut;

  function dessiner() {
    const onde = v(10, 0);
    const synchro = v(60, 0);
    const phase = v(11, 0) / 128;
    const fondu = v(12, 0) / 127;
    const bipolaire = v(62, 0) === 0;
    const cycles = synchro ? Math.min(8, 1 + synchro / 1.5) : 1 + (v(9, 60) / 127) * 6;
    const n = 320;
    let d = '';
    let hasard = 0.3;
    let dernier = -1;
    for (let k = 0; k <= n; k++) {
      const t = k / n;
      const p = t * cycles + phase;
      const f = p % 1;
      let y;
      if (onde === 1) y = 1 - 4 * Math.abs(f - 0.5);
      else if (onde === 2) y = 1 - 2 * f;
      else if (onde === 3) y = f < 0.5 ? 1 : -1;
      else if (onde === 4) {
        const c = Math.floor(p);
        if (c !== dernier) { dernier = c; hasard = Math.sin(c * 12.9898 + 4.1) * 43758.5453 % 1; }
        y = hasard;
      } else y = Math.sin(f * 2 * Math.PI);
      const enveloppe = fondu ? Math.min(1, t / (fondu * 0.8 + 0.01)) : 1;
      const yy = bipolaire ? y : (y + 1) / 2;
      const py = bipolaire ? H / 2 - yy * enveloppe * (H / 2 - 4) : H - 6 - yy * enveloppe * (H - 12);
      d += `${k ? 'L' : 'M'}${(t * L).toFixed(1)} ${py.toFixed(1)}`;
    }
    trait.setAttribute('d', d);
    const rate = cat.param('piste', synchro ? 60 : 9);
    const r = rate ? cat.format(rate, v(synchro ? 60 : 9, undefined)) : { texte: '', unite: '' };
    texte.textContent = karma.etat.pistes[choix.piste] ? `${r.texte} ${r.unite}` : '';
  }

  fig.addEventListener('pointerdown', async (e) => {
    e.preventDefault();
    const vit = { portee: 'piste', piste: choix.piste, id: v(60, 0) ? 60 : 9 };
    const ph = { portee: 'piste', piste: choix.piste, id: 11 };
    if (!await tableau.permis(vit)) return;
    fig.setPointerCapture(e.pointerId);
    const depart = { x: e.clientX, y: e.clientY, r: tableau.valeurDe(vit), p: tableau.valeurDe(ph) };
    const t = tableau.transaction('LFO');
    const bouge = (m) => {
      const fin = m.shiftKey ? 0.2 : 1;
      const { min, max } = tableau.bornes(vit, tableau.entreeDe(vit));
      const r = Math.max(min, Math.min(max, Math.round(depart.r + ((m.clientX - depart.x) / 150) * (max - min) * fin)));
      const p = Math.max(0, Math.min(127, Math.round(depart.p + ((depart.y - m.clientY) / 150) * 127 * fin)));
      if (r !== tableau.valeurDe(vit)) t.poser(vit, r);
      if (p !== tableau.valeurDe(ph)) t.poser(ph, p);
      dessiner();
    };
    const lacher = () => {
      fig.removeEventListener('pointermove', bouge);
      fig.removeEventListener('pointerup', lacher);
      fig.removeEventListener('pointercancel', lacher);
      t.fin();
    };
    fig.addEventListener('pointermove', bouge);
    fig.addEventListener('pointerup', lacher);
    fig.addEventListener('pointercancel', lacher);
  });

  let prevu = false;
  const prevoir = () => { if (!prevu) { prevu = true; image(() => { prevu = false; dessiner(); }); } };
  const fin = karma.sur('change', ({ portee, piste }) => { if (portee !== 'pas' && portee !== 'global' && (portee !== 'param' || piste === choix.piste)) prevoir(); });
  choix.addEventListener('change', prevoir);
  dessiner();
  return { detruire() { fin(); choix.removeEventListener('change', prevoir); boite.remove(); } };
}
