// SPDX-License-Identifier: GPL-3.0-only
// Le navigateur de sons d'une piste : sons d'usine et de la machine (noms complets), recherche, moteur,
// copie des réglages vers une autre piste, rangement dans les 32 emplacements de la machine.
import { cleEnJeu, sonsUsine } from '../sons-dx.js';
import { apresSaisie, refaireSiChange } from '../texte.js';
import { COULEURS, feuille, h, menage, pret } from './jeu-commun.js';

const CATEGORIES = { BASS: 'Basse', LEAD: 'Lead', PAD: 'Nappe', KEYS: 'Clavier', PLUCK: 'Pincé', PLCK: 'Pincé', STAB: 'Stab', BELL: 'Cloche', PERC: 'Percussion', FX: 'Effet', DRUM: 'Batterie', STRING: 'Cordes', ORGAN: 'Orgue', ORGN: 'Orgue', BRASS: 'Cuivres', ARP: 'Arpège', VOX: 'Voix', SYNTH: 'Synthé' };
const titre = (m) => (m ? m.charAt(0) + m.slice(1).toLowerCase() : '');
const plat = (s) => String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const u = (n) => `U${String(n + 1).padStart(2, '0')}`;
// Une copie ne touche ni au mix, ni à la séquence, ni à la tonalité (comme un changement de son sur la machine).
const GARDES = new Set(['LVL', 'PAN', 'MUTE', 'TRIM', 'LEN', 'DIV', 'ROOT', 'SCL', 'QNT']);
const GARDES_ID = new Set([0, 29, 30, 31, 32, 25, 26, 27, 49]);

