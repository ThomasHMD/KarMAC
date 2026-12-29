// SPDX-License-Identifier: GPL-3.0-only
// La brique de base : un réglage de la machine, en cellule, en arc ou en barre. Tous les gestes (glisser, molette,
// clavier, saisie, origine), l'annulation, les dépendances du catalogue et le repère « modifié » sont ici.
//
//   const tableau = creerTableau(ctx);                      // un par écran, il distribue les changements
//   const el = tableau.reglage({portee:'piste', piste:'choisie', id: 1, sorte: 'cellule', court: 'Attack'});
//   const t = tableau.transaction('Enveloppe');             // plusieurs réglages = une entrée d'annulation
import { image } from '../image.js';
import { effetGlobal } from '../karma.js';
import { poserTexte } from '../texte.js';
import { groupeEffet } from '../effets.js';
import { GLOBAUX_DE_PISTE, differences, entreeDe as entreeAnnulable, noterGeste, photographier } from '../histoire.js';

const PIEDS = { 'global.SYSTEM.SYNC': 1, 'global.SYSTEM.IN': 1 };       // gérés par l'appli : déverrouillage demandé
const NOMS_EFFET = { harmonie: 'harmonie', gen: 'générateur', drumgen: 'générateur de batterie', acid: 'générateur acid', hex: 'son HEX' };
const TEXTES_EFFET = {
  harmonie: 'Ces réglages changent la tonalité et la gamme des trois synthés et réécrivent les pistes dont le générateur est activé.',
  gen: 'Le générateur écrit une boucle dans la séquence de la piste de synthé choisie.',
  drumgen: 'Le générateur écrit les lignes Kick, Snare et Hi-hat fermé de la batterie. Les autres restent.',
  acid: 'Si la page Générateur acid est ouverte sur la machine, la ligne de la piste choisie est réécrite.',
  hex: 'Sur un kit d’usine, la machine peut le copier dans un des quatre kits « Mon kit HEX » (et remplacer ce qui y était).',
};

const elt = (nom, classe, texte) => {
  const e = document.createElement(nom);
  if (classe) e.className = classe;
  if (texte !== undefined) e.textContent = texte;
  return e;
};
// Coupé / Actif se bascule d’un clic ; deux autres noms se choisissent dans un menu, qui montre l’autre choix.
const genre = (e) => {
  if (e.type !== 'bascule') return e.type === 'liste' ? 'liste' : 'valeur';
  return e.valeurs && !(e.valeurs[0].libelle === 'Coupé' && /^Acti/.test(e.valeurs[1].libelle)) ? 'liste' : 'bascule';
};
const svg = (nom, attrs = {}) => {
  const e = document.createElementNS('http://www.w3.org/2000/svg', nom);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  return e;
};

