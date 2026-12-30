// SPDX-License-Identifier: GPL-3.0-only
// La piste de batterie : 16 voies nommées, les seuls pas de la boucle, niveaux de frappe et répétitions.
import { CONDITIONS, NIVEAUX, PISTE_BATTERIE as T, VOIES_BATTERIE } from '../karma.js';
import {
  COULEURS, borne, dire, feuille, h, menage, notesDe, planifier, popoverAncre, pret, reglagesSequence, suivreJumeau, transaction,
} from './jeu-commun.js';
import { court, lier, siCoupe } from './bulle.js';
import { poserTexte } from '../texte.js';
import { LIGNES, enMarche, reprendre } from './pave.js';
import { caseProche, consigne, creerLot, direEnPhrases, saut } from './plusieurs.js';

const NOMS_NIVEAUX = ['Normal', 'Ghost', 'Doux', 'Fort'];
const NOMS_CONDITIONS = ['Toujours', 'Remplissage seulement', 'Hors remplissage'];
const OUTILS = [['poser', 'Poser'], ['niveau', 'Niveau'], ['rat', 'Répétitions'], ['plusieurs', 'Sélectionner']];
const cle = (v, i) => `${v}.${i}`;                  // une case : son, pas
const casier = (c) => c.split('.').map(Number);
const INVITATION = 'Clique dans une case pour poser une frappe, glisse pour en poser plusieurs. Glisse une frappe pour la déplacer (avec Option : la copier)';
// `direct` (le séquenceur en direct, sequenceur.js) : toujours visible, les 16 sons d'un seul bloc dans l'ordre
// `ordre`, outils de ligne au survol ; la tête de lecture est donnée
// par l'appelant (`tete(i)`).
export function monter(racine, ctx, { direct = false, ordre = VOIES_BATTERIE.map((_, v) => v) } = {}) {
  feuille(new URL('./sequence.css', import.meta.url));
  feuille(new URL('./batterie.css', import.meta.url));
  const { karma, choix } = ctx;
  const m = menage();
  const notes = notesDe(ctx);
  let outil = 'poser';
  let focus = { v: 0, i: 0 };
  let geste = null;
  let tete = null;
  let forme = 0;
  let detail = false;           // les réglages du pas choisi sont demandés

  const info = h('span', { class: 'sq-info' });
  const outils = h('span', { class: 'bt-outils', role: 'group', 'aria-label': 'Ce que fait le clic' },
    ...OUTILS.map(([k, t]) => h('button', { type: 'button', class: 'btn mini', 'data-outil': k, onclick: () => { if (k !== 'plusieurs') outil = k; choix.choisirPlusieurs(k === 'plusieurs' && !choix.plusieurs); marquerOutil(); } }, t)));
  lier(outils.querySelector('[data-outil="plusieurs"]'), 'plusieurs', { bouton: false });
  const effacer = h('button', { type: 'button', class: 'btn mini sq-effacer', onclick: effacerTout }, 'Effacer la séquence');
  const grille = h('div', { class: 'bt-grille', role: 'grid', 'aria-label': 'Séquence de batterie' });
  const bas = h('div', { class: 'sq-champs bt-bas', popover: 'manual', role: 'dialog', 'aria-label': 'Réglages du pas choisi' });
  const voirReglages = h('button', {
    type: 'button', class: 'btn mini bt-voir', 'aria-pressed': 'false',
    onclick: () => voirReglages.setAttribute('aria-pressed', el.classList.toggle('regle')),
  }, 'Réglages');
  const el = h('section', { class: 'bt', 'aria-label': 'Batterie' });
  const reglages = direct ? null : reglagesSequence(ctx, T, [['piste', 29], ['piste', 30], ['piste', 31], ['global', 99], ['global', 100], ['global', 102]], el);
  const titre = h('h2', {}, 'Séquence batterie');
  if (direct) {
    el.classList.add('bt-direct');
    el.append(grille);
  } else el.append(h('header', {}, titre, lier(titre, 'sequence-batterie'), info, outils, voirReglages, effacer), reglages.zone, bas, grille);
  el.style.setProperty('--trk', COULEURS[T]);
  racine.append(el);
  const marquerOutil = () => outils.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.outil === (choix.plusieurs ? 'plusieurs' : outil)));
  marquerOutil();


  const laPiste = () => karma.etat.pistes[T];
  const longueur = () => borne(laPiste()?.params[29] ?? 16, 1, karma.etat.machine?.nstep ?? 64);
  const lePas = (i) => laPiste()?.pas[i];
  const caseDe = (v, i) => grille.querySelector(`[data-v="${v}"][data-i="${i}"]`);
  const tous = () => Array.from({ length: longueur() }, (_, i) => i);

  /* ---- plusieurs frappes à la fois ---- */
  const lot = creerLot(ctx, m, {
    grille, direct, piste: () => T, mot: ['frappe', 'frappes'], redessiner: () => bientot(),
    tout: () => frappesEntre([0, 0], [ordre.length - 1, longueur() - 1]),
    donner: () => viserLot(),
  });
  // Les frappes du rectangle, par rang de ligne et pas.
  const frappesEntre = ([r0, i0], [r1, i1]) => ordre.slice(Math.min(r0, r1), Math.max(r0, r1) + 1)
    .flatMap((v) => tous().slice(Math.min(i0, i1), Math.max(i0, i1) + 1).filter((i) => lePas(i)?.voies[v].actif).map((i) => cle(v, i)));

  function construire() {
    const n = longueur();
    if (n === forme) return;
    const avaitFocus = grille.contains(document.activeElement);
    forme = n;
    focus.i = borne(focus.i, 0, n - 1);
    grille.style.setProperty('--pas', n);
    const entete = () => h('div', { class: 'bt-rangee bt-num', 'aria-hidden': 'true' }, h('span'),
      ...tous().map((i) => h('span', { class: i % 4 === 0 ? 'temps' : '' }, i % 4 === 0 ? String(i + 1) : '')));
    const nomVoie = (voie, v) => {
      const b = h('button', {
        type: 'button', class: 'bt-voie', 'data-voie': v, role: 'rowheader', 'aria-label': `${voie.nom} : écouter et choisir`,
        onclick: () => ecouter(v),
      }, voie.nom);
      siCoupe(b);
      return b;
    };
    const outil = (voie, texte, nom, f) => h('button', { type: 'button', class: 'bt-outil', 'aria-label': `${voie.nom} : ${nom}`, 'data-bulle': nom[0].toUpperCase() + nom.slice(1), onclick: f }, texte);
    const tete_ = (voie, v) => (direct
      ? h('div', { class: 'bt-tete-ligne' }, nomVoie(voie, v), h('span', { class: 'bt-ligne-outils' },
        ...[4, 2, 1].map((pas) => outil(voie, String(pas), pas === 1 ? 'remplir tous les pas' : `remplir tous les ${pas} pas`, () => remplir(v, pas))),
        outil(voie, 'Vider', 'vider la ligne', () => vider(v))))
      : nomVoie(voie, v));
    const rangee = (voie, v) => h('div', { class: 'bt-rangee', role: 'row' },
      tete_(voie, v),
      ...tous().map((i) => h('div', {
        role: 'gridcell', class: 'bt-case', 'data-v': v, 'data-i': i, tabindex: v === focus.v && i === focus.i ? 0 : -1,
      })));
    // Deux moitiés de 8 voies : côte à côte quand la zone est basse, l'une sous l'autre quand elle est haute.
    grille.replaceChildren(...(direct ? [ordre] : [ordre.slice(0, 8), ordre.slice(8)]).map((lot) => h('div', { class: 'bt-moitie', role: 'rowgroup' },
      entete(), ...lot.map((v) => rangee(VOIES_BATTERIE[v], v)))));
    if (avaitFocus) caseDe(focus.v, focus.i)?.focus();
  }

  const entre = (x, a, b) => x >= Math.min(a, b) && x <= Math.max(a, b);
  const dansZone = (v, i) => { const [w, j] = casier(geste.a); return entre(ordre.indexOf(v), ordre.indexOf(geste.de.v), ordre.indexOf(w)) && entre(i, geste.de.i, j); };
  function dessiner(c) {
    const v = Number(c.dataset.v);
    const i = Number(c.dataset.i);
    const f = lePas(i)?.voies[v];
    const on = Boolean(f?.actif);
    const ici = cle(v, i);
    const elu = lot.a(ici);
    c.className = `bt-case${i % 4 === 0 ? ' temps' : ''}${i % 16 === 0 ? ' mesure' : ''}${on ? ` on n${f.niveau}` : ''}${tete === i ? ' tete' : ''}${choix.pas === i ? ' choisi' : ''}${elu ? ' elu' : ''}${geste?.cibles ? `${geste.cibles.has(ici) ? ' cible' : ''}${geste.prises.includes(ici) ? ' tenue' : ''}` : ''}${geste?.choisir && geste.bouge && dansZone(v, i) ? ' zone' : ''}`;
    c.textContent = on && f.repetitions ? String(f.repetitions + 1) : '';
    c.setAttribute('aria-label', `${VOIES_BATTERIE[v].nom}, pas ${i + 1} : ${!on ? 'vide' : `frappe, niveau ${NOMS_NIVEAUX[f.niveau].toLowerCase()}${f.repetitions ? `, ${f.repetitions + 1} répétitions` : ''}`}`);
    if (elu) c.setAttribute('aria-label', `${c.getAttribute('aria-label')}, sélectionnée`);
    c.setAttribute('aria-selected', elu || on);
  }

  function rendre() {
    el.hidden = !direct && choix.piste !== T;
    grille.inert = !pret(ctx);
    if (!pret(ctx)) { detail = false; choix.choisirPas(null); grille.querySelectorAll('.choisi').forEach((c) => c.classList.remove('choisi')); }
    if (el.hidden || !pret(ctx)) { popoverAncre(bas, false); if (!direct) direInfo(); return; }
    construire();
    lot.garder((c) => { const [v, i] = casier(c); return i < longueur() && Boolean(lePas(i)?.voies[v].actif); });
    grille.querySelectorAll('.bt-case').forEach(dessiner);
    if (tous().some((i) => lePas(i)?.voies.some((x) => x.actif))) delete grille.dataset.vide;
    else grille.dataset.vide = INVITATION;
    grille.querySelectorAll('.bt-voie').forEach((b) => b.classList.toggle('choisie', Number(b.dataset.voie) === choix.voie));
    marquerGenerees();
    if (direct) return;
    reglages.ajuster();
    dessinerBas();
    const i = enCours();
    popoverAncre(bas, detail && i !== null, i === null ? null : caseDe(0, i), el);
    marquerOutil();
    direInfo();
  }
  function direInfo() {
    poserTexte(effacer, lot.n ? `Effacer ${lot.n > 1 ? `les ${lot.mots}` : 'la frappe'}` : 'Effacer la séquence');
    direEnPhrases(info, consigne(ctx) ?? [`Boucle de ${longueur()} pas`, ...(karma.etat.transport.joue ? [ctx.miroir?.cale ? '· en lecture' : '· tête de lecture approximative'] : [])]);
  }
  const bientot = planifier(rendre);

  // Les lignes que le générateur écrit : marquées tant qu'il est en marche.
  function marquerGenerees() {
    const marche = enMarche(ctx);
    for (const v of LIGNES) {
      const b = grille.querySelector(`[data-voie="${v}"]`);
      if (!b || b.classList.contains('generee') === marche) continue;
      b.classList.toggle('generee', marche);
      if (marche) court(b, 'Écrite par le générateur à chaque tour. Dès que tu y poses ou retires une frappe, il se coupe et le rythme reste.');
      else { delete b.dataset.bulle; b.removeAttribute('aria-description'); }
    }
  }

  function ecouter(v) {
    choix.choisirVoie(v);
    const { note } = VOIES_BATTERIE[v];
    notes.jouer(note, 100, T);
    setTimeout(() => notes.lacher(note, T), 180);
    bientot();
  }

  const frapper = (v, i, champs) => { if (!lePas(i)) return; reprendre(ctx, T, v); karma.reglerPasBatterie(i, v, champs).catch(dire(ctx)); };

  function remplir(v, pas) {
    if (!pret(ctx)) return;
    const t = transaction(ctx, `Remplir tous les ${pas} pas (${VOIES_BATTERIE[v].nom})`, T, tous());
    for (const i of tous()) if (i % pas === 0 && !lePas(i)?.voies[v].actif) frapper(v, i, { actif: true, niveau: 0, repetitions: 0 });
    t.finir();
    bientot();
  }
  function vider(v) {
    if (!pret(ctx)) return;
    const t = transaction(ctx, `Vider la ligne (${VOIES_BATTERIE[v].nom})`, T, tous());
    for (const i of tous()) if (lePas(i)?.voies[v].actif) frapper(v, i, { actif: false, niveau: 0, repetitions: 0 });
    t.finir();
    bientot();
  }
  const frappeDe = (cle) => { const [v, i] = casier(cle); const x = lePas(i)?.voies[v]; return x?.actif ? { actif: true, niveau: x.niveau, repetitions: x.repetitions } : { actif: false, niveau: 0, repetitions: 0 }; };
  // `d` = [lignes, pas], ramené à ce qui tient dans la grille pour toutes les frappes.
  const bornerLot = (cles, [dv, di]) => {
    const [rangs, pas] = [cles.map((c) => ordre.indexOf(casier(c)[0])), cles.map((c) => casier(c)[1])];
    return [borne(dv, -Math.min(...rangs), ordre.length - 1 - Math.max(...rangs)), borne(di, -Math.min(...pas), longueur() - 1 - Math.max(...pas))];
  };
  const decalee = (c, [dv, di]) => { const [v, i] = casier(c); return cle(ordre[ordre.indexOf(v) + dv], i + di); };
  // Des frappes changent de place d'un bloc ; celles qu'elles recouvrent prennent la place libérée. `copie` : les originales
  // restent, ce qui est recouvert disparaît. Une seule annulation. -> le déplacement fait, ou null
  function decaler(cles, voulu, copie) {
    if (!cles.length) return null;
    const d = bornerLot(cles, voulu);
    if (!d[0] && !d[1]) return null;
    const parOrdre = (a, b) => { const [[v, i], [w, j]] = [casier(a), casier(b)]; return ordre.indexOf(v) - ordre.indexOf(w) || i - j; };
    const pris = cles.toSorted(parOrdre);
    const venue = new Map(pris.map((c) => [decalee(c, d), c]));      // case -> celle dont elle prend la frappe
    if (!copie) {
      const couvertes = [...venue.keys()].filter((c) => !pris.includes(c));
      pris.filter((c) => !venue.has(c)).forEach((c, x) => venue.set(c, couvertes[x]));
    }
    const apres = [...venue].map(([c, de]) => [...casier(c), frappeDe(de), frappeDe(c)]).filter(([, , a, b]) => JSON.stringify(a) !== JSON.stringify(b));
    const quoi = copie ? 'Copier' : 'Déplacer';
    const t = transaction(ctx, `${quoi} (${pris.length > 1 ? `${pris.length} frappes` : VOIES_BATTERIE[casier(pris[0])[0]].nom})`, T, [...new Set(apres.map(([, i]) => i))]);
    for (const [v, i, f] of apres) frapper(v, i, f);
    t.finir();
    bientot();
    return d;
  }

  /* ---- le lot entier, une seule annulation ---- */
  function decalerLot(voulu, copie = false) {
    const cles = [...lot.cles];
    const d = decaler(cles, voulu, copie);
    if (d) lot.poser(cles.map((c) => decalee(c, d)));
    return d;
  }
  function surLot(libelle, change) {
    const cles = [...lot.cles].map(casier);
    const premiere = lePas(cles[0][1]).voies[cles[0][0]];
    const t = transaction(ctx, `${libelle} ${lot.mots}`, T, [...new Set(cles.map(([, i]) => i))]);
    const voulu = change(premiere);
    for (const [v, i] of cles) frapper(v, i, voulu);
    t.finir();
    bientot();
  }
  function effacerLot() { surLot('Effacer', () => ({ actif: false, niveau: 0, repetitions: 0 })); lot.vider(); }
  // Juste après : un temps, une mesure… plus loin, pour retomber en rythme.
  function doublerLot() {
    const pas = [...lot.cles].map((c) => casier(c)[1]);
    const [de, a] = [Math.min(...pas), Math.max(...pas) + 1];
    const d = saut(a - de);
    if (a + d > longueur()) { ctx.dire(`Pas la place de copier ${lot.n > 1 ? 'ces frappes' : 'cette frappe'} juste après\u00a0: la boucle s’arrête là.`); return; }
    if (decalerLot([0, d], true)) viserLot();
  }
  const viserLot = () => { const [v, i] = casier([...lot.cles][0]); viser(v, i, true); };

  function appliquer(v, i, quoi, valeur) {
    const f = lePas(i)?.voies[v];
    if (!f) return;
    if (quoi === 'poser') frapper(v, i, valeur ? { actif: true } : { actif: false, niveau: 0, repetitions: 0 });
    else if (quoi === 'niveau') frapper(v, i, { actif: true, niveau: f.actif ? (f.niveau + 1) % NIVEAUX.length : 0 });
    else frapper(v, i, { actif: true, repetitions: f.actif ? (f.repetitions + 1) % 4 : 1 });
    bientot();
  }
  function unGeste(v, i, quoi) {
    if (!pret(ctx) || !lePas(i)) return;
    const t = transaction(ctx, `${VOIES_BATTERIE[v].nom}, pas ${i + 1}`, T, [i]);
    appliquer(v, i, quoi, !lePas(i).voies[v].actif);
    t.finir();
  }

  m.ecouter(grille, 'contextmenu', (e) => e.preventDefault());
  m.ecouter(grille, 'pointerdown', (e) => {
    const c = e.target.closest('.bt-case');
    if (!c || !pret(ctx)) return;
    e.preventDefault();
    const v = Number(c.dataset.v);
    const i = Number(c.dataset.i);
    viser(v, i, true);
    if (!lePas(i)) return;
    let calme = false;                                 // un lot est choisi : ce clic, ailleurs, ne fait que désélectionner
    if (e.button === 0 && (direct || !e.shiftKey)) {
      const ici = cle(v, i);
      if (e.metaKey || (choix.plusieurs && !lot.a(ici))) {       // choisir : rien ne s'écrit ; avec ⌘, en plus de ce qui l'est déjà
        lacherPas();
        grille.setPointerCapture(e.pointerId);
        geste = { choisir: true, de: { v, i }, a: ici, plus: e.metaKey ? [...lot.cles] : [], avecCmd: e.metaKey, bouge: false };
        return;
      }
      if (lot.a(ici)) { lacherPas(); grille.setPointerCapture(e.pointerId); geste = { de: { v, i }, vers: c, prises: [...lot.cles], dedans: true }; return; }
      calme = lot.n > 0;
      lot.vider();
      if (calme && (!lePas(i).voies[v].actif || (outil !== 'poser' && !e.altKey))) return;
    } else lot.vider();
    const quoi = e.button === 2 ? 'niveau' : !direct && e.altKey ? 'rat' : outil;
    if (!direct && e.shiftKey) { ouvrirPas(i); return; }
    detail = false;
    grille.setPointerCapture(e.pointerId);
    // une frappe déjà là : glissée, elle se déplace (Option : elle se copie) ; lâchée sur place, elle est retirée (Option : répétitions)
    if ((quoi === 'poser' || (quoi === 'rat' && e.altKey)) && e.button === 0 && lePas(i).voies[v].actif) { geste = { de: { v, i }, vers: c, quoi, calme, prises: [cle(v, i)] }; return; }
    geste = { quoi, valeur: !lePas(i).voies[v].actif, t: transaction(ctx, `Frappes (${VOIES_BATTERIE[v].nom})`, T, tous()), vus: new Set([cle(v, i)]) };
    appliquer(v, i, quoi, geste.valeur);
  });
  m.ecouter(grille, 'pointermove', (e) => {
    if (!geste) return;
    if (geste.choisir) {
      const p = caseProche(grille, e);
      const ici = p && cle(Number(p.dataset.v), Number(p.dataset.i));
      if (!p || ici === geste.a) return;
      Object.assign(geste, { a: ici, bouge: true });
      const [v, i] = casier(ici);
      const de = [ordre.indexOf(geste.de.v), geste.de.i];
      const prises = frappesEntre(de, [ordre.indexOf(v), i]);
      if (geste.plus.length) lot.poser([...geste.plus, ...prises]); else lot.etendre(de, prises);
      bientot();
      return;
    }
    const c = document.elementFromPoint(e.clientX, e.clientY)?.closest('.bt-case');
    if (!c || !grille.contains(c)) return;
    if (geste.de) {
      grille.classList.toggle('copie', e.altKey);
      if (c === geste.vers) return;
      geste.vers = c;
      geste.bouge = true;
      geste.d = bornerLot(geste.prises, ecart(geste));
      geste.cibles = new Set(geste.prises.map((x) => decalee(x, geste.d)));
      bientot();
      return;
    }
    const ici = cle(c.dataset.v, c.dataset.i);
    if (geste.vus.has(ici)) return;
    geste.vus.add(ici);
    appliquer(Number(c.dataset.v), Number(c.dataset.i), geste.quoi, geste.valeur);
  });
  // de la case prise à la case visée : [lignes, pas]
  const ecart = ({ de, vers }) => [ordre.indexOf(Number(vers.dataset.v)) - ordre.indexOf(de.v), Number(vers.dataset.i) - de.i];
  const finGeste = (e) => {
    const g = geste;
    geste = null;
    if (!g) return;
    if (g.choisir) {
      // sans glisser : ⌘ ajoute ou retire cette frappe, « Sélectionner » ne garde qu'elle
      const la = lePas(g.de.i)?.voies[g.de.v].actif ? [cle(g.de.v, g.de.i)] : [];
      if (g.bouge) viser(...casier(g.a), true);
      else if (e?.type === 'pointerup') { if (!g.avecCmd) lot.poser(la); else if (la.length) lot.basculer(la[0]); }
      bientot();
      return;
    }
    if (!g.de) { g.t.finir(); return; }
    grille.querySelectorAll('.cible, .tenue').forEach((c) => c.classList.remove('cible', 'tenue'));
    grille.classList.remove('copie');
    if (e?.type !== 'pointerup') return;
    bientot();
    if (!g.bouge) {
      if (g.dedans) lot.poser(choix.plusieurs ? [cle(g.de.v, g.de.i)] : []);
      else if (!g.calme) unGeste(g.de.v, g.de.i, g.quoi);
      return;
    }
    const d = (g.dedans ? decalerLot(ecart(g), e.altKey) : decaler(g.prises, ecart(g), e.altKey)) ?? [0, 0];
    viser(...casier(decalee(cle(g.de.v, g.de.i), d)), true);
  };
  m.ecouter(grille, 'pointerup', finGeste);
  m.ecouter(grille, 'pointercancel', finGeste);
  m.ecouter(grille, 'lostpointercapture', finGeste);

  function viser(v, i, donner) {
    caseDe(focus.v, focus.i)?.setAttribute('tabindex', '-1');
    focus = { v, i };
    const c = caseDe(v, i);
    c?.setAttribute('tabindex', '0');
    if (donner) c?.focus({ preventScroll: true });
  }
  const FLECHES = { ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [-1, 0], ArrowDown: [1, 0] };
  // Un lot est choisi : la touche vaut pour lui. -> false si elle n'est pas pour lui
  function clavierDuLot(e) {
    if (e.altKey && FLECHES[e.key]) { if (decalerLot(FLECHES[e.key])) viserLot(); return true; }
    const f = {
      Delete: effacerLot, Backspace: effacerLot, Enter: () => lot.vider(),
      v: () => surLot('Niveau :', (p) => ({ actif: true, niveau: (p.niveau + 1) % NIVEAUX.length })),
      r: () => surLot('Répétitions :', (p) => ({ actif: true, repetitions: (p.repetitions + 1) % 4 })),
    }[e.key.length === 1 ? e.key.toLowerCase() : e.key];
    f?.();
    return Boolean(f);
  }
  m.ecouter(grille, 'keydown', (e) => {
    const c = e.target.closest('.bt-case');
    if (!c) return;
    const v = Number(c.dataset.v);
    const i = Number(c.dataset.i);
    const n = longueur();
    if (e.metaKey && !e.altKey && e.key.toLowerCase() === 'd') {       // la même frappe au pas suivant
      e.preventDefault();
      if (!pret(ctx) || e.repeat) return;
      if (lot.n) { doublerLot(); return; }
      if (!lePas(i)?.voies[v].actif) return;
      if (i + 1 >= n) ctx.dire('Pas la place de copier cette frappe juste après\u00a0: la boucle s’arrête là.');
      else { decaler([cle(v, i)], [0, 1], true); viser(v, i + 1, true); }
      return;
    }
    if (e.metaKey || e.ctrlKey) return;
    const rang = ordre.indexOf(v);
    if (e.shiftKey && !e.altKey && FLECHES[e.key]) {   // Maj et flèches : le lot s'étend
      e.preventDefault();
      if (!pret(ctx)) return;
      const de = lot.depuis([rang, i]);
      const vers = [borne(rang + FLECHES[e.key][0], 0, ordre.length - 1), borne(i + FLECHES[e.key][1], 0, n - 1)];
      lacherPas();
      viser(ordre[vers[0]], vers[1], true);
      lot.etendre(de, frappesEntre(de, vers));
      return;
    }
    if (lot.n && pret(ctx) && clavierDuLot(e)) { e.preventDefault(); return; }
    if (e.altKey) {                                    // Option et flèches : la frappe change de place, le focus la suit
      const d = FLECHES[e.key];
      if (!d) return;
      e.preventDefault();
      const la = pret(ctx) && lePas(i)?.voies[v].actif && decaler([cle(v, i)], d);
      if (la) viser(...casier(decalee(cle(v, i), la)), true);
      return;
    }
    const aller = (dv, di) => viser(ordre[borne(rang + dv, 0, ordre.length - 1)], borne(i + di, 0, n - 1), true);
    const gestes = {
      ArrowLeft: () => aller(0, -1), ArrowRight: () => aller(0, 1), ArrowUp: () => aller(-1, 0), ArrowDown: () => aller(1, 0),
      Home: () => aller(0, -n), End: () => aller(0, n),
      ' ': () => unGeste(v, i, 'poser'), Enter: () => unGeste(v, i, 'poser'),
      v: () => unGeste(v, i, 'niveau'), r: () => unGeste(v, i, 'rat'),
      ...(direct ? {} : { s: () => ouvrirPas(i), e: () => ouvrirPas(i), Escape: () => fermerPas() }),
      Delete: () => { if (lePas(i)?.voies[v].actif) unGeste(v, i, 'poser'); },
    };
    const f = gestes[e.key.length === 1 ? e.key.toLowerCase() : e.key];
    if (!f) return;                                    // une note jouée au clavier du Mac laisse le lot tel quel
    e.preventDefault();
    lot.vider();
    f();
  });

  async function effacerTout() {
    if (!pret(ctx)) return;
    if (lot.n) { effacerLot(); return; }
    const ok = await ctx.confirmer({
      titre: 'Effacer la séquence de batterie ?',
      texte: `Les ${longueur()} pas de la boucle seront vidés (frappes, réglages de pas et verrous). Cmd+Z les ramène.`,
      ok: 'Effacer', danger: true,
    });
    if (!ok) return;
    const liste = tous();
    const t = transaction(ctx, 'Effacer la séquence de batterie', T, liste);
    const ecrits = [];
    for (const i of liste) {
      const p = lePas(i);
      if (!p) continue;
      p.voies.forEach((f, v) => { if (f.actif) frapper(v, i, { actif: false, niveau: 0, repetitions: 0 }); });
      const verrous = Object.fromEntries(Object.keys(p.verrous).map((id) => [id, null]));
      if (p.decalage || p.condition || Object.keys(verrous).length) ecrits.push(karma.reglerPas(T, i, { decalage: 0, condition: 0, verrous }).catch(dire(ctx)));
    }
    t.finir(ecrits.length && Promise.all(ecrits));
    bientot();
  }

  /* ---- le pas choisi : décalage et condition valent pour les 16 voies ---- */
  const quoi = h('b', { class: 'sq-quoi' });
  const decalage = h('input', { type: 'range', min: -32, max: 31 });
  const condition = h('select', { class: 'sel-nat' }, ...CONDITIONS.map((_, k) => h('option', { value: k }, NOMS_CONDITIONS[k])));
  const chiffre = h('span', { class: 'sq-val', 'aria-hidden': 'true' });
  const champs = h('span', { class: 'sq-champs' }, quoi, h('label', {}, h('span', {}, 'Décalage'), chiffre, decalage), h('label', {}, h('span', {}, 'Condition'), condition));
  lier(decalage.parentElement, 'pas-decalage', { bouton: false });
  lier(condition.parentElement, 'pas-condition', { bouton: false });
  champs.append(h('button', { type: 'button', class: 'btn mini', onclick: () => fermerPas() }, 'Fermer le pas'));
  bas.append(champs);
  m.ecouter(bas, 'keydown', (e) => { if (e.key === 'Escape') { e.preventDefault(); fermerPas(); } });
  // Un lot commence : plus de pas choisi, ses réglages se referment.
  function lacherPas() { detail = false; choix.choisirPas(null); }
  function ouvrirPas(i) { lot.vider(); detail = true; choix.choisirPas(i); bientot(); }
  function fermerPas() { detail = false; choix.choisirPas(null); bientot(); }
  let reglage = null;
  const enCours = () => (choix.piste === T && choix.pas !== null && choix.pas < longueur() && lePas(choix.pas) ? choix.pas : null);
  const conclure = () => { reglage?.finir(); reglage = null; };
  decalage.addEventListener('input', () => {
    const i = enCours();
    if (i === null) return;
    reglage ??= transaction(ctx, `Décalage (pas ${i + 1})`, T, [i]);
    karma.reglerPas(T, i, { decalage: Number(decalage.value) }).catch(dire(ctx));
    bientot();
  });
  decalage.addEventListener('change', conclure);
  condition.addEventListener('change', () => {
    const i = enCours();
    if (i === null) return;
    const t = transaction(ctx, `Condition (pas ${i + 1})`, T, [i]);
    karma.reglerPas(T, i, { condition: Number(condition.value) }).catch(dire(ctx));
    t.finir();
  });
  function dessinerBas() {
    const i = enCours();
    if (i === null) return;
    quoi.textContent = `Pas ${i + 1}`;
    if (!reglage) decalage.value = String(lePas(i).decalage);
    chiffre.textContent = lePas(i).decalage > 0 ? `+${lePas(i).decalage}` : String(lePas(i).decalage);
    condition.value = String(lePas(i).condition);
  }

  /* ---- abonnements ---- */
  const allumer = (note) => {
    const v = VOIES_BATTERIE.findIndex((x) => x.note === note);
    const b = grille.querySelector(`[data-voie="${v}"]`);
    if (!b) return null;
    return b;
  };
  if (!direct) m.ajouter(notes.sur((ev) => { allumer(ev.note)?.classList.toggle('frappee', ev.type === 'on'); }));
  m.ajouter(karma.sur('change', (c) => {
    if (c.portee === 'pas' && c.piste !== T) return;
    if (c.portee === 'param' && c.piste !== T) return;
    if (c.portee === 'pas' && c.origine === 'histoire') lot.vider();
    if (c.portee === 'connexion') forme = 0;
    bientot();
  }));
  m.ecouter(choix, 'change', () => { conclure(); bientot(); });
  function poserTete(i) {
    if (i === tete) return;
    grille.querySelectorAll(`.bt-case[data-i="${tete}"]`).forEach((c) => c.classList.remove('tete'));
    tete = i;
    grille.querySelectorAll(`.bt-case[data-i="${tete}"]`).forEach((c) => c.classList.add('tete'));
  }
  if (!direct) suivreJumeau(ctx, 'etat', (e) => poserTete(e.joue ? e.pas[T] : null), m);
  rendre();

  return { tete: poserTete, detruire() { conclure(); finGeste(); m.finir(); el.remove(); } };
}