export function monter(racine, ctx) {
  feuille(new URL('./sons.css', import.meta.url));
  const { karma, cat, choix } = ctx;
  const m = menage();
  let piste = 0;
  let moteurVu = 0;
  let utilisateur = [];
  let occupe = false;

  const entete = h('h2', { id: 'so-titre' });
  const moteurs = h('div', { class: 'so-moteurs', role: 'group', 'aria-label': 'Moteur de la piste' });
  const recherche = h('input', { type: 'search', class: 'so-cherche', placeholder: 'Chercher un son…', 'aria-label': 'Chercher un son' });
  const seulsDx = h('button', { type: 'button', class: 'btn so-dx', 'aria-pressed': 'false', 'aria-label': 'Seulement les sons DX7', onclick: () => filtrer(seulsDx.ariaPressed !== 'true') }, 'DX7');
  const ul = h('div', { class: 'so-liste', role: 'listbox', 'aria-label': 'Sons' });
  const cible = h('select', { class: 'sel-nat', 'aria-label': 'Piste qui reçoit la copie' });
  const copier = h('button', { type: 'button', class: 'btn so-copier', onclick: copierVers }, 'Copier les réglages vers');
  const emplacement = h('select', { class: 'sel-nat so-emplacement', 'aria-label': 'Emplacement dans la machine' });
  const nomRange = h('input', { type: 'text', class: 'so-nom', maxlength: 12, 'aria-label': 'Nom du son (12 caractères au plus)' });
  const ranger = h('button', { type: 'button', class: 'btn so-ranger', onclick: rangerDans }, 'Ranger dans la machine…');
  const pied = h('div', { class: 'so-pied' },
    h('div', { class: 'so-ligne' }, copier, cible),
    h('div', { class: 'so-ligne' }, ranger, emplacement, nomRange));
  const boite = h('dialog', { class: 'so-boite', 'aria-labelledby': 'so-titre', closedby: 'any', tabindex: -1 },
    h('header', {}, entete, h('button', { type: 'button', class: 'btn', 'aria-label': 'Fermer', onclick: () => boite.close() }, '×')),
    moteurs, h('div', { class: 'so-filtres' }, recherche, seulsDx), ul, pied);
  racine.append(boite);

  const laPiste = () => karma.etat.pistes[piste];
  const signaler = (e) => ctx.dire(e.message, 'erreur');
  const exclusif = async (fn) => {
    if (occupe) return;
    occupe = true;
    try { await fn(); } catch (e) { signaler(e); } finally { occupe = false; dessiner(); }
  };

  // Un changement de son annulable : seul ce qu'il a changé est remis.
  const annulable = (libelle, fn) => ctx.transaction(libelle, fn);

  const nomUsine = (moteur, n) => cat.nomSon(karma.etat.machine.moteurs[moteur], n) ?? titre(karma.etat.sons[moteur]?.presets[n] ?? `Son ${n + 1}`);

  function sons() {
    const p = laPiste();
    if (p.batterie) {
      const d = karma.desc(piste, karma.etat.machine.pE0);
      const entree = cat.param('piste', karma.etat.machine.pE0, 'BATTERIE', piste);
      return Array.from({ length: d.max - d.min + 1 }, (_, k) => ({
        cle: `k${d.min + k}`, nom: entree ? cat.format(entree, d.min + k).texte : d.noms[k], genre: 'kit', n: d.min + k, courant: p.params[karma.etat.machine.pE0] === d.min + k,
      }));
    }
    const moteur = karma.etat.machine.moteurs[moteurVu];
    const enJeu = p.moteur === moteurVu && cleEnJeu(karma, p);
    const usine = sonsUsine(karma, moteurVu).map((s) => ({
      ...s, genre: 'usine', courant: s.cle === enJeu, nom: s.nom ?? nomUsine(moteurVu, s.n),
      type: s.banque && CATEGORIES[s.categorie], sorte: s.banque ? `DX7 ${s.banque}` : CATEGORIES[cat.MOTEURS[moteur]?.sons?.[s.n]?.categorie] ?? '',
    }));
    const perso = utilisateur.filter((s) => s.utilise && s.moteur === moteurVu)
      .map((s) => ({ cle: `u${s.emplacement}`, nom: s.nom, sorte: `Machine ${u(s.emplacement)}`, genre: 'machine', n: s.emplacement, courant: false }));
    return [...usine.filter((s) => !s.banque), ...perso, ...usine.filter((s) => s.banque)];
  }

  async function choisir(s) {
    if (!pret(ctx) || !s) return;
    await exclusif(async () => {
      if (s.genre === 'kit') {
        const id = karma.etat.machine.pE0;
        const t = piste;
        await annulable('Kit de batterie', () => karma.regler(t, id, s.n));
      } else if (s.genre === 'usine') {
        if (ctx.changerSon) await ctx.changerSon(piste, moteurVu, s.n, s.reglages);
        else await annulable(`Son de la piste ${piste + 1}`, () => karma.choisirSon(piste, moteurVu, s.n, s.reglages));
      } else {
        const t = piste;
        await annulable(`Son de la piste ${t + 1}`, () => karma.chargerUtilisateur(t, s.n));
      }
    });
    ul.querySelector('[aria-selected="true"] button')?.focus();
  }

  async function effacer(s) {
    const ok = await ctx.confirmer({
      titre: `Effacer « ${s.nom} » de la machine ?`, texte: `L’emplacement ${u(s.n)} de la machine sera vidé. Cmd+Z le remet.`, ok: 'Effacer', danger: true,
    });
    if (!ok) return;
    await exclusif(async () => {
      const avant = await karma.lireUtilisateur(s.n);
      await karma.effacerUtilisateur(s.n);
      ctx.histoire.ajouter({
        libelle: `Effacement du son ${u(s.n)}`,
        annuler: async () => { await karma.remettreUtilisateur(avant); await relireUtilisateur(); },
        refaire: async () => { await karma.effacerUtilisateur(s.n); await relireUtilisateur(); },
      });
      await relireUtilisateur();
    });
  }

  async function rangerDans() {
    if (!pret(ctx)) return;
    const n = Number(emplacement.value);
    const t = piste;
    const nom = nomRange.value.trim();
    const deja = utilisateur[n]?.utilise ? utilisateur[n].nom : null;
    const ok = await ctx.confirmer({
      titre: `Ranger le son de la piste ${t + 1} en ${u(n)} ?`,
      texte: `${deja ? `« ${deja} » sera remplacé. ` : ''}La machine écrit dans sa mémoire : le son, et les 16 premiers pas de la piste.`,
      ok: 'Ranger', danger: Boolean(deja),
    });
    if (!ok) return;
    await exclusif(async () => {
      const avant = await karma.lireUtilisateur(n);
      await karma.rangerUtilisateur(t, n, nom);
      const apres = await karma.lireUtilisateur(n);
      ctx.histoire.ajouter({
        libelle: `Son rangé en ${u(n)}`,
        annuler: async () => { await karma.remettreUtilisateur(avant); await relireUtilisateur(); },
        refaire: async () => { await karma.remettreUtilisateur(apres); await relireUtilisateur(); },
      });
      await relireUtilisateur();
      ctx.dire(`Son rangé dans la machine en ${u(n)}.`, 'ok');
    });
  }

  async function copierVers() {
    if (!pret(ctx)) return;
    const de = piste;
    const vers = Number(cible.value);
    const source = karma.etat.pistes[de];
    const but = karma.etat.pistes[vers];
    const meme = source.moteur === but.moteur;
    const ok = await ctx.confirmer({
      titre: `Copier les réglages de la piste ${de + 1} vers la piste ${vers + 1} ?`,
      texte: meme ? 'Tout le son est copié. Volume, séquence et tonalité restent.'
        : `La piste ${vers + 1} garde son moteur (${titre(cat.moteur(vers))} ; chaque piste a le sien) : enveloppe, LFO, filtre, voix, arpège, Slicer, insert et envois sont copiés, pas les 8 réglages du moteur ${titre(cat.moteur(de))}. Volume, séquence et tonalité restent.`,
      ok: 'Copier',
    });
    if (!ok) return;
    await exclusif(() => annulable(`Copie vers la piste ${vers + 1}`, async () => {
      const { pCount, pE0 } = karma.etat.machine;
      const travaux = [];
      for (let id = 0; id < (meme ? pCount : pE0); id++) {
        const d = karma.desc(vers, id);
        if (!d || d.min === d.max || GARDES_ID.has(id) || GARDES.has(d.label)) continue;
        const v = karma.etat.pistes[de].params[id];
        if (karma.etat.pistes[vers].params[id] !== v) travaux.push(karma.regler(vers, id, v));
      }
      await Promise.all(travaux);
      ctx.dire(`${travaux.length} réglage(s) copiés sur la piste ${vers + 1}.`, 'ok');
    }));
  }

  async function relireUtilisateur() {
    utilisateur = pret(ctx) ? await karma.listerUtilisateur() : [];
    dessiner();
  }

  function dessiner() {
    if (!boite.open || !pret(ctx)) return;
    const p = laPiste();
    boite.style.setProperty('--trk', COULEURS[piste]);
    entete.textContent = p.batterie ? 'Kits de batterie' : `Sons de la piste ${piste + 1}`;
    moteurs.hidden = p.batterie || p.moteursPermis.length < 2;
    const permis = p.batterie ? [] : p.moteursPermis;
    refaireSiChange(moteurs, [permis, moteurVu], () => permis.map((k) => h('button', {
      type: 'button', class: 'btn mini', 'aria-pressed': k === moteurVu ? 'true' : 'false', 'data-moteur': k,
      onclick: () => { moteurVu = k; dessiner(); },
    }, `Moteur ${titre(karma.etat.machine.moteurs[k])}`)));
    const q = plat(recherche.value.trim());
    const tous = sons();
    seulsDx.hidden = !tous.some((s) => s.banque);
    const dx = !seulsDx.hidden && seulsDx.ariaPressed === 'true';
    const visibles = tous.filter((s) => (!dx || s.banque) && (!q || plat(`${s.nom} ${s.type ?? ''} ${s.sorte ?? ''}`).includes(q)));
    const avaitFocus = ul.contains(document.activeElement);
    const rang = Math.max(0, visibles.findIndex((s) => s.courant));
    const ligne = (s, k) => h('div', { class: 'so-son', role: 'option', 'aria-selected': s.courant ? 'true' : 'false' },
      h('button', { type: 'button', class: 'so-choisir', 'data-cle': s.cle, tabindex: k === rang ? 0 : -1, onclick: () => choisir(s) },
        h('b', {}, s.nom), s.sorte && h('small', {}, s.sorte)),
      s.genre === 'machine' && h('button', { type: 'button', class: 'btn mini so-effacer', 'aria-label': `Effacer ${s.nom} de la machine`, onclick: () => effacer(s) }, '×'));
    refaireSiChange(ul, [piste, moteurVu, rang, visibles.map((s) => [s.cle, s.nom, s.type, s.sorte, s.genre, s.courant])], () => {
      if (!visibles.length) return [h('p', { class: 'so-rien' }, 'Aucun son ne correspond.')];
      // les sons DX7 : un titre par type
      const lignes = visibles.map((s, k) => [s.type, ligne(s, k)]);
      const types = [...new Set(lignes.map(([t]) => t).filter(Boolean))];
      return [...lignes.filter(([t]) => !t).map(([, l]) => l), ...types.map((t) => h('div', { class: 'so-type', role: 'group', 'aria-label': `${t}, sons DX7` },
        h('h3', { 'aria-hidden': 'true' }, t), ...lignes.filter(([x]) => x === t).map(([, l]) => l)))];
    });
    if (avaitFocus) ul.querySelector('[tabindex="0"]')?.focus();
    ul.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' });
    pied.hidden = p.batterie;
    if (p.batterie) return;
    const valeurCible = cible.value;
    cible.replaceChildren(...[0, 1, 2].filter((t) => t !== piste).map((t) => h('option', { value: t }, `Piste ${t + 1} (${titre(cat.moteur(t))})`)));
    if ([...cible.options].some((o) => o.value === valeurCible)) cible.value = valeurCible;
    const choisiAvant = emplacement.value;
    emplacement.replaceChildren(...utilisateur.map((s) => h('option', { value: s.emplacement }, `${u(s.emplacement)} · ${s.utilise ? s.nom : 'libre'}`)));
    emplacement.value = choisiAvant || String(utilisateur.find((s) => !s.utilise)?.emplacement ?? 0);
    if (document.activeElement !== nomRange && !nomRange.dataset.tape) nomRange.value = (cat.nomSon(cat.moteur(piste), p.preset, p.params) ?? '').slice(0, 12);
  }

  // Flèches : passer au son voisin ET le choisir.
  m.ecouter(ul, 'keydown', (e) => {
    const d = { ArrowUp: -1, ArrowDown: 1 }[e.key];
    const boutons = [...ul.querySelectorAll('.so-choisir')];
    const k = boutons.indexOf(e.target);
    if (!d || k < 0) return;
    e.preventDefault();
    const suivant = boutons[k + d];
    if (!suivant) return;
    suivant.focus();
    suivant.click();
  });
  const duHaut = () => { ul.scrollTop = 0; dessiner(); };      // les résultats se lisent du premier
  const filtrer = (oui) => { seulsDx.ariaPressed = String(oui); duHaut(); };
  m.ecouter(recherche, 'input', duHaut);
  m.ecouter(recherche, 'keydown', (e) => { if (e.key === 'ArrowDown') { e.preventDefault(); ul.querySelector('[tabindex="0"]')?.focus(); } });
  m.ecouter(nomRange, 'input', () => { nomRange.dataset.tape = '1'; });
  m.ecouter(nomRange, 'keydown', (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); apresSaisie(boite); } });
  m.ajouter(karma.sur('change', ({ portee, piste: t, id }) => {
    if (portee === 'connexion') { if (!karma.etat.connecte) boite.close(); return; }
    // MODEL et HARM changent de son DX7
    if (portee === 'tout' || portee === 'son' || (portee === 'param' && t === piste && id >= karma.etat.machine.pE0)) dessiner();
  }));

  function ouvrir(p = choix.piste, ancre = null) {
    if (!pret(ctx)) { ctx.dire('Branche le FM-1 pour changer de son.'); return; }
    piste = p;
    choix.choisirPiste(p);
    moteurVu = laPiste().moteur;
    recherche.value = '';
    seulsDx.ariaPressed = 'false';
    delete nomRange.dataset.tape;
    if (!boite.open) boite.showModal();
    // Près de la carte qui l'a demandé, sans sortir de l'écran.
    const r = ancre?.getBoundingClientRect?.();
    boite.style.margin = r ? '0' : '';
    if (r) {
      const l = boite.offsetWidth;
      boite.style.insetInlineStart = `${Math.max(8, Math.min(r.left, innerWidth - l - 8))}px`;
      boite.style.insetBlockStart = `${Math.max(8, Math.min(r.bottom + 4, innerHeight - boite.offsetHeight - 8))}px`;
      boite.style.insetInlineEnd = 'auto';
      boite.style.insetBlockEnd = 'auto';
    }
    dessiner();
    recherche.focus();
    relireUtilisateur().catch(signaler);
  }

  return { detruire() { m.finir(); boite.remove(); }, ouvrir };
}