export function creerTableau(ctx) {
  const { karma, cat, choix, histoire, modifie, dire, confirmer } = ctx;
  const widgets = new Set();
  const acceptes = new Set();               // groupes à effet de bord déjà confirmés
  let deverrouille = false;
  let attendus = new Set();
  let tout = false;
  let prevu = false;

  // Synchro cochée, le Mac donne l'horloge : la cellule « Tempo » montre et règle le sien, comme la barre.
  const mac = { actif: false, bpm: 0 };
  const duMac = (s) => mac.actif && s.portee === 'global' && s.id === 0;

  const pisteDe = (s) => (s.piste === 'choisie' ? choix.piste : s.piste);
  const entreeDe = (s) => cat.param(s.portee, s.id, undefined, s.portee === 'piste' ? pisteDe(s) : choix.piste);
  // Une annulation se rejoue : un geste à effet attend qu'elle finisse pour écrire, mais son curseur suit la main.
  const retenus = new Map();
  const cleDe = (s) => (s.portee === 'global' ? `g:${s.id}` : `p:${pisteDe(s)}:${s.id}`);
  const valeurDe = (s) => (duMac(s) ? mac.bpm : retenus.get(cleDe(s)) ?? (s.portee === 'global' ? karma.etat.globaux[s.id] : karma.etat.pistes[pisteDe(s)]?.params[s.id]));
  const descDe = (s) => {
    if (!karma.etat.machine) return null;
    if (s.portee === 'global') return karma.descGlobal(s.id) ?? null;
    return karma.etat.pistes[pisteDe(s)] ? karma.desc(pisteDe(s), s.id) ?? null : null;
  };
  const bornes = (s, e) => {
    const d = descDe(s);
    return { min: d?.min ?? e?.min ?? 0, max: d?.max ?? e?.max ?? 127, def: d?.def ?? e?.def ?? 0 };
  };
  const libre = (s) => (s.portee === 'global' ? `global:${s.id}` : `piste:${pisteDe(s)}:${s.id}`);
  const concret = (s) => ({ portee: s.portee, piste: s.portee === 'piste' ? pisteDe(s) : null, id: s.id });

  // La cible d'un geste : la piste est figée quand il commence, même si la sélection change en route.
  const figer = (s, piste = choix.piste) => (s.piste === 'choisie' || s.portee === 'global' ? { ...s, piste: s.portee === 'piste' ? piste : null, choisie: piste } : s);

  function ecrire(s, v) {
    if (duMac(s)) {
      mac.bpm = v;
      ctx.pont.appeler('tempo.bpm', { bpm: v }).catch((e) => dire(e.message, 'erreur'));
      toutMaj();
      return;
    }
    try {
      const p = s.portee === 'global'
        ? karma.reglerGlobal(s.id, v, GLOBAUX_DE_PISTE.includes(s.id) && s.choisie !== undefined ? { piste: s.choisie } : undefined)
        : karma.regler(pisteDe(s), s.id, v);
      p?.catch((e) => dire(e.message, 'erreur'));
    } catch (e) {
      dire(e.message === 'déconnecté' ? 'Branche le FM-1 pour régler.' : e.message, 'erreur');
    }
  }

  // Plusieurs écritures, une seule entrée dans l'histoire : les clés écrites par le geste, et elles seules.
  // Un global qui réécrit la séquence ou le kit emporte tout ce qu'il a changé (effets.js).
  function transaction(libelle, { seule = false } = {}) {
    const piste0 = choix.piste;
    const ecrites = new Set();
    let avant = null;
    let effet = null;
    return {
      piste: piste0,
      poser(s, v) {
        const x = figer(s, piste0);
        if (duMac(x)) { ecrire(x, v); return; }       // le tempo du Mac n'est pas un état de la machine
        const cle = cleDe(x);
        if (!effet && x.portee === 'global' && effetGlobal(x.id)) effet = ctx.effets.commencer(libelle, groupeEffet(x.id), { seule });
        if (effet) {
          retenus.set(cle, v);
          if (!effet.ecrire(cle, () => { retenus.delete(cle); ecrire(x, v); })) toutMaj();
          return;
        }
        avant ??= photographier(karma);
        noterGeste(karma, cle);
        ecrites.add(cle);
        ecrire(x, v);
      },
      fin() {
        effet?.fin();
        effet = null;
        if (!avant) return;
        const liste = differences(avant, photographier(karma)).filter((d) => ecrites.has(d.cle));
        avant = null;
        ecrites.clear();
        if (liste.length) histoire.ajouter(entreeAnnulable(karma, libelle, liste, karma.etat.selection));
      },
    };
  }

  /* ---- autorisations : verrous de l'appli et réglages qui réécrivent ---- */

  function barrage(s, e) {
    if (s.portee !== 'global') return null;
    if (PIEDS[e?.cle] && !deverrouille) {
      return { titre: `${e.nom} est géré par l’application`, texte: 'Le changer peut couper la synchro ou rendre le clavier muet. Le déverrouiller quand même ?', ok: 'Déverrouiller', fait: () => { deverrouille = true; } };
    }
    if (!effetGlobal(s.id)) return null;
    const g = groupeEffet(s.id);
    if (acceptes.has(g)) return null;
    const global = karma.etat.globaux;
    if (g === 'drumgen' && s.id !== 91 && !global[91]) return null;
    if (g === 'gen' && s.id !== 83 && !global[83]) return null;
    return { titre: `Changer « ${e.nom} » (${NOMS_EFFET[g]}) ?`, texte: `${TEXTES_EFFET[g]} Annuler (⌘Z) remet la séquence et les réglages.`, ok: 'Continuer', fait: () => acceptes.add(g) };
  }

  /* ---- un réglage ---- */

  function reglage(spec) {
    const el = elt('div', `r r-${spec.sorte ?? 'cellule'}`);
    let type = null;
    let e = null;
    let parts = {};
    let pousse;
    let geste = null;           // transaction en cours
    let minuterie;
    let saisie = null;
    let signature = '';
    const s = spec;

    const nomCourt = () => (typeof s.court === 'function' ? s.court(e) : s.court) ?? e?.nom ?? '';
    const ouvert = () => karma.etat.connecte && valeurDe(s) !== undefined;

    function construire() {
      el.replaceChildren();
      parts = {};
      for (const a of ['role', 'tabindex', 'aria-valuemin', 'aria-valuemax', 'aria-valuenow', 'aria-valuetext', 'aria-pressed', 'aria-checked', 'aria-label', 'aria-disabled', 'aria-description']) el.removeAttribute(a);
      type = genre(e);
      el.dataset.type = type;
      const n = elt('span', 'n');
      const tag = elt('span', 'tag');
      const v = elt('span', 'v');
      const val = elt('b');
      const unite = elt('small');
      v.append(val, unite);
      parts = { n, tag, val, unite, v };
      if (s.sorte === 'arc' && type === 'valeur') {
        const g = svg('svg', { viewBox: '0 0 40 40', 'aria-hidden': 'true' });
        const d = 'M 8.69 31.31 A 16 16 0 1 1 31.31 31.31';
        parts.arc = svg('path', { d, class: 'arc', pathLength: 100 });
        g.append(svg('path', { d, class: 'trk' }), parts.arc);
        el.append(g, v, n);
      } else if (s.sorte === 'barre') {
        parts.barre = elt('i', 'b');
        parts.barre.append(elt('i'));
        el.append(n, parts.barre, v);
      } else {
        parts.barre = elt('i', 'b');
        parts.barre.append(elt('i'));
        el.append(n, tag, v, parts.barre);
      }
      if (type === 'liste') {
        const sel = elt('select');
        sel.addEventListener('change', () => choisir(Number(sel.value)));
        el.append(sel);
        parts.sel = sel;
        signature = '';
      } else if (type === 'bascule') {
        el.setAttribute('role', 'switch');
        el.tabIndex = 0;
      } else {
        el.setAttribute('role', 'slider');
        el.tabIndex = 0;
      }
    }

    function options() {
      const d = descDe(s);
      const { min, max } = bornes(s, e);
      const nom = e.format?.sorte === 'note' ? (x) => `${cat.format(e, x.v).texte} · ${x.libelle}` : (x) => x.libelle;      // « C# · Do dièse » : ce que montre la cellule, puis son nom
      if (e.valeurs?.length) return e.valeurs.map((x) => [x.v, nom(x)]);
      const noms = d?.noms?.length ? d.noms : [];
      return Array.from({ length: max - min + 1 }, (_, k) => [min + k, noms[k] ?? cat.format(e, min + k).texte]);
    }

    function maj() {
      e = entreeDe(s);
      if (!e || e.type === 'inutilisé') { el.hidden = true; return; }
      el.hidden = false;
      if (genre(e) !== type) construire();
      const v = valeurDe(s);
      const { min, max } = bornes(s, e);
      const piste = s.portee === 'piste' ? pisteDe(s) : choix.piste;
      el.dataset.portee = s.portee;
      el.dataset.id = s.id;
      el.dataset.cle = e.cle;
      if (s.portee === 'piste') el.dataset.piste = piste;
      const f = cat.format(e, v);
      const raison = cat.sansEffet(e, piste);
      const verrou = PIEDS[e.cle] && !deverrouille;
      const partiel = raison ? null : cat.partiel(e, piste);
      el.classList.toggle('sans-effet', Boolean(raison));
      el.classList.toggle('verrou', Boolean(verrou));
      el.classList.toggle('reecrit', s.portee === 'global' && Boolean(effetGlobal(s.id)));
      el.classList.toggle('partiel', Boolean(partiel));
      poserTexte(parts.n, nomCourt());
      poserTexte(parts.tag, /^[-]/.test(e.etiquette) ? '' : e.etiquette);
      const texte = v === undefined ? '—' : f.texte;
      el.classList.toggle('large', texte.length > 3);
      widget.complet = texte;
      widget.parts = parts;
      poserTexte(parts.val, texte);
      poserTexte(parts.unite, v === undefined ? '' : f.unite);
      const x = v === undefined || max === min ? 0 : (v - min) / (max - min);
      const bi = min < 0;
      el.classList.toggle('bi', bi);
      el.style.setProperty('--x', x.toFixed(4));
      if (parts.arc) {
        const z = bi ? -min / (max - min) : 0;
        const [a, b] = [Math.min(z, x), Math.max(z, x)];
        parts.arc.style.strokeDasharray = `${Math.max((b - a) * 100, bi ? 1.5 : 0.01)} 200`;
        parts.arc.style.strokeDashoffset = `${-a * 100}`;
      }
      const lu = `${texte} ${f.unite}`.trim();
      el.setAttribute('aria-label', e.nomLong ?? e.nom);
      el.toggleAttribute('aria-disabled', !ouvert());
      if (type === 'liste') {
        const sel = parts.sel;
        const opts = options();
        const sig = `${e.cle}|${opts.length}|${opts[0]?.[1]}|${opts.at(-1)?.[1]}`;
        if (sig !== signature) {
          signature = sig;
          sel.replaceChildren(...opts.map(([val, lib]) => new Option(lib, val)));
          sel.setAttribute('aria-label', e.nomLong ?? e.nom);
        }
        // tranches : la valeur de la machine tombe entre deux choix proposés
        let proche = opts.find((o) => o[0] === v) ?? opts.findLast((o) => o[0] <= v);
        sel.value = proche ? String(proche[0]) : '';
        sel.disabled = !ouvert();
      } else {
        if (type === 'bascule') el.setAttribute('aria-checked', String(v !== min && v !== undefined));
        else {
          el.setAttribute('aria-valuemin', min);
          el.setAttribute('aria-valuemax', max);
          el.setAttribute('aria-valuenow', v ?? min);
          el.setAttribute('aria-valuetext', lu);
        }
      }
      el.classList.toggle('actif-on', type === 'bascule' && v !== undefined && v !== min);
      if (raison || partiel) el.setAttribute('aria-description', raison ?? partiel);
      else el.removeAttribute('aria-description');
      majModif();
    }

    // -> vrai si le repère a changé
    function majModif() {
      const m = s.portee === 'global' ? !duMac(s) && modifie.global(s.id) : modifie.param(pisteDe(s), s.id);
      if (m === el.classList.contains('modif')) return false;
      el.classList.toggle('modif', m);
      return true;
    }

    // « Sauvegardé : 43 % » quand le réglage a changé depuis la sauvegarde.
    function sauvegarde(piste) {
      const avant = s.portee === 'global' ? modifie.global(s.id) : modifie.param(piste, s.id);
      if (!avant) return '';
      const r = cat.format(e, modifie.avant(s.portee, piste, s.id));
      return `Sauvegardé : ${`${r.texte} ${r.unite}`.trim()}. `;
    }

    // Ce que dit l'infobulle du réglage.
    function infos() {
      if (!e) return null;
      const piste = s.portee === 'piste' ? pisteDe(s) : choix.piste;
      const raison = cat.sansEffet(e, piste);
      const partiel = raison ? null : cat.partiel(e, piste);
      const suite = raison && /^.\p{Ll}/u.test(raison) ? raison[0].toLowerCase() + raison.slice(1) : raison;
      const page = e.page && e.page !== '-' ? `${e.pageEcran ?? e.page} › ` : '';
      const avant = `${duMac(s) ? 'Synchro cochée : c’est le tempo du Mac, celui de la barre. ' : ''}${widget.complet?.includes('(absent') ? '× : transitoire absente de la machine, elle n’est pas jouée. ' : ''}`;
      const apres = `${sauvegarde(piste)}${s.portee === 'global' && effetGlobal(s.id) ? 'Réécrit la séquence ou le kit (⌘Z remet tout). ' : ''}${e.aide ?? ''}`;
      return {
        nom: e.nomLong ?? e.nom,
        sansEffet: raison ? `Sans effet : ${suite}` : '',
        valeur: widget.parts?.val && widget.parts.val.textContent !== widget.complet ? `Valeur : ${widget.complet} ${widget.parts.unite.textContent}`.trim() : '',
        texte: `${avant}${partiel ? `${partiel} ` : ''}${apres}`,
        machine: e.etiquette && e.etiquette !== '-' ? `Sur la machine : ${page}${e.etiquette}` : '',
      };
    }

    async function permis() {
      if (!ouvert()) { dire('Branche le FM-1 pour régler.', 'info'); return false; }
      const b = barrage(s, e);
      if (!b) return true;
      if (await confirmer({ titre: b.titre, texte: b.texte, ok: b.ok })) { b.fait(); toutMaj(); return true; }
      toutMaj();
      return false;
    }
    const permisDeSuite = () => ouvert() && !barrage(s, e);

    let cible = null;           // le réglage, piste figée, du geste en cours
    const commencer = () => {
      if (!geste) { geste = transaction(e.nomLong ?? e.nom); cible = figer(s, geste.piste); }
      return geste;
    };
    const finir = () => { clearTimeout(minuterie); geste?.fin(); geste = null; el.classList.remove('actif'); };
    const finirBientot = (ms) => { clearTimeout(minuterie); minuterie = setTimeout(finir, ms); };

    function pas(delta) {
      if (geste && geste.piste !== choix.piste) finir();        // molette ou touches après un changement de piste
      const { min, max } = bornes(s, e);
      const v = Math.max(min, Math.min(max, valeurDe(s) + delta));
      if (v !== valeurDe(s)) commencer().poser(cible, v);
    }
    // Valeur posée d'un coup : la piste est celle du moment où le geste a été fait, pas celle d'après la question.
    async function poserUne(valeur, vise = figer(s)) {
      if (!await permis()) return;
      finir();
      commencer().poser(vise, valeur);
      finir();
    }
    const choisir = (v) => poserUne(v);
    const origine = () => { const vise = figer(s); return poserUne(bornes(vise, e).def, vise); };
    async function basculer() {
      const { min, max } = bornes(s, e);
      await choisir(valeurDe(s) === min ? max : min);
    }

    async function taper() {
      if (type !== 'valeur' || saisie) return;
      const vise = figer(s);
      if (!await permis()) return;
      const champ = elt('input', 'saisie');
      champ.setAttribute('aria-label', `${e.nomLong ?? e.nom}, nouvelle valeur`);
      champ.value = parts.val.textContent;
      champ.spellcheck = false;
      el.append(champ);
      saisie = champ;
      const clore = (valider) => {
        if (saisie !== champ) return;
        saisie = null;
        const texte = champ.value;
        champ.remove();
        if (!valider) return;
        const { min, max } = bornes(vise, e);
        const v = cat.saisir(e, texte, min, max);
        if (v === null) { dire(`Valeur non comprise : ${texte}`, 'erreur'); return; }
        finir();
        commencer().poser(vise, v);
        finir();
      };
      champ.addEventListener('keydown', (k) => {
        k.stopPropagation();
        if (k.isComposing || k.keyCode === 229) return;
        if (k.key === 'Enter') { k.preventDefault(); clore(true); el.focus(); }
        else if (k.key === 'Escape') { k.preventDefault(); clore(false); el.focus(); }
      });
      champ.addEventListener('blur', () => clore(true));
      champ.focus();
      champ.select();
    }

    el.addEventListener('pointerdown', async (k) => {
      if (k.button !== 0 || saisie || !e) return;
      if (k.altKey) { k.preventDefault(); await origine(); return; }
      if (type !== 'valeur') return;
      k.preventDefault();
      el.focus({ preventScroll: true });
      if (!permisDeSuite()) { await permis(); return; }
      el.setPointerCapture(k.pointerId);
      finir();
      const vise = figer(s);
      const { min, max } = bornes(vise, e);
      let ancre = { y: k.clientY, v: valeurDe(vise), fin: k.shiftKey };
      const etendue = max - min;
      const bouge = (m) => {
        if (m.shiftKey !== ancre.fin) ancre = { y: m.clientY, v: valeurDe(vise), fin: m.shiftKey };
        const pixels = Math.max(160, Math.min(400, etendue * 8)) * (ancre.fin ? 5 : 1);
        const v = Math.max(min, Math.min(max, Math.round(ancre.v + ((ancre.y - m.clientY) * etendue) / pixels)));
        if (Math.abs(ancre.y - m.clientY) < 2 && !geste) return;
        el.classList.add('actif');
        if (v === valeurDe(vise)) return;
        if (!geste) { geste = transaction(e.nomLong ?? e.nom); cible = vise; }
        geste.poser(vise, v);
      };
      const lacher = () => {
        el.removeEventListener('pointermove', bouge);
        el.removeEventListener('pointerup', lacher);
        el.removeEventListener('pointercancel', lacher);
        finir();
      };
      el.addEventListener('pointermove', bouge);
      el.addEventListener('pointerup', lacher);
      el.addEventListener('pointercancel', lacher);
    });

    el.addEventListener('click', (k) => {
      if (type === 'bascule' && !k.altKey && k.button === 0) basculer();
    });
    el.addEventListener('dblclick', (k) => { if (type === 'valeur') { k.preventDefault(); taper(); } });

    let reste = 0;
    el.addEventListener('wheel', (w) => {
      if (type === 'liste' || !e) return;
      w.preventDefault();
      if (!permisDeSuite()) { permis(); return; }
      reste += -(w.deltaY || w.deltaX) / (w.shiftKey ? 24 : 8);
      const n = Math.trunc(reste);
      if (!n) return;
      reste -= n;
      const { min, max } = bornes(s, e);
      pas(type === 'bascule' ? Math.sign(n) * (max - min) : n);
      finirBientot(450);
    }, { passive: false });

    el.addEventListener('keydown', async (k) => {
      if (!e || k.metaKey || k.ctrlKey) return;
      if (k.key === 'Delete' || k.key === 'Backspace') { k.preventDefault(); await origine(); return; }
      if (type === 'liste') return;                              // le <select> natif gère ses flèches
      if (type === 'bascule') {
        if (k.key === 'Enter' || k.key === ' ') { k.preventDefault(); await basculer(); return; }
      } else if (k.key === 'Enter') { k.preventDefault(); await taper(); return; }
      const { min, max } = bornes(s, e);
      const page = Math.max(1, Math.round((max - min) / 10));
      const delta = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1, PageUp: page, PageDown: -page, Home: min - max, End: max - min }[k.key];
      if (delta === undefined) return;
      k.preventDefault();
      if (!await permis()) return;
      pas(delta);
      finirBientot(600);
    });

    const widget = {
      el, spec: s, maj, majModif, infos,
      touche(portee, piste, id) {
        if (s.portee === portee && s.id === id && (portee === 'global' || pisteDe(s) === piste)) return true;
        return false;
      },
      // un changement de `cle` peut changer le nom, la plage ou l'effet de ce réglage
      depend(cle, portee, piste) {
        if (!e) return false;
        if (portee === 'piste' && s.portee === 'piste' && pisteDe(s) !== piste) return false;
        return e.variantes?.some((x) => x.si.cle === cle) || cat.DEPENDANCES.some((d) => d.si === cle && d.cles.includes(e.cle))
          || cat.PAR_CLE[e.cle]?.variantes?.some((x) => x.si.cle === cle);
      },
      pousse() {
        if (geste) return;
        el.classList.add('pousse');
        clearTimeout(pousse);
        pousse = setTimeout(() => el.classList.remove('pousse'), 900);
      },
    };
    widgets.add(widget);
    el.widget = widget;
    maj();
    reapparus.observe(el);
    attendus.add(widget);                  // mesuré une fois posé dans la page
    prevoir();
    return el;
  }

  /* ---- une valeur tient sur une ligne (deux dans les pavés de liste des cartes) : le nom complet, sinon un libellé court du catalogue ---- */

  const large = (w) => {
    const v = w.parts.v;
    const r = document.createRange();
    r.selectNodeContents(v);
    const s = getComputedStyle(w.el);
    const place = w.el.matches('.r-arc') ? w.el.clientWidth : w.el.matches('.r-barre, .r-mute') ? v.clientWidth
      : w.el.clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight);
    const b = r.getBoundingClientRect();
    if (w.el.matches('.r-arc:is([data-type="liste"], [data-type="bascule"])')) return b.width > place - 4 || b.height > 2.4 * parseFloat(getComputedStyle(v).fontSize);
    return b.width > place + 0.5;
  };
  // Toutes les écritures puis toutes les lectures : un seul calcul de mise en page par tour.
  function ajuster(liste) {
    etiqueter(liste);
    let reste = liste.filter((w) => w.parts?.val && !w.el.hidden);
    // Masqué (séquenceur ouvert, autre écran) : rien ne se mesure, on n’y touche pas ; remesuré quand il reparaît.
    for (const w of reste) w.aMesurer = !w.el.getClientRects().length;
    reste = reste.filter((w) => !w.aMesurer);
    for (const w of reste) { poserTexte(w.parts.val, w.complet); w.parts.unite.hidden = false; w.el.removeAttribute('title'); delete w.el.dataset.titre; }
    for (let rang = 0; reste.length && rang < 3; rang++) {
      reste = reste.filter(large);
      for (const w of reste) {
        if (!rang) w.el.title = `${w.complet} ${w.parts.unite.textContent}`.trim() + (w.complet.includes('(absent') ? ' : × = transitoire absente de la machine' : '');      // le nom complet reste à portée
        const court = cat.COURTS[w.complet]?.[rang] ?? (w.complet.startsWith('Passe-') ? w.complet.replace(/^Passe-(bas|haut) /, (_, x) => (x === 'haut' ? 'HP ' : 'LP ')) : null);
        if (court) poserTexte(w.parts.val, court);
        else w.parts.unite.hidden = true;               // l'unité reste dite par la bulle et aria-valuetext
      }
    }
  }

  // L'étiquette de la machine : montrée dès que le nom lui laisse la place.
  function etiqueter(liste) {
    const cellules = liste.filter((w) => w.parts?.tag && !w.el.hidden && w.el.matches('.r-cellule') && w.el.getClientRects().length);
    for (const w of cellules) w.parts.tag.hidden = !w.parts.tag.textContent;
    const serrees = cellules.filter((w) => {
      if (w.parts.tag.hidden) return false;
      const r = document.createRange();
      r.selectNodeContents(w.parts.n);
      return r.getBoundingClientRect().right > w.parts.tag.getBoundingClientRect().left - 3;
    });
    for (const w of serrees) w.parts.tag.hidden = true;
  }

  /* ---- distribution des changements (un rendu par image, seulement ce qui change) ---- */

  function vider() {
    prevu = false;
    const vus = (tout ? [...widgets] : [...attendus]).filter((w) => w.el.isConnected);
    vus.forEach((w) => w.maj());
    ajuster(vus);
    attendus = new Set();
    tout = false;
  }
  const prevoir = () => { if (!prevu) { prevu = true; image(vider); } };
  const toutMaj = () => { tout = true; prevoir(); };

  const reapparus = new ResizeObserver((entrees) => {
    for (const { target } of entrees) {
      if (!target.widget.aMesurer || !target.getClientRects().length) continue;
      attendus.add(target.widget);
      prevoir();
    }
  });

  karma.sur('change', ({ portee, piste, id, origine }) => {
    if (portee === 'param' || portee === 'global') {
      const p = portee === 'param' ? 'piste' : 'global';
      let cle = null;
      for (const w of widgets) {
        if (w.touche(p, piste, id)) {
          attendus.add(w);
          cle = w.el.dataset.cle;
          if (origine === 'machine') w.pousse();
        }
      }
      cle ??= cat.PARAMETRES.find((x) => x.portee === p && x.id === id && (p === 'global' || !x.moteur || x.moteur === cat.moteur(piste)))?.cle;
      for (const w of widgets) if (w.depend(cle, p, piste)) attendus.add(w);
      prevoir();
    } else if (portee === 'mix') {
      for (const w of widgets) if (w.spec.portee === 'piste' ? w.touche('piste', piste, 0) || w.touche('piste', piste, 40) : w.spec.id === 25) attendus.add(w);
      prevoir();
    } else if (portee !== 'pas' && portee !== 'transport' && portee !== 'projets') toutMaj();
  });
  ctx.pont.sur('etat', (e) => {
    const actif = Boolean(e.connecte && e.tempo.synchro);
    if (actif === mac.actif && (!actif || e.tempo.bpm === mac.bpm)) return;
    mac.actif = actif;
    mac.bpm = e.tempo.bpm;
    toutMaj();
  });
  choix.addEventListener('change', (ev) => { if (ev.detail.quoi === 'piste') toutMaj(); });
  modifie.addEventListener('change', () => {
    const bouges = [...widgets].filter((w) => w.el.isConnected && w.majModif());
    ajuster(bouges);                        // le filet prend de la place : la valeur se remesure
  });
  addEventListener('resize', toutMaj);
  document.fonts.ready.then(toutMaj);

  // Retire les widgets dont l'élément a quitté la page.
  const menage = () => { for (const w of widgets) if (!w.el.isConnected) { widgets.delete(w); reapparus.unobserve(w.el); } };

  return { reglage, transaction, ajuster, toutMaj, menage, entreeDe, valeurDe, bornes, ecrire, permis: (s) => {
    const e = entreeDe(s);
    if (!karma.etat.connecte) { dire('Branche le FM-1 pour régler.'); return Promise.resolve(false); }
    const b = barrage(s, e);
    if (!b) return Promise.resolve(true);
    return confirmer({ titre: b.titre, texte: b.texte, ok: b.ok }).then((ok) => { if (ok) b.fait(); return ok; });
  } };
}

export { elt, svg };
