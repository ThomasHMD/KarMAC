// SPDX-License-Identifier: GPL-3.0-only
// Le contexte partagé des composants. Chaque module de composants/ exporte `monter(racine, ctx)` -> {detruire()}.
//
//   ctx = {
//     karma, pont,                       // karma.etat est REMPLACÉ à chaque connexion : le relire, ne pas le garder
//     miroir, jumeau,                    // écran de la machine et suivi de la séquence (null si le wasm manque)
//     cat: {
//       param(portee, id, moteur?, piste?) -> entrée du catalogue, variantes appliquées (ou null)
//       format(entree, v) -> {texte, unite}
//       saisir(entree, texte, min, max) -> valeur | null      // l'inverse : texte tapé -> valeur de la machine
//       sansEffet(entree, piste?) -> raison | null
//       partiel(entree, piste?) -> raison | null
//       moteur(piste) -> 'ACID' | 'JUNO' | 'ELEMENTS' | 'PLAITS' | 'BATTERIE' | …
//       nomSon(moteur, preset, params?) -> texte            // avec les réglages de la piste : celui du son DX7 (sons-dx.js)
//       PARAMETRES, PAR_CLE, MOTEURS, MOTIFS_SLICER, TABLES, GROUPES
//     },
//     choix,      // EventTarget : piste (0..3), pas (0..63|null), voie (0..15) ; choisirPiste(i), choisirPas(i),
//                 // choisirVoie(i) ; événement 'change' {detail: {quoi: 'piste'|'pas'|'voie'|'plusieurs'|'lot'}}
//                 // plusieurs, lot, grille : plusieurs notes à la fois (composants/plusieurs.js)
//     lecture,    // joue, basculer(), arreter(), sur(fn) : Lecture et Arrêt, d'après ce que la machine fait vraiment (lecture.js)
//     histoire,   // ajouter({libelle, annuler, refaire}) ; annuler(), refaire() ; événement 'change'
//     effets,     // les gestes sur un réglage qui fait réécrire la séquence ou le kit (effets.js)
//     transaction,// (libelle, faire) -> Promise<entrée|null> : ce que `faire` change devient une entrée d'annulation
//                 // (ihm/histoire.js : seules ces clés sont remises, le reste de la machine n'est pas touché)
//     modifie,    // EventTarget : valeur(), param(piste, id), global(id), reprendre() ; événement 'change'
//     confirmer,  // ({titre, texte, ok, danger, dans}) -> Promise<boolean> ; dans : le menu ouvert, qui le reste dessous
//     dire,       // (texte, 'info'|'ok'|'erreur', {libelle, faire}?)
//     wavEnSerie,  // « piste par piste » en cours (composants/wav.js)
//     sauvegardes, morceaux,   // posés par app.js : garderAvant(titre, pour), importer() ; recevoir(nom), enCours
//   }
import { image } from './image.js';
import * as C from './catalogue.js';
import { creerLecture } from './lecture.js';
import { creerEffets } from './effets.js';
import { transaction as transactionKarma } from './histoire.js';
import { sonDxEnJeu } from './sons-dx.js';

const NOTES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const virgule = (x) => String(x).replace('.', ',');
const signe = (x) => (x > 0 ? `+${x}` : String(x));

