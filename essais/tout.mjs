// Essais de karma.js et du jumeau, sans dépendance et sans machine : node essais/tout.mjs
// FM1_SAUVEGARDE=<fichier.json> : compare en plus le jumeau à une sauvegarde réelle (sinon essais/reference.json,
// la sauvegarde faite avant le panneau de contrôle, si elle est là).
import { readFile } from 'node:fs/promises';
import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { WASM } from './wasm.mjs';
import { Karma, CMD, crc32, comparer, lireSauvegarde, lireV14, v14, formater, effetGlobal } from '../ihm/karma.js';
import { creerPont } from '../ihm/pont-jumeau.js';

const comptes = new Map();
let groupe = '';
const rates = [];
const notes = [];
function titre(t) { groupe = t; comptes.set(t, { ok: 0, ko: 0 }); }
function verifier(condition, quoi) {
  if (condition) comptes.get(groupe).ok++;
  else { comptes.get(groupe).ko++; rates.push(`${groupe} : ${quoi}`); }
}
const egal = (a, b) => JSON.stringify(a) === JSON.stringify(b);
async function refuse(promesse, quoi) {
  try { await promesse(); verifier(false, `${quoi} : accepté à tort`); return null; }
  catch (e) { verifier(true, quoi); return e; }
}
const attendre = (ms) => new Promise((r) => setTimeout(r, ms));

/* ---- la machine d'essai : le jumeau derrière le pont, chaque commande comptée ---- */
async function monter(options, { periode = 50 } = {}) {
  const pont = await creerPont(options);
  const vues = new Map();
  const journal = [];
  const brut = pont.sysex.bind(pont);
  pont.sysex = (cmd, args, o) => {
    vues.set(cmd, (vues.get(cmd) ?? 0) + 1);
    journal.push({ cmd, args: Array.from(args ?? []), t: performance.now() });
    return brut(cmd, args, o);
  };
  const karma = new Karma(pont, { suivreTransport: periode });
  const erreurs = [];
  karma.sur('erreur', (e) => erreurs.push(e.erreur.message));
  return { pont, karma, vues, journal, erreurs, brut, jumeau: pont.jumeau };
}
const fermer = (m) => { m.karma.fermer(); m.pont.simuler.arreter(); };

const lireParam = async (m, piste, id) => lireV14(await m.brut(CMD.TRACK_PARAM, [piste, id]), 2);
async function lireGlobaux(m) {
  const r = await m.brut(CMD.DUMP, []);
  const { pCount, gCount } = m.karma.etat.machine;
  return Array.from({ length: gCount }, (_, i) => lireV14(r, 2 + 2 * (pCount + i)));
}
// Laisse la machine faire quelques tours et ses messages arriver.
async function tourner(m, trames = 6) {
  await m.jumeau.avancer(trames);
  await attendre(40);
  await m.karma.vider();
}

/* ---- les preuves de la relecture de solidité : une partie à part, en parallèle ---- */
async function solidite() {
  const { Miroir } = await import('../ihm/jumeau/miroir.js');
  const { creer } = await import('../ihm/jumeau/jumeau.js');
  const { photographier, transaction, differences } = await import('../ihm/histoire.js');
  const { GLOBAUX_BRANCHEMENT, verifierSauvegarde } = await import('../ihm/karma.js');
  const options = reference ? { sauvegarde: reference } : {};
  const bit = (nom) => 1 << ['FX', 'SEL', 'ENV', 'LFO', 'EDIT', 'GLO', 'HOME', 'SAVE', 'ARP', 'SEQ', 'PLAY', 'REC', 'OCT-', 'OCT+'].indexOf(nom);
  const ouvrir = async (periode) => { const x = await monter(options, periode ? { periode } : {}); await x.karma.connecter(); return x; };

  titre('Connexion ratée et réponses');
  { // P2 : la 60e trame est perdue
    const x = await monter(options);
    const vrai = x.pont.sysex;
    let n = 0;
    x.pont.sysex = (...a) => (++n === 60 ? Promise.reject(new Error('délai dépassé')) : vrai(...a));
    await refuse(() => x.karma.connecter(), 'connexion ratée en route');
    verifier(!x.karma.etat.connecte && !x.karma.etat.pret, 'ni connecté ni prêt');
    const t0 = performance.now();
    await x.karma.connecter();
    const attente = performance.now() - t0;
    verifier(x.karma.etat.pret && x.karma.etat.connecte && attente > 800 && attente < 2500, `reprise à 1 s : prêt après ${Math.round(attente)} ms`);
    fermer(x);
    const y = await monter(options);
    const essais = [];
    y.pont.sysex = (cmd) => { if (cmd === CMD.INFO) essais.push(performance.now()); return Promise.reject(new Error('délai dépassé')); };
    y.karma.connecter().catch(() => {});
    await attendre(3600);
    const ecarts = essais.slice(1).map((t, i) => Math.round((t - essais[i]) / 1000));
    verifier(egal(ecarts, [1, 2]), `reprises à 1 puis 2 s : ${ecarts}`);
    fermer(y);
  }
  { // P3 : un seul STAT perdu
    const x = await monter(options, { periode: 50 });
    const vrai = x.pont.sysex;
    let rate = false;
    let stats = 0;
    x.pont.sysex = (cmd, ...a) => {
      if (cmd === CMD.STAT) { stats++; if (!rate && stats === 2) { rate = true; return Promise.reject(new Error('délai dépassé')); } }
      return vrai(cmd, ...a);
    };
    await x.karma.connecter();
    await attendre(300);
    await x.jumeau.lecture(true);
    await x.jumeau.avancer(3);
    await attendre(300);
    verifier(rate && x.karma.etat.transport.joue === true, 'un STAT perdu : le transport suit toujours');
    fermer(x);
  }
  { // P9 : la réponse du pas 2 arrive pour le pas 3
    const x = await ouvrir();
    await x.karma.reglerPasBatterie(2, 0, { actif: true, niveau: 3 });
    await x.karma.reglerPasBatterie(3, 0, { actif: false });
    await x.karma.vider();
    const vrai = x.pont.sysex;
    const juste = structuredClone(x.karma.etat.pistes[3].pas[3]);
    let decalees = 1;
    // sans la liste de la mémoire (vieux KARMA), les pas se lisent un par un
    const sansListe = (cmd, args, o) => (cmd === CMD.BK_LIST ? Promise.reject(new Error('délai dépassé')) : vrai(cmd, args, o));
    x.pont.sysex = (cmd, args, o) => (cmd === CMD.DRUM_STEP && args.length === 1 && args[0] === 3 && decalees-- > 0 ? vrai(cmd, [2], o) : sansListe(cmd, args, o));
    await x.karma.relire();
    verifier(decalees < 1 && egal(x.karma.etat.pistes[3].pas[3], juste), 'réponse en retard refusée et question reposée');
    x.pont.sysex = (cmd, args, o) => (cmd === CMD.DRUM_STEP && args.length === 1 && args[0] === 3 ? vrai(cmd, [2], o) : sansListe(cmd, args, o));
    await refuse(() => x.karma.relire(), 'réponse toujours à côté');
    fermer(x);
  }

  titre('Sauvegarde, restauration, son');
  { // P6
    const x = await ouvrir();
    const vrai = x.pont.sysex;
    x.pont.sysex = async (cmd, ...a) => { const r = await vrai(cmd, ...a); return cmd === CMD.BK_LIST ? r.slice(0, 2 + 11 * 3) : r; };
    await refuse(() => x.karma.sauvegardeComplete(), 'BK_LIST tronquée');
    x.pont.sysex = async (cmd, ...a) => { const r = await vrai(cmd, ...a); if (cmd !== CMD.BK_LIST) return r; const y = Uint8Array.from(r); y[1] = 3; return y; };
    await refuse(() => x.karma.sauvegardeComplete(), 'compte d’objets faux');
    x.pont.sysex = vrai;
    const s = await x.karma.sauvegardeComplete();
    verifier(verifierSauvegarde(s).size === s.objects.length, 'sauvegarde entière vérifiée');
    await refuse(async () => x.karma.verifierSauvegarde({ ...s, objects: s.objects.filter((o) => o.id !== 4) }), 'un projet manque');
    await refuse(async () => x.karma.verifierSauvegarde({ ...s, objects: [...s.objects, s.objects[0]] }), 'un objet en double');
    await refuse(() => x.karma.restaurer({ ...s, objects: s.objects.filter((o) => o.id !== 4) }), 'restauration d’une sauvegarde incomplète');

    // P1 : SYNC et les autres réglages de branchement restent ceux de la machine
    const lireB = async () => { const g = await lireGlobaux(x); return GLOBAUX_BRANCHEMENT.map((id) => g[id]); };
    const origine = await lireB();
    const autre = (id) => { const d = x.karma.descGlobal(id); return x.karma.etat.globaux[id] === d.min ? d.min + 1 : d.min; };
    await x.karma.reglerGlobal(13, autre(13));
    await x.karma.reglerGlobal(33, autre(33));
    await x.karma.vider();
    await tourner(x, 20);                 // la machine range ses réglages en flash un peu après
    const fichier = await x.karma.sauvegardeComplete();
    await x.karma.reglerGlobal(13, origine[0]);
    await x.karma.reglerGlobal(33, origine[GLOBAUX_BRANCHEMENT.indexOf(33)]);
    await x.karma.vider();
    const avecSon = { ...fichier, objects: [...fichier.objects.filter((o) => o.id !== 32), { id: 32, len: 4, crc: crc32(new Uint8Array(4)), data: 'AAAAAA==' }] };
    const bilan = await x.karma.restaurer(avecSon);
    verifier(egal(await lireB(), origine), `réglages de branchement gardés : ${await lireB()} au lieu de ${origine}`);
    verifier(bilan.conserves.includes(13) && bilan.conserves.includes(33), `gardés annoncés : ${bilan.conserves}`);
    verifier(bilan.nonRestaure.some((n) => n.id === 32) && bilan.nonRestaure.some((n) => n.global === 13), 'ce qui n’est pas restauré est listé, échantillons compris');
    await x.karma.restaurer(fichier, { branchement: true });
    verifier((await lireB())[0] !== origine[0], 'branchement: true reprend le fichier');
    await x.karma.reglerGlobal(13, origine[0]);
    await x.karma.vider();

    // P7 : un fichier de son abîmé n'écrit rien
    const son = x.karma.exporterSon(0);
    const ecritures = () => [CMD.TRACK_PARAM, CMD.PRESET, CMD.TRACK].map((c) => x.journal.filter((t) => t.cmd === c && (c !== CMD.TRACK_PARAM || t.args.length > 2)).length);
    for (const [nom, valeur] of [['null', null], ['texte', 'abc'], ['hors bornes', 100000], ['décimal', 1.5]]) {
      const n = ecritures();
      const abime = { ...son, preset: (son.preset + 1) % 2, params: son.params.map((v, i) => (i === 5 ? valeur : v)) };
      await refuse(() => x.karma.importerSon(0, abime), `son abîmé (${nom})`);
      verifier(egal(ecritures(), n), `son abîmé (${nom}) : rien d’écrit`);
    }
    await refuse(() => x.karma.importerSon(0, { ...son, preset: 999 }), 'numéro de son impossible');
    await x.karma.importerSon(0, son);
    verifier(true, 'le son intact passe');
    await refuse(() => x.karma.reglerGlobal(53, 1, { piste: (x.karma.etat.selection + 1) % 4 }), 'global de piste : la piste du geste n’est plus choisie');
    fermer(x);
  }

  titre('Histoire');
  { // P4 : annuler un son ne perd rien de ce qui a été fait sur la machine depuis
    const x = await ouvrir();
    const { karma } = x;
    await karma.choisirPiste(0);
    const avant = photographier(karma);
    const moteur = karma.etat.pistes[0].moteur;
    const entree = await transaction(karma, 'Son', () => karma.choisirSon(0, moteur, karma.etat.pistes[0].preset === 1 ? 2 : 1));
    const apres = photographier(karma);
    verifier(differences(avant, apres).some((d) => d.cle === 'son:0'), 'le son a changé');
    const touche = apres.pistes[0].params.findIndex((v, id) => v !== avant.pistes[0].params[id] && karma.desc(0, id)?.max > karma.desc(0, id)?.min + 2);
    const d = karma.desc(0, touche);
    const neuf = [d.min, d.min + 1, d.min + 2].find((v) => v !== apres.pistes[0].params[touche] && v !== avant.pistes[0].params[touche]);
    await x.brut(CMD.TRACK_PARAM, [0, touche, ...v14(neuf)]);             // sur la machine
    await x.brut(CMD.TRACK_STEP, [1, 5, 1, 61, 0, 0, 0, 0, 0, 99, 0, 0, 0]);
    await karma.relire();
    const bilan = await entree.annuler();
    verifier((await lireParam(x, 0, touche)) === neuf && bilan.sautes.includes(`p:0:${touche}`), `réglage tourné depuis : gardé (${bilan.sautes})`);
    verifier((await x.brut(CMD.TRACK_STEP, [1, 5]))[3] === 61, 'note ajoutée sur la machine : gardée');
    verifier(karma.etat.pistes[0].preset === avant.pistes[0].preset && bilan.remis > 0, 'le son est revenu');
    await entree.refaire();
    verifier(karma.etat.pistes[0].preset === apres.pistes[0].preset, 'refait');
    // harmonie : KEY/MODE réécrit trois pistes, l'annulation les remet toutes
    await karma.choisirPiste(0);
    const g = photographier(karma);
    const harmonie = await transaction(karma, 'Gamme', () => karma.reglerGlobal(105, g.globaux[105] === 2 ? 3 : 2));
    await harmonie.annuler();
    const h = photographier(karma);
    verifier(egal(differences(g, h), []), `annulation d’une gamme : rien ne reste (${differences(g, h).map((e) => e.cle).slice(0, 6)})`);
    // un réglage de branchement changé pendant l'action n'est jamais réécrit
    const s0 = karma.etat.globaux[13];
    const branche = await transaction(karma, 'Sync', () => karma.reglerGlobal(13, s0 ? 0 : 1));
    const trames = x.journal.length;
    await branche.annuler();
    verifier(!x.journal.slice(trames).some((t) => t.cmd === CMD.SET && t.args.length > 2 && t.args[1] === 13), 'SYNC jamais réécrit par l’annulation');
    fermer(x);
  }

  titre('Machine dessinée');
  { // P5 : après chaque geste sur le dessin, la machine et le dessin disent la même chose
    const x = await ouvrir(250);
    const { karma } = x;
    await karma.choisirPiste(0);
    const ecran = await creer();
    const miroir = new Miroir(karma, ecran);
    const suivis = [];
    const recales = [];
    const refus = [];
    miroir.sur('suivi', (e) => suivis.push(e.entree));
    miroir.sur('recale', (e) => recales.push(e.texte));
    miroir.sur('refus', (e) => refus.push(e.bouton));
    await miroir.demarrer();
    await attendre(300);
    const vue = async (sysex) => {
      const liste = [await sysex(CMD.TRACK, []).then((r) => r[0])];
      for (let t = 0; t < 4; t++) {
        liste.push(Array.from(await sysex(CMD.TRACK_DUMP, [t])).join());
        for (let i = 0; i < 64; i++) liste.push(Array.from(await sysex(t === 3 ? CMD.DRUM_STEP : CMD.TRACK_STEP, t === 3 ? [i] : [t, i])).join());
      }
      return liste;
    };
    const ecarts = async () => {
      const [a, b] = [await vue((c, args) => ecran.sysex(c, args)), await vue((c, args) => x.brut(c, args))];
      return a.map((v, i) => (v === b[i] ? null : i)).filter((i) => i !== null);
    };
    const calme = () => attendre(1700);
    const bouton = async (nom) => { await ecran.boutons(bit(nom)); await attendre(60); await ecran.boutons(0); await attendre(60); };
    verifier(egal(await ecarts(), []), 'au départ, identiques');
    const journalAvant = x.journal.length;
    const gestes = [
      ['ALGORITHM (piste)', () => ecran.encodeur(1, 1)],
      ['ENV + KNOB 1', async () => { await bouton('ENV'); await ecran.encodeur(3, 4); }],
      ['PRESETS (son)', async () => { await bouton('HOME'); await ecran.encodeur(2, 2); }],
      ['SEQ + touche', async () => { await ecran.boutons(bit('SEQ')); await attendre(60); await ecran.touches(1 << 9); await attendre(80); await ecran.touches(0); await ecran.boutons(0); }],
    ];
    for (const [nom, faire] of gestes) {
      const avantM = await vue((c, args) => x.brut(c, args));
      const n = suivis.length;
      await faire();
      await calme();
      const apresM = await vue((c, args) => x.brut(c, args));
      const e = await ecarts();
      verifier(!e.length, `${nom} : dessin et machine identiques (${e.slice(0, 5)})`);
      verifier(!egal(avantM, apresM), `${nom} : la machine a suivi`);
      // choisir une piste ne change rien à annuler
      verifier(nom.startsWith('ALGORITHM') ? suivis.length === n : suivis.length > n, `${nom} : entrée d’annulation`);
      if (suivis.length > n) {
        await suivis.at(-1).annuler();
        await attendre(500);
        const retour = await vue((c, args) => x.brut(c, args));
        verifier(egal(retour.slice(1), avantM.slice(1)), `${nom} : annulé sur la machine (${retour.map((v, i) => (v === avantM[i] ? null : i)).filter((i) => i !== null).slice(0, 5)})`);
        verifier(!(await ecarts()).length, `${nom} : le dessin suit l’annulation`);
        await suivis.at(-1).refaire();
        await attendre(500);
      }
    }
    const autres = x.journal.slice(journalAvant).filter((q) => q.cmd === CMD.BK_GET && q.args[0] !== 0).length;
    verifier(!autres, `pendant les gestes, seul le projet en cours est relu (${autres})`);
    await ecran.boutons(bit('PLAY'));
    await ecran.boutons(0);
    await ecran.boutons(bit('REC') | bit('SAVE'));
    await ecran.boutons(0);
    await attendre(1300);
    verifier(egal(refus, ['PLAY', 'REC', 'SAVE']) && !miroir.joue && miroir.boutonsPermis(bit('PLAY') | bit('ENV')) === bit('ENV'), `PLAY, REC, SAVE refusés (${refus})`);
    // le raté « SCL reste à 2 » de l'essai de l'écran : un écho du dessin réécrivait l'ancienne valeur
    let ecrases = 0;
    for (let i = 0; i < 12; i++) {
      await karma.reglerGlobal(105, (i % 4) + 1);
      await attendre([0, 5, 20, 60][i % 4]);
      await karma.vider();
      const v = await lireParam(x, 0, 26);
      const cible = v >= 15 ? v - 1 : v + 1;
      await karma.regler(0, 26, cible);
      await attendre(200);
      await karma.vider();
      if ((await lireParam(x, 0, 26)) !== cible) ecrases++;
    }
    verifier(!ecrases, `une gamme puis un réglage de la piste : ${ecrases} écrasé(s) par le dessin`);
    await attendre(1500);
    // hors de portée : recalage annoncé, rien d'écrit
    const sync = karma.etat.globaux[13];
    let n = x.journal.length;
    const ecrit = () => x.journal.slice(n).filter((t) => (t.cmd === CMD.SET && t.args.length > 2) || (t.cmd === CMD.TRACK_PARAM && t.args.length > 2) || (t.cmd === CMD.TRACK_STEP && t.args.length > 2));
    await ecran.encodeur(3, 0);
    await ecran.sysex(CMD.SET, [1, 13, ...v14(1)]);
    await calme();
    verifier(recales.length === 1 && !ecrit().length && karma.etat.globaux[13] === sync, `SYNC depuis le dessin : recalé, rien d’écrit (${recales})`);
    // la machine reste sur sa piste : rien ne s'écrit à côté
    const choisir = karma.choisirPiste.bind(karma);
    karma.choisirPiste = async () => {};
    n = x.journal.length;
    await ecran.encodeur(1, 1);
    await ecran.encodeur(3, 3);
    await calme();
    karma.choisirPiste = choisir;
    verifier(recales.length >= 2 && !ecrit().length, `piste différente : rien d’écrit (${ecrit().length})`);
    verifier(!(await ecarts()).length, 'recalé sur la machine');
    miroir.arreter();
    ecran.fermer();
    fermer(x);
  }
}

