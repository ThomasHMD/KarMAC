// SPDX-License-Identifier: GPL-3.0-only
// Les morceaux gardés sur le Mac et la page blanche : deux boutons
// dans la barre, un menu (popover). La lecture, le contrôle et l'écriture sont dans ../morceaux.js.
// Toute écriture suit le même chemin (operer) : l'état d'avant gardé sur le Mac, l'écriture, la relecture, un seul ⌘Z.
import { image } from '../image.js';
import { apresSaisie, refaireSiChange } from '../texte.js';
import {
  FORMAT, NOM_MAX, VERSION, controlerMorceau, ecrirePartie, horsPartie, lirePartie, memeTravail, pageBlanche, pareils,
  photographier, remplacerTravail, sonsDe, tempoDe,
} from '../morceaux.js';
import { feuille, griser, h, menage, notesDe, planifier, pret } from './jeu-commun.js';
import { court, info, lier } from './bulle.js';

const PARTIES = ['A', 'B', 'C', 'D'];
const SUITE = '.fm1morceau.json';
const DEBRANCHE = 'Branche le FM-1.';
const coupee = (e) => /déconnecté|non branché/i.test(e?.message ?? '');
const quand = (iso) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : new Intl.DateTimeFormat('fr-FR', { dateStyle: 'medium', timeStyle: 'short' }).format(d);
};
const listeDe = (mots) => mots.join(' et ');

// Une feuille au coin plié : l'icône de « Page blanche » quand la barre est serrée.
function dessinFeuille() {
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 12 16');
  svg.setAttribute('class', 'mx-feuille');
  svg.setAttribute('aria-hidden', 'true');
  const trait = document.createElementNS(NS, 'path');
  trait.setAttribute('d', 'M1 1h6l4 4v10H1zM7 1v4h4');
  svg.append(trait);
  return svg;
}

