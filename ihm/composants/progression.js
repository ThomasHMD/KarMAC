// SPDX-License-Identifier: GPL-3.0-only
// Où en est la chanson : le calcul de la position, partagé avec la bande de la fenêtre « Chanson » (morceaux.js), et la bande
// sous la barre du haut. Rien n'est lu ni écrit sur le FM-1 : morceaux.js donne
// l'état (`ctx.morceaux.suivi()`).
import { feuille, h } from './jeu-commun.js';
import { poserTexte } from '../texte.js';
import { impulsionA } from './sequenceur-temps.js';

const PAR_MESURE = 96;                 // impulsions (24es de temps) d'une mesure à quatre temps
const RECALAGE = 1.5;                  // mesures : au-delà, un message `bloc` n'est pas un bloc (une retouche sur le FM-1)

// La position dans un ordre : {rang, dans, longueur} du bloc en cours, ou rang -1 passé la fin.
export function reperer(mesures, longueurs, recommencer) {
  const total = longueurs.reduce((a, b) => a + b, 0);
  const m = recommencer ? mesures % total : mesures;
  let debut = 0;
  for (const [rang, longueur] of longueurs.entries()) {
    if (m < debut + longueur) return { rang, dans: m - debut, longueur, cycle: m, total };
    debut += longueur;
  }
  return { rang: -1, dans: 0, longueur: 0, cycle: total, total };
}

// Les mesures jouées depuis le départ : l'horloge du Mac quand elle bat (Synchro), sinon le temps écoulé au tempo.
export function creerPosition() {
  let mesures = null;                  // null : arrêtée, ou elle jouait déjà quand l'appli est arrivée
  let vu = 0;
  let depart = 0;
  let horloge = null;
  let depuis = 0;                      // l'heure du START que l'horloge suit
  const vivante = (ms) => horloge && depuis >= depart - 1500 && ms - horloge.heure < 2.5 * (60000 / horloge.bpm) + 500;
  const lire = (bpm, ms = Date.now()) => {
    if (mesures === null) return null;
    mesures = vivante(ms) ? Math.max(0, impulsionA(horloge, ms) / PAR_MESURE) : mesures + (Math.max(0, ms - vu) * bpm) / 240000;
    vu = ms;
    return mesures;
  };
  return {
    lire,
    partir(depuisLeDebut) { mesures = depuisLeDebut ? 0 : null; vu = depart = Date.now(); },
    arreter() { mesures = null; },
    horloge(e) {
      if (!e.joue) { horloge = null; depuis = 0; return; }
      if (e.compte === 0) depuis = e.heure;
      horloge = e;
    },
    // Un bloc vient de repartir, à `quand` : la position se recale sur la frontière la plus proche.
    recaler(quand, longueurs, recommencer, bpm) {
      const maintenant = Date.now();
      if (lire(bpm, maintenant) === null || vivante(maintenant) || !longueurs.length) return;
      const alors = mesures - ((maintenant - quand) * bpm) / 240000;
      const total = longueurs.reduce((a, b) => a + b, 0);
      const tours = recommencer ? Math.floor(alors / total) : 0;
      let debut = tours * total;
      const frontieres = [debut, ...longueurs.map((l) => (debut += l))];
      const proche = frontieres.reduce((a, b) => (Math.abs(b - alors) < Math.abs(a - alors) ? b : a));
      if (Math.abs(proche - alors) <= Math.min(RECALAGE, ...longueurs)) mesures += proche - alors;
    },
  };
}

const temps = (secondes) => `${Math.floor(secondes / 60)}:${String(Math.floor(secondes % 60)).padStart(2, '0')}`;
const enMesures = (n) => (n === 1 ? '1 mesure' : `${n} mesures`);