/* ---- 1. connexion et sauvegarde réelle ---- */
/* ---- la sauvegarde en direct : horloge simulée, vrai karma, jumeau ; une partie à part, en parallèle ---- */
async function directe() {
  const { SauvegardeDirecte, aElaguer, nomHeure, CALME, PLAFOND, ECART, LENT, PAR_HEURE } = await import('../ihm/sauvegarde-directe.js');
  const { verifierSauvegarde } = await import('../ihm/karma.js');
  const options = reference ? { sauvegarde: reference } : {};

  // La copie et son montage, comme composants/sauvegardes.js : la file de fichiers du pont, une horloge à nous.
  async function installer(extra = {}) {
    const x = await monter(options);
    await x.karma.connecter();
    const h = { t: new Date(2026, 11, 28, 9, 0, 0).getTime() };
    const ecrits = [];
    let panne = false;
    const appeler = async (nom, a) => {
      if (nom === 'fichiers.ecrire') {
        if (panne) throw new Error('disque plein');
        ecrits.push(a.nom);
      }
      return x.pont.appeler(nom, a);
    };
    const d = new SauvegardeDirecte({ karma: x.karma, appeler, maintenant: () => h.t, ...extra });
    x.karma.sur('change', (e) => d.changement(e));
    const fichiers = () => x.pont.appeler('fichiers.lister');
    const trames = (cmd) => x.journal.filter((q) => q.cmd === cmd).length;
    const avancer = async (ms) => { h.t += ms; const p = d.tic(); await p; return Boolean(p); };
    let valeur = 10;                    // jamais deux fois le même contenu
    const tourner_ = async (piste = 0) => {
      await x.karma.regler(piste, 1, ++valeur);
      await x.karma.vider();
    };
    return { x, d, h, ecrits, fichiers, trames, avancer, tourner: tourner_, panne: (oui) => { panne = oui; } };
  }

  titre('Direct : quand copier');
  const a = await installer();
  {
    await a.d.connexion();
    verifier(a.ecrits.length === 1 && a.ecrits[0] === `${nomHeure(new Date(a.h.t))}.json`, `copie dès la connexion : ${a.ecrits}`);
    verifier(a.d.etat.etat === 'garde' && a.d.etat.quand.getTime() === a.h.t, 'état « gardé » à l’heure de l’écriture');
    const n = a.trames(CMD.BK_LIST);
    await a.d.connexion();
    verifier(a.ecrits.length === 1 && a.trames(CMD.BK_LIST) === n + 1, 'reconnexion sans changement : liste lue, rien d’écrit');

    a.h.t += ECART;
    await a.tourner();
    verifier(!(await a.avancer(CALME - 1)), 'pas avant le calme');
    verifier(await a.avancer(1), 'au bout du calme');
    await a.tourner();
    verifier(!(await a.avancer(ECART - 1)), '20 s au moins entre deux copies');
    verifier(await a.avancer(1), '… puis copie');

    a.h.t += ECART;
    let k = 0;
    let partie = false;
    for (; k < 200 && !partie; k++) { await a.tourner(); partie = await a.avancer(1000); }
    verifier(partie && k * 1000 >= PLAFOND && k * 1000 <= PLAFOND + 1000, `sans s’arrêter : copie au plafond (${k} s)`);

    // Un minuteur ralenti (page cachée) ou un Mac endormi : l'heure décide, pas le nombre de tics.
    await a.tourner();
    verifier(await a.avancer(3600_000), 'un seul tic une heure après : copie');
    verifier(a.ecrits.at(-1) === `${nomHeure(new Date(a.h.t))}.json`, `nom de la nouvelle heure : ${a.ecrits.at(-1)}`);
    const avant = (await a.fichiers()).length;
    await a.tourner();
    await a.avancer(ECART);
    verifier((await a.fichiers()).length === avant && a.ecrits.at(-1) === a.ecrits.at(-2), 'un fichier par heure, réécrit');
    const f = await a.x.pont.appeler('fichiers.lire', { nom: a.ecrits.at(-1) });
    verifier(verifierSauvegarde(f).size === f.objects.length && f.fm1.automatique === true, 'fichier complet et valide');
    verifier(egal(f.objects, (await a.x.karma.lireObjets())), 'égal à la mémoire de la machine');
  }

  titre('Direct : différence et boucle');
  {
    const lus = () => a.x.journal.filter((q) => q.cmd === CMD.BK_GET).map((q) => q.args[0]);
    a.h.t += ECART;
    let n = lus().length;
    await a.tourner();
    await a.avancer(CALME);
    const relus = lus().slice(n);
    verifier(relus.length > 0 && relus.every((id) => id === 0), `seul le projet relu : ${[...new Set(relus)]}`);
    const complet = a.x.journal.length;
    await a.x.karma.lireObjets();
    notes.push(`copie en direct, seul le projet change : ${relus.length + 1} trames (copie complète : ${a.x.journal.length - complet})`);

    a.h.t += ECART;
    n = a.trames(CMD.BK_LIST);
    await a.x.karma.choisirPiste(2);
    await attendre(150);
    await a.x.karma.vider();
    await a.x.karma.choisirPiste(0);
    await attendre(150);
    await a.x.karma.vider();
    await a.x.karma.reglerGlobal(13, a.x.karma.etat.globaux[13] === 1 ? 0 : 1);
    const avantRelire = a.trames(CMD.BK_LIST);
    await a.x.karma.relire();
    n += a.trames(CMD.BK_LIST) - avantRelire;            // l'écran relit les pas dans le projet : ce n'est pas une copie
    await a.x.jumeau.lecture(true);
    await tourner(a.x, 30);
    await a.x.jumeau.lecture(false);
    await tourner(a.x, 6);
    verifier(!(await a.avancer(PLAFOND * 2)) && a.trames(CMD.BK_LIST) === n,
      `piste choisie, SYNC, relecture, lecture puis arrêt : aucune copie (${a.trames(CMD.BK_LIST) - n})`);
    const ecrits = a.ecrits.length;
    a.d.changement({ portee: 'param', piste: 0, id: 1, origine: 'machine' });
    await a.avancer(ECART);
    await a.avancer(CALME);
    const apres = a.ecrits.length;
    a.d.changement({ portee: 'param', piste: 0, id: 1, origine: 'machine' });
    await a.avancer(ECART);
    verifier(a.ecrits.length === apres && apres - ecrits <= 1, 'mêmes CRC : rien de réécrit');

    // Copie faite pendant la lecture d'un motif à verrous : la valeur lue peut être celle du verrou, on recopie à l'arrêt.
    a.h.t += ECART;
    await a.x.karma.reglerPas(0, 0, { notes: [48], temps: 'note', velocite: 100, verrous: { 1: 20 } });
    await a.x.karma.vider();
    await a.x.jumeau.lecture(true);
    await tourner(a.x, 10);
    await attendre(120);
    await a.avancer(CALME);
    verifier(!a.d.enAttente, 'lecture avec verrous : la valeur qui va et vient ne relance pas la copie');
    await a.x.jumeau.lecture(false);
    await tourner(a.x, 6);
    await attendre(120);
    verifier(a.d.enAttente, '… et à l’arrêt, une copie de plus');
    await a.avancer(ECART);
  }

  titre('Direct : projet remplacé, lecture lente');
  {
    const b = await installer();
    await b.d.connexion();
    const seul = b.ecrits.at(-1);
    b.h.t += ECART;
    await b.tourner();
    await b.avancer(CALME);
    verifier(b.ecrits.at(-1) === seul, 'un réglage : même fichier');
    const ancien = await b.x.pont.appeler('fichiers.lire', { nom: seul });
    b.h.t += ECART;
    for (const piste of [0, 1]) await b.x.karma.reglerPas(piste, 3, { notes: [50 + piste], temps: 'note', velocite: 100 });
    await b.x.karma.vider();
    b.d.changement({ portee: 'tout' });
    await b.avancer(CALME);
    verifier(b.ecrits.at(-1) === seul.replace('.json', ' 2.json'), `projet remplacé : nouveau fichier (${b.ecrits.at(-1)})`);
    verifier(egal(await b.x.pont.appeler('fichiers.lire', { nom: seul }), ancien), '… et la copie d’avant est intacte');
    b.h.t += ECART;
    await b.tourner();
    await b.avancer(CALME);
    verifier(b.ecrits.at(-1) === seul.replace('.json', ' 2.json'), 'ensuite, le nouveau fichier est tenu à jour');
    b.h.t += ECART;
    await b.tourner();
    await b.d.connexion();
    verifier(b.ecrits.at(-1) === seul.replace('.json', ' 3.json'), 'rebranché avec un autre contenu : jamais par-dessus');

    // Une machine qui met longtemps à dresser sa liste : en jouant, on attend le plafond ; à l'arrêt, le calme suffit.
    const vrai = b.x.pont.sysex;
    b.x.pont.sysex = async (cmd, args, o) => { if (cmd === CMD.BK_LIST) await attendre(LENT + 20); return vrai(cmd, args, o); };
    for (let i = 0; i < 3; i++) { b.h.t += ECART; await b.tourner(); await b.avancer(CALME); }
    b.h.t += ECART;
    b.x.karma.etat.transport.joue = true;
    await b.tourner();
    verifier(!(await b.avancer(CALME)), 'lecture en cours, liste lente : pas de copie au calme');
    b.x.karma.etat.transport.joue = false;
    verifier(await b.avancer(0), '… mais dès l’arrêt');
    b.h.t += ECART;
    b.x.karma.etat.transport.joue = true;
    await b.tourner();
    verifier(await b.avancer(PLAFOND), '… ou au plafond');
    b.x.karma.etat.transport.joue = false;
    fermer(b.x);
  }

  titre('Direct : pannes');
  {
    const n = a.ecrits.length;
    a.h.t += ECART;
    a.panne(true);
    await a.tourner();
    await a.avancer(CALME);
    verifier(a.d.etat.etat === 'ratee' && a.d.etat.raison === 'disque plein' && a.ecrits.length === n, 'écriture ratée : dite');
    a.panne(false);
    verifier(!(await a.avancer(ECART - 1)), 'pas de nouvel essai avant 20 s');
    verifier(await a.avancer(1) && a.d.etat.etat === 'garde' && a.ecrits.length === n + 1, 'puis reprise toute seule, sans autre changement');
    a.h.t += ECART;
    await a.tourner();
    await a.avancer(CALME);
    a.ecrits.pop();

    // Un objet qui change pendant la lecture : repris une fois, sinon au calme suivant.
    const vrai = a.x.pont.sysex;
    let abimer = 1;
    a.x.pont.sysex = async (cmd, args, o) => {
      const r = await vrai(cmd, args, o);
      if (cmd !== CMD.BK_GET || abimer <= 0) return r;
      abimer--;
      const y = Uint8Array.from(r);
      y[10] ^= 1;
      return y;
    };
    a.h.t += ECART;
    await a.tourner();
    await a.avancer(CALME);
    verifier(a.d.etat.etat === 'garde' && a.ecrits.length === n + 2, 'changé pendant la lecture : repris une fois');
    abimer = 1e9;
    a.h.t += ECART;
    await a.tourner();
    await a.avancer(CALME);
    verifier(a.d.etat.etat !== 'ratee' && a.d.enAttente && a.ecrits.length === n + 2, 'change toujours : rien d’écrit, pas d’erreur, on attend');
    abimer = 0;
    a.x.pont.sysex = vrai;
    verifier(await a.avancer(ECART) && a.ecrits.length === n + 3, '… et la copie se fait au calme suivant');

    // Débranché au milieu de la copie : rien d'écrit, pas d'« échec » ; à la reconnexion, la copie reprend.
    a.h.t += ECART;
    await a.tourner();
    a.x.pont.simuler.couperDans(3);
    await a.avancer(CALME);
    verifier(a.d.etat.etat !== 'ratee' && a.d.etat.etat !== 'copie' && a.ecrits.length === n + 3, `débranché au milieu : rien d’écrit (${a.d.etat.etat})`);
    verifier(!(await a.avancer(PLAFOND)), 'débranché : aucune copie');
    a.x.pont.simuler.brancher(true);
    await a.x.karma.connecter();
    await a.d.connexion();
    verifier(a.d.etat.etat === 'garde' && a.ecrits.length === n + 4, 'rebranché : copié');
  }

  titre('Direct : restauration');
  {
    const source = a.ecrits.at(-1);
    const fichier = await a.x.pont.appeler('fichiers.lire', { nom: source });
    a.h.t += ECART;
    await a.tourner();
    let pendant = null;
    let enCopie = null;
    a.h.t += CALME;
    enCopie = a.d.tic();
    a.d.geler(source);
    const r = a.x.karma.restaurer(fichier, {
      avant: async () => {
        a.h.t += PLAFOND * 2;
        a.d.changement({ portee: 'param', piste: 0, id: 1, origine: 'ecran' });
        a.h.t += PLAFOND * 2;
        pendant = a.d.tic();
      },
    });
    const n = a.ecrits.length;
    await r;
    await enCopie;
    verifier(pendant === null && a.ecrits.length === n, 'aucune copie pendant une restauration, celle en cours arrêtée');
    verifier(egal((await a.x.karma.lireObjets()).filter((o) => o.id === 0), fichier.objects.filter((o) => o.id === 0)), 'un fichier automatique se restaure');
    a.h.t += ECART;                                     // toujours dans la même heure que la source
    await a.tourner();
    await a.avancer(CALME);
    verifier(a.ecrits.at(-1) !== source && a.ecrits.at(-1).startsWith(source.slice(0, 26)), `(source ${source}) la source restaurée n’est pas réécrite : ${a.ecrits.at(-1)}`);
  }
  fermer(a.x);

  titre('Direct : un trou dans les numéros de l’heure');
  {
    const t = await installer();
    await t.d.connexion();
    const base = nomHeure(new Date(t.h.t));
    const contenu = await t.x.pont.appeler('fichiers.lire', { nom: `${base}.json` });
    await t.x.pont.appeler('fichiers.ecrire', { nom: `${base} 3.json`, contenu });    // « 10h 2 » a été renommé
    await t.tourner();
    await t.avancer(LENT + ECART);
    verifier(t.ecrits.at(-1) === `${base} 3.json`, `la copie suit le dernier numéro de l’heure, pas le premier trou : ${t.ecrits}`);
    fermer(t.x);
  }

  titre('Direct : élagage sur 40 jours');
  {
    const dossier = new Map();
    const ajouter = (nom, date, auto = true) => dossier.set(nom, { nom, date: date.toISOString(), auto, type: 'sauvegarde' });
    ajouter('Automatique 2026-11-18 00h11.json', new Date(2026, 10, 18, 0, 11));    // ancien nom, vieux de 40 jours
    ajouter('2026-11-18 10h00 · Bass, Pad.json', new Date(2026, 10, 18, 10), false);
    ajouter('Avant restauration 2026-11-18 10h01.json', new Date(2026, 10, 18, 10, 1), false);
    ajouter('Mon son du soir.json', new Date(2026, 10, 18, 11));                     // automatique renommée : gardée
    ajouter('Automatique gardée.json', new Date(2026, 10, 18, 12));
    const jeter = new Set();
    let maintenant;
    // 40 jours, trois heures travaillées par jour, deux copies anciennes (à la minute) dans la première
    for (let j = 0; j < 40; j++) {
      for (const [heure, minute] of [[9, 11], [9, 45], [14, 0], [21, 0]]) {
        maintenant = new Date(2026, 10, 19 + j, heure, minute);
        ajouter(minute ? `Automatique ${nomHeure(maintenant).slice(12)}${String(minute)}.json` : `${nomHeure(maintenant)}.json`, maintenant);
        for (const nom of aElaguer([...dossier.values()], maintenant)) { jeter.add(nom); dossier.delete(nom); }
      }
    }
    const reste = [...dossier.values()].filter((f) => /^Automatique \d/.test(f.nom));
    const heures = new Set(reste.map((f) => f.nom.slice(12, 25)));
    const jours = new Set(reste.map((f) => f.nom.slice(12, 22)));
    // 24 heures = 8 jours à 3 heures (deux copies dans la première) ; les 22 jours d'avant n'en gardent qu'une
    verifier(reste.length === 24 + 8 + 22 && heures.size === 24 + 22 && jours.size === 30, `gardés : ${reste.length} fichiers, ${jours.size} jours`);
    verifier(reste.filter((f) => f.nom.endsWith('21h.json')).length === 30, 'le dernier de chaque jour');
    verifier([...dossier.keys()].filter((n) => !/^Automatique \d/.test(n)).length === 4 && [...jeter].every((n) => /^Automatique \d{4}-/.test(n)),
      'versions, « Avant restauration » et fichiers renommés : jamais jetés');
    verifier(aElaguer([...dossier.values()], new Date(2027, 5, 1)).length === 22, 'longtemps sans servir : les 24 dernières heures restent');
    const heure = Array.from({ length: 9 }, (_, i) => ({ nom: `Automatique 2027-06-02 10h${i ? ` ${i + 1}` : ''}.json`, date: new Date(2027, 5, 2, 10, i).toISOString(), auto: true, type: 'sauvegarde' }));
    verifier(egal(aElaguer(heure, new Date(2027, 5, 2, 11)).toSorted(), heure.slice(0, 9 - PAR_HEURE).map((f) => f.nom).toSorted()), `au plus ${PAR_HEURE} par heure, les plus récents`);
  }

  titre('Direct : un réglage pendant la copie');
  {
    // Chaque trame met 4 ms à passer (le jumeau répond tout de suite, un câble non) : de l'ordre à l'envoi.
    const x = await monter(options);
    await x.karma.connecter();
    const vrai = x.pont.sysex;
    let parti = null;
    x.pont.sysex = async (cmd, args, o) => {
      if (cmd === CMD.TRACK_PARAM) parti?.(performance.now());
      await attendre(4);
      return vrai(cmd, args, o);
    };
    let v = 40;
    const mesurer = async (tant) => {
      const delais = [];
      while (tant(delais.length)) {
        await attendre(35 + Math.random() * 7);
        const { promise: arrivee, resolve } = Promise.withResolvers();
        parti = resolve;
        const t0 = performance.now();
        x.karma.regler(0, 1, v = v === 40 ? 41 : 40);
        delais.push((await arrivee) - t0);
        parti = null;
      }
      return delais.toSorted((p, q) => p - q);
    };
    const seul = await mesurer((n) => n < 30);
    let fini = false;
    const t0 = performance.now();
    let duree;
    const copies = (async () => {
      for (let i = 0; i < 3; i++) await x.karma.lireDifference(new Map(), { frais: true });     // à froid : tout relire
      duree = (performance.now() - t0) / 3;
      fini = true;
    })();
    const pendant = await mesurer(() => !fini);
    await copies;
    const mediane = (l) => l[Math.floor(l.length / 2)];
    const ajout = [mediane(pendant) - mediane(seul), pendant.at(-1) - seul.at(-1)];
    notes.push(`réglage pendant une copie complète (${Math.round(duree)} ms, trames de 4 ms, ${pendant.length} essais) : départ médiane ${mediane(pendant).toFixed(1)} ms, max ${pendant.at(-1).toFixed(1)} ms ; sans copie ${mediane(seul).toFixed(1)} / ${seul.at(-1).toFixed(1)} ms`);
    verifier(pendant.length >= 5 && pendant.at(-1) < 25 && ajout[0] < 8, `le réglage n’attend pas la fin de la copie (ajout ${ajout.map((z) => z.toFixed(1))} ms)`);
    // vider() (annulations, sauvegarde) n'attend pas la copie de fond
    const copie = x.karma.lireDifference(new Map(), { frais: true });
    let terminee = false;
    copie.then(() => { terminee = true; });
    await attendre(15);
    await x.karma.vider();
    verifier(!terminee, 'vider() n’attend pas la copie de fond');
    await copie;
    fermer(x);
  }
}