function format(entree, v) {
  const f = entree?.format ?? {};
  // accord : en français, le pluriel commence à deux
  const accord = (unite) => (Math.abs(v) < 2 ? unite.replace(/^(octave|demi-ton|cent|mesure)s$/, '$1') : unite);
  const rendu = (texte, unite = f.unite ?? '') => ({ texte: String(texte), unite: accord(unite) });
  if (v === undefined || v === null) return rendu('…', '');
  const libelle = () => entree.valeurs?.find((x) => x.v === v)?.libelle;
  switch (f.sorte) {
    case 'table': {
      if (v === 0 && f.zero) return rendu(f.zero, '');
      let x = C.TABLES[f.table][Math.max(0, Math.min(127, v))] / f.diviseur;
      if (f.unite === 'ms' && x >= 1000) return rendu(virgule((x / 1000).toFixed(2)), 's');
      x = f.unite === 'ms' ? (x < 10 ? x.toFixed(1) : String(Math.round(x))) : f.unite === 'Hz' ? (x < 10 ? x.toFixed(2) : x.toFixed(1)) : x.toFixed(1);
      return rendu(virgule(x));
    }
    case 'tranches': {
      const k = Math.floor(((v - entree.min) * f.n) / (entree.max - entree.min + 1));
      return rendu(entree.valeurs?.[k]?.libelle ?? v, '');
    }
    case 'pourcent': return rendu((f.tronque ? Math.trunc : Math.round)((v * 100) / f.sur), '%');
    case 'pourcent_bipolaire': return rendu(signe(Math.trunc((v * 100) / f.sur)), '%');
    case 'demi_db': return rendu(signe(virgule((v / 2).toFixed(1))), 'dB');
    case 'filtre':
      if (!v) return rendu('Ouvert', '');
      return v < 0 ? rendu(`Passe-bas ${Math.round((-v * 100) / 64)}`, '%') : rendu(`Passe-haut ${Math.round((v * 100) / 63)}`, '%');
    case 'note': return rendu(NOTES[((v % 12) + 12) % 12], '');
    case 'lecture': return rendu(v, '');
    case 'liste': return rendu(libelle() ?? entree.noms?.[v - entree.min] ?? v, '');
    default: return rendu(libelle() ?? (f.signe ? signe(v) : v), libelle() ? '' : (f.unite ?? ''));
  }
}

// Le texte tapé, dans l'unité affichée, ramené à la valeur de la machine la plus proche.
function saisir(entree, texte, min, max) {
  const brut = String(texte).trim().toLowerCase();
  if (!brut) return null;
  const plat = (s) => String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim();
  const t = plat(brut);
  const tous = Array.from({ length: max - min + 1 }, (_, k) => min + k);
  const affiche = (v) => { const r = format(entree, v); return plat(`${r.texte} ${r.unite}`); };
  const exact = tous.find((v) => affiche(v) === t || plat(format(entree, v).texte) === t);
  if (exact !== undefined) return exact;
  const m = /-?\d+(?:[.,]\d+)?/.exec(brut.replace('−', '-'));
  if (!m) return tous.find((v) => affiche(v).startsWith(t)) ?? null;
  let x = Number(m[0].replace(',', '.'));
  const reste = brut.slice(m.index + m[0].length).trim();
  if (reste === 's' && entree.format?.unite === 'ms') x *= 1000;
  if (reste.startsWith('k')) x *= 1000;
  const nombre = (v) => {
    const r = format(entree, v);
    const n = /-?\d+(?:,\d+)?/.exec(r.texte);
    if (!n) return null;
    let y = Number(n[0].replace(',', '.'));
    if (r.unite === 's' && entree.format?.unite === 'ms') y *= 1000;
    if (entree.format?.sorte === 'filtre' && r.texte.startsWith('Passe-bas')) y = -y;
    return y;
  };
  let mieux = null;
  let ecart = Infinity;
  for (const v of tous) {
    const y = nombre(v);
    if (y !== null && Math.abs(y - x) < ecart) { mieux = v; ecart = Math.abs(y - x); }
  }
  return mieux;
}

