// SPDX-License-Identifier: GPL-3.0-only
// La séquence d'une piste de synthé : petit piano roll de la boucle, gestes, saisie au clavier, pas choisi.
import { CONDITIONS, NIVEAUX } from '../karma.js';
import {
  COULEURS, borne, dire, feuille, griser, h, menage, nomNote, notesDe, planifier, popoverAncre, pret, reglagesSequence, suivreJumeau, transaction,
} from './jeu-commun.js';
import { court, info as etatBulle, lier as lierBulle } from './bulle.js';
import { boutonPlusieurs, caseProche, consigne, creerLot, direEnPhrases, saut } from './plusieurs.js';
import { poserTexte } from '../texte.js';
import { reprendre } from './pave.js';
import { dansGamme, nomTonalite } from './tonalite.js';

// Longueur, Division, Swing, Gate, puis Sens, Chance, Sauts, Enjambée (propres à la piste choisie).
const REGLAGES = [['piste', 29], ['piste', 30], ['piste', 31], ['piste', 32], ['global', 99], ['global', 100], ['global', 101], ['global', 102]];
const DEPART = [48, 60, 72];
const [ROOT, SCL] = [25, 26];
const LISIBLE = 6;                                  // px par ligne : en dessous, une octave au lieu de deux
const VISEE = 4;                                    // px : une ligne plus fine ne se vise pas ; seules les toniques se voient
const BORD = 0.28;                                  // part de la case, à droite, qui tire la longueur
const NOMS_NIVEAUX = { normal: 'Normal', ghost: 'Ghost', doux: 'Doux', fort: 'Fort' };
const NOMS_CONDITIONS = ['Toujours', 'Remplissage seulement', 'Hors remplissage'];
const signe = (n) => (n > 0 ? `+${n}` : String(n));
const INVITATION = 'Clique dans une case, à la hauteur voulue, pour poser une note. Glisse-la vers le haut ou le bas pour la hauteur, de côté pour la déplacer (avec Option : la copier), tire son bord droit pour l’allonger.';
const INVITATION_BANDE = 'Clique pour poser une note, glisse-la pour la déplacer (avec Option : la copier), tire son bord droit pour l’allonger';
const VERROUS_MAX = 24;                              // par piste, sur le FM-1
const SANS_NOTE = 'Pose d’abord une note sur ce pas.';
const PROLONGE = 'Ce pas prolonge une note : règle-la sur son premier pas.';
const GESTES = 'Chaque ligne est une note de la gamme de la piste, la tonique en couleur. Clic : poser la note de cette ligne, ou retirer le pas. Glisser vers le haut ou le bas : hauteur, de ligne en ligne. Glisser de côté : déplacer la note ; avec Option : la copier. Tirer son bord droit : l’allonger ou la raccourcir. Glisser depuis une case vide : note longue. ⌘ en glissant, ou « Sélectionner » : choisir plusieurs notes ; ⌘-clic en ajoute ou en retire une. Glisser l’une d’elles les déplace toutes, avec Option les copie. Maj-clic ou clic droit : choisir le pas sans le changer et ouvrir ses réglages (E au clavier). Dans ces réglages, « Écrire en jouant » met dans le pas les notes que tu joues.';