const parDefaut = fileURLToPath(new URL('reference.json', import.meta.url));
const reference = await readFile(process.env.FM1_SAUVEGARDE ?? parDefaut, 'utf8').then(JSON.parse, () => null);

/* ---- quelle touche du FM-1 donne cette note ? le calcul de touches-fm1.js contre le firmware ---- */
async function touches() {
  const { creerCoeur, BOUTONS } = await import('../ihm/jumeau/coeur.js');
  const { accordDe, noteDeTouche, touchesTenues, toucheDeVoie, toucheProche } = await import('../ihm/composants/touches-fm1.js');
  const { GAMMES } = await import('../ihm/composants/tonalite.js');
  const { VOIES_BATTERIE } = await import('../ihm/karma.js');
  const c = await creerCoeur(await readFile(WASM));
  c.avancer(200);
  const frapper = (k) => {
    c.midiSortie();
    c.touches(1 << k); c.avancer(1, true);
    const notes = c.midiSortie().filter((o) => (o[0] & 0xF0) === 0x90 && o[2]).map((o) => o[1]);
    c.touches(0); c.avancer(1, true);
    return notes;
  };
  const noire = (k) => [1, 3, 6, 8, 10].includes((53 + k) % 12);
  titre('Touches du FM-1');
  c.sysex(CMD.TRACK, [0]);
  for (const accord of [0, 1, 2, 3, 4, 5]) for (const renversements of accord ? [0, 1] : [0]) for (const calage of [0, 1, 2]) {
    let joues = 0; let muettes = 0; let faux = '';
    for (const g of GAMMES) for (const racine of [0, 5, 11]) for (const transposition of [0, -1, 12]) {
      for (const [id, v] of [[25, racine], [26, g.v], [27, calage], [28, transposition], [49, accord], [52, renversements]]) c.sysex(CMD.TRACK_PARAM, [0, id, ...v14(v)]);
      c.avancer(1, true);
      for (let k = (g.v + racine) % 4; k < 27; k += 4) {
        const tenues = frapper(k);
        if (!tenues.length) { muettes++; if (!noire(k) || !(accord || calage === 2)) faux ||= `${g.nom} touche ${k} muette`; continue; }
        joues++;
        const reglages = { racine, pas: g.pas, calage, transposition, accord, renversements };
        const r = touchesTenues(tenues, 0, reglages);
        // Voice leading : renversements et octaves se confondent ; la touche trouvée doit donner le même accord.
        const accordDeTouche = (q) => [...new Set(accordDe(noteDeTouche(q, 0, reglages), reglages).map((x) => x % 12))].toSorted((a, b) => a - b);
        const juste = renversements ? r.touches.length === 1 && egal(accordDeTouche(r.touches[0]), accordDeTouche(k))
          : r.touches.includes(k) && (r.touches.length === 1 || (calage === 1 && !accord));
        if (!juste) faux ||= `${g.nom}, tonique ${racine}, transpose ${transposition}, touche ${k} (${tenues}) → ${r.touches}`;
      }
    }
    verifier(!faux && joues > 300, `accord ${accord}, voice leading ${renversements}, calage ${calage} : ${joues} jouées, ${muettes} muettes ; ${faux}`);
  }
  for (const [id, v] of [[25, 0], [26, 0], [27, 0], [28, 0], [49, 0], [52, 0]]) c.sysex(CMD.TRACK_PARAM, [0, id, ...v14(v)]);
  const libre = { racine: 0, pas: GAMMES[0].pas };
  c.boutons(BOUTONS.OCTUP ?? 1 << 13); c.avancer(8, true); c.boutons(0); c.avancer(8, true);
  const haute = frapper(26);
  verifier(egal(touchesTenues(haute, 0, libre), { octave: 1, touches: [26] }), `OCT+ : ${haute} → touche 26, une octave plus haut`);
  c.sysex(CMD.TRACK, [3]); c.avancer(8, true);
  const voies = VOIES_BATTERIE.map((x, v) => [v, frapper(toucheDeVoie(v))[0], x.note]);
  verifier(voies.every(([, lu, note]) => lu === note), `batterie : une touche par son ${JSON.stringify(voies.filter(([, a, b]) => a !== b))}`);
  verifier([0, 21, 52, 53, 66, 79, 80, 108, 127].every((n) => { const k = toucheProche(n, 0); return k >= 0 && k < 27 && (53 + k - n) % 12 === 0; }), 'note d’ailleurs : même note, ramenée sur les 27 touches');
}