// Le catalogue vu de l'écran : variantes (selon l'insert, le moteur, le modèle HEX) et dépendances.
function catalogue(karma, choix) {
  const parId = new Map();        // 'piste|moteur|id' ou 'global|id' -> entrée de base
  for (const p of C.PARAMETRES) parId.set(p.portee === 'global' ? `g|${p.id}` : `p|${p.moteur ?? ''}|${p.id}`, p);

  const moteur = (piste) => {
    const p = karma.etat.pistes[piste];
    if (!p) return ['ACID', 'ELEMENTS', 'PLAITS', 'BATTERIE'][piste];
    return p.batterie ? 'BATTERIE' : p.nomMoteur;
  };
  const valeurDe = (cle, piste) => {
    const r = C.PAR_CLE[cle];
    if (!r) return undefined;
    return r.portee === 'global' ? karma.etat.globaux[r.id] : karma.etat.pistes[piste]?.params[r.id];
  };
  const base = (portee, id, m) => (portee === 'global' ? parId.get(`g|${id}`) : parId.get(`p|${m}|${id}`) ?? parId.get(`p||${id}`)) ?? null;

  // Un moteur que le catalogue ne connaît pas (SAMPLE de la 3.2) : ses huit réglages tels que la machine les décrit.
  const decrit = (id, m, piste) => {
    const { machine } = karma.etat;
    if (!machine || id < machine.pE0 || m === 'BATTERIE' || C.MOTEURS[m]) return null;
    const d = karma.desc(piste, id);
    if (!d || karma.etat.pistes[piste].nomMoteur !== m) return null;
    const nom = d.label.charAt(0) + d.label.slice(1).toLowerCase();
    const liste = d.noms.length > 0;
    return {
      cle: `piste.moteur.${d.label}.${m}`, portee: 'piste', id, moteur: m, page: '-', etiquette: d.label, nom, nomLong: `${m.charAt(0) + m.slice(1).toLowerCase()} : ${nom}`,
      type: d.min === d.max ? 'inutilisé' : liste ? 'liste' : 'bouton', min: d.min, max: d.max, def: d.def,
      format: liste ? { sorte: 'liste' } : d.fmt === 1 ? { sorte: 'pourcent', sur: d.max } : { sorte: 'entier', signe: d.min < 0 },
      valeurs: liste ? d.noms.map((x, k) => ({ v: d.min + k, brut: x, libelle: x })) : undefined,
      groupe: 'moteur', ordre: id - machine.pE0,
    };
  };

  function param(portee, id, m, piste = choix.piste) {
    const b = base(portee, id, m ?? moteur(piste)) ?? (portee === 'piste' ? decrit(id, m ?? moteur(piste), piste) : null);
    if (!b) return null;
    const v = b.variantes?.find((x) => x.si.valeurs.includes(valeurDe(x.si.cle, piste)));
    return v ? { ...b, ...v, cle: b.cle, id: b.id, portee: b.portee } : b;
  }

  function dependance(entree, piste, sorte) {
    if (!entree) return null;
    for (const d of C.DEPENDANCES) {
      if (d.effet !== sorte || !d.cles.includes(entree.cle)) continue;
      const v = d.si === 'moteur' ? moteur(piste) : valeurDe(d.si, piste);
      if (d.valeurs.includes(v)) return d.raison;
    }
    return null;
  }

  return {
    PARAMETRES: C.PARAMETRES, PAR_CLE: C.PAR_CLE, MOTEURS: C.MOTEURS, MOTIFS_SLICER: C.MOTIFS_SLICER, TABLES: C.TABLES,
    GROUPES: C.GROUPES, DEPENDANCES: C.DEPENDANCES, COURTS: C.COURTS,
    param, format, saisir, moteur,
    sansEffet: (entree, piste = choix.piste) => {
      if (entree?.type === 'inutilisé') return 'Ce réglage ne sert à rien sur ce moteur.';
      return dependance(entree, piste, 'sans effet');
    },
    partiel: (entree, piste = choix.piste) => dependance(entree, piste, 'partiel') ?? dependance(entree, piste, 'suit'),
    nomSon: (m, preset, params) => sonDxEnJeu(karma, karma.etat.machine?.moteurs.indexOf(m), preset, params)?.nom ?? C.MOTEURS[m]?.sons?.[preset]?.nom ?? null,
  };
}

/* ---------------------------------------------------------------- messages, confirmation */

const creer = (nom, classe, texte) => {
  const e = document.createElement(nom);
  if (classe) e.className = classe;
  if (texte !== undefined) e.textContent = texte;
  return e;
};

