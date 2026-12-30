// SPDX-License-Identifier: GPL-3.0-only
// Sauvegardes sur le Mac : copie en direct (../sauvegarde-directe.js), version gardée en un clic, liste lisible,
// restauration par parties, renommage, export, import, son d'une piste seul.
import { apresSaisie, poserTexte, refaireSiChange } from '../texte.js';
import { image } from '../image.js';
import { verifierSauvegarde, nomObjet, comparer } from '../karma.js';
import { feuille, h, menage, pret } from './jeu-commun.js';
import { lier, info } from './bulle.js';
import { SauvegardeDirecte } from '../sauvegarde-directe.js';
import { FORMAT as MORCEAU, controlerMorceau } from '../morceaux.js';
import { FORMAT as CHANSON, controlerChanson } from '../chanson.js';

const PAS_CONNU = 'Ce fichier n’est ni une sauvegarde, ni une chanson, ni une boucle, ni un son du FM-1.';
const TAILLE_MAX = 20_000_000;   // octets, comme l'import natif (Panneau.swift)
const GELES = 'fm1.sauvegardes-gelees';     // fichiers automatiques restaurés : la copie ne les réécrit plus
const SYNC = 13;                // réglage global de la machine ; 1 = USB
const PARTIES = [
  { cle: 'tout', nom: 'Tout', objets: null },
  { cle: 'travail', nom: 'Ta boucle', objets: [0] },
  { cle: 'a', nom: 'Boucle A', objets: [2] },
  { cle: 'b', nom: 'Boucle B', objets: [3] },
  { cle: 'c', nom: 'Boucle C', objets: [4] },
  { cle: 'd', nom: 'Boucle D', objets: [5] },
  { cle: 'reglages', nom: 'Réglages', objets: [1, 10] },
  { cle: 'sons', nom: 'Sons utilisateur et kits', objets: [6, 7, 8, 9] },
];

const deux = (n) => String(n).padStart(2, '0');
const horodatage = (d = new Date()) => `${d.getFullYear()}-${deux(d.getMonth() + 1)}-${deux(d.getDate())} ${deux(d.getHours())}h${deux(d.getMinutes())}`;
const dateClaire = (iso) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? 'date inconnue' : new Intl.DateTimeFormat('fr-FR', { dateStyle: 'full', timeStyle: 'short' }).format(d);
};

// Une erreur, en une phrase qui dit quoi faire.
export function expliquer(erreur) {
  const m = erreur?.message ?? String(erreur);
  if (erreur?.code === 'lecture-en-cours' || /Arrêtez? la séquence/.test(m)) return 'La séquence est en marche. Arrête-la (bouton PLAY de la machine, ou Lecture en haut), puis recommence.';
  if (['abime', 'format', 'incomplete', 'version'].includes(erreur?.code)) return `${m} Rien n’a été écrit sur la machine.`;
  if (erreur instanceof SyntaxError) return 'Ce fichier est abîmé (JSON illisible). Rien n’a été écrit sur la machine.';
  if (/déconnecté|non branché|ne répond|pas de réponse/i.test(m)) {
    return 'La machine a été débranchée pendant l’opération. Rebranche-la et relance la même restauration : chaque objet est écrit en entier ou pas du tout.';
  }
  if (erreur?.ecrits) return `${m} Déjà restaurés : ${erreur.ecrits.map((id) => nomObjet(id)).join(', ') || 'aucun'}. Relancer la restauration suffit.`;
  return m;
}