/* ---- le retard du son sur le dessin, et l'alerte de surcharge ---- */
async function telecommande() {
  titre('Télécommande');
  const { creerPilote, ORDRES } = await import('../ihm/pilote.js');
  const faits = [];
  const lecture = { joue: false, basculer: async () => { faits.push('lecture'); lecture.joue = true; }, arreter: async () => { faits.push('arret'); lecture.joue = false; } };
  const karma = { etat: { connecte: true, pret: true, globaux: [95], pistes: [{}, {}, {}, {}], surcharge: null }, nomSon: (i) => `son ${i + 1}` };
  let etat = null;
  const ctx = { karma, miroir: null, lecture, pont: { sur: (_, f) => { etat = f; }, appeler: async (o) => { faits.push(o); } },
    pisteParPiste: () => faits.push('pistes'), chansonDUnCoup: () => faits.push('chanson'), choisirMode: async (oui) => faits.push(oui ? 'song' : 'loop'), arreterSerie: null, histoire: { annuler: async () => faits.push('annuler') }, hasard: { tirer: async (i) => faits.push(`random ${i}`) } };
  const piloter = creerPilote(ctx);
  etat({ relais: { marche: true, retard: 10 }, tempo: { synchro: true } });
  const refus = (o, p) => piloter(o, p).then(() => null, (e) => e.message);
  verifier((await piloter('lecture')).joue && (await piloter('lecture')).joue && faits.join() === 'lecture', 'lecture deux fois : une seule bascule');
  verifier(!(await piloter('arret')).joue && !(await piloter('arret')).joue && faits.join() === 'lecture,arret', 'arrêt deux fois : un seul arrêt');
  await piloter('random', 4); await piloter('annuler');
  verifier(faits.slice(2).join() === 'random 3,annuler', `Random et annulation (${faits})`);
  verifier(/piste/.test(await refus('random', 5)) && /piste/.test(await refus('random')) && /inconnu/.test(await refus('effacer')) && faits.length === 4, 'piste ou ordre faux : refusé, rien de fait');
  const e = await piloter('etat');
  verifier(e.synchro && e.bpm === 95 && e.pistes[2] === 'son 3' && e.relais.retard === 10 && ORDRES.length === 11, `état (${JSON.stringify(e)})`);
  faits.length = 0;
  await piloter('finprise'); await piloter('prise');
  await piloter('enregistrer-pistes'); await piloter('enregistrer-chanson');
  etat({ wav: { mode: 'direct' } }); await piloter('prise'); await piloter('enregistrer-pistes'); await piloter('enregistrer-chanson'); await piloter('finprise');
  ctx.arreterSerie = () => faits.push('série arrêtée');
  etat({ wav: { mode: 'serie' } }); await piloter('prise'); await piloter('finprise');
  verifier(faits.join() === 'wav.direct,pistes,chanson,wav.arreter,série arrêtée', `prise : une seule à la fois ; finprise arrête aussi « piste par piste » (${faits})`);
  verifier(/inconnu/.test(await refus('pistes')), '« pistes » seul ne lance plus rien');
  faits.length = 0; await piloter('song'); await piloter('loop');
  verifier(faits.join() === 'song,loop', `LOOP et SONG : le mode seulement (${faits})`);
  karma.etat.pret = false;
  verifier(/prêt/.test(await refus('lecture')) && (await piloter('etat')).connecte, 'FM-1 pas prêt : l’état répond, le reste refuse');
}