function confirmer({ titre, texte = '', ok = 'Continuer', non: refus = 'Annuler', danger = false, dans = document.body }) {
  const d = creer('dialog', 'confirmation');
  const h = creer('h2', '', titre);
  h.id = `conf-${Math.random().toString(36).slice(2)}`;
  d.setAttribute('aria-labelledby', h.id);
  const f = creer('form');
  f.method = 'dialog';
  const non = creer('button', 'btn', refus);
  non.value = 'non';
  non.autofocus = true;
  const oui = creer('button', danger ? 'btn danger' : 'btn pri', ok);
  oui.value = 'oui';
  f.append(non, oui);
  d.append(h, creer('p', '', texte), f);
  dans.append(d);
  const { promise, resolve } = Promise.withResolvers();
  d.addEventListener('close', () => { resolve(d.returnValue === 'oui'); d.remove(); }, { once: true });
  d.showModal();
  return promise;
}

// `action` : {libelle, faire}, un bouton dans le message. Rend le message affiché.
function dire(texte, sorte = 'info', action = null) {
  let zone = document.getElementById('messages');
  if (!zone) {
    zone = creer('div');
    zone.id = 'messages';
    zone.setAttribute('role', 'status');
    zone.popover = 'manual';
    document.body.append(zone);
  }
  const m = creer('p', `message ${sorte}`, texte);
  const retirer = () => { m.remove(); if (!zone.childElementCount) zone.hidePopover(); };
  if (action) {
    const b = creer('button', 'btn mini', action.libelle);
    b.type = 'button';
    b.addEventListener('click', () => { retirer(); action.faire(); });
    m.append(' ', b);
  }
  zone.append(m);
  zone.hidePopover();
  zone.showPopover();
  // pas sous la souris ni le clavier : son bouton partirait au moment de cliquer
  const partir = () => { if (m.matches(':hover, :focus-within')) setTimeout(partir, 1000); else retirer(); };
  setTimeout(partir, sorte === 'erreur' || action ? 7000 : 3500);
  return m;
}

/* ---------------------------------------------------------------- annuler et rétablir */

class Histoire extends EventTarget {
  #passe = [];
  #futur = [];
  #file = Promise.resolve();
  #enCours = 0;
  #ajouts = 0;
  tour = 0;                                 // compte les travaux mis en file
  ouverte = () => null;                     // posé par effets.js : l'entrée dont le contenu n'est pas encore calculé
  enchaine = () => false;                   // des boucles s'enchaînent : voir karma.etat.enchaine