// `direct` (le séquenceur en direct) : une bande de la seule piste `pisteFixe`, toute la boucle sur une rangée,
// poser, retirer, hauteur et déplacement de côté ; la tête de lecture est donnée par l'appelant (`tete(i)`).
export function monter(racine, ctx, { direct = false, piste: pisteFixe } = {}) {
  feuille(new URL('./sequence.css', import.meta.url));
  const { karma, choix } = ctx;
  const m = menage();
  const notes = notesDe(ctx);
  let piste = direct ? pisteFixe : choix.piste;
  let focus = 0;
  let geste = null;
  let saisie = null;
  let ecoute = false;          // « Écrire en jouant » : jouer n'écrit dans le pas que si ce bouton est allumé
  let detail = false;           // les réglages du pas choisi sont demandés
  let tete = null;

  const titre = h('h2', {});
  const info = h('span', { class: 'sq-info' });
  const effacer = h('button', { type: 'button', class: 'btn mini sq-effacer', onclick: effacerTout }, 'Effacer la séquence');
  const grille = h('div', { class: 'sq-grille', role: 'grid' });
  const inspecteur = h('div', { class: 'sq-pas-choisi', popover: 'manual', role: 'dialog', 'aria-label': 'Réglages du pas choisi' });
  const legende = h('ul', { class: 'sq-legende', 'aria-label': 'Légende', popover: 'auto', id: 'sq-legende' },
    ...[['note', 'Note (hauteur = position)'], ['liaison', 'Liaison'], ['accord', 'Accord'], ['accent', 'Accent'], ['glisse', 'Glissé'],
      ['niveau', 'Niveau ghost ou doux'], ['rat', 'Répétitions'], ['decalage', 'Décalage'], ['cond', 'Remplissage (F oui, ¬F non)'], ['verrou', 'Verrou de paramètre']]
      .map(([c, t]) => h('li', {}, h('i', { class: `sq-cle ${c}`, 'aria-hidden': 'true' }), t)));
  const el = h('section', { class: 'sq', 'aria-label': 'Séquence' });
  const reglages = direct ? null : reglagesSequence(ctx, 'choisie', REGLAGES, el);
  const voirLegende = h('button', { type: 'button', class: 'btn mini sq-effacer', popovertarget: 'sq-legende' }, 'Légende et gestes');
  const plusieurs = direct ? null : boutonPlusieurs(ctx, m);
  legende.append(h('li', { class: 'sq-gestes' }, GESTES),
    h('li', { class: 'sq-gestes' }, 'Au clavier : flèches (haut et bas : hauteur, Maj : octave), Option et flèches gauche et droite : déplacer, Option et flèches haut et bas : un demi-ton, même hors de la gamme, ⌘D : copier la note juste après, Maj et flèches gauche et droite : choisir plusieurs notes, ⌘A : toutes, Entrée, E réglages du pas, L liaison, A accent, G glissé, V niveau, R répétitions, F remplissage, < > décalage, Suppr, Échap.'));
  if (direct) {
    el.classList.add('sq-direct');
    el.append(titre, grille);
  } else el.append(h('header', {}, titre, lierBulle(titre, 'sequence'), info, plusieurs, voirLegende, effacer), reglages.zone, inspecteur, grille, legende);
  racine.append(el);


  const laPiste = () => karma.etat.pistes[piste];
  const longueur = () => borne(laPiste()?.params[29] ?? 16, 1, karma.etat.machine?.nstep ?? 64);
  const lePas = (i) => laPiste()?.pas[i];
  const indices = () => Array.from({ length: longueur() }, (_, i) => i);
  const caseDe = (i) => grille.querySelector(`[data-i="${i}"]`);

  /* ---- plusieurs notes à la fois : le lot tient le premier pas de chacune ---- */
  const lot = creerLot(ctx, m, {
    grille, direct, piste: () => piste, mot: ['note', 'notes'], redessiner: () => bientot(),
    tout: () => indices().filter((i) => lePas(i)?.temps === 'note'),
    donner: () => viser(Math.min(...lot.cles), true),
  });
  const notesDuLot = () => [...lot.cles].toSorted((a, b) => a - b).map(noteDe).filter(Boolean);
  const notesEntre = (a, b) => indices().slice(Math.min(a, b), Math.max(a, b) + 1).map((k) => noteDe(k)?.debut).filter((k) => k !== undefined);

  /* ---- hauteurs : une ligne par note de la gamme de la piste, deux octaves (une si la place manque) ---- */
  // La fenêtre ne bouge pas tant que les notes y tiennent : une note posée reste sur la ligne cliquée. Figée pendant un geste.
  let echelle = { cle: '', bas: 36, haut: 60, lignes: [], pas: 0 };
  const gamme = () => [laPiste()?.params[ROOT] ?? 0, laPiste()?.params[SCL] ?? 0];
  const caler = () => {
    if (geste) return;
    const [root, scl] = gamme();
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
    const place = Math.max(0, (grille.querySelector('.sq-case')?.clientHeight ?? 0) - rem);      // le numéro et les marges en moins
    const compte = (n) => { let k = 0; for (let x = root; x <= root + n; x++) k += dansGamme(x, root, scl); return k; };
    const mini = place && place / compte(24) < LISIBLE ? 12 : 24;
    const toutes = indices().flatMap((i) => (lePas(i)?.temps === 'note' ? lePas(i).notes : []));
    const [min, max] = toutes.length ? [Math.min(...toutes), Math.max(...toutes)] : [null, null];
    const cle = `${piste}|${root}|${scl}|${mini}`;
    const large = min === null ? mini : Math.ceil(Math.max(mini, max - min) / 12) * 12;
    let { bas } = echelle;
    if (cle !== echelle.cle || echelle.haut - bas !== large) {
      const centre = min === null ? DEPART[piste] ?? 60 : (min + max) / 2;
      bas = root + 12 * Math.round((centre - large / 2 - root) / 12);      // la tonique en bas, si tout y tient
    }
    if (min !== null) bas = borne(bas, max - large, min);                    // sinon au plus près
    bas = borne(bas, 0, 127 - large);
    const haut = bas + large;
    const lignes = [];
    for (let n = bas; n <= haut; n++) if (dansGamme(n, root, scl)) lignes.push(n);
    const pas = place / lignes.length;
    if (cle === echelle.cle && bas === echelle.bas && haut === echelle.haut && Math.abs(pas - echelle.pas) < 0.1) return;
    echelle = { cle, bas, haut, lignes, pas };
    dessinerLignes(root, scl);
  };
  // Le fond des cases : la tonique teintée, une ligne sur deux plus claire ; toutes les notes : les touches noires sombres.
  function dessinerLignes(root, scl) {
    const { lignes } = echelle;
    const part = (k) => `${((k / lignes.length) * 100).toFixed(3)}%`;
    const fines = echelle.pas < VISEE;
    const teinte = (n, k) => (n % 12 === root ? 'var(--sq-tonique)' : fines || (scl ? k % 2 : [1, 3, 6, 8, 10].includes(n % 12)) ? 'var(--sq-sombre)' : 'var(--sq-claire)');
    grille.style.setProperty('--lignes', `linear-gradient(to top, ${lignes.map((n, k) => `${teinte(n, k)} ${part(k)} ${part(k + 1)}`).join(', ')})`);
    grille.style.setProperty('--n', lignes.length);
    for (const noms of grille.querySelectorAll('.sq-noms')) {
      // les noms qui tiennent : les toniques d'abord, puis les touches blanches, puis le reste
      const rang = (n) => (n % 12 === root ? 0 : [1, 3, 6, 8, 10].includes(n % 12) ? 2 : 1);
      const mis = [];
      for (const k of [...lignes.keys()].toSorted((a, b) => rang(lignes[a]) - rang(lignes[b]) || a - b)) {
        if (mis.every((x) => Math.abs(x - k) * echelle.pas >= 12)) mis.push(k);
      }
      noms.replaceChildren(...mis.map((k) => {
        const b = h('span', { class: lignes[k] % 12 === root ? 'tonique' : null }, nomNote(lignes[k]));
        b.style.setProperty('--k', k);
        return b;
      }), h('b', { hidden: true }));
      noms.title = `Les lignes : ${nomTonalite(root, scl)}`;
    }
  }
  // La ligne d'une note ; hors de la gamme : entre deux lignes.
  const ligneDe = (n) => {
    const { lignes } = echelle;
    const k = lignes.findIndex((x) => x >= n);
    return k < 0 ? lignes.length - 1 : lignes[k] === n || !k ? k : k - 0.5;
  };
  // La note de la ligne sous la souris ; null quand les lignes sont trop fines pour viser.
  const noteSous = (c, y) => {
    const r = c.querySelector('.sq-roll')?.getBoundingClientRect();
    if (!r?.height || echelle.pas < VISEE) return null;
    return echelle.lignes[borne(Math.floor(((r.bottom - y) / r.height) * echelle.lignes.length), 0, echelle.lignes.length - 1)];
  };
  // d lignes plus haut ou plus bas ; une note hors de la gamme rejoint d'abord la ligne voisine.
  const deLignes = (n, d) => {
    const [root, scl] = gamme();
    let [x, reste] = [n, Math.abs(d)];
    while (reste && x + Math.sign(d) >= 0 && x + Math.sign(d) <= 127) { x += Math.sign(d); if (dansGamme(x, root, scl)) reste--; }
    return dansGamme(x, root, scl) || !d ? x : n;
  };
  // La ligne survolée : son nom dans la marge et, sur une case vide, la note qu'un clic poserait là.
  const fantome = h('span', { class: 'sq-nom sq-fantome', 'aria-hidden': 'true' });
  const nommer = (c, y) => {
    const n = c && !geste ? noteSous(c, y) : null;
    if (n === null || c.classList.contains('pose')) fantome.remove();
    else {
      fantome.textContent = nomNote(n);
      fantome.style.setProperty('--k', ligneDe(n));
      const roll = c.querySelector('.sq-roll');
      if (fantome.parentElement !== roll) roll.append(fantome);
    }
    for (const noms of grille.querySelectorAll('.sq-noms')) {
      const b = noms.lastElementChild;
      if (!b) continue;
      const ici = n !== null && noms.parentElement.contains(c);
      b.hidden = !ici;
      if (ici) { b.textContent = nomNote(n); b.style.setProperty('--k', ligneDe(n)); }
    }
  };

  // Les notes qui sonnent sur ce pas : les siennes, ou celles du pas qu'il prolonge.
  const notesProlongees = (i) => {
    for (let k = i; k >= 0; k--) {
      const p = lePas(k);
      if (!p || p.temps === 'silence') return [];
      if (p.temps === 'note') return p.notes;
    }
    return [];
  };

  function dessinerPas(i) {
    const c = caseDe(i);
    const p = lePas(i);
    if (!c) return;
    const lie = p?.temps === 'liaison';
    const joue = p && p.temps !== 'silence';
    const sonne = joue ? (lie ? notesProlongees(i) : p.notes) : [];
    const suivantLie = lePas(i + 1)?.temps === 'liaison' && i + 1 < longueur();
    const bord = c.classList.contains('bord');      // le curseur du bord droit ne saute pas quand la lecture redessine
    c.className = 'sq-case';
    c.classList.toggle('bord', bord && Boolean(joue));
    if (i % 4 === 0) c.classList.add('temps');
    if (i % 16 === 0) c.classList.add('mesure');
    c.classList.toggle('pose', Boolean(joue));
    c.classList.toggle('lie', lie);
    c.classList.toggle('choisi', choix.pas === i);
    c.classList.toggle('tete', tete === i);
    c.classList.toggle('cible', geste?.mode === 'deplacer' && geste.prises.some(({ debut, n }) => i >= debut + geste.d && i < debut + n + geste.d));
    const elu = lot.n > 0 && lot.a(noteDe(i)?.debut);
    c.classList.toggle('elu', elu);
    c.classList.toggle('zone', geste?.mode === 'choisir' && geste.bouge && i >= Math.min(geste.i, geste.a) && i <= Math.max(geste.i, geste.a));
    const roll = h('span', { class: 'sq-roll', 'aria-hidden': 'true' });
    sonne.forEach((n, k) => {
      const barre = h('i', { class: `sq-note${lie ? ' prolonge' : ''}${suivantLie ? ' continue' : ''}${['', ' ghost', ' doux', ' fort'][p.niveaux[k] ?? 0]}` });
      barre.style.setProperty('--k', ligneDe(n));
      roll.append(barre);
    });
    // le nom se lit dans chaque note ; un accord serré : des barres plus fines, le nom de la plus haute seulement
    const rangs = sonne.map(ligneDe).toSorted((a, b) => a - b);
    const ecart = Math.min(...rangs.slice(1).map((k, j) => (k - rangs[j]) * echelle.pas));
    if (ecart < 17) roll.style.setProperty('--serre', `${Math.max(4, ecart - 1)}px`);
    if (joue && !lie) p.notes.forEach((n, k) => {
      if (ecart < 12 && n !== Math.max(...p.notes)) return;
      const nom = h('span', { class: `sq-nom${['', ' ghost', ' doux', ''][p.niveaux[k] ?? 0]}` }, nomNote(n));
      nom.style.setProperty('--k', ligneDe(n));
      roll.append(nom);
    });
    const marques = h('span', { class: 'sq-marques', 'aria-hidden': 'true' });
    const dits = [];
    if (p) {
      const rep = Math.max(0, ...p.repetitions.slice(0, Math.max(1, p.notes.length)));
      if (p.notes.length > 1) { marques.append(h('b', { class: 'accord' }, `×${p.notes.length}`)); dits.push('accord'); }
      if (p.accent) { marques.append(h('b', { class: 'accent' }, '▲')); dits.push('accent'); }
      if (p.glisse) { marques.append(h('b', { class: 'glisse' }, '╱')); dits.push('glissé'); }
      if (rep && joue) { marques.append(h('b', { class: 'rat' }, '•'.repeat(rep + 1))); dits.push(`${rep + 1} répétitions`); }
      if (p.decalage) { marques.append(h('b', { class: 'decalage' }, p.decalage < 0 ? '◂' : '▸')); dits.push(`décalage ${p.decalage}`); }
      if (p.condition) { marques.append(h('b', { class: 'cond' }, p.condition === 1 ? 'F' : '¬F')); dits.push(NOMS_CONDITIONS[p.condition]); }
      const nv = Object.keys(p.verrous).length;
      if (nv) { marques.append(h('b', { class: 'verrou' }, '●')); dits.push(`${nv} verrou${nv > 1 ? 's' : ''}`); }
      if (p.accent) c.classList.add('accent');
    }
    const texte = !joue ? '' : lie ? '' : p.notes.map(nomNote).join(' ');
    c.replaceChildren(
      h('span', { class: 'sq-num', 'aria-hidden': 'true' }, i % 4 === 0 ? String(i + 1) : ''),
      roll, marques);
    c.setAttribute('aria-label', `Pas ${i + 1} : ${!joue ? 'vide' : lie ? 'liaison' : texte}${dits.length ? `, ${dits.join(', ')}` : ''}${elu ? ', sélectionnée' : ''}`);
    c.setAttribute('aria-selected', elu || choix.pas === i);
  }

  let forme = '';
  function construire() {
    const n = longueur();
    const colonnes = direct ? n : n <= 16 ? 16 : 32;
    const cle = `${n}|${piste}`;
    if (cle === forme) return;
    echelle.cle = '';
    const avaitFocus = grille.contains(document.activeElement);
    forme = cle;
    focus = borne(focus, 0, n - 1);
    grille.style.setProperty('--colonnes', colonnes);
    grille.setAttribute('aria-label', `Séquence de la piste ${piste + 1}, ${n} pas`);
    const rangees = [];
    for (let debut = 0; debut < n; debut += colonnes) {
      const rangee = h('div', { class: 'sq-rangee', role: 'row' }, direct ? null : h('div', { class: 'sq-noms', 'aria-hidden': 'true' }));
      for (let i = debut; i < debut + colonnes; i++) {
        rangee.append(i < n
          ? h('div', { role: 'gridcell', class: 'sq-case', 'data-i': i, tabindex: i === focus ? 0 : -1 })
          : h('div', { class: 'sq-hors', 'aria-hidden': 'true' }));
      }
      rangees.push(rangee);
    }
    grille.replaceChildren(...rangees);
    if (avaitFocus) caseDe(focus)?.focus();
  }

  function rendre() {
    const visible = direct || piste < 3;
    el.hidden = !visible;
    // Débranché : grille inerte, pas choisi fermé.
    grille.inert = !pret(ctx);
    if (!pret(ctx) && !direct) { detail = false; ecouter(false); choix.choisirPas(null); popoverAncre(inspecteur, false); grille.querySelectorAll('.choisi').forEach((c) => c.classList.remove('choisi')); }
    if (!visible) { popoverAncre(inspecteur, false); return; }
    el.style.setProperty('--trk', COULEURS[piste]);
    if (!pret(ctx)) { if (!direct) direInfo(); return; }
    titre.textContent = direct ? `Piste ${piste + 1} · ${ctx.cat.moteur(piste)}` : `Séquence piste ${piste + 1} · ${ctx.cat.moteur(piste)}`;
    construire();
    lot.garder((i) => i < longueur() && lePas(i)?.temps === 'note');
    caler();
    indices().forEach(dessinerPas);
    // une piste sans aucune note dit quoi faire
    if (indices().some((i) => lePas(i)?.notes.length)) delete grille.dataset.vide;
    else grille.dataset.vide = direct ? INVITATION_BANDE : INVITATION;
    if (direct) return;
    reglages.ajuster();
    dessinerInspecteur();
    const i = enCours();
    // au-dessus de toute la section : le titre et les réglages de la séquence restent visibles
    popoverAncre(inspecteur, detail && i !== null, i === null ? null : caseDe(i), el);
    direInfo();
  }
  const bientot = planifier(rendre);

  function direInfo() {
    const n = longueur();
    const joue = karma.etat.transport.joue;
    poserTexte(effacer, lot.n ? `Effacer ${lot.n > 1 ? `les ${lot.mots}` : 'la note'}` : 'Effacer la séquence');
    direEnPhrases(info, consigne(ctx) ?? [`Boucle de ${n} pas`, ...(joue ? [ctx.miroir?.cale ? '· en lecture' : '· tête de lecture approximative'] : [])]);
  }

  /* ---- écrire ---- */
  const ecrire = (i, champs) => { reprendre(ctx, piste); return karma.reglerPas(piste, i, champs).catch(dire(ctx)); };
  // Des pas entiers (Map rang -> contenu). Une piste a 24 verrous : tous les retraits partent d'abord, sinon la machine
  // refuse ceux des pas d'arrivée.
  const ecrireTous = (pas) => {
    const retraits = [...pas].map(([k, voulu]) => ecrire(k, { ...voulu, verrous: Object.fromEntries(Object.keys(lePas(k).verrous).filter((id) => !(id in voulu.verrous)).map((id) => [id, null])) }));
    const ajouts = [...pas].filter(([, voulu]) => Object.keys(voulu.verrous).length).map(([k, voulu]) => ecrire(k, { verrous: voulu.verrous }));
    return Promise.all([...retraits, ...ajouts]);
  };

  const derniere = (i) => {
    for (let k = i - 1; k >= 0; k--) if (lePas(k)?.notes.length) return lePas(k).notes[0];
    return indices().map((k) => lePas(k)?.notes[0]).find((x) => x !== undefined) ?? DEPART[piste];
  };
  const champsPose = (i, note) => ({
    notes: [note ?? derniere(i)], temps: 'note', velocite: 100, accent: false, glisse: false, niveaux: [0, 0, 0, 0], repetitions: [0, 0, 0, 0],
  });
  const VIDE = { notes: [], temps: 'silence', accent: false, glisse: false };

  function unPas(i, libelle, champs) {
    if (!pret(ctx) || !lePas(i)) return;
    const t = transaction(ctx, `${libelle} (pas ${i + 1})`, piste, [i]);
    const ecrit = ecrire(i, champs);
    t.finir(champs.verrous && ecrit);
    bientot();
  }
  const basculer = (i, note) => (lePas(i)?.temps === 'silence' ? unPas(i, 'Poser une note', champsPose(i, note)) : unPas(i, 'Retirer le pas', VIDE));
  const transposer = (i, change) => {
    const p = lePas(i);
    if (!p?.notes.length) unPas(i, 'Poser une note', champsPose(i));
    else unPas(i, 'Hauteur', { notes: p.notes.map((n) => borne(change(n), 0, 127)) });
  };
  const lier = (i) => unPas(i, 'Liaison', lePas(i).temps === 'liaison' ? VIDE : { notes: [], temps: 'liaison' });
  const cycle = (i, champ, max) => {
    const p = lePas(i);
    if (!p) return;
    const v = ((p[champ][0] ?? 0) + 1) % max;
    unPas(i, champ === 'niveaux' ? 'Niveau' : 'Répétitions', { [champ]: [v, v, v, v] });
  };

  async function effacerTout() {
    if (!pret(ctx)) return;
    if (lot.n) { effacerLot(); return; }
    const t0 = piste;
    const ok = await ctx.confirmer({
      titre: `Effacer la séquence de la piste ${t0 + 1} ?`,
      texte: `Les ${longueur()} pas de la boucle seront vidés (notes, réglages de pas et verrous). Cmd+Z les ramène.`,
      ok: 'Effacer', danger: true,
    });
    if (!ok || t0 !== piste) return;
    const tous = indices();
    const t = transaction(ctx, `Effacer la séquence de la piste ${t0 + 1}`, t0, tous);
    const ecrits = [];
    for (const i of tous) {
      const p = lePas(i);
      if (!p) continue;
      const verrous = Object.fromEntries(Object.keys(p.verrous).map((id) => [id, null]));
      if (p.temps === 'silence' && !p.decalage && !p.condition && !Object.keys(verrous).length) continue;
      ecrits.push(ecrire(i, { ...VIDE, niveaux: [0, 0, 0, 0], repetitions: [0, 0, 0, 0], decalage: 0, condition: 0, verrous }));
    }
    t.finir(Promise.all(ecrits));
    bientot();
  }

  function viser(i, donnerFocus = false) {
    focus = i;
    for (const c of grille.querySelectorAll('[data-i]')) c.tabIndex = Number(c.dataset.i) === i ? 0 : -1;
    if (donnerFocus) caseDe(i)?.focus({ preventScroll: true });
  }
  function choisir(i, donnerFocus = false, montrer = detail) {
    detail = montrer && !direct;
    if (!detail) ecouter(false);                       // son bouton n'est plus à l'écran : rien ne s'écrit en cachette
    if (!direct) choix.choisirPas(i);
    viser(i, donnerFocus);
    bientot();
  }
  // Un lot commence : plus de pas choisi, ses réglages se referment.
  function lacherPas(i) {
    detail = false;
    ecouter(false);
    if (!direct) choix.choisirPas(null);
    viser(i);
  }

  // La note qui sonne sur ce pas, avec ses liaisons : {debut, n}.
  function noteDe(i) {
    let debut = i;
    while (debut > 0 && lePas(debut)?.temps === 'liaison') debut--;
    if (lePas(debut)?.temps !== 'note') return null;
    let n = 1;
    while (debut + n < longueur() && lePas(debut + n).temps === 'liaison') n++;
    return { debut, n };
  }
  const champs = ({ notes, temps, accent, glisse, velocite, niveaux, repetitions, decalage, condition, verrous }) => (
    { notes, temps, accent, glisse, velocite, niveaux, repetitions, decalage, condition, verrous: { ...verrous } });
  const pasDe = ({ debut, n }) => Array.from({ length: n }, (_, k) => debut + k);
  // Des notes, chacune avec ses liaisons, changent de place d'un bloc, de `deCombien` pas (moins si la boucle s'arrête avant) ;
  // ce qu'elles recouvrent prend la place libérée. `copie` : l'original ne bouge pas, ce qui est recouvert disparaît. Une
  // liaison qui ne suit plus le même pas qu'avant devient un silence : elle prolongerait la note d'à côté. Une seule
  // annulation. Rend le déplacement fait.
  function decaler(prises, deCombien, copie) {
    if (!prises.length) return 0;
    const d = borne(deCombien, -Math.min(...prises.map((x) => x.debut)), longueur() - Math.max(...prises.map((x) => x.debut + x.n)));
    if (!d) return 0;
    const pris = prises.flatMap(pasDe).toSorted((a, b) => a - b);
    const venu = new Map(pris.map((k) => [k + d, k]));         // pas -> celui dont il prend le contenu
    if (!copie) {
      const couverts = pris.map((k) => k + d).filter((k) => !pris.includes(k));
      pris.filter((k) => !venu.has(k)).forEach((k, x) => venu.set(k, couverts[x]));
    }
    const de = (k) => venu.get(k) ?? k;
    const apres = new Map();
    let coupee = false;
    for (const k of indices()) {
      const voulu = champs(lePas(de(k)));
      if (voulu.temps !== 'liaison') coupee = false;
      else if (coupee || de(k - 1) !== de(k) - 1) { coupee = true; Object.assign(voulu, VIDE); }
      if (JSON.stringify(voulu) !== JSON.stringify(champs(lePas(k)))) apres.set(k, voulu);
    }
    // tous les pas de la piste, même après la fin de la boucle : la machine compte aussi leurs verrous
    const verrous = laPiste().pas.reduce((s, p, k) => s + Object.keys((apres.get(k) ?? p).verrous).length, 0);
    if (copie && verrous > VERROUS_MAX) { ctx.dire(`Une piste garde ${VERROUS_MAX} verrous au plus : cette copie en demande ${verrous}.`, 'erreur'); return 0; }
    const quoi = copie ? 'Copier' : 'Déplacer';
    const t = transaction(ctx, prises.length > 1 ? `${quoi} ${prises.length} notes` : `${quoi} (pas ${prises[0].debut + 1} vers ${prises[0].debut + d + 1})`, piste, [...apres.keys()]);
    // seuls les verrous attendent la réponse de la machine : sans eux, ⌘Z remet tout dès maintenant
    const attend = [...apres].some(([k, voulu]) => JSON.stringify(voulu.verrous) !== JSON.stringify(lePas(k).verrous));
    const ecrits = ecrireTous(apres);
    t.finir(attend && ecrits);
    bientot();
    return d;
  }

  /* ---- le lot entier, une seule annulation ---- */
  // `change(pas, premier)` : ce qui change au premier pas de chaque note.
  function surLot(libelle, change) {
    const prises = notesDuLot();
    if (!prises.length) return;
    const premier = lePas(prises[0].debut);
    const t = transaction(ctx, `${libelle} (${lot.mots})`, piste, prises.map((x) => x.debut));
    for (const [k, c] of prises.map((x) => [x.debut, change(lePas(x.debut), premier)])) ecrire(k, c);
    t.finir();
    bientot();
  }
  function effacerLot() {
    const pas = notesDuLot().flatMap(pasDe);
    const t = transaction(ctx, `Effacer ${lot.mots}`, piste, pas);
    for (const k of pas) ecrire(k, VIDE);
    t.finir();
    lot.vider();
  }
  function decalerLot(d, copie = false) {
    const prises = notesDuLot();
    const fait = decaler(prises, d, copie);
    if (fait) lot.poser(prises.map((x) => x.debut + fait));
    return fait;
  }
  // Juste après : un temps, une mesure… plus loin, pour retomber en rythme.
  function doublerLot() {
    const prises = notesDuLot();
    if (!prises.length) return;
    const [de, a] = [prises[0].debut, Math.max(...prises.map((x) => x.debut + x.n))];
    const d = saut(a - de);
    if (a + d > longueur()) { ctx.dire(`Pas la place de copier ${prises.length > 1 ? 'ces notes' : 'cette note'} juste après\u00a0: la boucle s’arrête là.`); return; }
    if (decalerLot(d, true)) viser(de + d, true);
  }

  /* ---- la souris ---- */
  // Le bord droit d'une note (son dernier pas) : on y tire sa longueur.
  const auBord = (c, x) => {
    const i = Number(c.dataset.i);
    const note = lePas(i) && noteDe(i);
    const r = c.getBoundingClientRect();
    return Boolean(note) && !choix.plusieurs && !lot.a(note.debut) && i === note.debut + note.n - 1 && x > r.right - r.width * BORD;
  };
  m.ecouter(grille, 'contextmenu', (e) => e.preventDefault());
  m.ecouter(grille, 'pointerdown', (e) => {
    const c = e.target.closest('[data-i]');
    if (!c || !pret(ctx)) return;
    const i = Number(c.dataset.i);
    e.preventDefault();
    c.focus({ preventScroll: true });
    if (!direct && (e.shiftKey || e.button === 2)) { lot.vider(); choisir(i, false, true); return; }
    if (e.button || !lePas(i)) return;
    grille.setPointerCapture(e.pointerId);
    const note = noteDe(i);
    const dedans = Boolean(note) && lot.a(note.debut);
    if (e.metaKey || (choix.plusieurs && !dedans)) {       // choisir : rien ne s'écrit ; avec ⌘, en plus de ce qui l'est déjà
      lacherPas(i);
      geste = { mode: 'choisir', i, a: i, note, plus: e.metaKey ? [...lot.cles] : [], avecCmd: e.metaKey, bouge: false };
      return;
    }
    geste = {
      i, x: e.clientX, y: e.clientY, mode: null, t: null, note, bord: auBord(c, e.clientX), ligne: noteSous(c, e.clientY),
      prises: dedans ? notesDuLot() : note ? [note] : [], dedans, calme: lot.n > 0,        // calme : ce clic ne fait que désélectionner
    };
    if (!dedans) lot.vider();
  });
  m.ecouter(grille, 'pointermove', (e) => {
    if (!geste) {
      const c = e.target.closest('[data-i]');
      c?.classList.toggle('bord', pret(ctx) && auBord(c, e.clientX));
      nommer(c, e.clientY);
      return;
    }
    if (geste.mode === 'choisir') {
      const a = Number(caseProche(grille, e)?.dataset.i ?? geste.a);
      if (a === geste.a) return;
      Object.assign(geste, { a, bouge: true });
      if (geste.plus.length) lot.poser([...geste.plus, ...notesEntre(geste.i, a)]); else lot.etendre(geste.i, notesEntre(geste.i, a));
      bientot();
      return;
    }
    const dx = e.clientX - geste.x;
    const dy = geste.y - e.clientY;
    const { i, note } = geste;
    if (!geste.mode) {
      if (Math.abs(dy) >= 6 && Math.abs(dy) > Math.abs(dx)) geste.mode = 'hauteur';
      else if (Math.abs(dx) >= 8) geste.mode = note && !geste.bord ? 'deplacer' : 'liaison';
      else return;
      if (geste.mode === 'deplacer') { geste.d = 0; grille.classList.toggle('copie', e.altKey); return; }
      geste.t = transaction(ctx, geste.mode === 'hauteur' ? `Hauteur (${geste.prises.length > 1 ? lot.mots : `pas ${i + 1}`})` : `Liaison (dès le pas ${i + 1})`, piste, indices());
      if (lePas(i).temps === 'silence') ecrire(i, champsPose(i, geste.ligne));
      geste.debut = i;
      while (lePas(geste.debut)?.temps === 'liaison' && geste.debut > 0) geste.debut--;
      // premier pas -> ses notes au départ du geste
      geste.bases = new Map(geste.dedans ? geste.prises.map((x) => [x.debut, [...lePas(x.debut).notes]]) : [[geste.debut, [...notesProlongees(i)]]]);
      geste.fait = 0;
      if (geste.dedans) lacherPas(i); else choisir(i, false, false);
    }
    if (geste.mode === 'deplacer') {
      const sous = document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-i]');
      if (!sous || !grille.contains(sous)) return;
      const [de, a] = [Math.min(...geste.prises.map((x) => x.debut)), Math.max(...geste.prises.map((x) => x.debut + x.n))];
      geste.d = borne(Number(sous.dataset.i) - i, -de, longueur() - a);
      grille.classList.toggle('copie', e.altKey);
    } else if (geste.mode === 'hauteur') {
      const d = Math.round(dy / Math.max(echelle.pas, LISIBLE));        // la note suit la souris, de ligne en ligne
      if (d === geste.fait || ![...geste.bases.values()].some((x) => x.length)) return;
      geste.fait = d;
      for (const [k, base] of geste.bases) ecrire(k, { notes: base.map((n) => deLignes(n, d)) });
      caseDe(geste.debut).dataset.tiree = '';          // la note tirée se lit, même en case étroite
    } else {
      const sous = document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-i]');
      if (!sous || !grille.contains(sous)) return;
      const debut = note?.debut ?? i;
      const j = Math.max(debut, Number(sous.dataset.i));
      for (const k of indices().slice(debut + 1)) {
        if (k <= j) {
          if (lePas(k).temps !== 'liaison') ecrire(k, { notes: [], temps: 'liaison', accent: false, glisse: false });
        } else {
          const { notes: n, temps, accent, glisse, velocite, niveaux, repetitions } = geste.t.avant.get(k);
          if (note && k < note.debut + note.n) { if (lePas(k).temps === 'liaison') ecrire(k, VIDE); }   // raccourcie
          else if (temps !== 'liaison' && lePas(k).temps === 'liaison') ecrire(k, { notes: n, temps, accent, glisse, velocite, niveaux, repetitions });
        }
      }
    }
    bientot();
  });
  const finGeste = (e) => {
    if (!geste) return;
    const { i, mode, t, note, ligne } = geste;
    const g = geste;
    geste = null;
    grille.querySelector('[data-tiree]')?.removeAttribute('data-tiree');
    grille.classList.remove('copie');
    // Option au moment de lâcher, comme dans le Finder : une copie ; le focus suit la note
    if (mode === 'choisir') {
      // sans glisser : ⌘ ajoute ou retire cette note, le bouton « Sélectionner » ne garde qu'elle
      if (g.bouge) viser(g.a, true);
      else if (e.type === 'pointerup') { if (!g.avecCmd) lot.poser(note ? [note.debut] : []); else if (note) lot.basculer(note.debut); }
    } else if (mode === 'deplacer') {
      if (e.type === 'pointerup') {
        if (g.dedans) { lacherPas(i); viser(i + decalerLot(g.d, e.altKey), true); } else choisir(i + decaler(g.prises, g.d, e.altKey), true, false);
      }
    } else if (mode) t.finir();
    else if (e.type === 'pointerup' && g.calme) { lacherPas(i); lot.poser(choix.plusieurs && note ? [note.debut] : []); }
    else if (e.type === 'pointerup') { choisir(i, false, false); basculer(i, ligne); }
    bientot();
  };
  m.ecouter(grille, 'pointerup', finGeste);
  m.ecouter(grille, 'pointercancel', finGeste);
  m.ecouter(grille, 'lostpointercapture', finGeste);
  const taille = new ResizeObserver(() => bientot());
  taille.observe(grille);
  m.ajouter(() => taille.disconnect());
  m.ecouter(grille, 'pointerleave', () => nommer(null));

  /* ---- le clavier ---- */
  // Un lot est choisi : la touche vaut pour lui. -> false si elle n'est pas pour lui
  function clavierDuLot(e) {
    const monter = (d) => surLot('Hauteur', (p) => ({ notes: p.notes.map((n) => borne(e.altKey ? n + d : e.shiftKey ? n + 12 * d : deLignes(n, d), 0, 127)) }));
    const suivant = (champ, max) => surLot(champ === 'niveaux' ? 'Niveau' : 'Répétitions', (_, premier) => { const v = ((premier[champ][0] ?? 0) + 1) % max; return { [champ]: [v, v, v, v] }; });
    const cote = (d) => { if (!e.altKey) return false; const fait = decalerLot(d); if (fait) viser(Math.min(...lot.cles), true); return true; };
    const gestes = {
      ArrowUp: () => monter(1), ArrowDown: () => monter(-1), ArrowLeft: () => cote(-1), ArrowRight: () => cote(1),
      Delete: effacerLot, Backspace: effacerLot, Enter: () => lot.vider(),
      a: () => surLot('Accent', (_, premier) => ({ accent: !premier.accent })),
      g: () => surLot('Glissé', (_, premier) => ({ glisse: !premier.glisse })),
      v: () => suivant('niveaux', 4), r: () => suivant('repetitions', 4),
      f: () => surLot('Condition', (_, premier) => ({ condition: (premier.condition + 1) % 3 })),
      '<': () => surLot('Décalage', (p) => ({ decalage: p.decalage - 1 })), '>': () => surLot('Décalage', (p) => ({ decalage: p.decalage + 1 })),
    };
    const f = gestes[e.key.length === 1 ? e.key.toLowerCase() : e.key];
    return Boolean(f) && f() !== false;
  }
  m.ecouter(grille, 'keydown', (e) => {
    const c = e.target.closest('[data-i]');
    if (!c || !pret(ctx)) return;
    const i = Number(c.dataset.i);
    if (e.metaKey && !e.altKey && e.key.toLowerCase() === 'd') {
      e.preventDefault();
      if (e.repeat) return;
      if (lot.n) { doublerLot(); return; }
      const note = noteDe(i);
      if (!note) return;
      if (note.debut + 2 * note.n > longueur()) ctx.dire('Pas la place de copier cette note juste après\u00a0: la boucle s’arrête là.');
      else choisir(i + decaler([note], note.n, true), true);
      return;
    }
    if (e.metaKey || e.ctrlKey) return;
    if (e.shiftKey && !e.altKey && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {      // Maj et flèches : le lot s'étend
      e.preventDefault();
      const vers = borne(i + (e.key === 'ArrowLeft' ? -1 : 1), 0, longueur() - 1);
      const de = lot.depuis(i);
      lacherPas(vers);
      viser(vers, true);
      lot.etendre(de, notesEntre(de, vers));
      return;
    }
    if (lot.n && clavierDuLot(e)) { e.preventDefault(); return; }
    if (e.altKey) {                                    // Option et flèches : la note change de place, le focus la suit
      const demi = { ArrowUp: 1, ArrowDown: -1 }[e.key];
      if (demi) { e.preventDefault(); transposer(i, (n) => n + demi); return; }
      const [note, d] = [noteDe(i), { ArrowLeft: -1, ArrowRight: 1 }[e.key]];
      if (!d) return;
      e.preventDefault();
      if (note) choisir(i + decaler([note], d), true);
      return;
    }
    const n = longueur();
    const aller = (k) => choisir(borne(k, 0, n - 1), true);
    const gestes = {
      ArrowLeft: () => aller(i - 1), ArrowRight: () => aller(i + 1),
      PageUp: () => aller(i - 32), PageDown: () => aller(i + 32), Home: () => aller(0), End: () => aller(n - 1),
      ArrowUp: () => transposer(i, (x) => (e.shiftKey ? x + 12 : deLignes(x, 1))), ArrowDown: () => transposer(i, (x) => (e.shiftKey ? x - 12 : deLignes(x, -1))),
      Enter: () => { choisir(i); basculer(i); }, ' ': () => { choisir(i); basculer(i); },
      Delete: () => unPas(i, 'Retirer le pas', VIDE), Backspace: () => unPas(i, 'Retirer le pas', VIDE),
      ...(direct ? {} : { Escape: () => fermerPas() }),
      e: () => choisir(i, false, true),
      l: () => lier(i),
      a: () => unPas(i, 'Accent', { accent: !lePas(i).accent }),
      g: () => unPas(i, 'Glissé', { glisse: !lePas(i).glisse }),
      v: () => cycle(i, 'niveaux', 4),
      r: () => cycle(i, 'repetitions', 4),
      f: () => unPas(i, 'Condition', { condition: (lePas(i).condition + 1) % 3 }),
      '<': () => unPas(i, 'Décalage', { decalage: lePas(i).decalage - 1 }),
      '>': () => unPas(i, 'Décalage', { decalage: lePas(i).decalage + 1 }),
    };
    const f = gestes[e.key.length === 1 ? e.key.toLowerCase() : e.key];
    if (!f) return;                                    // une note jouée au clavier du Mac laisse le lot tel quel
    e.preventDefault();
    lot.vider();
    f();
  });

  /* ---- « Écrire en jouant » + touche jouée = note du pas (accord jusqu'à 4 tant que les touches sont tenues) ---- */
  if (!direct) m.ajouter(notes.sur((ev) => {
    if (ev.type === 'off') {
      if (!saisie) return;
      saisie.tenues.delete(ev.note);
      if (!saisie.tenues.size) { saisie.t.finir(); saisie = null; }
      return;
    }
    const i = choix.pas;
    if (!ecoute || i === null || piste > 2 || choix.piste !== piste || !pret(ctx) || i >= longueur() || !lePas(i)) return;
    // Pendant la lecture, les notes venues de la machine peuvent être celles de la séquence (OUT = SEQ).
    if (ev.source === 'fm1' && karma.etat.transport.joue) return;
    if (!saisie || saisie.i !== i) {
      saisie?.t.finir();
      saisie = { i, tenues: new Set(), notes: new Set(), t: transaction(ctx, `Saisie (pas ${i + 1})`, piste, [i]) };
    }
    saisie.tenues.add(ev.note);
    saisie.notes.add(ev.note);
    if (saisie.tenues.size === 1) saisie.notes = new Set([ev.note]);
    ecrire(i, {
      notes: [...saisie.notes].slice(0, 4).toSorted((a, b) => a - b), temps: 'note',
      velocite: ev.vel, ...(lePas(i).temps === 'silence' ? { accent: false, glisse: false } : {}),
    });
    bientot();
  }));

  /* ---- le pas choisi en détail ---- */
  const ins = {};
  let reglage = null;
  const enCours = () => {
    const i = choix.pas;
    return i !== null && piste < 3 && i < longueur() && lePas(i) ? i : null;
  };
  const debuter = (libelle) => { reglage ??= transaction(ctx, `${libelle} (pas ${choix.pas + 1})`, piste, [choix.pas]); };
  let verrouEcrit = null;
  const conclure = () => { reglage?.finir(verrouEcrit); reglage = null; verrouEcrit = null; };
  const champ = (texte, controle) => h('label', {}, h('span', {}, texte), ...(controle.val ? [controle.val] : []), controle);
  // Sans note sur le pas : grisés, la raison au survol. Le champ désactivé laisse passer la souris à son libellé.
  const grises = (pourquoi) => {
    for (const k of ['velocite', 'niveau', 'rat']) {
      ins[k].disabled = Boolean(pourquoi);
      const l = ins[k].parentElement;
      etatBulle(l, pourquoi);
    }
    for (const b of [ins.accent, ins.glisse]) {
      griser(b, pourquoi);
      etatBulle(b, pourquoi);
    }
  };
  // La valeur d’un curseur, écrite à côté (le curseur la dit déjà aux lecteurs d’écran).
  const chiffre = () => h('span', { class: 'sq-val', 'aria-hidden': 'true' });
  const liste = (libelle, textes, appliquer) => {
    const s = h('select', { class: 'sel-nat' }, ...textes.map((t, k) => h('option', { value: k }, t)));
    s.addEventListener('change', () => { const i = enCours(); if (i !== null) unPas(i, libelle, appliquer(Number(s.value))); });
    return s;
  };
  const curseur = (libelle, min, max, appliquer) => {
    const c = h('input', { type: 'range', min, max, step: 1 });
    c.val = chiffre();
    c.addEventListener('input', () => { const i = enCours(); if (i === null) return; debuter(libelle); ecrire(i, appliquer(Number(c.value))); bientot(); });
    c.addEventListener('change', conclure);
    return c;
  };
  const bascule = (libelle, appliquer) => h('button', {
    type: 'button', class: 'btn mini',
    onclick: (e) => { const i = enCours(); if (i !== null && !e.currentTarget.ariaDisabled) unPas(i, libelle, appliquer(lePas(i))); },
  }, libelle);
  ins.titre = h('b', { class: 'sq-quoi' });
  ins.velocite = curseur('Vélocité', 1, 127, (v) => ({ velocite: v }));
  ins.niveau = liste('Niveau', NIVEAUX.map((x) => NOMS_NIVEAUX[x]), (v) => ({ niveaux: [v, v, v, v] }));
  ins.rat = liste('Répétitions', ['×1', '×2', '×3', '×4'], (v) => ({ repetitions: [v, v, v, v] }));
  ins.decalage = curseur('Décalage', -32, 31, (v) => ({ decalage: v }));
  ins.condition = liste('Condition', CONDITIONS.map((_, k) => NOMS_CONDITIONS[k]), (v) => ({ condition: v }));
  ins.accent = bascule('Accent', (p) => ({ accent: !p.accent }));
  ins.glisse = bascule('Glissé', (p) => ({ glisse: !p.glisse }));
  ins.liaison = bascule('Liaison', (p) => (p.temps === 'liaison' ? VIDE : { notes: [], temps: 'liaison' }));
  ins.ecoute = h('button', {
    type: 'button', class: 'btn mini sq-ecoute', 'aria-pressed': 'false', onclick: () => ecouter(!ecoute),
  }, 'Écrire en jouant');
  function ecouter(oui) {
    if (oui === ecoute) return;
    ecoute = oui;
    if (!oui) { saisie?.t.finir(); saisie = null; }
    ins.ecoute.setAttribute('aria-pressed', oui);
    bientot();
  }
  ins.verrous = h('span', { class: 'sq-verrous' });
  ins.ajout = h('select', { class: 'sel-nat', 'aria-label': 'Ajouter un verrou de paramètre' });
  ins.ajout.addEventListener('change', () => {
    const i = enCours();
    const id = Number(ins.ajout.value);
    ins.ajout.value = '';
    if (i !== null) unPas(i, 'Ajouter un verrou', { verrous: { [id]: laPiste().params[id] } });
  });
  const panneau = h('div', { class: 'sq-champs' }, ins.titre, champ('Vélocité', ins.velocite), champ('Niveau', ins.niveau),
    champ('Répétitions', ins.rat), champ('Décalage', ins.decalage), champ('Condition', ins.condition),
    ins.accent, ins.glisse, ins.liaison, ins.ecoute, ins.verrous, ins.ajout,
    h('button', { type: 'button', class: 'btn mini sq-fermer', onclick: () => fermerPas() }, 'Fermer le pas'));
  inspecteur.append(panneau);
  for (const [el, id] of [[ins.velocite, 'velocite'], [ins.niveau, 'niveau'], [ins.rat, 'repetitions'], [ins.decalage, 'decalage'], [ins.condition, 'condition']]) lierBulle(el.parentElement, `pas-${id}`, { bouton: false });
  for (const [el, id] of [[ins.accent, 'accent'], [ins.glisse, 'glisse'], [ins.liaison, 'liaison'], [ins.ecoute, 'ecrire'], [ins.ajout, 'verrou']]) lierBulle(el, `pas-${id}`, { bouton: false });
  function fermerPas() {
    const i = choix.pas;
    const dedans = inspecteur.contains(document.activeElement);
    detail = false;
    ecouter(false);
    choix.choisirPas(null);
    if (dedans && i !== null) caseDe(i)?.focus();
    bientot();
  }
  m.ecouter(inspecteur, 'keydown', (e) => { if (e.key === 'Escape') { e.preventDefault(); fermerPas(); } });

  const nomParam = (id) => ctx.cat.param('piste', id, undefined, piste)?.nom ?? karma.desc(piste, id)?.label ?? `Paramètre ${id}`;
  const texteParam = (id, v) => {
    const entree = ctx.cat.param('piste', id, undefined, piste);
    const r = entree ? ctx.cat.format(entree, v) : { texte: String(v), unite: '' };
    return `${r.texte} ${r.unite}`.trim();
  };
  let verrousVus = '';
  let ajoutVu = '';

  function dessinerInspecteur() {
    const i = enCours();
    if (i === null) return;
    const p = lePas(i);
    ins.titre.textContent = `Pas ${i + 1} : ${p.temps === 'silence' ? 'vide' : p.temps === 'liaison' ? 'liaison' : p.notes.map(nomNote).join(' ')}`;
    const poser = (c, v) => { if (document.activeElement !== c || !reglage) c.value = String(v); };
    poser(ins.velocite, p.velocite);
    poser(ins.niveau, p.niveaux[0]);
    poser(ins.rat, p.repetitions[0]);
    poser(ins.decalage, p.decalage);
    poser(ins.condition, p.condition);
    poserTexte(ins.velocite.val, p.velocite);
    poserTexte(ins.decalage.val, signe(p.decalage));
    grises(p.temps === 'note' ? '' : p.temps === 'liaison' ? PROLONGE : SANS_NOTE);
    ins.accent.setAttribute('aria-pressed', p.accent);
    ins.glisse.setAttribute('aria-pressed', p.glisse);
    ins.liaison.setAttribute('aria-pressed', p.temps === 'liaison');
    const cle = `${piste}.${i}.${Object.keys(p.verrous)}`;
    if (cle !== verrousVus) {
      verrousVus = cle;
      ins.verrous.replaceChildren(...Object.entries(p.verrous).map(([id]) => {
        const n = Number(id);
        const d = karma.desc(piste, n);
        const c = h('input', { type: 'range', min: d.min, max: d.max, 'aria-label': `Verrou ${nomParam(n)}`, 'data-verrou': n });
        c.addEventListener('input', () => { debuter('Verrou'); verrouEcrit = ecrire(choix.pas, { verrous: { [n]: Number(c.value) } }); bientot(); });
        c.addEventListener('change', conclure);
        return h('span', { class: 'sq-puce' }, h('span', {}, nomParam(n)), c, h('output', {}),
          h('button', { type: 'button', class: 'btn mini', 'aria-label': `Retirer le verrou ${nomParam(n)}`, onclick: () => unPas(choix.pas, 'Retirer un verrou', { verrous: { [n]: null } }) }, '×'));
      }));
    }
    for (const puce of ins.verrous.children) {
      const c = puce.querySelector('input');
      const n = Number(c.dataset.verrou);
      poser(c, p.verrous[n]);
      puce.querySelector('output').textContent = texteParam(n, p.verrous[n]);
    }
    const cleAjout = `${piste}.${laPiste().moteur}`;
    if (cleAjout !== ajoutVu) {
      ajoutVu = cleAjout;
      const { pCount } = karma.etat.machine;
      const exclus = new Set([0, 29, 30, 31, 32]);
      ins.ajout.replaceChildren(h('option', { value: '' }, '+ Verrou de paramètre…'),
        ...Array.from({ length: pCount }, (_, id) => id)
          .filter((id) => {
            const d = karma.desc(piste, id);
            return !exclus.has(id) && d && d.max > d.min && !['MUTE', 'PAN'].includes(d.label)
              && ctx.cat.param('piste', id, undefined, piste)?.type !== 'inutilisé';
          })
          .map((id) => h('option', { value: id }, nomParam(id))));
    }
  }

  /* ---- abonnements ---- */
  m.ajouter(karma.sur('change', (c) => {
    if (c.portee === 'pas') { if (c.piste === piste) { if (c.origine === 'histoire') lot.vider(); bientot(); } return; }
    if (c.portee === 'param' && c.piste !== piste) return;
    if (c.portee === 'connexion') forme = '';
    if (c.portee === 'transport') { direInfo?.(); if (!c.valeur.joue) { caseDe(tete)?.classList.remove('tete'); tete = null; } if (!pret(ctx)) return; }
    bientot();
  }));
  m.ecouter(choix, 'change', (e) => {
    if (e.detail?.quoi === 'piste' && !direct) {
      conclure();
      ecouter(false);
      piste = choix.piste;
      forme = '';
      verrousVus = '';
      ajoutVu = '';
    }
    if (e.detail?.quoi === 'pas') { conclure(); if (choix.pas !== null) focus = choix.pas; else if (ecoute) ecouter(false); }
    bientot();
  });
  function poserTete(i) {
    if (i === tete) return;
    if (tete !== null) caseDe(tete)?.classList.remove('tete');
    tete = i;
    if (tete !== null) caseDe(tete)?.classList.add('tete');
  }
  if (!direct) suivreJumeau(ctx, 'etat', (e) => poserTete(e.joue && piste < 3 ? e.pas[piste] : null), m);
  rendre();

  return { tete: poserTete, detruire() { conclure(); saisie?.t.finir(); m.finir(); el.remove(); } };
}