async function retardEtSurcharge() {
  const { Miroir, retardDe, premierSon, RETARD_MACHINE, RETARD_ECRAN } = await import('../ihm/jumeau/miroir.js');
  const fixe = RETARD_MACHINE - RETARD_ECRAN;          // de l'ordre au son, moins le temps de voir l'image
  const { creerSurcharge } = await import('../ihm/karma.js');

  titre('Retard du son');
  verifier(retardDe({ marche: true, retard: 23.4 }) === 23.4 && retardDe({ marche: false, retard: 23.4 }) === 0 && retardDe({ marche: true }) === 0,
    'retard du relais quand le son passe par le Mac, 0 sinon');
  verifier(RETARD_MACHINE === 8 && RETARD_ECRAN === 20, 'les deux constantes mesurées');
  const monte = async (etat = {}) => {
    const abonnes = {};
    const ancres = [];
    const karma = { etat: { connecte: false, pistes: [], machine: { version: '' }, transport: { joue: false }, ...etat }, sur: (type, fn) => { abonnes[type] = fn; return () => {}; }, lireObjets: async () => { throw new Error('déconnecté'); } };      // rien à recharger
    const jumeau = { sysex: async () => new Uint8Array(8), sur: () => () => {}, accorder: async () => false, lecture: async () => {}, avancer: async () => {}, suivre: async (a) => { ancres.push(a); }, boutons: () => {}, touches: () => {}, encodeur: () => {} };
    const miroir = new Miroir(karma, jumeau);
    await miroir.demarrer();
    ancres.length = 0;
    return { miroir, abonnes, ancres };
  };
  { // lancée par le Mac
    const { miroir, ancres } = await monte();
    miroir.retardSon = 20;
    verifier(!ancres.length, 'à l’arrêt : rien n’est envoyé');
    miroir.horloge({ joue: true, compte: 0, heure: 1000000, bpm: 120 });
    await attendre(20);
    verifier(ancres.length === 1 && ancres[0].depart && ancres[0].quand === 1000020 + fixe, `Mac : départ retardé de 20 ms (${JSON.stringify(ancres)})`);
    miroir.retardSon = 35.5;
    verifier(ancres.length === 2 && !ancres[1].depart && ancres[1].quand === 1000035.5 + fixe, `Mac : changé en route, sans repartir (${JSON.stringify(ancres[1])})`);
    miroir.retardSon = 35.5;
    verifier(ancres.length === 2, 'même valeur : rien');
    miroir.horloge({ joue: true, compte: 24, heure: 1000500, bpm: 120 });
    verifier(ancres[2]?.quand === 1000535.5 + fixe && ancres[2].noires === 1, 'Mac : les temps suivants aussi');
    miroir.arreter();
  }
  { // PLAY appuyé sur la machine
    const { miroir, abonnes, ancres } = await monte();
    miroir.retardSon = 20;
    abonnes.stat({ joue: false, bpm: 120, ms: 1000, quand: 5000, trajet: 2 });
    abonnes.stat({ joue: true, bpm: 120, ms: 1060, quand: 5060, trajet: 2 });
    await attendre(20);
    verifier(ancres.length === 1 && ancres[0].depart && ancres[0].quand === 1030 + 4000 + 20 + fixe, `machine : départ retardé de 20 ms (${JSON.stringify(ancres)})`);
    miroir.retardSon = 0;
    verifier(ancres.length === 2 && !ancres[1].depart && ancres[1].quand === 5030 + fixe, `machine : changé en route (${JSON.stringify(ancres[1])})`);
    miroir.arreter();
  }

  titre('Départ sur le premier son');
  // Quatre pistes de 16 doubles croches à 120 BPM (125 ms le pas) ; la piste 1 sonne au pas `au`.
  const pistes = (au, extra = {}) => [0, 1, 2, 3].map((t) => ({
    params: Object.assign([], { 29: 16, 30: 2, 31: 0 }), niveau: 100, muet: false, solo: false, ...(t ? {} : extra),
    pas: Array.from({ length: 16 }, (_, i) => (t === 0 && i === au ? { notes: [60], temps: 'note', decalage: 0 } : t === 3 ? { voies: [{ actif: false }], decalage: 0 } : { notes: [], temps: 'silence', decalage: 0 })),
  }));
  verifier(premierSon({ pistes: pistes(0), globaux: [] }, 120) === 0 && premierSon({ pistes: pistes(4), globaux: [] }, 120) === 500, 'premier pas qui sonne : au tempo et à la division');
  verifier(premierSon({ pistes: pistes(0, { muet: true }), globaux: [] }, 120) === null, 'piste muette : ne compte pas');
  const batterie = pistes(8);
  batterie[3].pas[2] = { voies: [{ actif: true }], decalage: 0 };
  verifier(premierSon({ pistes: batterie, globaux: [] }, 120) === 250, 'la frappe de batterie avant la note');
  // Deux STAT : arrêté à 5000, « je joue » à 5120 (heure du Mac) ; le milieu donne 5060, le départ réel est 5015.
  const depart = async ({ au = 0, sonAvant = null, sonApres = null, relais = 30, muet = false }) => {
    const { miroir, abonnes, ancres } = await monte({ pistes: pistes(au, { muet }), globaux: [] });
    miroir.retardSon = relais;
    abonnes.stat({ joue: false, bpm: 120, ms: 1000, quand: 5000, trajet: 2 });
    if (sonAvant !== null) miroir.son({ quand: sonAvant });
    abonnes.stat({ joue: true, bpm: 120, ms: 1120, quand: 5120, trajet: 2 });
    await attendre(20);
    if (sonApres !== null) miroir.son({ quand: sonApres });
    miroir.arreter();
    return { ancres, quand: ancres.at(-1).quand - relais - fixe };
  };
  let r = await depart({ sonAvant: 5015 + RETARD_MACHINE });
  verifier(r.quand === 5015 && r.ancres.length === 1 && r.ancres[0].depart, `son avant le STAT : départ calé (${r.quand})`);
  r = await depart({ sonApres: 5015 + RETARD_MACHINE });
  verifier(r.quand === 5015 && r.ancres.length === 2 && !r.ancres[1].depart, `son après le STAT : corrigé sans repartir (${r.quand})`);
  r = await depart({ au: 4, sonApres: 5015 + RETARD_MACHINE + 500 });
  verifier(r.ancres.length === 1 && r.quand === 5060, `trop tard pour la fenêtre du son (${r.quand})`);
  r = await depart({ au: 2, sonApres: 5015 + RETARD_MACHINE + 250 });
  verifier(r.quand === 5015, `premier pas vide : l’attente est retirée (${r.quand})`);
  r = await depart({ sonApres: 5300 });
  verifier(r.ancres.length === 1 && r.quand === 5060, `note jouée au clavier, hors des deux STAT : ignorée (${r.quand})`);
  r = await depart({ sonApres: 4900 });
  verifier(r.ancres.length === 1 && r.quand === 5060, `son d’avant l’arrêt : ignoré (${r.quand})`);
  r = await depart({ muet: true, sonApres: 5015 + RETARD_MACHINE });
  verifier(r.ancres.length === 1 && r.quand === 5060, `piste muette, rien à attendre : milieu gardé (${r.quand})`);
  r = await depart({ relais: 0, sonAvant: 5015 + RETARD_MACHINE, sonApres: 5015 + RETARD_MACHINE });
  verifier(r.ancres.length === 1 && r.quand === 5060, `relais arrêté : le son est ignoré (${r.quand})`);
  { // lancée par le Mac : l'heure est déjà exacte
    const { miroir, ancres } = await monte({ pistes: pistes(0), globaux: [] });
    miroir.retardSon = 30;
    miroir.horloge({ joue: true, compte: 0, heure: 1000000, bpm: 120 });
    await attendre(20);
    miroir.son({ quand: 1000050 });
    verifier(ancres.length === 1, 'lancée par le Mac : le son ne change rien');
    miroir.arreter();
  }

  titre('Surcharge');
  // Une réponse de STAT : processeur ×256, coûts des quatre pistes, demi-tampons perdus.
  const stat = (perdus, { cpu = 246, couts = [100, 900, 200, 300], taille = 205, trous = 0 } = {}) => {
    const a = new Uint8Array(taille);
    const poser = (i, v) => { for (let k = 0; k < 5 && i + k < taille; k++) a[i + k] = Math.floor(v / 2 ** (7 * k)) & 127; };
    poser(25, cpu);
    couts.forEach((c, k) => poser(70 + 5 * k, c));
    if (taille >= 205) poser(200, perdus);
    poser(95, trous);
    return a;
  };
  // `parSeconde` pertes par seconde pendant `ms`, un STAT toutes les 100 ms
  const jouer = (suivre, horloge, ms, parSeconde) => {
    let r = null;
    for (let fin = horloge.t + ms; horloge.t < fin;) {
      horloge.t += 100;
      horloge.n += parSeconde / 10;
      r = suivre(horloge.t, stat(Math.floor(horloge.n)));
    }
    return r;
  };
  {
    const suivre = creerSurcharge();
    const h = { t: 0, n: 0 };
    verifier(jouer(suivre, h, 3000, 0) === null, 'sans perte : rien');
    verifier(jouer(suivre, h, 2000, 5) === null, 'deux secondes de pertes : rien encore');
    const vu = jouer(suivre, h, 3500, 5);
    verifier(vu && vu.piste === 1 && Math.abs(vu.cpu - 246 / 256) < 1e-9 && vu.perdus >= 4, `trois secondes : alerte (${JSON.stringify(vu)})`);
    verifier(jouer(suivre, h, 2000, 0) !== null, '2 s sans perte : elle tient');
    verifier(jouer(suivre, h, 4000, 0) === null, 'quatre bonnes secondes sans perte : elle retombe');
    verifier(jouer(suivre, h, 8000, 1.5)?.perdus > 0, 'une perte et demie par seconde, ça s’entend : alerte');
    verifier(jouer(suivre, h, 6500, 0) === null, 'elle retombe encore');
    jouer(suivre, h, 300, 30);
    verifier(jouer(suivre, h, 6000, 0) === null, 'une rafale isolée (sauvegarde du FM-1) : rien');
    verifier(jouer(suivre, h, 6000, 4)?.perdus >= 3, 'revient');
    verifier(suivre(h.t + 100, stat(0)) === null, 'compteur reparti de zéro (machine redémarrée) : rien');
    { // par le Mac : les paquets USB courts, pas les demi-tampons perdus
      const mac = creerSurcharge();
      let q = null;
      for (let t = 0; t <= 8000; t += 100) q = mac(t, stat(Math.floor(t / 1000)), true);
      verifier(q === null, 'par le Mac, des pertes que la réserve USB couvre : rien');
      for (let t = 8100; t <= 14000; t += 100) q = mac(t, stat(8, { trous: Math.floor((t - 8000) / 500) }), true);
      verifier(q === null, 'deux paquets courts par seconde : rien');
      for (let t = 14100; t <= 20000; t += 100) q = mac(t, stat(8, { trous: 12 + Math.floor((t - 14000) / 50) }), true);
      verifier(q?.perdus > 5, `vingt par seconde : alerte (${JSON.stringify(q)})`);
      verifier(mac(20100, stat(8), false) === null, 'passé au casque : on repart de zéro');
    }
    const batterie = creerSurcharge();
    let r = null;
    for (let t = 0; t <= 3000; t += 100) r = batterie(t, stat(Math.floor(t / 100), { couts: [1, 2, 3, 4] }));
    verifier(r?.piste === 3, 'la batterie compte parmi les pistes');
    const vieux = creerSurcharge();
    r = null;
    for (let t = 0; t <= 4000; t += 100) r = vieux(t, stat(t / 100, { taille: 100 }));
    verifier(r === null, 'réponse courte (vieux KARMA) : ignorée');
  }
  { // branchée sur karma.js : ce que la machine répond devient etat.surcharge
    const x = await monter({});
    const vrai = x.pont.sysex;
    let mode = 'calme';
    const depart = Date.now();
    let perdus = 0;
    x.pont.sysex = async (cmd, args, o) => {
      const r = await vrai(cmd, args, o);
      if (cmd !== CMD.STAT || mode === 'vrai') return r;
      if (mode === 'charge') perdus = Math.floor((Date.now() - depart) / 100);
      return stat(perdus, { taille: mode === 'court' ? 100 : 205, trous: perdus });       // le pont d'essai fait passer le son par le Mac
    };
    const annonces = [];
    x.karma.sur('surcharge', (s) => annonces.push(s));
    const modifs = [];
    x.karma.sur('change', (c) => modifs.push(c.portee));
    await x.karma.connecter();
    modifs.length = 0;
    mode = 'court';
    await attendre(1200);
    verifier(x.karma.etat.surcharge === null && !annonces.length, 'réponse courte : rien');
    mode = 'charge';
    await attendre(4300);
    verifier(x.karma.etat.surcharge?.piste === 1 && annonces.length > 0, `apparaît (${JSON.stringify(x.karma.etat.surcharge)})`);
    mode = 'calme';
    await attendre(6200);
    verifier(x.karma.etat.surcharge === null && annonces.at(-1) === null, 'disparaît');
    verifier(!modifs.includes('surcharge'), 'aucune « modification » annoncée');
    fermer(x);
  }
}

// `node essais/tout.mjs solidite` (ou `directe`, `touches`, `retard`, `telecommande`) ne joue que cette partie ; sans argument, elles tournent à côté du reste.
const PARTIES = { solidite, directe, touches, retard: retardEtSurcharge, telecommande };
if (PARTIES[process.argv[2]]) {
  await PARTIES[process.argv[2]]().catch((e) => { verifier(false, e.stack); });
  process.stdout.write(JSON.stringify({ comptes: [...comptes], rates, notes }), () => process.exit(0));
  await new Promise(() => {});
}
const aCote = Promise.all(Object.keys(PARTIES).map((partie) => new Promise((resolve) => {
  execFile(process.execPath, [fileURLToPath(import.meta.url), partie], { maxBuffer: 1 << 26 }, (erreur, sortie, plainte) => {
    try { resolve(JSON.parse(sortie.slice(sortie.indexOf('{"comptes"')))); } catch { resolve({ comptes: [[partie, { ok: 0, ko: 1 }]], rates: [`${partie} : ${erreur?.message} ${plainte.slice(-800)}`], notes: [] }); }
  });
})));

const m = await monter(reference ? { sauvegarde: reference } : {});
const { karma } = m;

titre('Connexion');
let t0 = performance.now();
await karma.connecter();
notes.push(`connexion complète au jumeau : ${Math.round(performance.now() - t0)} ms, ${m.journal.length} trames`);
const machine = karma.etat.machine;
const globaux = /3\.2(\.\d+)?$/.test(machine.version) ? 112 : 108;
verifier(/^FELUCCA KARMA (3\.1\.6|3\.2(\.\d+)?)$/.test(machine.version), `version ${machine.version}`);
verifier(machine.pCount === 71, `paramètres ${machine.pCount}`);
verifier(machine.gCount === globaux, `globaux ${machine.gCount}`);
verifier(machine.compatible && machine.protocole === 11, 'protocole 11');
verifier(karma.etat.pistes.length === 4 && karma.etat.pistes.every((p) => p.params.length === 71 && p.pas.length === 64 && p.pas.every(Boolean)), '4 pistes, 71 paramètres, 64 pas');
verifier(karma.etat.desc.globaux.length === globaux && karma.etat.desc.communs.length === 63, 'descriptions');
for (const p of karma.etat.pistes) verifier(Boolean(karma.nomSon(p.index)), `nom du son piste ${p.index + 1}`);

if (reference) {
  titre('Sauvegarde réelle');
  const o0 = lireSauvegarde(reference).get(0);
  const vue = new DataView(o0.buffer, o0.byteOffset, o0.byteLength);
  // project_t « FUN7 » : en-tête 76 octets, puis 4 pistes de 934 (p[53] i16, e[8] i16, x[10], moteur, preset, pas…)
  for (let piste = 0; piste < 4; piste++) {
    const base = 76 + 934 * piste;
    const attendu = Array.from({ length: 71 }, (_, id) => (id < 53 ? vue.getInt16(base + 2 * id, true)
      : id < 63 ? o0[base + 122 + id - 53] : vue.getInt16(base + 106 + 2 * (id - 63), true)));
    const r = await m.brut(CMD.TRACK_DUMP, [piste]);
    const lu = Array.from({ length: 71 }, (_, id) => lireV14(r, 3 + 2 * id));
    const ecarts = lu.flatMap((v, id) => (v === attendu[id] ? [] : [`${id}:${attendu[id]}→${v}`]));
    verifier(!ecarts.length, `TRACK_DUMP piste ${piste + 1} : ${ecarts.join(' ')}`);
    if (piste < 3) verifier(r[1] === o0[base + 132] && r[2] === o0[base + 133], `moteur et son piste ${piste + 1}`);
  }
  const copie = await karma.sauvegardeComplete();
  verifier(egal(comparer(reference, copie), []), `objets différents : ${JSON.stringify(comparer(reference, copie))}`);
} else notes.push('sauvegarde réelle absente : comparaison sautée');

/* ---- 2. chaque paramètre des 4 moteurs, et la batterie ---- */
titre('Paramètres');
const bornes = (d) => [...new Set([d.min, d.max, Math.round((d.min + d.max) / 2)])];
let ecrits = 0;
let fixes = 0;
const moteurs = [[0, 'ACID'], [0, 'JUNO'], [1, 'ELEMENTS'], [2, 'PLAITS'], [3, 'DRUMS']];
for (const [piste, nom] of moteurs) {
  const moteur = machine.moteurs.indexOf(nom);
  if (piste < 3) {
    await karma.choisirSon(piste, moteur, 1);
    verifier(karma.etat.pistes[piste].nomMoteur === nom && karma.etat.pistes[piste].preset === 1, `son ${nom}`);
  }
  for (let id = 0; id < machine.pCount; id++) {
    const d = karma.desc(piste, id);
    if (d.min === d.max) { fixes++; continue; }
    for (const v of bornes(d)) {
      const rendu = await karma.regler(piste, id, v);
      const relu = await lireParam(m, piste, id);
      verifier(rendu === v && relu === v && karma.etat.pistes[piste].params[id] === v, `${nom} ${id} ${d.label} : ${v} → ${relu}`);
      ecrits++;
    }
    await karma.regler(piste, id, d.def);
  }
  verifier((await karma.regler(piste, 0, 9999)) === karma.desc(piste, 0).max, `${nom} : valeur bornée`);
}
notes.push(`paramètres : ${ecrits} écritures relues (5 pistes-moteurs x 71), ${fixes} sans plage ignorés`);

