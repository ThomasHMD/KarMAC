// SPDX-License-Identifier: GPL-3.0-only
// La piste de batterie : 16 voies nommées, les seuls pas de la boucle, niveaux de frappe et répétitions.
import { CONDITIONS, NIVEAUX, PISTE_BATTERIE as T, VOIES_BATTERIE } from '../karma.js';
import {
  COULEURS, borne, dire, feuille, h, menage, notesDe, planifier, popoverAncre, pret, reglagesSequence, suivreJumeau, transaction,
} from './jeu-commun.js';
import { court, lier, siCoupe } from './bulle.js';
import { LIGNES, enMarche, reprendre } from './pave.js';

const NOMS_NIVEAUX = ['Normal', 'Ghost', 'Doux', 'Fort'];
const NOMS_CONDITIONS = ['Toujours', 'Remplissage seulement', 'Hors remplissage'];
const OUTILS = [['poser', 'Poser'], ['niveau', 'Niveau'], ['rat', 'Répétitions']];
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
    ...OUTILS.map(([k, t]) => h('button', { type: 'button', class: 'btn mini', 'data-outil': k, onclick: () => { outil = k; marquerOutil(); } }, t)));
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
  const marquerOutil = () => outils.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.outil === outil));
  marquerOutil();


  const laPiste = () => karma.etat.pistes[T];
  const longueur = () => borne(laPiste()?.params[29] ?? 16, 1, karma.etat.machine?.nstep ?? 64);
  const lePas = (i) => laPiste()?.pas[i];
  const caseDe = (v, i) => grille.querySelector(`[data-v="${v}"][data-i="${i}"]`);
  const tous = () => Array.from({ length: longueur() }, (_, i) => i);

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

  function dessiner(c) {
    const v = Number(c.dataset.v);
    const i = Number(c.dataset.i);
    const f = lePas(i)?.voies[v];
    const on = Boolean(f?.actif);
    c.className = `bt-case${i % 4 === 0 ? ' temps' : ''}${i % 16 === 0 ? ' mesure' : ''}${on ? ` on n${f.niveau}` : ''}${tete === i ? ' tete' : ''}${choix.pas === i ? ' choisi' : ''}${geste?.bouge ? `${geste.vers === c ? ' cible' : ''}${geste.de.v === v && geste.de.i === i ? ' tenue' : ''}` : ''}`;
    c.textContent = on && f.repetitions ? String(f.repetitions + 1) : '';
    c.setAttribute('aria-label', `${VOIES_BATTERIE[v].nom}, pas ${i + 1} : ${!on ? 'vide' : `frappe, niveau ${NOMS_NIVEAUX[f.niveau].toLowerCase()}${f.repetitions ? `, ${f.repetitions + 1} répétitions` : ''}`}`);
    c.setAttribute('aria-selected', on);
  }

  function rendre() {
    el.hidden = !direct && choix.piste !== T;
    grille.inert = !pret(ctx);
    if (!pret(ctx)) { detail = false; choix.choisirPas(null); grille.querySelectorAll('.choisi').forEach((c) => c.classList.remove('choisi')); }
    if (el.hidden || !pret(ctx)) { popoverAncre(bas, false); return; }
    construire();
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
    info.textContent = `Boucle de ${longueur()} pas${karma.etat.transport.joue ? (ctx.miroir?.cale ? ' · en lecture' : ' · tête de lecture approximative') : ''}`;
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
  // Glisser une frappe : elle part sur la case lâchée ; si une frappe y est déjà, les deux échangent (une seule annulation).
  function deplacer(de, vers) {
    const f = lePas(de.i)?.voies[de.v];
    if (!f?.actif || !lePas(vers.i) || (de.v === vers.v && de.i === vers.i)) return;
    const t = transaction(ctx, `Déplacer (${VOIES_BATTERIE[de.v].nom})`, T, [...new Set([de.i, vers.i])]);
    const frappe = (x) => (x?.actif ? { actif: true, niveau: x.niveau, repetitions: x.repetitions } : { actif: false, niveau: 0, repetitions: 0 });
    const [ici, la] = [frappe(f), frappe(lePas(vers.i).voies[vers.v])];
    frapper(de.v, de.i, la);
    frapper(vers.v, vers.i, ici);
    t.finir();
    bientot();
  }
  // Option en glissant : la frappe est copiée sur la case lâchée, l'originale reste.
  function copier(de, vers) {
    const f = lePas(de.i)?.voies[de.v];
    if (!f?.actif || !lePas(vers.i) || (de.v === vers.v && de.i === vers.i)) return;
    const t = transaction(ctx, `Copier (${VOIES_BATTERIE[de.v].nom})`, T, [vers.i]);
    frapper(vers.v, vers.i, { actif: true, niveau: f.niveau, repetitions: f.repetitions });
    t.finir();
    bientot();
  }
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
    const quoi = e.button === 2 ? 'niveau' : !direct && e.altKey ? 'rat' : outil;
    if (!direct && e.shiftKey) { ouvrirPas(i); return; }
    detail = false;
    grille.setPointerCapture(e.pointerId);
    // une frappe déjà là : glissée, elle se déplace (Option : elle se copie) ; lâchée sur place, elle est retirée (Option : répétitions)
    if ((quoi === 'poser' || (quoi === 'rat' && e.altKey)) && e.button === 0 && lePas(i).voies[v].actif) { geste = { de: { v, i }, vers: c, quoi }; return; }
    geste = { quoi, valeur: !lePas(i).voies[v].actif, t: transaction(ctx, `Frappes (${VOIES_BATTERIE[v].nom})`, T, tous()), vus: new Set([`${v}.${i}`]) };
    appliquer(v, i, quoi, geste.valeur);
  });
  m.ecouter(grille, 'pointermove', (e) => {
    if (!geste) return;
    const c = document.elementFromPoint(e.clientX, e.clientY)?.closest('.bt-case');
    if (!c || !grille.contains(c)) return;
    if (geste.de) {
      grille.classList.toggle('copie', e.altKey);
      if (c === geste.vers) return;
      const avant = geste.vers;
      geste.vers = c;
      geste.bouge = true;
      [caseDe(geste.de.v, geste.de.i), avant, c].forEach(dessiner);
      return;
    }
    const cle = `${c.dataset.v}.${c.dataset.i}`;
    if (geste.vus.has(cle)) return;
    geste.vus.add(cle);
    appliquer(Number(c.dataset.v), Number(c.dataset.i), geste.quoi, geste.valeur);
  });
  const finGeste = (e) => {
    const g = geste;
    geste = null;
    if (!g) return;
    if (!g.de) { g.t.finir(); return; }
    grille.querySelectorAll('.cible, .tenue').forEach((c) => c.classList.remove('cible', 'tenue'));
    grille.classList.remove('copie');
    if (e?.type !== 'pointerup') return;
    if (!g.bouge) { unGeste(g.de.v, g.de.i, g.quoi); return; }
    const vers = { v: Number(g.vers.dataset.v), i: Number(g.vers.dataset.i) };
    (e.altKey ? copier : deplacer)(g.de, vers);
    viser(vers.v, vers.i, true);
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
  m.ecouter(grille, 'keydown', (e) => {
    const c = e.target.closest('.bt-case');
    if (!c) return;
    const v = Number(c.dataset.v);
    const i = Number(c.dataset.i);
    const n = longueur();
    if (e.metaKey && !e.altKey && e.key.toLowerCase() === 'd') {       // la même frappe au pas suivant
      e.preventDefault();
      if (!pret(ctx) || e.repeat || !lePas(i)?.voies[v].actif) return;
      if (i + 1 >= n) ctx.dire('Pas la place de copier cette frappe juste après\u00a0: la boucle s’arrête là.');
      else { copier({ v, i }, { v, i: i + 1 }); viser(v, i + 1, true); }
      return;
    }
    if (e.metaKey || e.ctrlKey) return;
    const rang = ordre.indexOf(v);
    if (e.altKey) {                                    // Option et flèches : la frappe change de place, le focus la suit
      const d = { ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [-1, 0], ArrowDown: [1, 0] }[e.key];
      if (!d) return;
      e.preventDefault();
      const vers = { v: ordre[borne(rang + d[0], 0, ordre.length - 1)], i: borne(i + d[1], 0, n - 1) };
      if (pret(ctx) && lePas(i)?.voies[v].actif) { deplacer({ v, i }, vers); viser(vers.v, vers.i, true); }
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
    if (!f) return;
    e.preventDefault();
    f();
  });

  async function effacerTout() {
    if (!pret(ctx)) return;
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
  function ouvrirPas(i) { detail = true; choix.choisirPas(i); bientot(); }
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