  get peutAnnuler() { return this.#passe.length > 0; }
  get peutRefaire() { return this.#futur.length > 0; }
  get dernier() { return this.#passe.at(-1)?.libelle ?? ''; }
  get suivant() { return this.#futur.at(-1)?.libelle ?? ''; }
  get suite() { return this.#enCours ? this.#file : null; }      // ce qui se rejoue en ce moment

  #dire() { this.dispatchEvent(new Event('change')); }

  ajouter({ libelle, annuler, refaire }) {
    const e = { libelle, annuler, refaire };
    // fait sur une boucle qui n'est pas la tienne : l'annuler plus tard écrirait dans une autre
    if (this.enchaine()) return e;
    this.#passe.push(e);
    if (this.#passe.length > 200) this.#passe.shift();
    this.#futur.length = 0;
    this.#ajouts++;
    this.#dire();
    return e;
  }
  contient(e) { return this.#passe.includes(e); }
  // Un geste de plus dans une entrée déjà là.
  rejoindre(e, libelle) { e.libelle = libelle; this.#futur.length = 0; this.#dire(); }
  retirer(e) {
    if (!this.contient(e)) return;
    this.#passe.splice(this.#passe.indexOf(e), 1);
    this.#dire();
  }

  // Un seul travail à la fois réécrit la machine : annuler, rétablir, ctx.transaction. `travail` reçoit l'entrée
  // encore ouverte au moment du geste : elle passe avant lui.
  enFile(travail) {
    const ouverte = this.ouverte();
    this.#enCours++;
    this.tour++;
    const fait = this.#file.then(() => travail(ouverte)).finally(() => { this.#enCours--; });
    this.#file = fait.catch(() => {});
    return fait;
  }

  #rejouer(de, vers, geste) {
    return this.enFile(async (ouverte) => {
      await ouverte?.depose;                // geste en cours : c'est lui qu'on annule, une fois lâché
      if (this.enchaine()) { dire('La boucle a changé sur le FM-1 en pleine lecture : arrête-la pour annuler.', 'erreur'); return; }
      const e = de.pop();
      if (!e) return;
      this.#dire();
      const [ajouts, rangDe, rangVers] = [this.#ajouts, de.length, vers.length];
      // un geste ajouté pendant ce temps reste le dernier ; il n'y a alors plus rien à rétablir
      const ranger = (pile, rang) => { if (this.#ajouts === ajouts || pile === this.#passe) pile.splice(rang, 0, e); };
      try {
        await ouverte?.calcul;
        const r = await e[geste]();
        if (!r?.vide) ranger(vers, rangVers);
        const n = r?.sautes?.length ?? 0;
        if (n) dire(n > 1 ? `${n} réglages changés depuis sur la machine, laissés tels quels` : '1 réglage changé depuis sur la machine, laissé tel quel', 'info');
      } catch (erreur) {
        ranger(de, rangDe);                 // rien de perdu : on pourra réessayer (débranchement, séquence en lecture)
        dire(`Impossible : ${erreur.message}`, 'erreur');
      }
      this.#dire();
    });
  }

  // « rejouer » part au geste même, avant que la première écriture ne soit faite
  annuler() { this.dispatchEvent(new Event('rejouer')); return this.#rejouer(this.#passe, this.#futur, 'annuler'); }
  refaire() { this.dispatchEvent(new Event('rejouer')); return this.#rejouer(this.#futur, this.#passe, 'refaire'); }
  vider() { this.#passe.length = 0; this.#futur.length = 0; this.#dire(); }
}

/* ---------------------------------------------------------------- modifié depuis la sauvegarde */

const egal = (a, b) => JSON.stringify(a) === JSON.stringify(b);

class Modifie extends EventTarget {
  #karma;
  #base = null;
  #prevu = false;
  #pas = [];          // texte des pas par piste, refait seulement quand ils changent (un glisser appelle souvent valeur())
  constructor(karma) {
    super();
    this.#karma = karma;
    const prevenir = () => {
      if (this.#prevu) return;
      this.#prevu = true;
      image(() => { this.#prevu = false; this.dispatchEvent(new Event('change')); });
    };
    karma.sur('enchaine', prevenir);
    karma.sur('change', ({ portee, piste }) => {
      if (portee === 'pas') this.#pas[piste] = undefined;
      else if (portee === 'tout') this.#pas = [];
      if (portee === 'connexion') { if (karma.etat.pret) this.reprendre(); return; }
      prevenir();
    });
  }

  // L'état d'à présent devient la référence.
  reprendre() {
    const { etat } = this.#karma;
    if (!etat.pret) return;
    this.#pas = [];
    this.#base = {
      globaux: [...etat.globaux],
      pistes: etat.pistes.map((p) => ({ params: [...p.params], moteur: p.moteur, pas: JSON.stringify(p.pas) })),
    };
    this.dispatchEvent(new Event('change'));
  }

  // Pendant un enchaînement, ce qui diffère est une autre boucle, pas une retouche.
  get #juge() { return Boolean(this.#base) && !this.#karma.etat.enchaine; }
  global(id) { return this.#juge && this.#base.globaux[id] !== this.#karma.etat.globaux[id]; }
  avant(portee, piste, id) {
    return portee === 'global' ? this.#base?.globaux[id] : this.#base?.pistes[piste]?.params[id];
  }
  param(piste, id) {
    const b = this.#base?.pistes[piste];
    return Boolean(b) && this.#juge && b.params[id] !== this.#karma.etat.pistes[piste]?.params[id];
  }

  valeur() {
    const { etat } = this.#karma;
    if (!this.#juge || !etat.pret) return false;
    return !egal(this.#base.globaux, etat.globaux)
      || etat.pistes.some((p, t) => !egal(this.#base.pistes[t].params, p.params) || this.#base.pistes[t].pas !== (this.#pas[t] ??= JSON.stringify(p.pas)));
  }
}

/* ---------------------------------------------------------------- le contexte */

export function creerContexte({ pont, karma, jumeau = null, miroir = null }) {
  const choix = new EventTarget();
  Object.assign(choix, { piste: 0, pas: null, voie: 0, plusieurs: false, lot: null, grille: null });
  const poser = (quoi, v) => {
    if (choix[quoi] === v) return;
    choix[quoi] = v;
    choix.dispatchEvent(new CustomEvent('change', { detail: { quoi } }));
  };
  choix.choisirPiste = (i) => {
    if (choix.piste === i) return;
    poser('pas', null);
    poser('piste', i);
    if (karma.etat.connecte && karma.etat.selection !== i) karma.choisirPiste(i).catch((e) => dire(e.message, 'erreur'));
  };
  choix.choisirPas = (i) => poser('pas', i);
  choix.choisirVoie = (i) => poser('voie', i);
  choix.choisirPlusieurs = (oui) => poser('plusieurs', oui);
  choix.poserLot = (lot) => poser('lot', lot);
  karma.sur('change', ({ portee, piste }) => {
    // Changer le son d'une autre piste la choisit sur la machine : on remet la piste que l'écran montre.
    if (portee === 'tout' && piste !== undefined && piste !== choix.piste && karma.etat.connecte) karma.choisirPiste(choix.piste).catch(() => {});
    if (portee === 'selection') poser('piste', piste);
    else if (portee === 'tout' && karma.etat.connecte && piste === undefined) poser('piste', karma.etat.selection);
  });

  const histoire = new Histoire();
  histoire.enchaine = () => Boolean(karma.etat.enchaine);
  karma.sur('change', ({ portee, valeur }) => { if (portee === 'connexion' && !valeur) histoire.vider(); });
  const modifie = new Modifie(karma);
  // Attendre la machine, c'est aussi attendre que le dernier geste sur un générateur soit compté.
  const vider = karma.vider.bind(karma);
  const effets = creerEffets({ karma, histoire, vider });
  karma.vider = async () => { await effets.calme(); await vider(); };

  // Toute sauvegarde complète écrite ou restaurée devient la référence de « modifié ».
  const restaurer = karma.restaurer.bind(karma);
  karma.restaurer = async (...args) => {
    const r = await restaurer(...args);
    modifie.reprendre();
    return r;
  };
  const pontSuivi = {
    ...pont,
    async appeler(nom, args) {
      const r = await pont.appeler(nom, args);
      if (nom === 'fichiers.ecrire' && !args?.sansCorbeille) {     // la copie en direct n'efface pas les marques « modifié »
        const c = typeof args?.contenu === 'string' ? args.contenu.slice(0, 200) : args?.contenu?.format;
        if (c?.includes('sloop-backup')) modifie.reprendre();
      }
      return r;
    },
  };

  // Ce qui a été écrit avant une erreur reste annulable : l'entrée est faite d'abord, l'erreur relancée ensuite.
  const transaction = (libelle, faire) => histoire.enFile(async (ouverte) => {
    await ouverte?.calcul;
    let echec;
    const entree = await transactionKarma(karma, libelle, async () => {
      try { await faire(); } catch (erreur) { echec = erreur; }
    });
    if (entree.changements) histoire.ajouter(entree);
    if (echec) throw echec;
    return entree.changements ? entree : null;
  });

  return {
    karma, pont: pontSuivi, miroir, jumeau, transaction,
    lecture: creerLecture({ karma, pont: pontSuivi, dire }),
    cat: catalogue(karma, choix),
    choix, histoire, effets, modifie,
    confirmer, dire,
  };
}