/* ---- 3. chaque global réglable ; les actions refusées ---- */
titre('Globaux');
await karma.choisirPiste(0);
await tourner(m);
const actions = karma.etat.desc.globaux.filter((d) => d.action);
for (const d of actions) await refuse(() => karma.reglerGlobal(d.id, 1), `action ${d.label} (${d.id})`);
const derives = [];
let reglables = 0;
const avant = await karma.sauvegardeComplete();
for (const d of karma.etat.desc.globaux) {
  if (d.action) continue;
  reglables++;
  const voulue = effetGlobal(d.id) === 'kit' ? 3 : 0;
  if (karma.etat.selection !== voulue) await karma.choisirPiste(voulue);
  for (const v of bornes(d)) {
    const rendu = await karma.reglerGlobal(d.id, v);
    const relu = (await lireGlobaux(m))[d.id];
    verifier(rendu === v && relu === v, `${d.id} ${d.label} : ${v} → ${relu}`);
    await m.jumeau.avancer(3);
    const apres = (await lireGlobaux(m))[d.id];
    if (apres !== v) derives.push(`${d.id} ${d.label} ${v}→${apres}`);
  }
  await karma.reglerGlobal(d.id, d.def);
  await m.jumeau.avancer(2);
}
notes.push(`globaux : ${reglables} réglables écrits et relus, ${actions.length} actions refusées (${actions.map((d) => `${d.label}:${d.id}`).join(' ')})`);
if (derives.length) notes.push(`globaux que la machine ajuste ensuite elle-même : ${derives.join(', ')}`);
await karma.vider();
await attendre(700);
await karma.vider();
await karma.restaurer(avant);
await karma.choisirPiste(0);

/* ---- 4. pas, batterie, verrous ---- */
titre('Pas');
const unPas = { notes: [48, 55, 60, 64], accent: true, glisse: true, velocite: 93, niveaux: [0, 1, 2, 3], repetitions: [3, 2, 1, 0] };
const lirePas = async (piste, i) => Array.from(await m.brut(CMD.TRACK_STEP, [piste, i])).slice(2);
for (let piste = 0; piste < 3; piste++) {
  await karma.reglerPas(piste, 5, { ...unPas, decalage: -32, condition: 1 });
  await karma.reglerPas(piste, 6, { temps: 'liaison', notes: [] , decalage: 31, condition: 2 });
  await karma.reglerPas(piste, 63, { notes: [72] });
  const p5 = karma.etat.pistes[piste].pas[5];
  verifier(egal(p5.notes, unPas.notes) && p5.temps === 'note' && p5.accent && p5.glisse && p5.velocite === 93
    && egal(p5.niveaux, unPas.niveaux) && egal(p5.repetitions, unPas.repetitions) && p5.decalage === -32 && p5.condition === 1, `piste ${piste + 1} pas 6`);
  verifier(egal(await lirePas(piste, 5), [4, 48, 55, 60, 64, 0, 3, 93, 0b11100100 & 127, 1, 0b00011011]), `octets piste ${piste + 1}`);
  verifier((await m.brut(CMD.MICRO_GET, [piste]))[1 + 5] === 32, 'décalage relu');
  verifier(karma.etat.pistes[piste].pas[6].temps === 'liaison' && karma.etat.pistes[piste].pas[63].notes[0] === 72, 'liaison et dernier pas');
  await karma.reglerPas(piste, 5, { verrous: { 0: 90, 33: 40 } });
  const verrous = await m.brut(CMD.LOCK_GET, [piste]);
  verifier(verrous[1] === 2 && egal(karma.etat.pistes[piste].pas[5].verrous, { 0: 90, 33: 40 }), 'verrous écrits');
  await karma.reglerPas(piste, 5, { verrous: { 33: null } });
  verifier(egal(karma.etat.pistes[piste].pas[5].verrous, { 0: 90 }), 'verrou effacé');
  await refuse(() => karma.reglerPas(piste, 5, { verrous: { 29: 8 } }), 'verrou sur LEN refusé');
}
for (let voie = 0; voie < 16; voie++) await karma.reglerPasBatterie(voie, voie, { actif: true, niveau: voie % 4, repetitions: (voie + 1) % 4 });
for (let voie = 0; voie < 16; voie++) {
  const v = karma.etat.pistes[3].pas[voie].voies[voie];
  const r = await m.brut(CMD.DRUM_STEP, [voie]);
  const on = r[1] | (r[2] << 7) | (r[3] << 14);
  verifier(v.actif && v.niveau === voie % 4 && v.repetitions === (voie + 1) % 4 && Boolean(on & (1 << voie)), `batterie voie ${voie + 1}`);
}
for (let voie = 0; voie < 16; voie++) await karma.reglerPasBatterie(20, voie, { actif: true, niveau: 3, repetitions: 3 });
verifier(karma.etat.pistes[3].pas[20].voies.every((v) => v.actif && v.niveau === 3 && v.repetitions === 3), '16 voies sur un pas');
await karma.reglerPas(3, 20, { decalage: 7, condition: 2, verrous: { 39: -10 } });
verifier(egal([karma.etat.pistes[3].pas[20].decalage, karma.etat.pistes[3].pas[20].condition, karma.etat.pistes[3].pas[20].verrous], [7, 2, { 39: -10 }]), 'batterie : décalage, remplissage, verrou');
await karma.mixer(3, { niveau: 90, muet: true });
await karma.mixer(1, { niveau: 70, muet: true });
verifier(karma.etat.pistes[3].niveau === 90 && karma.etat.pistes[1].muet && (await lireParam(m, 1, 0)) === 70, 'niveau et mute');
await karma.mixer(3, { muet: false });
await karma.mixer(1, { muet: false });

/* ---- 5. ce que la machine envoie d'elle-même ---- */
titre('Poussées');
const changes = [];
const fin = karma.sur('change', (c) => changes.push(c));
const poussees = new Set();
const finPush = m.pont.sur('push', (p) => poussees.add(p.cmd));
await karma.relire();
await karma.choisirPiste(0);
await tourner(m, 20);
const K1 = 3;
const appui = async (boutons, faire) => {
  await m.jumeau.boutons(boutons);
  await m.jumeau.avancer(3);
  await faire?.();
  await m.jumeau.boutons(0);
  await tourner(m, 10);
};
const bit = (nom) => 1 << ['FX', 'SEL', 'ENV', 'LFO', 'EDIT', 'GLO', 'HOME', 'SAVE', 'ARP', 'SEQ', 'PLAY', 'REC', 'OCT-', 'OCT+'].indexOf(nom);
// un réglage tourné sur la machine (page ENV) ; 3.2 : après une minute sur HOME la bande passe et avale le premier bouton
if (globaux === 112) await appui(bit('ENV'));
await appui(bit('ENV'));
changes.length = 0;
await m.jumeau.encodeur(K1, 3);
await tourner(m, 10);
const tourne = changes.find((c) => c.portee === 'param' && c.origine === 'machine');
verifier(tourne && tourne.piste === 0 && (await lireParam(m, 0, tourne.id)) === tourne.valeur, `CHANGED : ${JSON.stringify(tourne)}`);
// un pas posé sur la machine (SEQ tenu + touche blanche) : la machine pousse RELOAD
const notesDuPas = () => karma.etat.pistes[0].pas.map((x) => x.notes.join()).join('|');
const avantGeste = notesDuPas();
await appui(bit('SEQ'), async () => { await m.jumeau.avancer(20); await m.jumeau.touches(1 << 9); await m.jumeau.avancer(6); await m.jumeau.touches(0); await m.jumeau.avancer(6); });
await attendre(200);
await karma.vider();
verifier(notesDuPas() !== avantGeste, 'un pas posé sur la machine arrive');
// un enregistrement en direct : STEP_CHANGED
const avantRec = notesDuPas();
await appui(bit('REC'));
await m.jumeau.lecture(true);
await tourner(m, 30);
await m.jumeau.midi([0x90, 62, 100]);
await m.jumeau.avancer(10);
await m.jumeau.midi([0x80, 62, 0]);
await tourner(m, 20);
await m.jumeau.lecture(false);
await appui(bit('REC'));
await tourner(m, 10);
await attendre(200);
await karma.vider();
const relu = await Promise.all(Array.from({ length: 64 }, async (_, i) => {
  const r = await m.brut(CMD.TRACK_STEP, [0, i]);
  return Array.from(r.slice(3, 3 + r[2])).join();
}));
verifier(notesDuPas() !== avantRec && notesDuPas() === relu.join('|'), 'une note enregistrée sur la machine arrive');
// la machine charge un son (RELOAD) : fait dans son dos, sans passer par karma
changes.length = 0;
await m.brut(CMD.PRESET, [machine.moteurs.indexOf('JUNO'), 5]);
await tourner(m, 10);
await attendre(200);
await karma.vider();
verifier(karma.etat.pistes[0].preset === 5 && karma.etat.pistes[0].nomMoteur === 'JUNO', 'RELOAD relit le son');
// niveau d'une piste non choisie (GLO tenu + bouton)
changes.length = 0;
const niveaux = karma.etat.pistes.map((p) => p.params[0]);
await appui(bit('GLO'), async () => { await m.jumeau.encodeur(K1 + 1, -4); await m.jumeau.avancer(6); });
const suivis = karma.etat.pistes.map((p) => p.params[0]);
verifier(!egal(niveaux, suivis) && changes.some((c) => c.piste === 1 || c.portee === 'global'), `TRACK_CHANGED ${niveaux} → ${suivis}`);
for (const [nom, cmd] of [['CHANGED', 23], ['RELOAD', 24], ['STEP_CHANGED', 26], ['TRACK_CHANGED', 32]]) {
  verifier(poussees.has(cmd), `poussée ${nom} reçue`);
}
fin();
finPush();

/* ---- 6. projets ---- */
titre('Projets');
for (let n = 1; n <= 4; n++) {
  await karma.regler(0, 1, 10 * n);
  verifier(await karma.enregistrerProjet(n), `projet ${n} enregistré`);
}
for (let n = 1; n <= 4; n++) {
  await karma.chargerProjet(n);
  verifier(karma.etat.pistes[0].params[1] === 10 * n && karma.etat.projets[n - 1], `projet ${n} rechargé`);
}
await m.jumeau.lecture(true);
await tourner(m, 10);
await attendre(150);
verifier(karma.etat.transport.joue, 'STAT dit que la séquence joue');
await refuse(() => karma.enregistrerProjet(2), 'enregistrement pendant la lecture');
const enJeu = await karma.sauvegardeComplete();
const nPut = m.vues.get(CMD.BK_PUT) ?? 0;
await refuse(() => karma.restaurer(enJeu), 'restauration pendant la lecture');
verifier((m.vues.get(CMD.BK_PUT) ?? 0) === nPut, 'rien écrit pendant la lecture');
await m.jumeau.lecture(false);
await tourner(m, 10);

/* ---- 7. sauvegarde et restauration ---- */
titre('Sauvegardes');
const s1 = await karma.sauvegardeComplete(undefined, { nom: 'Essai' });
verifier(s1.format === 'sloop-backup' && s1.version === 1 && s1.fm1.nom === 'Essai' && s1.firmware === machine.version, 'format');
await karma.regler(0, 1, 111);
await karma.reglerGlobal(0, 133);
await karma.reglerPas(1, 2, { notes: [40] });
await karma.reglerPas(2, 3, { verrous: { 0: 12 } });
await karma.enregistrerProjet(3);
verifier(comparer(s1, await karma.sauvegardeComplete()).length >= 2, 'comparer voit les différences');
let pris = null;
const bilan = await karma.restaurer(s1, { avant: (s) => { pris = s; } });
const s2 = await karma.sauvegardeComplete();
verifier(egal(comparer(s1, s2), []), `restauration à l'identique : ${JSON.stringify(comparer(s1, s2))} ${JSON.stringify(bilan)}`);
verifier(pris?.fm1.automatique, 'sauvegarde prise avant d’écrire');
verifier(karma.etat.globaux[0] !== 133 && karma.etat.pistes[0].params[1] !== 111, 'état repris après restauration');
if (reference) {
  await karma.restaurer(reference, { branchement: true });
  verifier(egal(comparer(reference, await karma.sauvegardeComplete()), []), 'restauration de la sauvegarde réelle à l’identique');
}

const [c1, c2, c3] = await Promise.all([karma.sauvegardeComplete(), karma.sauvegardeComplete(), karma.lireObjets({ objets: [0, 1] })]);
verifier(egal(comparer(c1, c2), []) && c3.length === 2, 'trois lectures demandées en même temps');