export function monter(racine, ctx) {
  feuille(new URL('./progression.css', import.meta.url));
  const nom = h('p', { class: 'pg-nom' });
  const blocs = h('ol', { class: 'pg-blocs' });
  const trait = h('div', { class: 'pg-trait', 'aria-hidden': 'true' });
  const avance = h('progress', { class: 'sr', max: 1, 'aria-label': 'Progression de la chanson' });
  const ici = h('p', { class: 'pg-ici' });
  const ensuite = h('span', { class: 'pg-ensuite' });
  const ecoule = h('span', { class: 'pg-temps' });
  racine.append(nom, h('div', { class: 'pg-piste' }, blocs, trait), avance, h('div', { class: 'pg-droite' }, ici, h('p', { class: 'pg-sous' }, ensuite, ecoule)));

  let dessin = '';
  function montrer() {
    const s = ctx.morceaux?.suivi?.() ?? null;
    racine.hidden = !s;
    if (!s) return;
    const cle = JSON.stringify(s.blocs);
    if (cle !== dessin) {
      dessin = cle;
      blocs.replaceChildren(...s.blocs.map((b) => h('li', { class: b.vide ? 'pg-vide' : null, 'data-lettre': b.lettre, style: `flex-grow: ${b.mesures}` },
        h('span', {}, h('b', {}, b.lettre), ` ${b.mesures}`, h('span', { class: 'sr' }, ` ${enMesures(b.mesures).replace(/^\d+ /, '')}`)))));
    }
    poserTexte(nom, s.nom);
    const longueurs = s.blocs.map((b) => b.mesures);
    const total = longueurs.reduce((a, b) => a + b, 0);
    const la = s.mesures === null ? null : reperer(s.mesures, longueurs, s.recommencer);
    const derniere = Boolean(la && la.rang >= 0 && Math.ceil(la.longueur - la.dans - 1e-6) <= 1);
    racine.classList.toggle('pg-derniere', derniere);
    racine.classList.toggle('pg-inconnue', s.inconnue);
    for (const [i, li] of [...blocs.children].entries()) {
      li.toggleAttribute('data-ici', Boolean(la) && i === la.rang);
      li.toggleAttribute('data-passe', Boolean(la) && (la.rang < 0 || i < la.rang));
    }
    const part = la ? la.cycle / total : 0;
    trait.hidden = !la;
    trait.style.setProperty('--p', part.toFixed(4));
    avance.value = part;
    const duree = (m) => temps((m * 240) / s.bpm);
    if (s.inconnue) {
      poserTexte(ici, 'Position inconnue');
      poserTexte(ensuite, 'Le FM-1 jouait déjà : arrête-le, puis relance.');
      poserTexte(ecoule, duree(total));
    } else if (!la) {
      poserTexte(ici, 'À l’arrêt');
      poserTexte(ensuite, `Commence par ${s.blocs[0].lettre}, ${enMesures(longueurs[0])}`);
      poserTexte(ecoule, `0:00 / ${duree(total)}`);
    } else if (la.rang < 0) {
      poserTexte(ici, 'Fin');
      poserTexte(ensuite, '');
      poserTexte(ecoule, `${duree(total)} / ${duree(total)}`);
    } else {
      const reste = Math.max(1, Math.ceil(la.longueur - la.dans - 1e-6));
      const suivant = la.rang + 1 < s.blocs.length ? s.blocs[la.rang + 1] : s.recommencer ? s.blocs[0] : null;
      poserTexte(ici, `${s.blocs[la.rang].lettre} · mesure ${Math.min(la.longueur, Math.floor(la.dans) + 1)} sur ${la.longueur}`);
      poserTexte(ensuite, suivant ? `Ensuite ${suivant.lettre} dans ${enMesures(reste)}` : 'Dernier bloc');
      poserTexte(ecoule, `${duree(la.cycle)} / ${duree(total)}`);
    }
  }
  const tour = setInterval(montrer, 100);
  montrer();
  return { detruire() { clearInterval(tour); racine.replaceChildren(); racine.hidden = true; } };
}