export function monter(racine, ctx) {
  feuille(new URL('./sauvegardes.css', import.meta.url));
  const { karma, choix } = ctx;
  const m = menage();
  let liste = [];
  let contenus = new Map();       // nom -> contenu (ou Error)
  const lus = new Map();          // nom -> {empreinte, contenu} : un fichier n'est relu que s'il a changé
  let present = null;             // {objects} : la mémoire de la machine à l'ouverture
  let occupe = false;
  let ouvert = null;              // {nom, quoi: 'restaurer'|'renommer'}
  let tempo = null;              // état du pont : syncOrigine va dans le fichier
  let temoin = null;             // restauration pas allée au bout
  let temoinVu = '';             // la date de celle qu'on a déjà montrée
  let enRestauration = false;

  const appeler = (nom, args) => ctx.pont.appeler(nom, args);
  const signaler = (erreur) => { ctx.dire(expliquer(erreur), 'erreur'); etat.textContent = expliquer(erreur); etat.classList.add('erreur'); };

  const sauver = h('button', { type: 'button', class: 'btn pri sv-sauver', onclick: () => sauvegarder() }, h('span', {}, 'Garder', h('span', { class: 'sv-long' }, ' une version')));
  const voir = h('button', { type: 'button', class: 'btn sv-voir', onclick: () => ouvrir() }, 'Sauvegardes');
  const compte = h('span', { class: 'sv-compte' });
  // L'état de la copie en direct. Lu à la demande ; seuls un échec et le retour à la normale sont annoncés.
  const direct = h('span', { class: 'sv-direct' });
  const annonce = h('span', { class: 'sr sv-annonce', role: 'status' });
  lier(direct, 'sauvegarder', { bouton: false });
  lier(sauver, 'sauvegarder', { bouton: false });
  lier(voir, 'sauvegardes', { bouton: false });
  const zone = h('span', { class: 'sv' }, direct, sauver, voir, annonce);
  racine.append(zone);

  const etat = h('p', { class: 'sv-etat', role: 'status' });
  const ul = h('ul', { class: 'sv-liste' });
  const sonPiste = h('button', { type: 'button', class: 'btn sv-son-garder', onclick: enregistrerSon });
  const sonDehors = h('button', { type: 'button', class: 'btn sv-son-exporter', onclick: exporterSonPiste });
  const garderVersion = h('button', { type: 'button', class: 'btn pri sv-garder-version', onclick: () => sauvegarder() }, 'Garder une version');
  const tout = h('button', { type: 'button', class: 'btn pri sv-tout', onclick: () => exporterTout() }, 'Exporter tout…');
  const boutonImporter = h('button', { type: 'button', class: 'btn pri sv-importer', onclick: () => importer() }, 'Importer un fichier…');
  const propose = h('div', { class: 'sv-propose' });
  propose.hidden = true;
  // Trois groupes nommés : Garder, Importer, Exporter.
  const groupe = (nom, module, note, ...boutons) => {
    const titre = h('h3', {}, nom);
    if (module) lier(titre, module, { bouton: false });
    return h('section', { class: 'sv-groupe', 'data-groupe': nom.toLowerCase() }, titre, ...boutons, h('p', { class: 'sv-note' }, note));
  };
  const fermer = h('button', { type: 'button', class: 'btn sv-fermer', onclick: () => boite.close(), 'aria-label': 'Fermer', autofocus: true }, '×');
  const boite = h('dialog', { class: 'sv-boite', 'aria-labelledby': 'sv-titre', closedby: 'any', tabindex: -1 },
    h('header', {}, h('h2', { id: 'sv-titre' }, 'Sauvegardes'),
      h('button', { type: 'button', class: 'btn mini sv-finder', onclick: () => montrerDossier() }, 'Montrer le dossier dans le Finder'),
      fermer),
    h('p', { class: 'sv-role' }, 'Pour revenir en arrière sur tout le FM-1. Pour garder une chanson ou une boucle et la rejouer, prends Chanson.'),
    h('div', { class: 'sv-actions' },
      groupe('Garder', 'sauvegarder', 'Dans la liste ci-dessous, sur le Mac.', garderVersion, sonPiste),
      groupe('Importer', 'importer', 'Ou glisse le fichier sur la fenêtre. Rien n’est écrit sur le FM-1.', boutonImporter),
      groupe('Exporter', 'exporter', 'Un fichier que tu ranges où tu veux et que tu relis avec Importer. « Exporter tout » marche aussi avec l’éditeur en ligne de KARMA.', tout, sonDehors)),
    propose, etat, ul);
  document.body.append(boite);

  const montrerDossier = () => appeler('fichiers.montrer', {}).catch(signaler);

  const dire = (texte) => { etat.textContent = texte; etat.classList.remove('erreur'); };

  /* ---- le message court après « Sauvegarder » ---- */
  let sauve = null;
  let delai;
  const bulle = h('div', { class: 'sv-bulle', popover: 'manual', role: 'status' });
  const taire = () => { clearTimeout(delai); if (bulle.matches(':popover-open')) bulle.hidePopover(); };
  const patienter = () => { clearTimeout(delai); delai = setTimeout(() => (bulle.matches(':hover, :focus-within') ? patienter() : taire()), 8000); };
  document.body.append(bulle);
  function annoncer(nom) {
    sauve = nom;
    bulle.replaceChildren(h('span', {}, 'Version gardée · '), h('button', { type: 'button', class: 'btn mini sv-bulle-renommer', onclick: renommerDernier }, 'Renommer'));
    bulle.title = nom.replace(/\.json$/, '');
    if (!bulle.matches(':popover-open')) bulle.showPopover();
    patienter();
  }
  async function renommerDernier() {
    taire();
    await ouvrir();
    ouvert = { nom: sauve, quoi: 'renommer' };
    dessiner();
  }

  async function exclusif(fn) {
    if (occupe) { ctx.dire('Une sauvegarde est déjà en cours.'); return undefined; }
    occupe = true;
    zone.classList.add('occupe');
    try { return await fn(); } catch (erreur) { signaler(erreur); return undefined; } finally {
      occupe = false;
      zone.classList.remove('occupe');
      montrer(directe.etat);
    }
  }
  const progres = (verbe) => (fait, total) => {
    const p = Math.round((fait * 100) / (total || 1));
    direct.textContent = 'Copie…';
    dire(`${verbe} : ${p} %`);
  };

  async function relire() {
    liste = (await appeler('fichiers.lister')).filter((f) => f.type !== 'morceau' && f.type !== 'chanson');   // ceux-là ont leur popup
    const vus = new Map();
    for (const f of liste) {
      const empreinte = `${f.date}|${f.taille}`;
      let contenu = lus.get(f.nom)?.empreinte === empreinte ? lus.get(f.nom).contenu : undefined;
      if (contenu === undefined) {
        try {
          contenu = await appeler('fichiers.lire', { nom: f.nom });
          lus.set(f.nom, { empreinte, contenu });
        } catch (e) { contenu = e; }
      }
      vus.set(f.nom, contenu);
    }
    contenus = vus;
    for (const nom of lus.keys()) if (!vus.has(nom)) lus.delete(nom);
    compter();
  }

  // « Avant restauration » n'est pas gardée à la main : elle est rangée avec les versions, sans compter.
  function compter() {
    const n = liste.filter((f) => f.type === 'sauvegarde' && !f.auto && !contenus.get(f.nom)?.fm1?.avantRestauration).length;
    if (!compte.isConnected) voir.append(compte);
    poserTexte(compte, ` (${n})`);
  }

  async function lirePresent() {
    present = null;
    if (!pret(ctx)) return;
    try { present = { objects: await karma.lireObjets() }; } catch (e) { signaler(e); }
  }

  async function ouvrir() {
    if (!boite.open) boite.showModal();
    ouvert = null;
    proposer(null);
    dire('Lecture…');
    try {
      await relire();
      dessiner();
      await lirePresent();
      dire(liste.length ? '' : 'Aucune sauvegarde pour le moment.');
      dessiner();
    } catch (e) { signaler(e); }
  }

  /* ---- sauvegarder ---- */
  // Un fichier n'est gardé, et annoncé, que complet : contrôlé avant l'écriture et relu après.
  async function ecrire(nom, contenu, options = {}) {
    const s = { ...contenu, fm1: { ...contenu.fm1, syncOrigine: tempo?.syncOrigine ?? null } };
    verifierSauvegarde(s);
    const r = await appeler('fichiers.ecrire', { nom: `${nom}.json`, contenu: s, ...options });
    try { verifierSauvegarde(await appeler('fichiers.lire', { nom: r.nom })); } catch (e) {
      await appeler('fichiers.corbeille', { nom: r.nom }).catch(() => {});
      throw e;
    }
    return r.nom;
  }

  async function ecrireComplete(nom) {
    const s = await karma.sauvegardeComplete(progres('Lecture de la machine'), { nom, automatique: false });
    const reel = await ecrire(nom, s);
    directe.noter(s.objects);
    return reel;
  }

  // L'état d'avant une boucle ou une chanson chargée, une boucle écrite ou une page blanche, rangé comme « Avant restauration ».
  // `pour` : ce que l'appli dit écrire ; il retrouve ce fichier si l'écriture est coupée (voir interrompue).
  // `unique` : la même copie, refaite à chaque fois (passer d'une chanson à l'autre, chacune gardée dans sa place).
  async function garderAvant(titre, pour, { unique = false } = {}) {
    const nom = (unique ? titre : `${titre} ${horodatage()}`).replace(/[/\\:]/g, '-').slice(0, 96);
    const s = await karma.sauvegardeComplete(undefined, { nom });
    await ecrire(nom, { ...s, fm1: { ...s.fm1, avantRestauration: true, pour } }, unique ? { remplacer: true, sansCorbeille: true } : {});
    directe.noter(s.objects);
    relire().catch(() => {});
  }

  // La date et les sons des quatre pistes : de quoi reconnaître la sauvegarde sans la renommer.
  function nomPropose() {
    const sons = karma.etat.pistes.map((p, i) => (i < 3 && ctx.cat.nomSon(ctx.cat.moteur(i), p.preset)) || karma.nomSon(i));
    return `${horodatage()} · ${sons.join(', ')}`.replace(/[/\\:]/g, '-').slice(0, 96).trim();
  }

  // En un clic : le fichier est écrit tout de suite, sans fenêtre.
  async function sauvegarder() {
    if (!pret(ctx)) { ctx.dire('Branche le FM-1 pour sauvegarder.', 'erreur'); return null; }
    const nom = await exclusif(() => ecrireComplete(nomPropose()));
    if (!nom) return null;
    await relire();
    if (!boite.open) { annoncer(nom); return nom; }
    await lirePresent();
    ouvert = { nom, quoi: 'renommer' };
    dire('Version gardée. Change le nom si tu veux, puis Entrée.');
    dessiner();
    return nom;
  }

  /* ---- la copie en direct ---- */
  const memoire = {
    lire: () => { try { return JSON.parse(globalThis.localStorage?.getItem(GELES) ?? '[]'); } catch { return []; } },
    ecrire: (noms) => { try { globalThis.localStorage?.setItem(GELES, JSON.stringify(noms)); } catch { /* sans mémoire : tant pis */ } },
  };
  const directe = new SauvegardeDirecte({
    karma,
    appeler,
    bloque: () => occupe || enRestauration || ctx.morceaux?.enCours || temoin?.etat === 'en cours' || Boolean(ctx.enregistrement) || ctx.wavEnSerie,   // séquenceur armé, « piste par piste » en cours
    temoin: () => temoin,
    syncOrigine: () => tempo?.syncOrigine ?? null,
    geles: memoire.lire(),
    surGel: memoire.ecrire,
    surEtat: (e) => {
      montrer(e);
      // La fenêtre ouverte suit, sauf pendant qu'on y fait quelque chose.
      if (!e.ecrit || !boite.open || ouvert || enRestauration) return;
      // une ligne de plus sous le curseur ferait cliquer sur la voisine : on attend qu'il sorte de la liste
      const suivre = () => { if (boite.open && !ouvert && !enRestauration) relire().then(dessiner).catch(signaler); };
      if (ul.matches(':hover')) ul.addEventListener('pointerleave', suivre, { once: true });
      else suivre();
    },
  });
  let ratee = false;
  function montrer({ etat: quoi, quand, raison }) {
    const texte = quoi === 'copie' ? 'Copie…' : quoi === 'ratee' ? 'Copie ratée'
      : quoi === 'garde' && quand ? `Gardé à ${deux(quand.getHours())}:${deux(quand.getMinutes())}` : '';
    if (direct.textContent !== texte) direct.textContent = texte;
    direct.classList.toggle('ratee', quoi === 'ratee');
    if (quoi === 'ratee') info(direct, `Copie ratée : ${raison} Nouvel essai dans quelques secondes.`.replace(/\.? Nouvel/, '. Nouvel'));
    else if (quoi !== 'copie') info(direct, '');
    if (quoi === 'ratee' && !ratee) { ratee = true; annonce.textContent = 'Copie sur le Mac ratée'; }
    else if (quoi === 'garde' && ratee) { ratee = false; annonce.textContent = 'Copie sur le Mac reprise'; }
  }
  const tic = () => directe.tic();
  const minuterie = setInterval(tic, 1000);
  m.ecouter(document, 'visibilitychange', tic);

  /* ---- restaurer ---- */
  // Une confirmation à soi : elle dit tout ce qui change et ne change pas, avec la case des réglages de branchement.
  function demander({ titre, lignes, coche, boutons }) {
    return new Promise((resoudre) => {
      const caseBr = coche && h('input', { type: 'checkbox', class: 'sv-branchement' });
      const d = h('dialog', { class: 'confirmation sv-conf', 'aria-label': titre },
        h('form', { method: 'dialog' }, h('h2', {}, titre), ...lignes.map((l) => h('p', {}, l)),
          coche && h('label', {}, caseBr, h('span', {}, coche)),
          h('menu', {}, ...boutons.map(([valeur, texte, classe]) => h('button', { type: 'submit', class: `btn ${classe ?? ''}`, value: valeur }, texte)))));
      d.addEventListener('close', () => { d.remove(); resoudre({ choix: d.returnValue, coche: Boolean(caseBr?.checked) }); });
      document.body.append(d);
      d.showModal();
    });
  }

  // Pendant l'écriture, la fenêtre ne se ferme pas et le clavier se tait : ⌘Z réécrirait un ancien réglage dans le
  // projet en cours de remise. Pris sur la fenêtre et en capture : le focus peut être retombé sur la page.
  const taireClavier = (e) => { e.stopPropagation(); if (e.key !== 'Tab') e.preventDefault(); };
  m.ajouter(() => removeEventListener('keydown', taireClavier, true));
  function verrouiller(oui) {
    enRestauration = oui;
    if (oui) addEventListener('keydown', taireClavier, true); else removeEventListener('keydown', taireClavier, true);
    boite.setAttribute('closedby', oui ? 'none' : 'any');
    fermer.disabled = oui;
    boite.classList.toggle('restauration', oui);
  }
  m.ecouter(boite, 'cancel', (e) => { if (enRestauration) e.preventDefault(); });

  async function restaurer(f, partie) {
    const s = contenus.get(f.nom);
    const objets = partie.objets ?? undefined;
    let trouves;
    try {
      if (s instanceof Error) throw s;
      trouves = verifierSauvegarde(s);
    } catch (e) { signaler(e); return false; }
    const vises = (objets ?? [...trouves.keys()]).filter((id) => trouves.has(id) && id < 32);
    if (!vises.length) { signaler(new Error('Cette sauvegarde ne contient pas ce que tu as choisi.')); return false; }
    const lignes = vises.map((id) => `${nomObjet(id)}${trouves.get(id).length ? '' : ' (vide dans la sauvegarde : sera effacé)'}`);
    const reglages = vises.some((id) => id === 1 || id === 10);
    const texte = `Restauration de « ${f.titre} » (${partie.nom})`;
    const reponse = await demander({
      titre: `Restaurer « ${f.titre} » ?`,
      lignes: [
        `Sera remplacé sur la machine : ${lignes.join(', ')}.`,
        `Ne sera pas remplacé : les échantillons (ils se remettent avec l’éditeur officiel)${reglages ? ' ; les réglages de branchement (synchro, entrée MIDI, canaux MIDI, rôle des potards en MIDI), qui restent ceux de la machine' : ''}${objets ? ' ; tout le reste' : ''}.`,
        'L’état présent est d’abord sauvegardé, sous « Avant restauration » (jamais effacé automatiquement).',
      ],
      coche: reglages ? 'Reprendre aussi les réglages de branchement du fichier' : null,
      boutons: [['non', 'Annuler'], ['oui', 'Restaurer', 'danger']],
    });
    if (reponse.choix !== 'oui') return false;
    const reprise = temoin?.etat === 'interrompue';
    directe.geler(f.nom);
    return Boolean(await exclusif(async () => {
      let pose = false;
      let ok = false;
      verrouiller(true);
      try {
        const r = await karma.restaurer(s, {
          objets,
          branchement: reponse.coche,
          avant: async (etatAvant) => {
            const nom = `Avant restauration ${horodatage()}`;
            // `pour` retrouve ce fichier si la restauration est interrompue ; une reprise ne le remplace pas.
            await ecrire(nom, { ...etatAvant, fm1: { nom, note: '', automatique: false, avantRestauration: true, ...(reprise ? {} : { pour: texte }) } });
            await appeler('occupe', { oui: true, texte });
            pose = true;
          },
        }, progres('Écriture'));
        ok = true;
        // Fichier fait pendant que l'appli tenait la synchro sur USB : avec la case et Synchro décochée, c'est la
        // valeur d'origine notée dans le fichier qui revient, pas USB.
        const origine = s.fm1?.syncOrigine;
        let nonSync = null;
        if (reponse.coche && !tempo?.synchro && vises.includes(1) && Number.isInteger(origine) && karma.etat.globaux[SYNC] === 1 && origine !== 1) {
          try { await karma.reglerGlobal(SYNC, origine); await karma.vider(); } catch (e) { nonSync = e; }
        }
        // SYNC refusé : la restauration, elle, est faite ; le dire en dernier.
        const refus = reglages ? await appeler('tempo.reposer').then(() => null, (e) => e) : null;
        // Posé par l'appli, hors de l'écran : SYNC s'y lirait encore comme avant. Comme pour SYNC : fait, puis dit.
        const nonRelu = reglages ? await karma.relireGlobaux().then(() => null, (e) => e) : null;
        const echantillons = r.ignores.length ? ` Non écrits : ${r.ignores.map((id) => nomObjet(id)).join(', ')}.` : '';
        ctx.dire(`Restauré : ${r.ecrits.map((id) => nomObjet(id)).join(', ')}.${echantillons}`, 'ok');
        ouvert = null;
        const nonListe = await relire().then(lirePresent).then(() => null, (e) => e);
        dire(`Restauration terminée.${echantillons}`);
        dessiner();
        for (const e of [nonSync, refus, nonRelu, nonListe]) if (e) signaler(e);
        return true;
      } finally {
        // Même après un échec : la machine a pu changer, les anciennes annulations ne valent plus.
        ctx.histoire.vider();
        verrouiller(false);
        if (pose) await appeler('occupe', { oui: false, ok }).catch(signaler);
      }
    }));
  }

  /* ---- une restauration interrompue, vue au lancement ---- */
  async function interrompue(t) {
    await relire().catch(signaler);
    const [, titre, nomPartie] = /« (.*) » \((.*)\)$/.exec(t.texte ?? '') ?? [];
    const source = liste.find((f) => f.titre === titre);
    if (source) directe.geler(source.nom);
    const partie = PARTIES.find((p) => p.nom === nomPartie) ?? PARTIES[0];
    const avant = liste.find((f) => contenus.get(f.nom)?.fm1?.pour === t.texte);
    const { choix: quoi } = await demander({
      titre: 'Une écriture dans le FM-1 a été interrompue',
      lignes: [`${t.texte ?? 'Restauration'}, le ${dateClaire(t.date)}.`, `Déjà écrit sur la machine : ${t.ecrits?.map((id) => nomObjet(id)).join(', ') || 'on ne sait pas'}.`,
        'Le reste est resté comme avant : la machine mélange les deux états.'],
      boutons: [['ecarter', 'Ignorer'], ...(avant ? [['avant', 'Revenir à l’état d’avant']] : []), ...(source ? [['reprendre', 'Reprendre la restauration', 'pri']] : []), ['plus-tard', 'Plus tard']],
    });
    if (quoi === 'ecarter') { await appeler('temoin.effacer').catch(signaler); return; }
    if (quoi !== 'avant' && quoi !== 'reprendre') return;
    if (!pret(ctx)) { ctx.dire('Branche le FM-1, puis relance l’application.', 'erreur'); return; }
    await ouvrir();
    await restaurer(quoi === 'avant' ? avant : source, quoi === 'avant' ? PARTIES[0] : partie);
  }
  m.ajouter(ctx.pont.sur('etat', (e) => {
    tempo = e.tempo;
    temoin = e.temoin ?? null;
    voirTemoin();
  }));
  // Une fois la machine lue, une fois par interruption. Celle d'une chanson dont l'appli se souvient : morceaux.js.
  function voirTemoin() {
    if (temoin?.etat !== 'interrompue' || temoinVu === temoin.date || enRestauration || ctx.morceaux?.reprend || !pret(ctx)) return;
    temoinVu = temoin.date;
    queueMicrotask(() => interrompue(temoin));
  }

  /* ---- sons d'une piste ---- */
  async function enregistrerSon() {
    if (!pret(ctx)) return;
    await exclusif(async () => {
      const son = karma.exporterSon(choix.piste);
      const nom = `Son ${ctx.cat.nomSon(ctx.cat.moteur(choix.piste), son.preset) ?? son.nom} (piste ${choix.piste + 1}) ${horodatage()}`;
      const r = await appeler('fichiers.ecrire', { nom: `${nom}.fm1son.json`, contenu: { ...son, fm1: { nom, note: '', automatique: false } } });
      await relire();
      ouvert = { nom: r.nom, quoi: 'renommer' };
      dire('Son enregistré. Change le nom si tu veux, puis Entrée.');
      dessiner();
    });
  }

  async function chargerSon(f) {
    const son = contenus.get(f.nom);
    if (son instanceof Error) { signaler(son); return; }
    const piste = choix.piste;
    const ok = await ctx.confirmer({
      titre: `Charger « ${f.titre} » sur la piste ${piste + 1} ?`,
      texte: 'Le son de cette piste sera remplacé. La séquence, le volume et la tonalité restent. Cmd+Z le ramène.',
      ok: 'Charger',
    });
    if (!ok) return;
    await exclusif(async () => {
      await ctx.transaction(`Son chargé sur la piste ${piste + 1}`, () => karma.importerSon(piste, son));
      ctx.dire(`Son chargé sur la piste ${piste + 1}.`, 'ok');
      dessiner();
    });
  }

  /* ---- exporter : l'état présent du FM-1, sans rien ajouter à la liste ---- */
  async function exporter(contenu, propose) {
    const r = await appeler('fichiers.exporter', { contenu, propose });
    if (!r.annule) { ctx.dire(`Exporté : ${r.chemin}`, 'ok'); dire(`Exporté : ${r.chemin}`); }
  }
  async function exporterTout() {
    if (!pret(ctx)) { ctx.dire('Branche le FM-1 pour exporter.', 'erreur'); return; }
    await exclusif(async () => {
      const nom = `FM-1 ${horodatage()}`;
      const s = await karma.sauvegardeComplete(progres('Lecture de la machine'), { nom, automatique: false });
      const complet = { ...s, fm1: { ...s.fm1, syncOrigine: tempo?.syncOrigine ?? null } };
      verifierSauvegarde(complet);
      dire('');
      await exporter(complet, `${nom}.json`);
    });
  }
  const nomDuSon = (son) => `Son ${ctx.cat.nomSon(ctx.cat.moteur(choix.piste), son.preset) ?? son.nom} (piste ${choix.piste + 1}) ${horodatage()}`;
  async function exporterSonPiste() {
    if (!pret(ctx)) { ctx.dire('Branche le FM-1 pour exporter.', 'erreur'); return; }
    await exclusif(async () => {
      const son = karma.exporterSon(choix.piste);
      const nom = nomDuSon(son);
      await exporter({ ...son, fm1: { nom, note: '', automatique: false } }, `${nom}.fm1son.json`);
    });
  }

  /* ---- importer : le fichier entre dans la liste, rien n'est écrit sur la machine ---- */
  // Rend ce qu'il faut garder : une boucle ou une chanson est réduite à ses champs connus.
  function controler(c) {
    if (c?.format === MORCEAU) return controlerMorceau(c);
    if (c?.format === CHANSON) return controlerChanson(c);
    if (c?.format === 'sloop-backup') verifierSauvegarde(c);
    else if (c?.format !== 'fm1-son' || !Array.isArray(c.params) || typeof c.moteur !== 'string') {
      throw new Error(PAS_CONNU);
    }
    return c;
  }
  // Ce qui vient d'arriver : la liste, et aussitôt « Restaurer… » ou « Charger sur la piste N… ». Une boucle ou une chanson
  // va dans la popup « Chanson », sur « Charger ».
  async function recevoir(nom, contenu) {
    if (contenu.format === MORCEAU || contenu.format === CHANSON) {
      if (boite.open) boite.close();
      await ctx.morceaux.recevoir(nom);
      return;
    }
    await relire();
    if (!boite.open) await ouvrir();
    const f = liste.find((x) => x.nom === nom);
    if (f && f.type !== 'son') ouvert = { nom, quoi: 'restaurer' };
    proposer(f);
    dire(`Importé : ${nom}`);
    dessiner();
  }
  function proposer(f) {
    propose.hidden = !f;
    propose.replaceChildren();
    if (!f) return;
    const son = f.type === 'son';
    propose.append(h('span', {}, `« ${f.titre} » est dans la liste.`),
      h('button', {
        type: 'button', class: 'btn pri sv-propose-go', disabled: !pret(ctx),
        onclick: () => (son ? chargerSon(f) : restaurer(f, PARTIES[0])),
      }, son ? `Charger sur la piste ${choix.piste + 1}…` : 'Restaurer…'));
  }
  async function importer() {
    await exclusif(async () => {
      const r = await appeler('fichiers.importer');
      if (r.annule) return;
      try { controler(r.contenu); } catch (e) {
        await appeler('fichiers.corbeille', { nom: r.nom }).catch(() => {});
        throw e;
      }
      await recevoir(r.nom, r.contenu);
    });
  }
  // Un fichier déposé sur la fenêtre : contenu non fiable, contrôlé avant d'être écrit.
  async function deposer(fichiers) {
    await exclusif(async () => {
      if (fichiers.length !== 1) throw new Error('Dépose un seul fichier à la fois.');
      const f = fichiers[0];
      if (!/\.json$/i.test(f.name)) throw new Error(PAS_CONNU);
      if (f.size > TAILLE_MAX) throw new Error('Ce fichier est trop gros pour une sauvegarde du FM-1 (20 Mo au plus).');
      const contenu = controler(JSON.parse(await f.text()));
      // ni « automatique » ni « avant restauration » venant d'ailleurs : c'est une version importée
      if (contenu.fm1) contenu.fm1 = { nom: String(contenu.fm1.nom ?? ''), note: String(contenu.fm1.note ?? ''), automatique: false, syncOrigine: contenu.fm1.syncOrigine ?? null };
      if (contenu.fm1 && !contenu.fm1.nom) delete contenu.fm1.nom;
      const r = await appeler('fichiers.ecrire', { nom: f.name, contenu });
      await recevoir(r.nom, contenu);
    });
  }

  async function renomObjet(f, nouveau) {
    ouvert = null;
    const propre = nouveau.trim();
    if (propre && propre !== f.titre) {
      try {
        const suite = f.type === 'son' ? '.fm1son.json' : '.json';
        await appeler('fichiers.renommer', { nom: f.nom, nouveau: `${propre.replace(/[/\\:]/g, '-')}${suite}` });
        await relire();
        dire('Renommé.');
      } catch (e) { signaler(e); }
    }
    dessiner();
  }

  /* ---- la liste ---- */
  function difference(f) {
    const c = contenus.get(f.nom);
    if (c instanceof Error) return ['sv-diff erreur', 'Fichier abîmé : illisible'];
    if (f.type === 'son') {
      if (!c?.params) return ['sv-diff erreur', 'Fichier abîmé'];
      return ['sv-diff', `Moteur ${c.moteur} · ${c.nom ?? ''}`];
    }
    try { verifierSauvegarde(c); } catch (e) { return ['sv-diff erreur', e.message]; }
    if (!present) return ['sv-diff', pret(ctx) ? 'Comparaison…' : 'Machine débranchée : pas de comparaison'];
    const d = comparer(c, present);
    return d.length ? ['sv-diff', `Diffère de la machine : ${d.map((x) => nomObjet(x.id)).join(', ')}`] : ['sv-diff pareil', 'Identique à la machine'];
  }

  function entree(f) {
    const son = f.type === 'son';
    const [classeDiff, texteDiff] = difference(f);
    const li = h('li', { 'data-nom': f.nom, 'data-type': f.type });
    const badges = h('span', { class: 'sv-badges' },
      h('span', { class: `sv-badge ${son ? 'son' : 'tout'}` }, son ? '♪ Son seul' : '▣ Machine entière'),
      f.auto && h('span', { class: 'sv-badge auto' }, '⟳ Automatique'),
      contenus.get(f.nom)?.fm1?.avantRestauration && h('span', { class: 'sv-badge auto' }, '↶ Avant restauration'));
    let titre;
    if (ouvert?.nom === f.nom && ouvert.quoi === 'renommer') {
      const champ = h('input', { type: 'text', class: 'sv-nom-champ', value: f.titre, 'aria-label': 'Nouveau nom', maxlength: 100 });
      champ.addEventListener('keydown', (e) => {
        if (e.isComposing || e.keyCode === 229) return;
        if (e.key === 'Enter') { e.preventDefault(); renomObjet(f, champ.value).then(() => apresSaisie(boite)); }
        else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); ouvert = null; dessiner(); apresSaisie(boite); }
      });
      titre = h('span', { class: 'sv-renom' }, champ, h('button', { type: 'button', class: 'btn mini pri', onclick: () => renomObjet(f, champ.value) }, 'Valider'));
      image(() => { champ.focus(); champ.select(); });
    } else titre = h('b', { class: 'sv-titre' }, f.titre);
    const action = (texte, fn, classe = '') => h('button', { type: 'button', class: `btn mini ${classe}`, onclick: fn }, texte);
    li.append(
      h('div', { class: 'sv-infos' }, titre, h('small', {}, dateClaire(f.date)), badges, h('small', { class: classeDiff }, texteDiff)),
      h('div', { class: 'sv-boutons' },
        son ? action(`Charger sur la piste ${choix.piste + 1}…`, () => chargerSon(f), 'sv-charger')
          : action('Restaurer…', () => { ouvert = ouvert?.nom === f.nom && ouvert.quoi === 'restaurer' ? null : { nom: f.nom, quoi: 'restaurer' }; dessiner(); }, 'sv-restaurer'),
        action('Renommer', () => { ouvert = { nom: f.nom, quoi: 'renommer' }; dessiner(); }, 'sv-renommer'),
        action('Exporter…', () => appeler('fichiers.exporter', { nom: f.nom }).then((r) => { if (!r.annule) dire(`Exporté : ${r.chemin}`); }).catch(signaler), 'sv-exporter'),
        action('Finder', () => appeler('fichiers.montrer', { nom: f.nom }).catch(signaler)),
        action('Corbeille', async () => {
          try {
            await appeler('fichiers.corbeille', { nom: f.nom });
            directe.oublier();
            await relire();
            dire(`« ${f.titre} » est dans la Corbeille du Mac.`);
            dessiner();
          } catch (e) { signaler(e); }
        }, 'sv-jeter')));
    if (ouvert?.nom === f.nom && ouvert.quoi === 'restaurer') {
      const c = contenus.get(f.nom);
      let objets = new Map();
      try { objets = verifierSauvegarde(c); } catch { /* dit par la ligne de différence */ }
      const possibles = PARTIES.filter((p) => objets.size && (!p.objets || p.objets.some((id) => objets.has(id))));
      const groupe = h('fieldset', {}, h('legend', {}, 'Que remettre sur la machine ?'),
        ...possibles.map((p, k) => h('label', {}, h('input', { type: 'radio', name: 'sv-partie', value: p.cle, checked: k === 0 }), h('span', {}, p.nom))));
      li.append(h('div', { class: 'sv-restauration' }, groupe,
        h('button', {
          type: 'button', class: 'btn danger sv-go', disabled: !possibles.length || !pret(ctx),
          onclick: () => restaurer(f, PARTIES.find((p) => p.cle === groupe.querySelector('input:checked').value)),
        }, pret(ctx) ? 'Restaurer cette sélection…' : 'Branche le FM-1 pour restaurer')));
    }
    return li;
  }

  function dessiner() {
    poserTexte(sonPiste, `Garder le son de la piste ${choix.piste + 1}`);
    poserTexte(sonDehors, `Exporter le son de la piste ${choix.piste + 1}…`);
    for (const b of [sonPiste, sonDehors, garderVersion, tout]) b.disabled = !pret(ctx);
    const go = propose.querySelector('.sv-propose-go');
    if (go) {
      go.disabled = !pret(ctx);
      if (go.textContent.startsWith('Charger')) poserTexte(go, `Charger sur la piste ${choix.piste + 1}…`);
    }
    const section = (titre, fichiers) => (fichiers.length
      ? [h('li', { class: 'sv-section' }, h('h3', {}, titre)), ...fichiers.map(entree)] : []);
    // La liste n'est refaite que si ce qu'elle montre change : un bouton remplacé sous la souris perd son clic.
    const montre = [choix.piste, Boolean(pret(ctx)), ouvert, liste.map((f) => [f.nom, f.titre, f.date, f.taille, f.type, f.auto,
      Boolean(contenus.get(f.nom)?.fm1?.avantRestauration), difference(f)])];
    refaireSiChange(ul, montre, () => [...section('Versions', liste.filter((f) => !f.auto)), ...section('Automatiques', liste.filter((f) => f.auto))]);
  }

  /* ---- glisser-déposer sur la fenêtre : WKWebView ouvrirait sinon le fichier à la place de la page ---- */
  const voile = h('div', { class: 'sv-depot', popover: 'manual' }, h('p', {}, 'Dépose le fichier pour l’importer'));
  document.body.append(voile);
  const porte = (e) => [...(e.dataTransfer?.types ?? [])].includes('Files');
  const voiler = (oui) => {
    if (oui !== voile.matches(':popover-open')) voile.togglePopover(oui);
  };
  m.ecouter(window, 'dragenter', (e) => { if (porte(e)) { e.preventDefault(); voiler(true); } });
  m.ecouter(window, 'dragover', (e) => {
    e.preventDefault();
    if (porte(e)) { e.dataTransfer.dropEffect = 'copy'; voiler(true); }
  });
  m.ecouter(window, 'dragleave', (e) => { if (!e.relatedTarget) voiler(false); });
  m.ecouter(window, 'drop', (e) => {
    e.preventDefault();
    voiler(false);
    if (enRestauration || !porte(e)) return;
    deposer([...e.dataTransfer.files]);
  });

  /* ---- menu Fichier de macOS (Panneau.swift) : les mêmes fonctions que les boutons ---- */
  const MENU = { garder: sauvegarder, importer, exporter: exporterTout, son: exporterSonPiste, finder: montrerDossier };
  m.ajouter(ctx.pont.sur('menu', ({ action }) => {
    if (!Object.hasOwn(MENU, action)) return;                        // le menu Aide passe par le même chemin (aide.js)
    if (ctx.wavEnSerie) return ctx.dire('Enregistrement en cours : le menu Fichier attend qu’il soit fini.');
    if (enRestauration) ctx.dire('Restauration en cours : le menu Fichier attend qu’elle soit finie.');
    else MENU[action]();
  }));

  m.ecouter(boite, 'close', () => { ouvert = null; proposer(null); });
  m.ecouter(choix, 'change', () => { if (boite.open && ouvert?.quoi !== 'renommer') dessiner(); });
  m.ajouter(karma.sur('change', (detail) => {
    directe.changement(detail);
    if (detail.portee !== 'connexion') return;
    if (detail.valeur) { directe.connexion(); voirTemoin(); } else { present = null; if (boite.open) dessiner(); }
  }));
  relire().catch(() => {});
  if (karma.etat.pret) directe.connexion();

  return {
    detruire() { clearInterval(minuterie); m.finir(); taire(); bulle.remove(); voile.remove(); boite.remove(); zone.remove(); },
    ouvrir, sauvegarder, directe, garderAvant, importer,
  };
}