titre('Refus d’un instant');
// Le vrai FM-1, juste après avoir chargé une partie : la validation est refusée (3) et l'envoi oublié, sans qu'il joue.
{
  const { restaurerObjets } = await import('../ihm/karma.js');
  const travail = s1;
  const machineLente = (refus, joue = false) => {
    const vu = { octets: 0, debut: false, commits: 0, ecrit: 0 };
    return [vu, async (cmd, a) => {
      if (cmd === CMD.STAT) { const r = new Uint8Array(110); r[40] = joue && vu.commits ? 1 : 0; return r; }
      if (a[0] === 0) { vu.debut = true; vu.octets = 0; return [0, a[1], 0]; }
      if (!vu.debut) return [a[0], a[1], 5];
      if (a[0] === 1) { vu.octets += 256; return [1, a[1], 0]; }
      vu.debut = false; vu.commits++;
      if (vu.commits <= refus) return [2, a[1], 3];
      vu.ecrit = vu.octets; return [2, a[1], 0];
    }];
  };
  let detaches = 0;
  const [vu, sysex] = machineLente(2);
  const r = await restaurerObjets(sysex, travail, { objets: [0], avantTravail: async () => { detaches++; } });
  verifier(egal(r.ecrits, [0]) && vu.commits === 3 && vu.ecrit >= 3840 && detaches === 1, `deux refus, puis écrit en entier ${JSON.stringify(vu)} ${detaches}`);
  const [vuJ, sysexJ] = machineLente(9, true);
  const erreur = await restaurerObjets(sysexJ, travail, { objets: [0] }).then(() => null, (e) => e);
  verifier(erreur?.code === 'ecriture' && /arrête la séquence/.test(erreur.message) && vuJ.commits === 1, `elle joue vraiment : dit, sans insister ${vuJ.commits}`);
}

titre('Sauvegarde abîmée');
const puts = () => m.vues.get(CMD.BK_PUT) ?? 0;
const copier = () => structuredClone(s1);
const retoucher = (s, id, refaireCrc) => {
  const o = s.objects.find((x) => x.id === id);
  const d = Uint8Array.fromBase64(o.data);
  d[200] ^= 0xFF;
  o.data = d.toBase64();
  if (refaireCrc) o.crc = crc32(d);
  return s;
};
const cas = {
  'un octet changé': retoucher(copier(), 5, false),
  'CRC refait mais projet faux': retoucher(copier(), 0, true),
  'tronquée': { ...copier(), objects: copier().objects.slice(1) },
  'autre fichier': { format: 'autre' },
};
for (const [nom, s] of Object.entries(cas)) {
  const n = puts();
  await refuse(() => karma.restaurer(s), nom);
  verifier(puts() === n, `${nom} : aucune écriture`);
}

/* ---- 8. coupures ---- */
titre('Coupures');
const avantCoupure = await karma.sauvegardeComplete();
await karma.regler(0, 1, 7);
m.pont.simuler.couperDans(12);                       // au milieu d'une restauration
const coupee = await refuse(() => karma.restaurer(s1), 'restauration coupée');
await attendre(100);
verifier(coupee && !karma.etat.connecte, 'état « débranché »');
await refuse(async () => karma.regler(0, 1, 3), 'régler sans machine');
m.pont.simuler.brancher(true);
await karma.connecter();
verifier(karma.etat.connecte && karma.etat.pret, 'reconnexion');
await karma.restaurer(avantCoupure);
verifier(egal(comparer(avantCoupure, await karma.sauvegardeComplete()), []), 'tout est remis après la coupure');

m.pont.simuler.couperDans(3);                        // au milieu d'écritures en rafale
const rafale = Array.from({ length: 12 }, (_, i) => karma.regler(0, 1 + i, 20 + i));
const issues = await Promise.allSettled(rafale);
verifier(issues.some((r) => r.status === 'rejected'), 'les écritures perdues sont signalées');
await attendre(60);
m.pont.simuler.brancher(true);
await karma.connecter();
const vrai = await Promise.all(Array.from({ length: 12 }, (_, i) => lireParam(m, 0, 1 + i)));
verifier(egal(vrai, karma.etat.pistes[0].params.slice(1, 13)), 'l’état relu est celui de la machine');
m.erreurs.length = 0;

const enFlash = await karma.sauvegardeComplete();
await karma.regler(0, 1, 99);
await m.jumeau.couperFlash(2);                       // la flash tombe pendant la restauration
const panne = await refuse(() => karma.restaurer(enFlash), 'panne de flash');
verifier(panne?.code === 'ecriture' && /flash/.test(panne.message), `message : ${panne?.message}`);
await m.jumeau.couperFlash(-1);
await karma.restaurer(enFlash);
verifier(egal(comparer(enFlash, await karma.sauvegardeComplete()), []), 'restauration après panne');

/* ---- 9. rafales ---- */
titre('Rafales');
await karma.vider();
const depart = m.journal.length;
const promesses = [];
for (let i = 0; i < 200; i++) promesses.push(karma.regler(0, 1, i % 128));
verifier(karma.etat.pistes[0].params[1] === 199 % 128, 'l’écran a la dernière valeur tout de suite');
await Promise.all(promesses);
let trames = m.journal.slice(depart).filter((x) => x.cmd === CMD.TRACK_PARAM);
verifier((await lireParam(m, 0, 1)) === 199 % 128, 'la dernière valeur gagne');
verifier(trames.length <= 3, `200 changements d’un coup : ${trames.length} trames`);
const d2 = m.journal.length;
const t1 = performance.now();
const autres = [];
for (let i = 0; i < 200; i++) {                       // 200 changements étalés, 4 paramètres
  autres.push(karma.regler(0, 1 + (i % 4), i % 128));
  if (i % 4 === 3) await attendre(4);
}
await Promise.all(autres);
const duree = performance.now() - t1;
trames = m.journal.slice(d2).filter((x) => x.cmd === CMD.TRACK_PARAM && x.args.length === 4);
for (let k = 0; k < 4; k++) {
  verifier((await lireParam(m, 0, 1 + k)) === (196 + k) % 128, `dernière valeur, paramètre ${1 + k}`);
  const h = trames.filter((x) => x.args[1] === 1 + k).map((x) => x.t);
  verifier(h.every((t, i) => !i || t - h[i - 1] >= 29), `30 ms entre deux écritures, paramètre ${1 + k}`);
}
notes.push(`rafale étalée : 200 changements en ${Math.round(duree)} ms -> ${trames.length} trames`);

titre('Un son d’un coup');
{ // le Trim baisse avant les autres réglages et ne remonte qu'après : sinon le mélange des deux sons sature
  const { transaction } = await import('../ihm/histoire.js');
  await karma.choisirSon(2, karma.etat.pistes[2].moteur, 1);
  await karma.vider();
  const [avant, montres] = [[...karma.etat.pistes[2].params], []];
  const fin = karma.sur('change', (d) => { if (d.portee === 'param' && d.piste === 2 && d.id === 8) montres.push(d.valeur); });
  const envoyes = (de) => m.journal.slice(de).filter((x) => x.cmd === CMD.TRACK_PARAM && x.args.length === 4 && x.args[0] === 2).map((x) => [x.args[1], lireV14(x.args, 2)]);
  const enCreux = (l, trim, d, rel) => egal(l.slice(0, 2), [[8, d], [4, 0]]) && egal(l.slice(-2), [[4, rel], [8, trim]]) && l.slice(2, -2).every(([id]) => id !== 8 && id !== 4);
  const neuf = [[1, 20], [8, avant[8] - 5], [37, avant[37] ? 0 : 2], [63, avant[63] === 3 ? 5 : 3], [64, 90 - (avant[64] === 90)], [65, 30 + (avant[65] === 30)], [66, 70 + (avant[66] === 70)]];
  let de = m.journal.length;
  const entree = await transaction(karma, 'Son', () => karma.reglerSon(2, neuf));
  verifier(enCreux(envoyes(de), avant[8] - 5, avant[8] - 5 - 16, avant[4]), `Trim 8 dB plus bas et Release à zéro d’abord, remis en dernier (${JSON.stringify(envoyes(de))})`);
  verifier((await Promise.all(neuf.map(([id]) => lireParam(m, 2, id)))).every((v, i) => v === neuf[i][1]), 'la machine a le son demandé');
  de = m.journal.length;
  await entree.annuler();
  verifier(enCreux(envoyes(de), avant[8], avant[8] - 5 - 16, avant[4]), `annuler passe par le même creux (${JSON.stringify(envoyes(de))})`);
  await karma.relire({ pas: false });
  verifier(egal(karma.etat.pistes[2].params, avant), 'annuler rend le son d’avant');
  verifier(!montres.some((v) => v < avant[8] - 5), `l’écran ne montre jamais le creux (${montres})`);
  de = m.journal.length;
  await karma.reglerSon(2, [[1, 33], [64, 44]]);
  verifier(!envoyes(de).some(([id]) => id === 8), 'deux réglages : pas de creux');
  // une écriture refusée en route : le Trim revient quand même
  await refuse(() => karma.reglerSon(2, [[63, 6], [64, 10], [65, 10], [999, 1]]), 'réglage inconnu');
  await karma.vider();
  verifier((await lireParam(m, 2, 8)) === avant[8] && (await lireParam(m, 2, 4)) === avant[4], 'après un refus, Trim et Release sont revenus');
  // le Trim tourné pendant l'envoi garde sa nouvelle valeur
  {
    const envoi = karma.reglerSon(2, [[63, 7], [64, 11], [65, 12], [66, 13]]);
    await attendre(5);
    const geste = karma.regler(2, 8, avant[8] + 6);
    await Promise.all([envoi, geste]);
    await karma.vider();
    verifier((await lireParam(m, 2, 8)) === avant[8] + 6 && karma.etat.pistes[2].params[8] === avant[8] + 6, 'Trim tourné pendant l’envoi : gardé');
    await karma.regler(2, 8, avant[8]);
  }
  // débranché en plein envoi : la machine garde le creux, l'appli remet les bonnes valeurs en revenant
  {
    m.pont.simuler.couperDans(4);
    await refuse(() => karma.reglerSon(2, [[63, 3], [64, 21], [65, 22], [66, 23]]), 'coupé pendant un son');
    await attendre(60);
    const de = m.journal.length;
    m.pont.simuler.brancher(true);
    await karma.connecter();
    await karma.vider();
    const remis = envoyes(de);
    verifier(remis.some(([id, v]) => id === 8 && v === avant[8]), `débranché pendant l’envoi : remis au retour (${JSON.stringify(remis)})`);
    verifier((await lireParam(m, 2, 8)) === avant[8] && (await lireParam(m, 2, 4)) === avant[4], 'rebranché : Trim et Release sont les bons');
  }
  fin();
}

/* ---- 10. son seul, affichage, commandes ---- */
titre('Son seul et affichage');
const son = karma.exporterSon(2);
await karma.regler(2, 1, 5);
await karma.importerSon(2, son);
verifier(egal(karma.etat.pistes[2].params, son.params), 'son exporté puis réimporté');
await refuse(() => karma.importerSon(0, son), 'un son PLAITS refusé sur la piste 1');
verifier(egal(formater(karma.descGlobal(0), 120), ['120', 'BPM']), 'format BPM');
verifier(karma.texte(0, 1)[1] !== undefined && karma.texteGlobal(12)[0] === 'KEYS', 'textes');

titre('Commandes');
await m.pont.sysex(CMD.PING, []);
for (const nom of ['INFO', 'SET', 'DUMP', 'DESC', 'PRESET', 'PROJECT', 'NAMES', 'WATCH', 'PING', 'TRACK', 'TRACK_MIX', 'TRACK_DUMP',
  'TRACK_STEP', 'TRACK_PARAM', 'DRUM_STEP', 'BK_LIST', 'BK_GET', 'BK_PUT', 'LOCK_GET', 'LOCK_SET', 'MICRO_GET', 'MICRO_SET', 'FILL_GET', 'FILL_SET', 'STAT']) {
  verifier(m.vues.has(CMD[nom]), `${nom} jamais envoyée`);
}
verifier(!m.erreurs.length, `erreurs : ${m.erreurs.join(' / ')}`);
fermer(m);