export function monter(racine, ctx) {
  feuille(new URL('./morceaux.css', import.meta.url));
  const { karma, pont, histoire, dire } = ctx;
  const m = menage();
  const appeler = (nom, args) => pont.appeler(nom, args);
  let tempo = null;                 // état du pont : le tempo est celui du Mac quand Synchro est cochée
  let liste = [];                   // les fichiers « morceau » du dossier, le plus récent d'abord
  const lus = new Map();            // nom -> {empreinte, morceau | erreur}
  let renomme = null;               // nom du fichier en cours de renommage
  let recu = null;                  // fichier qui vient d'arriver
  let enCours = false;
  const branche = () => Boolean(karma.etat.pret) && pret(ctx);

  /* ---- la barre ---- */
  const bouton = h('button', { type: 'button', class: 'btn mx-bouton', popovertarget: 'mx-menu' }, 'Morceaux');
  const vider = h('button', { type: 'button', class: 'btn mx-vider', 'aria-label': 'Page blanche', onclick: () => viderTout() },
    dessinFeuille(), h('span', { class: 'mx-vider-nom' }, 'Page blanche'));
  lier(bouton, 'morceaux', { bouton: false });
  lier(vider, 'page-blanche', { bouton: false });
  racine.append(bouton, vider);

  /* ---- le menu ---- */
  const champ = h('input', { type: 'text', class: 'mx-champ', id: 'mx-nom', maxlength: NOM_MAX, autocomplete: 'off', spellcheck: 'false', autofocus: true });
  const garde = h('button', { type: 'submit', class: 'btn pri mx-garder-ok' }, 'Garder');
  const formulaire = h('form', { class: 'mx-garder' }, h('label', { for: 'mx-nom' }, 'Garder ce morceau'), champ, garde);
  formulaire.addEventListener('submit', (e) => { e.preventDefault(); garder(); });
  const rangees = PARTIES.map((lettre, k) => h('button', { type: 'button', class: 'btn mx-ranger-en', 'data-partie': k + 1, onclick: () => ranger(k + 1) }, lettre));
  const ranger1 = h('div', { class: 'mx-ranger', role: 'group', 'aria-label': 'Ranger ce morceau dans le FM-1, partie' }, h('span', {}, 'Le ranger dans le FM-1'), h('span', { class: 'mx-lettres' }, ...rangees));
  const compte = h('small', { class: 'mx-compte' });
  const importer = h('button', { type: 'button', class: 'btn mini mx-importer', onclick: () => ctx.sauvegardes?.importer?.() }, 'Importer…');
  const vide = h('p', { class: 'mx-vide' }, 'Aucun morceau pour l’instant. Garde celui-ci : tu pourras le remettre sur le FM-1 quand tu veux.');
  const ul = h('ul', { class: 'mx-liste' });
  const alerte = h('p', { class: 'mx-debranche', role: 'status' }, 'Branche le FM-1 pour garder, charger ou ranger un morceau.');
  const menu = h('div', { id: 'mx-menu', class: 'mx-menu', popover: 'auto', role: 'dialog', 'aria-label': 'Morceaux' },
    h('header', {}, h('h2', {}, 'Morceaux'), h('p', {}, 'Les quatre pistes gardées pour les rejouer. Pour revenir en arrière sur tout le FM-1, prends Sauvegardes.'),
      h('button', { type: 'button', class: 'btn mini mx-fermer', popovertarget: 'mx-menu', popovertargetaction: 'hide', 'aria-label': 'Fermer' }, '×')),
    alerte, formulaire, ranger1,
    h('div', { class: 'mx-tete' }, h('h3', {}, 'Sur le Mac ', compte), importer),
    vide, ul);
  document.body.append(menu);
  const ouvert = () => menu.matches(':popover-open');

  /* ---- une chose à la fois, et l'écran ne bouge pas pendant ce temps ---- */
  async function sousVoile(texte, faire) {
    if (enCours) return undefined;
    enCours = true;
    const voile = h('dialog', { class: 'confirmation mx-attente', 'aria-label': texte, closedby: 'none', tabindex: -1 }, h('p', { role: 'status' }, texte));
    // ni ⌘Z, ni notes, ni Échap : ce qui est en train de s'écrire va au bout
    voile.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key !== 'Tab') e.preventDefault(); });
    voile.addEventListener('cancel', (e) => e.preventDefault());
    (ouvert() ? menu : document.body).append(voile);
    voile.showModal();
    try { return await faire(); } finally {
      enCours = false;
      voile.close();
      voile.remove();
      dessiner();
    }
  }

  // Tout ce qui écrit passe par là. `ou` : lire() -> état, ecrire(état, étatPrésent) -> true si tout est relu identique.
  // fait() et rate : ce qu'on dit après.
  async function operer({ ou, libelle, attente, titreAvant, faire, fait, rate }) {
    const ecrit = await sousVoile(attente, async () => {
      let avant = null;
      let commence = false;
      try {
        avant = await ou.lire();
        await ctx.sauvegardes.garderAvant(titreAvant, libelle);
        commence = true;
        const ok = await faire(avant);
        let apres = null;
        const rejouer = (vers, garderIci) => sousVoile(attente, async () => {
          const la = await ou.lire();
          let pris;
          try { pris = await ou.ecrire(vers(), la); } catch (erreur) {
            // PLAY sur la machine en plein ⌘Z : des réglages sont déjà changés, on revient à l'état d'avant ce geste
            if (erreur.code === 'lecture-en-cours' && erreur.entame) { await ctx.lecture.arreter(); await ou.ecrire(la, await ou.lire()); }
            throw erreur;
          }
          if (!pris) dire('Le FM-1 n’a pas tout repris à l’identique. Écoute avant de continuer.', 'erreur');
          garderIci(la);
        });
        histoire.ajouter({
          libelle,
          annuler: () => rejouer(() => avant, (la) => { apres = la; }),
          refaire: () => rejouer(() => apres, (la) => { avant = la; }),
        });
        if (ok) dire(fait(), 'ok');
        else dire(`${fait()} Mais le FM-1 n’a pas tout repris à l’identique : écoute avant de continuer. ⌘Z remet l’état d’avant.`, 'erreur');
        return true;
      } catch (erreur) {
        console.info('morceaux', erreur);
        if (coupee(erreur) || !karma.etat.connecte) dire(`Le FM-1 a été débranché. ${rate} Rebranche-le et recommence.`, 'erreur');
        else if (!commence || (erreur.code === 'lecture-en-cours' && !erreur.entame)) dire(`${rate} ${erreur.message}`, 'erreur');
        else {
          // écriture refusée en route : on remet ce qui y était
          try {
            if (erreur.code === 'lecture-en-cours') await ctx.lecture.arreter();
            await ou.ecrire(avant, await ou.lire());
            dire(`${rate} ${erreur.message} L’état d’avant est remis.`, 'erreur');
          } catch { dire(`${rate} ${erreur.message} L’état d’avant est dans Sauvegardes : « ${titreAvant} ».`, 'erreur'); }
        }
        return false;
      }
    });
    ctx.modifie.reprendre();
    return ecrit;
  }

  const travail = (texte) => ({
    lire: () => photographier(karma, { bpm: tempo?.synchro ? tempo.bpm : null }),
    async ecrire(cible, la) {
      const ok = await remplacerTravail(karma, cible, la, { texte, macBat: Boolean(tempo?.synchro) });
      // Synchro cochée, c'est le Mac qui bat : il prend le tempo du morceau
      if (tempo?.synchro) await appeler('tempo.bpm', { bpm: tempoDe(cible.objet) });
      return ok;
    },
  });
  const partie = (n, texte) => ({ lire: () => lirePartie(karma, n), ecrire: (objet) => ecrirePartie(karma, n, objet, { texte }) });

  // La question, seulement si quelque chose est remplacé ou si le FM-1 joue ; puis l'arrêt.
  async function feuVert({ remplace, titre, joue, texte, ok, okJoue, danger = false }) {
    if (!branche()) { dire(DEBRANCHE); return false; }
    if (ctx.enregistrement) { dire('Arrête d’abord l’enregistrement.'); return false; }
    const lit = ctx.lecture.joue;
    if (lit || remplace) {
      if (!await ctx.confirmer({ titre: lit ? joue : titre, texte, ok: lit ? okJoue : ok, danger, dans: ouvert() ? menu : document.body })) return false;
    }
    if (await ctx.lecture.arreter()) {
      // Lire le travail en cours fait passer la machine d'une piste à l'autre : ce qu'on joue y sonnerait.
      if (![...notesDe(ctx).tenues.values()].some((t) => t.source === 'clavier')) return true;
      dire('Relâche les touches du clavier MIDI, ou coupe son arpège, puis recommence.', 'erreur');
      return false;
    }
    if (branche()) dire('Le FM-1 joue encore. Appuie sur PLAY sur la machine, puis recommence.', 'erreur');
    return false;
  }

  /* ---- les gestes ---- */
  const titres = () => new Set(liste.map((f) => f.titre));
  function libre(nom) {
    const pris = titres();
    let essai = nom;
    for (let n = 2; pris.has(essai); n++) essai = `${nom} ${n}`;
    return essai;
  }
  const nomPropose = () => {
    const pris = titres();
    let n = 1;
    while (pris.has(`Morceau ${n}`)) n++;
    return `Morceau ${n}`;
  };

  async function garder() {
    // En lecture, un réglage verrouillé sur un pas vaut un instant une autre valeur : le morceau la garderait.
    if (!await feuVert({
      joue: 'Le FM-1 joue. L’arrêter et garder ce morceau ?', texte: 'Pour tout lire, l’appli passe d’une piste à l’autre : à l’arrêt, rien ne sonne de travers et les réglages sont gardés justes.', okJoue: 'Arrêter et garder',
    })) return;
    const nom = libre((champ.value.trim() || nomPropose()).slice(0, NOM_MAX));
    let ecrit = null;
    await sousVoile(`Je garde « ${nom} »…`, async () => {
      try {
        const photo = await photographier(karma, { bpm: tempo?.synchro ? tempo.bpm : null });
        const morceau = controlerMorceau({ format: FORMAT, version: VERSION, firmware: karma.etat.machine.version, nom, date: new Date().toISOString(), ...photo });
        const r = await appeler('fichiers.ecrire', { nom: `${nom.replace(/[/\\:]/g, '-')}${SUITE}`, contenu: morceau });
        const relu = controlerMorceau(await appeler('fichiers.lire', { nom: r.nom }));
        if (!pareils(relu, morceau)) throw new Error('Le fichier relu est différent.');
        ecrit = r.nom;
        await relire();
        dire(`« ${nom} » est gardé sur le Mac.`, 'ok');
      } catch (e) {
        dire(coupee(e) ? 'Le FM-1 a été débranché : ce morceau n’est pas gardé.' : `Ce morceau n’est pas gardé. ${e.message}`, 'erreur');
      }
    });
    if (!ecrit) return;
    champ.value = nomPropose();
    apresSaisie(marquer(ecrit, '.mx-charger'));
  }

  const contenu = (f) => {
    const c = lus.get(f.nom);
    if (c?.morceau) return c.morceau;
    dire(c?.erreur ?? 'Ce fichier est illisible.', 'erreur');
    return null;
  };

  async function charger(f) {
    const morceau = contenu(f);
    if (!morceau || !await feuVert({
      remplace: true, titre: `Charger « ${f.titre} » ?`, joue: `Le FM-1 joue. L’arrêter et charger « ${f.titre} » ?`,
      texte: 'Il remplace le travail en cours. ⌘Z le remet.', ok: 'Charger', okJoue: 'Arrêter et charger',
    })) return;
    const libelle = `Charger « ${f.titre} »`;
    const ou = travail(libelle);
    if (await operer({
      ou, libelle, attente: `Je charge « ${f.titre} »…`, titreAvant: `Avant de charger ${f.titre}`,
      faire: (avant) => ou.ecrire(morceau, avant), fait: () => `« ${f.titre} » est chargé.`, rate: `« ${f.titre} » n’est pas chargé.`,
    })) fermer();
  }

  // Ce qu'une partie A à D ne retient pas, dit en une phrase.
  const perdu = (globaux, lettre) => {
    const quoi = horsPartie(globaux);
    return quoi.length ? ` Une partie du FM-1 ne retient pas les ${listeDe(quoi)} : ${lettre} jouera les notes, sans eux.` : '';
  };

  async function mettre(f, n) {
    const morceau = contenu(f);
    if (!morceau) return;
    const lettre = PARTIES[n - 1];
    const occupee = karma.etat.projets[n - 1];
    const phrase = perdu(morceau.globaux, lettre);
    if (!await feuVert({
      remplace: occupee, titre: `Remplacer la partie ${lettre} ?`, joue: `Le FM-1 joue. L’arrêter et mettre « ${f.titre} » en ${lettre} ?`,
      texte: `${occupee ? `${lettre} contient déjà un morceau. ⌘Z le remet.` : `Ton travail en cours ne bouge pas.`}${phrase}`,
      ok: 'Remplacer', okJoue: occupee ? 'Arrêter et remplacer' : 'Arrêter et mettre',
    })) return;
    const libelle = `Mettre « ${f.titre} » en ${lettre}`;
    const ou = partie(n, libelle);
    await operer({
      ou, libelle, attente: `Je mets « ${f.titre} » en ${lettre}…`, titreAvant: `Avant de remplir la partie ${lettre}`,
      faire: () => ou.ecrire(morceau.objet), fait: () => `« ${f.titre} » est dans la partie ${lettre}.${phrase}`, rate: `La partie ${lettre} n’est pas remplie.`,
    });
  }

  async function ranger(n) {
    const lettre = PARTIES[n - 1];
    const occupee = karma.etat.projets[n - 1];
    if (!await feuVert({
      remplace: occupee, titre: `Remplacer la partie ${lettre} ?`, joue: `Le FM-1 joue. L’arrêter et ranger ton travail en ${lettre} ?`,
      texte: occupee ? `${lettre} contient déjà un morceau. ⌘Z le remet.` : 'Ton travail en cours ne bouge pas.',
      ok: 'Remplacer', okJoue: occupee ? 'Arrêter et remplacer' : 'Arrêter et ranger',
    })) return;
    const libelle = `Ranger dans la partie ${lettre}`;
    const ou = partie(n, libelle);
    let phrase = '';
    await operer({
      ou, libelle, attente: `Je range ton travail en ${lettre}…`, titreAvant: `Avant de remplir la partie ${lettre}`,
      async faire() {
        const { objet, globaux } = await photographier(karma);
        phrase = perdu(globaux, lettre);
        await karma.enregistrerProjet(n);
        return memeTravail(await lirePartie(karma, n), objet);
      },
      fait: () => `Rangé dans la partie ${lettre}.${phrase}`, rate: `La partie ${lettre} n’est pas remplie.`,
    });
  }

  async function viderTout() {
    if (!await feuVert({
      remplace: true, titre: 'Repartir d’une page blanche ?', joue: 'Le FM-1 joue. L’arrêter et repartir d’une page blanche ?',
      texte: 'Les quatre pistes repartent à zéro ; tes parties A à D, tes morceaux, tes sauvegardes et les réglages du FM-1 ne bougent pas. ⌘Z remet tout.',
      ok: 'Tout remettre à zéro', okJoue: 'Arrêter et tout remettre à zéro', danger: true,
    })) return;
    const ou = travail('Page blanche');
    await operer({
      ou, libelle: 'Page blanche', attente: 'Je remets les quatre pistes à zéro…', titreAvant: 'Avant page blanche',
      faire: (avant) => ou.ecrire(pageBlanche(), avant), fait: () => 'Page blanche. ⌘Z remet ton travail.', rate: 'La page blanche n’est pas faite.',
    });
  }

  async function renommer(f, nouveau) {
    renomme = null;
    const propre = nouveau.trim().slice(0, NOM_MAX);
    let nom = f.nom;
    if (propre && propre !== f.titre) {
      try {
        const r = await appeler('fichiers.renommer', { nom: f.nom, nouveau: `${libre(propre).replace(/[/\\:]/g, '-')}${SUITE}` });
        nom = r.nom;
        await relire();
      } catch (e) { dire(`Pas renommé. ${e.message}`, 'erreur'); }
    }
    dessiner();
    return marquer(nom, '.mx-renommer', false);
  }
  async function jeter(f) {
    const rang = liste.findIndex((x) => x.nom === f.nom);
    try {
      await appeler('fichiers.corbeille', { nom: f.nom });
      await relire();
      dire(`« ${f.titre} » est dans la Corbeille du Mac.`);
    } catch (e) { dire(e.message, 'erreur'); }
    dessiner();
    const voisin = liste[Math.min(rang, liste.length - 1)];
    if (voisin) marquer(voisin.nom, '.mx-jeter', false); else champ.focus();
  }
  const exporter = (f) => appeler('fichiers.exporter', { nom: f.nom })
    .then((r) => { if (!r.annule) dire(`Exporté : ${r.chemin}`, 'ok'); }).catch((e) => dire(e.message, 'erreur'));

  /* ---- la liste ---- */
  async function relire() {
    liste = (await appeler('fichiers.lister')).filter((f) => f.type === 'morceau');
    for (const f of liste) {
      const empreinte = `${f.date}|${f.taille}|${f.titre}`;
      if (lus.get(f.nom)?.empreinte === empreinte) continue;
      try { lus.set(f.nom, { empreinte, morceau: controlerMorceau(await appeler('fichiers.lire', { nom: f.nom })) }); } catch (e) {
        lus.set(f.nom, { empreinte, erreur: e.code ? e.message : 'Ce fichier est abîmé.' });
      }
    }
    for (const nom of lus.keys()) if (!liste.some((f) => f.nom === nom)) lus.delete(nom);
  }

  const NUMEROS = new Map(Object.entries(ctx.cat.MOTEURS).filter(([, x]) => x.numero !== null).map(([cle, x]) => [x.numero, cle]));
  // Un moteur hors catalogue (SAMPLE) : le nom que la machine donne à son son.
  const nomSon = ({ moteur, preset }) => ctx.cat.nomSon(NUMEROS.get(moteur), preset) ?? karma.etat.sons?.[moteur]?.presets[preset] ?? 'son inconnu';

  const sonsDits = (morceau) => sonsDe(morceau.objet).map(nomSon).join(' · ');
  function ligne(f) {
    const lu = lus.get(f.nom) ?? {};
    const action = (classe, texte, fn, nom) => h('button', { type: 'button', class: `btn ${classe}`, 'aria-label': nom, onclick: fn }, texte);
    const titre = f.nom === renomme ? champRenommer(f) : h('b', {}, f.titre);
    const infos = h('div', { class: 'mx-infos' }, titre, h('small', {}, quand(f.date)),
      lu.morceau ? h('span', { class: 'mx-sons' }, sonsDits(lu.morceau)) : h('span', { class: 'mx-abime' }, `${lu.erreur ?? 'Ce fichier est illisible.'}`));
    return h('li', { 'data-nom': f.nom, class: f.nom === recu ? 'recu' : '' }, infos,
      lu.morceau && action('mx-charger besoin', 'Charger', () => charger(f), `Charger « ${f.titre} »`),
      lu.morceau && h('div', { class: 'mx-mettre', role: 'group', 'aria-label': `Mettre « ${f.titre} » dans une partie du FM-1` }, h('span', {}, 'Mettre en'),
        h('span', { class: 'mx-lettres' }, ...PARTIES.map((lettre, k) => h('button', { type: 'button', class: 'btn besoin mx-mettre-en', 'data-partie': k + 1, onclick: () => mettre(f, k + 1) }, lettre)))),
      h('div', { class: 'mx-ranges' },
        action('mini mx-renommer', 'Renommer', () => { renomme = f.nom; dessiner(); }, `Renommer « ${f.titre} »`),
        action('mini mx-exporter', 'Exporter…', () => exporter(f), `Exporter « ${f.titre} »`),
        action('mini mx-jeter', 'Corbeille', () => jeter(f), `Mettre « ${f.titre} » à la corbeille`)));
  }
  function champRenommer(f) {
    const c = h('input', { type: 'text', class: 'mx-champ mx-champ-renommer', value: f.titre, maxlength: NOM_MAX, 'aria-label': 'Nouveau nom', autocomplete: 'off', spellcheck: 'false' });
    c.addEventListener('keydown', (e) => {
      if (e.isComposing || e.keyCode === 229) return;
      if (e.key === 'Enter') { e.preventDefault(); renommer(f, c.value).then(apresSaisie); }
      else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); renommer(f, f.titre).then(apresSaisie); }      // Échap ne ferme pas le menu
    });
    c.addEventListener('blur', () => { if (renomme === f.nom && c.isConnected && ouvert()) renommer(f, c.value); });
    image(() => { c.focus(); c.select(); });
    return c;
  }
  // Amène un morceau sous les yeux et met le clavier sur l'un de ses boutons.
  function marquer(nom, ou, signaler = true) {
    if (signaler) recu = nom;
    dessiner();
    const li = ul.querySelector(`li[data-nom="${CSS.escape(nom)}"]`);
    li?.scrollIntoView({ block: 'nearest' });
    const la = li?.querySelector(ou);
    la?.focus();
    return la;
  }

  function dessiner() {
    const la = branche();
    const pourquoi = la ? '' : DEBRANCHE;
    info(vider, pourquoi);
    griser(vider, pourquoi);
    if (!ouvert()) return;
    alerte.hidden = la;
    compte.textContent = liste.length ? `(${liste.length})` : '';
    vide.hidden = liste.length > 0;
    const actif = document.activeElement?.closest?.('.mx-liste li') ? [document.activeElement.closest('li').dataset.nom, document.activeElement.dataset.partie, document.activeElement.classList[document.activeElement.classList.length - 1]] : null;
    const montre = [renomme, recu, liste.map((f) => { const lu = lus.get(f.nom) ?? {}; return [f.nom, f.titre, f.date, f.taille, lu.morceau ? sonsDits(lu.morceau) : lu.erreur ?? '']; })];
    refaireSiChange(ul, montre, () => liste.map(ligne));
    if (actif && !renomme) ul.querySelector(`li[data-nom="${CSS.escape(actif[0])}"] .${actif[2]}${actif[1] ? `[data-partie="${actif[1]}"]` : ''}`)?.focus();
    for (const b of [garde, ...rangees, ...ul.querySelectorAll('.besoin')]) {
      griser(b, pourquoi);
      if (pourquoi) court(b, pourquoi); else { delete b.dataset.bulle; b.removeAttribute('aria-description'); }
    }
    for (const b of menu.querySelectorAll('[data-partie]')) {
      const n = Number(b.dataset.partie);
      const occupee = Boolean(karma.etat.projets[n - 1]);
      b.classList.toggle('occupee', occupee);
      if (la) { b.setAttribute('aria-label', `Partie ${PARTIES[n - 1]}, ${occupee ? 'occupée' : 'vide'}`); court(b, occupee ? 'Occupée : je demanderai avant de la remplacer.' : 'Vide.'); }
    }
  }
  const fermer = () => { if (ouvert()) menu.hidePopover(); };
  async function ouvrir() {
    if (!ouvert()) menu.showPopover();
    await relire().catch((e) => dire(e.message, 'erreur'));
    dessiner();
  }

  m.ecouter(menu, 'toggle', (e) => {
    if (e.newState !== 'open') { renomme = null; recu = null; return; }
    relire().then(() => { champ.value = nomPropose(); dessiner(); if (document.activeElement === champ) champ.select(); }).catch((x) => dire(x.message, 'erreur'));
    dessiner();
  });
  const bientot = planifier(dessiner);
  m.ajouter(pont.sur('etat', (e) => {
    const change = e.connecte !== tempo?.connecte;
    tempo = { ...e.tempo, connecte: e.connecte };
    if (change) bientot();
  }));
  m.ajouter(karma.sur('change', ({ portee }) => { if ((portee === 'connexion' || portee === 'projets' || portee === 'tout') && !renomme) bientot(); }));
  dessiner();

  return {
    ouvrir,
    get enCours() { return enCours; },
    // Un fichier importé (sauvegardes.js l'a contrôlé) : le menu s'ouvre sur son bouton « Charger ».
    async recevoir(nom) {
      await ouvrir();
      marquer(nom, '.mx-charger');
      dire('Morceau importé. Il est dans la liste.', 'ok');
    },
    detruire() { m.finir(); menu.remove(); bouton.remove(); vider.remove(); },
  };
}