/* ---- 11. le pont simulé et le miroir ---- */
titre('Pont et miroir');
const { Miroir } = await import('../ihm/jumeau/miroir.js');
const { creer } = await import('../ihm/jumeau/jumeau.js');
const j = await monter({ scenario: 'joue' }, { periode: 250 });
await j.karma.connecter();
await attendre(400);
verifier(j.karma.etat.transport.joue && j.karma.etat.transport.bpm === 120, 'scénario joue');
const ecran = await creer();
const miroir = new Miroir(j.karma, ecran);
await miroir.demarrer();
const images = [];
let pasMachine = null;
j.jumeau.sur('etat', (e) => { pasMachine = e.pas; });
const vuesEtat = [];
ecran.sur('ecran', (e) => images.push(e));
ecran.sur('etat', (e) => vuesEtat.push(e));
await attendre(1500);
verifier(images.length > 0 && images.at(-1).rgba.length === 240 * 240 * 4, `images de l’écran : ${images.length}`);
verifier(vuesEtat.some((e) => e.joue && e.notes.some((n) => n.length)), 'le miroir joue la séquence');
/* le retard du dessin sur la machine : lancée sur la machine (STAT), lancée par le Mac (horloge), puis après un blocage */
const quand = { machine: [], dessin: [] };
const relever = (ou, piste = 0) => { let vu = null; return (e) => { if (e.joue && e.pas[piste] !== vu) { vu = e.pas[piste]; quand[ou].push([vu, performance.now()]); } }; };
j.jumeau.sur('etat', relever('machine'));
ecran.sur('etat', relever('dessin'));
let parLeMac = false;
let premier = 0;                          // heure du premier temps, d'après l'horloge de l'appli
const finHorloge = j.pont.sur('horloge', (e) => { if (e.joue && !e.compte) premier = e.heure - Date.now() + performance.now(); if (parLeMac) miroir.horloge(e); });
// Pour chaque pas joué par la machine, l'instant où le dessin passe au même pas, au plus près : la médiane des écarts (ms).
const retard = () => {
  const l = quand.machine.map(([p, t]) => quand.dessin.filter(([q]) => q === p).map(([, u]) => u - t).toSorted((x, y) => Math.abs(x) - Math.abs(y))[0])
    .filter((x) => x !== undefined).toSorted((x, y) => x - y);
  return l.length < 4 ? NaN : Math.round(l[l.length >> 1]);
};
const relancer = async (mac) => {
  parLeMac = mac;
  await j.pont.appeler('tempo.lecture', { joue: false });
  await attendre(400);
  await j.pont.appeler('tempo.lecture', { joue: true });
  await attendre(300);
  quand.machine = []; quand.dessin = [];
  await attendre(1100);
  if (!mac) return retard();
  // lancée par le Mac : l'horloge dit quand chaque pas doit sonner (1/16 à 120 BPM : 125 ms), et lequel
  const l = quand.dessin.map(([p, u]) => { const k = Math.round((u - premier) / 125); return k % 16 === p % 16 ? u - premier - k * 125 : 999; }).toSorted((x, y) => x - y);
  return l.length < 6 ? NaN : Math.round(l[l.length >> 1]);
};
const auVol = [];
for (let i = 0; i < 3; i++) auVol.push(await relancer(false));
// PLAY pressé sur la machine : pris entre deux STAT (60 ms), plus une trame. Plus serré, le vrai FM-1 perd des réponses.
verifier(auVol.every((e) => Math.abs(e) <= 70), `PLAY sur la machine, retard du dessin en ms : ${auVol}`);
await j.pont.appeler('tempo.synchro', { synchro: true });
const cale = [];
for (let i = 0; i < 3; i++) cale.push(await relancer(true));
const surHorloge = miroir.cale;
await j.pont.appeler('tempo.synchro', { synchro: false });
verifier(cale.every((e) => Math.abs(e) <= 25) && surHorloge, `Lecture de l’appli, retard du dessin en ms : ${cale}`);
notes.push(`retard du dessin à 120 BPM (ms, négatif : en avance) : PLAY sur la machine ${auVol.join(' ')} ; Lecture de l’appli ${cale.join(' ')}`);
finHorloge();

await j.karma.regler(0, 1, 42);
await j.karma.reglerGlobal(0, 100);
await j.karma.reglerPas(0, 3, { notes: [50] });
await j.karma.vider();
await attendre(200);
const copieM = async (cmd, args) => Array.from(await ecran.sysex(cmd, args));
const copieJ = async (cmd, args) => Array.from(await j.brut(cmd, args));
for (const [cmd, args] of [[CMD.TRACK_DUMP, [0]], [CMD.TRACK_DUMP, [1]], [CMD.TRACK_STEP, [0, 3]]]) {
  verifier(egal(await copieM(cmd, args), await copieJ(cmd, args)), `miroir identique (commande ${cmd} ${args})`);
}
// un réglage tourné sur l'écran simulé est envoyé à la machine
await j.pont.appeler('tempo.lecture', { joue: false });
await attendre(300);
await ecran.boutons(bit('ENV'));
await ecran.avancer(3);
await ecran.boutons(0);
await ecran.avancer(10);
const vus = [];
j.karma.sur('change', (c) => { if (c.origine === 'jumeau') vus.push(c); });
await ecran.encodeur(K1, 4);
await ecran.avancer(12);
await attendre(200);
await j.karma.vider();
verifier(vus.length > 0 && (await lireParam(j, vus.at(-1).piste, vus.at(-1).id)) === vus.at(-1).valeur, `écran simulé → machine : ${JSON.stringify(vus.at(-1))}`);
miroir.arreter();
ecran.fermer();
const fichiers = await j.pont.appeler('fichiers.ecrire', { nom: 'a.json', contenu: s1 });
const fichiers2 = await j.pont.appeler('fichiers.ecrire', { nom: 'a.json', contenu: s1 });
const liste = await j.pont.appeler('fichiers.lister');
verifier(fichiers.nom === 'a.json' && fichiers2.nom === 'a 2.json' && liste.length === 2 && liste[0].type === 'sauvegarde', 'fichiers simulés');
fermer(j);
const d = await monter({ scenario: 'deconnecte' });
await refuse(() => d.karma.connecter(), 'connexion sans machine');
d.pont.simuler.brancher(true);
await d.karma.connecter();
verifier(d.karma.etat.pret, 'branché ensuite');
fermer(d);
const r = await monter({ scenario: 'micro-refuse' });
let etatMicro;
r.pont.sur('etat', (e) => { etatMicro = e.relais.micro; });
verifier(etatMicro === 'refuse', 'scénario micro refusé');
fermer(r);

/* ---- sons utilisateur rangés dans la machine (commandes 16 à 21) ---- */
titre('sons utilisateur');
{
  const s = await monter(reference ? { sauvegarde: reference } : {});
  await s.karma.connecter();
  const avant = await s.karma.listerUtilisateur();
  verifier(avant.length === 32 && avant.every((e, i) => e.emplacement === i), '32 emplacements listés');
  const vide = await s.karma.lireUtilisateur(30);
  await s.karma.rangerUtilisateur(0, 30, 'Été-essai très long');
  let liste = await s.karma.listerUtilisateur();
  verifier(liste[30].utilise && liste[30].nom === 'Ete-essai tr' && liste[30].moteur === s.karma.etat.pistes[0].moteur, `rangé, nom ramené à 12 caractères ASCII (${liste[30].nom})`);
  const plein = await s.karma.lireUtilisateur(30);
  const ranges = [...s.karma.etat.pistes[0].params];
  await s.karma.regler(0, 1, (ranges[1] + 30) % 128);
  await s.karma.chargerUtilisateur(0, 30);
  verifier(s.karma.etat.pistes[0].params[1] === ranges[1], 'chargé : les réglages reviennent');
  await refuse(() => s.karma.chargerUtilisateur(1, 30), 'un son d’un autre moteur est refusé');
  await refuse(() => s.karma.chargerUtilisateur(0, 29), 'un emplacement vide est refusé');
  await refuse(() => s.karma.rangerUtilisateur(3, 30, 'X'), 'la batterie ne se range pas');
  await s.karma.effacerUtilisateur(30);
  liste = await s.karma.listerUtilisateur();
  verifier(!liste[30].utilise, 'effacé');
  await s.karma.remettreUtilisateur(plein);
  verifier(egal(Array.from(await s.karma.lireUtilisateur(30)), Array.from(plein)), 'remis à l’identique');
  await s.karma.remettreUtilisateur(vide);
  verifier(egal(await s.karma.listerUtilisateur(), avant), 'emplacement vide remis');
  await s.jumeau.lecture(true);
  await s.jumeau.avancer(3);
  await refuse(() => s.karma.rangerUtilisateur(0, 30, 'X'), 'séquence en marche : refusé');
  fermer(s);
}

titre('Pas lus dans le projet');
// À l'arrêt, l'écran prend les 256 pas dans l'objet 0. Comparé à ce que KARMA répond pas à pas, sur des projets tirés au hasard.
{
  const { pasDuProjet, decoderPas, decoderBatterie, emballerProjet } = await import('../ihm/karma.js');
  const s = await monter({});
  await s.karma.connecter();
  let graine = 7;
  const tirage = (n) => { graine = (Math.imul(graine, 1103515245) + 12345) >>> 0; return (graine >>> 12) % n; };
  const unParUn = async (t) => {
    const micro = await s.brut(CMD.MICRO_GET, [t]);
    const l = Array.from(await s.brut(CMD.LOCK_GET, [t]));
    const pas = [];
    for (let i = 0; i < 64; i++) {
      const r = await s.brut(t === 3 ? CMD.DRUM_STEP : CMD.TRACK_STEP, t === 3 ? [i] : [t, i]);
      const f = lireV14; const verrous = {};
      for (let k = 0; k < l[1]; k++) if (l[2 + 4 * k] === i) verrous[l[3 + 4 * k]] = f(l, 4 + 4 * k);
      pas.push({ ...(t === 3 ? decoderBatterie(r.slice(1)) : decoderPas(r.slice(2))), decalage: micro[1 + i] - 64, verrous });
    }
    return pas;
  };
  const base = s1.objects.find((o) => o.id === 0);
  const reglages = s1.objects.find((o) => o.id === 1);
  const rangees = (reference?.objects ?? []).filter((o) => o.id >= 2 && o.id <= 5 && o.len);
  let faux = 0; let compares = 0; let verrouilles = 0;
  for (let essai = 0; essai < 16 + rangees.length; essai++) {
    let objet = rangees[essai - 16];
    if (!objet) {
      const d = Uint8Array.fromBase64(base.data);
      const vue = new DataView(d.buffer);
      for (let t = 0; t < 4; t++) {
        const o = 76 + 934 * t;
        for (let i = 0; i < 64; i++) {
          const q = o + 134 + 10 * i;
          if (t === 3) { for (let k = 0; k < 10; k++) d[q + k] = tirage(256); } else {
            for (let k = 0; k < 4; k++) d[q + k] = 24 + tirage(80);
            d.set([tirage(5), tirage(3), tirage(4), tirage(128), tirage(256), tirage(256)], q + 4);
          }
          d[o + 774 + i] = tirage(256);
        }
        for (let k = 0; k < 24; k++) { const v = o + 838 + 4 * k; d[v] = tirage(2) ? tirage(64) : 255; d[v + 1] = 1 + tirage(4); vue.setInt16(v + 2, tirage(100), true); }
      }
      objet = emballerProjet(d, 0);
    }
    await s.karma.restaurer({ format: 'sloop-backup', version: 1, firmware: s.karma.etat.machine.version, objects: [{ ...objet, id: 0 }, reglages] }, { objets: [0] });
    const [la] = await s.karma.lireObjets({ objets: [0] });
    const lu = pasDuProjet(la);
    for (let t = 0; t < 4; t++) {
      const vrai = await unParUn(t);
      for (let i = 0; i < 64; i++) {
        compares++;
        const { condition, ...reste } = lu[t][i];
        const trie = (o) => JSON.stringify(o, Object.keys(o).toSorted().concat('actif', 'niveau', ...Object.keys(o.verrous)));
        if (trie(reste) !== trie(vrai[i])) faux++;
        const ecran = s.karma.etat.pistes[t].pas[i];
        if (trie({ ...reste, condition }) !== trie(ecran)) faux++;
        verrouilles += Object.keys(vrai[i].verrous).length;
      }
    }
  }
  verifier(!faux && compares === 256 * (16 + rangees.length) && verrouilles > 100, `${faux} pas différents sur ${compares}, ${verrouilles} verrous`);
  const conditions = await s.brut(CMD.FILL_GET, [0]);
  verifier(s.karma.etat.pistes[0].pas.some((p) => p.condition) === (rangees.length ? conditions.slice(1).some(Boolean) : true), 'les conditions suivent');
  const compte = (c) => s.vues.get(c) ?? 0;
  const total = () => [...s.vues].filter(([c]) => c !== CMD.STAT && c !== CMD.PING).reduce((n, [, x]) => n + x, 0);
  let avant = [compte(CMD.TRACK_STEP), total()];
  await s.karma.relire();
  verifier(compte(CMD.TRACK_STEP) === avant[0] && total() - avant[1] < 25, `à l'arrêt, tout relire : ${total() - avant[1]} questions`);
  const remettre = async () => { await s.karma.restaurer({ format: 'sloop-backup', version: 1, firmware: s.karma.etat.machine.version, objects: [base, reglages] }, { objets: [0] }); await attendre(400); await s.karma.vider(); };
  await remettre();                                     // la machine garde quelques réglages : l'empreinte n'est pas celle du fichier
  avant = [compte(CMD.BK_GET), compte(CMD.TRACK_STEP), total()];
  await remettre();
  verifier(compte(CMD.BK_GET) === avant[0] && compte(CMD.TRACK_STEP) === avant[1], 'une boucle déjà vue est remise sans rien relire octet par octet');
  notes.push(`remettre une boucle connue : ${total() - avant[2]} questions`);
  await s.jumeau.lecture(true); await s.jumeau.avancer(4); await attendre(200);
  avant = compte(CMD.TRACK_STEP);
  await s.karma.relire();
  verifier(compte(CMD.TRACK_STEP) - avant === 192, `en lecture, un pas à la fois : ${compte(CMD.TRACK_STEP) - avant}`);
  verifier(!s.erreurs.length, `aucune erreur : ${s.erreurs}`);
  fermer(s);
}

/* ---- le compte ---- */
for (const autre of await aCote) {
  for (const [nom, c] of autre.comptes) comptes.set(nom, c);
  rates.push(...autre.rates);
  notes.push(...autre.notes);
}
let ok = 0;
let ko = 0;
for (const [nom, c] of comptes) {
  console.log(`${c.ko ? 'KO' : 'ok'}  ${nom.padEnd(24)} ${c.ok} / ${c.ok + c.ko}`);
  ok += c.ok;
  ko += c.ko;
}
for (const n of notes) console.log(`·   ${n}`);
for (const r_ of rates.slice(0, 30)) console.log(`✗   ${r_}`);
console.log(`\n${ok} réussis, ${ko} ratés`);
process.exit(ko ? 1 : 0);
