// SPDX-License-Identifier: GPL-3.0-only
// Réponses perdues, échos et gestes qui se croisent, contre un KARMA simulé qui ouvre ses places SONG, sans navigateur :
//   node essais/fiabilite.mjs [partie…]      IHM=<dossier ihm d'avant> : rejoue les mêmes cas sur une autre version
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { boucle, chanson, machine } from './chansons.mjs';
import { SONGS } from './wasm.mjs';

const ihm = (fichier) => import(new URL(fichier, process.env.IHM ? pathToFileURL(`${process.env.IHM}/`) : new URL('../ihm/', import.meta.url)));
const { Karma, CMD, lireU35, lireV14, v14 } = await ihm('karma.js');
const { creerPont } = await ihm('pont-jumeau.js');
const { creerLecture } = await ihm('lecture.js');
const { emballerPlace, mettreDansPlace } = await ihm('places.js');

const attendre = (ms) => new Promise((r) => setTimeout(r, ms));
const jusqua = async (vrai, ms) => { const fin = performance.now() + ms; while (performance.now() < fin) { if (await vrai()) return true; await attendre(20); } return false; };
const PLAY = 1 << 10;
const montees = new Set();

// x.perdre(cmd, args) : 'aller' (l'ordre n'arrive pas), 'retour' (il arrive, sa réponse se perd), rien (tout passe).
// x.apres(cmd, args, réponse) : ce qui se passe sur le FM-1 juste après cette commande, avant que sa réponse n'arrive.
// x.lent : ms par question, comme sur le vrai FM-1 (0 : le simulateur répond tout de suite).
async function monter({ enCours = chanson('AB', { graine: 1 }), places = [chanson('AB', { graine: 1 }), chanson('ABCD', { graine: 5 }), null], ignorees = [] } = {}) {
  const etat = await machine(SONGS, { enCours, places });
  const pont = await creerPont({ wasm: await readFile(SONGS), sauvegarde: etat, scenario: 'essai' });
  await pont.simuler.preparer({ places: etat.places, ignorees });
  const x = { etat, pont, perdre: () => null, apres: null, lent: 0, journal: [], relire: 0, recharges: 0, dits: [] };
  const brut = pont.sysex.bind(pont);
  x.brut = brut;
  pont.sysex = async (cmd, args = [], o) => {
    x.journal.push([cmd, ...args]);
    const perdue = x.perdre(cmd, args);
    if (x.lent) await attendre(x.lent);
    if (perdue !== 'aller') { const r = await brut(cmd, args, o); await x.apres?.(cmd, args, r); if (!perdue) return r; }
    await attendre(100);
    throw new Error(`pas de réponse à la commande ${cmd}`);
  };
  pont.sur('push', ({ cmd }) => { if (cmd === CMD.RELOAD) x.relire++; });
  x.karma = new Karma(pont);
  x.karma.sur('recharge', () => { x.recharges++; });
  x.lecture = creerLecture({ karma: x.karma, pont, dire: (texte) => x.dits.push(texte) });
  await x.karma.connecter();
  await x.karma.vider();
  // une chanson chargée à la main sur le FM-1, sans l'appli
  x.aLaMain = async (k) => { await brut(CMD.SONG, [1, k]); await pont.jumeau.avancer(4); };
  // l'écho est arrivé et jugé
  x.calme = async () => { await attendre(400); await x.karma.vider(); await attendre(100); await x.karma.vider(); };
  x.compter = async (faire) => {
    const avant = [x.karma.etat.remplacements, x.recharges, x.relire];
    await faire();
    await x.calme();
    return { remplacements: x.karma.etat.remplacements - avant[0], recharges: x.recharges - avant[1], relire: x.relire - avant[2] };
  };
  x.envois = (cmd, ...args) => x.journal.filter((t) => t[0] === cmd && args.every((a, i) => t[i + 1] === a)).length;
  x.joue = () => x.karma.enLecture();
  x.toucherPlay = async () => { await pont.jumeau.boutons(PLAY); await pont.jumeau.avancer(3); await pont.jumeau.boutons(0); await pont.jumeau.avancer(3); };
  x.fermer = () => { montees.delete(x); x.karma.fermer(); pont.simuler.arreter(); };
  montees.add(x);
  return x;
}
const notesDe = (karma) => JSON.stringify(karma.etat.pistes.map((p) => p.pas.map((q) => q.notes ?? q.voies)));

const comptes = {};
const rates = [];
function verificateur(partie) {
  comptes[partie] = 0;
  return (vrai, quoi) => { if (vrai) comptes[partie]++; else rates.push(`${partie} : ${quoi}`); if (process.env.TOUT) console.log(`${vrai ? 'ok' : '✗ '}  ${partie} : ${quoi}`); };
}

const PARTIES = {
  /* ---- une chanson chargée à la main pendant que l'appli écrit : ce n'est pas l'écho de l'appli ---- */
  async echo(ok) {
    const x = await monter();
    const { karma } = x;
    await karma.lirePlaces();
    const octets = emballerPlace(chanson('A', { graine: 3 }));
    const vide = { utilisee: false, len: 0, crc: 0 };

    let c = await x.compter(async () => { await karma.ecrireOctetsPlace(2, octets, vide); await attendre(300); await x.aLaMain(1); });
    ok(c.remplacements === 1 && c.recharges >= 1, `chargée juste après une écriture : comptée et dite (${JSON.stringify(c)})`);

    x.apres = async (cmd, a) => { if (cmd === CMD.BK_PUT && a[0] === 2) { x.apres = null; await x.aLaMain(0); } };
    const empreinte = (await karma.lirePlaces()).places[2];
    c = await x.compter(() => karma.ecrireOctetsPlace(2, new Uint8Array(0), empreinte));
    ok(c.remplacements === 1 && c.recharges >= 1, `chargée pendant l’écriture : comptée et dite (${JSON.stringify(c)})`);

    // les écritures de l'appli : leur écho arrive et ne compte pas
    const avant = notesDe(karma);
    const boucles = [];
    const remettre = (objet) => karma.restaurer({ ...x.etat, objects: [objet, ...x.etat.objects.slice(1)] }, { objets: [0] });
    const suivre = async (nom, faire) => {
      const r = await x.compter(faire);
      boucles.push(notesDe(karma));
      ok(r.relire >= 1 && !r.remplacements && !r.recharges, `${nom} : l’écho ne compte pas (${JSON.stringify(r)})`);
    };
    await suivre('chanson ouverte par l’appli', () => karma.chargerPlace(1));
    await suivre('boucle remise', () => remettre(boucle(0, 9)));
    await attendre(1600);                                       // plus rien d'écrit depuis un moment
    x.lent = 5;                                                 // l'écho arrive au milieu de la relecture de l'appli
    await suivre('boucle B rappelée', () => karma.chargerProjet(2));
    x.lent = 0;
    await suivre('boucle remise encore (⌘Z)', () => remettre(boucle(0, 4)));
    ok(new Set([avant, ...boucles]).size === 5, 'chaque écriture a bien changé la boucle à l’écran');

    // sa relecture rate : l'écho change l'écran, et c'est encore l'appli
    let ouverte = false;
    x.apres = (cmd, a) => { if (cmd === CMD.SONG && a[0] === 1) { x.apres = null; ouverte = true; } };
    x.perdre = (cmd) => { if (!ouverte || cmd !== CMD.TRACK_DUMP) return null; x.perdre = () => null; return 'aller'; };
    c = await x.compter(async () => { await karma.chargerPlace(0).catch(() => {}); });
    ok(c.relire >= 1 && !c.remplacements && notesDe(karma) !== boucles.at(-1), `relecture ratée après une ouverture : refaite, sans compter (${JSON.stringify(c)})`);
    await attendre(1600);
    c = await x.compter(() => x.aLaMain(1));
    ok(c.remplacements === 1 && c.recharges >= 1, `au calme, une chanson chargée à la main compte toujours (${JSON.stringify(c)})`);
    c = await x.compter(() => x.aLaMain(1));
    ok(!c.remplacements && c.recharges >= 1, `la même, rechargée : rien de remplacé (${JSON.stringify(c)})`);
    x.fermer();
  },

  /* ---- un verrou posé ou effacé pendant que l'écran relit la machine ---- */
  async verrous(ok) {
    const x = await monter();
    const { karma } = x;
    const [id, autre] = [5, 7];                                 // deux réglages qui se verrouillent
    const verrous = (i) => karma.etat.pistes[0].pas[i].verrous;
    const surLaMachine = async (i) => {
      const r = await x.brut(CMD.LOCK_GET, [0]);
      const l = Array.from({ length: r[1] }, (_, n) => r.slice(2 + 4 * n, 6 + 4 * n));
      return Object.fromEntries(l.filter((v) => v[0] === i).map((v) => [v[1], lireV14(v, 2)]));
    };
    await karma.reglerPas(0, 4, { verrous: { [id]: 20, [autre]: 30 } });
    await karma.vider();
    await attendre(200); await karma.vider();
    // le geste tombe pendant la lecture du projet, et sa réponse arrive avant la fin de cette lecture
    let gestes = 0;
    x.apres = (cmd, a) => {
      if (cmd !== CMD.BK_GET || a[0] !== 0) return;
      x.apres = null; gestes++;
      karma.reglerPas(0, 8, { verrous: { [id]: 44 } });
      karma.reglerPas(0, 4, { verrous: { [id]: null } });
    };
    await karma.relire();
    const vus = JSON.stringify([verrous(8), verrous(4)]);
    ok(gestes === 1 && vus === JSON.stringify([{ [id]: 44 }, { [autre]: 30 }]), `posé et effacé pendant la relecture : l’écran les garde (${gestes}, ${vus})`);
    ok(vus === JSON.stringify([await surLaMachine(8), await surLaMachine(4)]), 'et c’est ce que porte la machine');
    // un verrou changé sur la machine, sans geste ici : le projet lu fait foi
    await attendre(300); await karma.vider();
    await x.brut(CMD.LOCK_SET, [0, 4, autre]);
    await x.brut(CMD.LOCK_SET, [0, 6, id, ...v14(33)]);
    await karma.relire();
    ok(JSON.stringify([verrous(4), verrous(6), verrous(8)]) === JSON.stringify([{}, { [id]: 33 }, { [id]: 44 }]), `changés sur la machine : relus (${JSON.stringify([verrous(4), verrous(6), verrous(8)])})`);
    x.fermer();
  },

  /* ---- une réponse en retard ne fait pas un vieux KARMA ---- */
  async places(ok) {
    const x = await monter();
    const { karma } = x;
    const lire = () => karma.lirePlaces().then((r) => (r ? r.places.length : r), (e) => `erreur : ${e.message}`);
    const perdreUne = () => { x.perdre = (cmd, a) => { if (cmd !== CMD.SONG || a.length) return null; x.perdre = () => null; return 'retour'; }; };
    ok(await lire() === 3, 'les places se lisent');
    perdreUne();
    let r = [await lire(), await lire()];
    ok(/^erreur/.test(r[0]) && r[1] === 3, `une réponse perdue : une erreur, puis les places reviennent (${JSON.stringify(r)})`);
    await x.pont.simuler.preparer({ reponses: { 95: [1] } });
    r = [await lire()];
    await x.pont.simuler.preparer({});
    r.push(await lire());
    ok(/^erreur/.test(r[0]) && r[1] === 3, `une réponse qui n’est pas une liste : pareil (${JSON.stringify(r)})`);
    // rebranché sur un autre FM-1, sans la commande : le souvenir est effacé
    x.pont.simuler.brancher(false);
    await x.pont.simuler.preparer({ ignorees: [CMD.SONG] });
    x.pont.simuler.brancher(true);
    await jusqua(() => karma.etat.pret, 20000);
    ok(await lire() === null, 'rebranché sur un vieux KARMA : reconnu');
    x.fermer();
    for (const [nom, etat] of [['il se tait', { ignorees: [CMD.SONG] }], ['il répond à côté', { reponses: { 95: [1] } }]]) {
      const v = await monter();
      await v.pont.simuler.preparer(etat);
      const deux = [await v.karma.lirePlaces(), await v.karma.lirePlaces()];
      ok(deux[0] === null && deux[1] === null && v.envois(CMD.SONG) === 1, `vieux KARMA (${nom}) : reconnu, et plus rien ne lui est demandé (${JSON.stringify(deux)}, ${v.envois(CMD.SONG)})`);
      v.fermer();
    }
    const e = await mettreDansPlace({ ecrireOctetsPlace: async () => {}, lirePlaces: async () => null }, 1, null).catch((x_) => x_);
    ok(e instanceof Error && !(e instanceof TypeError) && /SONG 2/.test(e.message), `place pas relue après l’écriture : une erreur claire (${e})`);
  },

  /* ---- sans Synchro : la réponse à PLAY se perd ---- */
  async arret(ok) {
    const x = await monter();
    const { karma, lecture } = x;
    await karma.lirePlaces();
    const perdre = (oui, comment, n = 1) => { x.perdre = (cmd, a) => (cmd === CMD.SONG && a[0] === 4 && a[1] === oui && n-- > 0 ? comment : null); };
    const partir = async () => { x.perdre = () => null; await lecture.lancer(); await jusqua(() => karma.etat.transport.joue, 3000); await attendre(900); x.dits.length = 0; x.journal.length = 0; };

    await partir();
    perdre(0, 'aller');
    await lecture.basculer();
    ok(await jusqua(async () => !await x.joue(), 3000) && !x.dits.length && !lecture.joue, `arrêt jamais arrivé : renvoyé, sans rien dire (${JSON.stringify(x.dits)}, ${x.envois(CMD.SONG, 4, 0)} envois)`);
    await attendre(900);

    await partir();
    perdre(0, 'aller');
    let rendu = await lecture.arreter();
    ok(rendu === true && !await x.joue() && !x.dits.length, `arreter(), ordre jamais arrivé : vrai une fois arrêtée (${rendu}, ${JSON.stringify(x.dits)})`);

    await partir();
    perdre(0, 'retour');
    rendu = await lecture.arreter();
    await attendre(900);
    ok(rendu === true && !await x.joue() && !x.dits.length && x.envois(CMD.SONG, 4, 0) === 1, `arreter(), arrêt pris mais réponse perdue : vrai, sans rien dire (${rendu}, ${JSON.stringify(x.dits)})`);

    await partir();
    perdre(0, 'aller', 99);
    rendu = await lecture.arreter();
    ok(rendu === false && await x.joue() && x.dits.length === 1 && /joue encore/.test(x.dits[0]) && x.envois(CMD.SONG, 4, 0) === 3, `aucun arrêt ne passe : trois envois, puis dit une fois (${rendu}, ${JSON.stringify(x.dits)}, ${x.envois(CMD.SONG, 4, 0)})`);
    x.perdre = () => null;
    await lecture.arreter(); await attendre(800);

    // un départ ne se répète pas
    x.dits.length = 0; x.journal.length = 0;
    perdre(1, 'retour');
    await lecture.lancer();
    await attendre(2600);
    ok(await x.joue() && lecture.joue && !x.dits.length && x.envois(CMD.SONG, 4, 1) === 1, `départ pris, réponse perdue : l’état le dit, un seul envoi (${JSON.stringify(x.dits)}, ${x.envois(CMD.SONG, 4, 1)})`);
    x.perdre = () => null;
    await lecture.arreter(); await attendre(800);
    x.dits.length = 0; x.journal.length = 0;
    perdre(1, 'aller');
    await lecture.lancer();
    await attendre(2600);
    ok(!await x.joue() && !lecture.joue && x.dits.length === 1 && /n’a pas démarré/.test(x.dits[0]) && x.envois(CMD.SONG, 4, 1) === 1, `départ jamais arrivé : dit, sans second envoi (${JSON.stringify(x.dits)}, ${x.envois(CMD.SONG, 4, 1)})`);

    // débranché pendant qu'on attend de voir
    await partir();
    perdre(0, 'aller', 99);
    const demande = lecture.basculer();
    await attendre(150);
    x.pont.simuler.brancher(false);
    await demande;
    ok(await jusqua(() => x.dits.length, 1000) && x.dits.length === 1 && /ranche/.test(x.dits[0]), `débranché : dit (${JSON.stringify(x.dits)})`);
    x.fermer();

    // une vraie erreur du FM-1 se dit tout de suite
    const v = await monter({ enCours: chanson('A', { ordre: 'AB' }) });
    await v.karma.lirePlaces();
    await v.karma.jouerChanson(true);
    const t0 = performance.now();
    await v.lecture.lancer();
    ok(v.dits.length === 1 && /boucle vide/.test(v.dits[0]) && performance.now() - t0 < 500 && !v.lecture.joue, `ordre avec une boucle vide : dit tout de suite (${JSON.stringify(v.dits)}, ${Math.round(performance.now() - t0)} ms)`);
    v.fermer();
  },

  /* ---- avec Synchro : l'arrêt programmé à la fin d'une chanson ne vaut que pour elle ---- */
  async fin(ok) {
    const x = await monter();
    const { karma, lecture } = x;
    await karma.lirePlaces();
    await x.pont.appeler('tempo.synchro', { synchro: true });
    await x.pont.appeler('tempo.bpm', { bpm: 240 });
    await attendre(300);
    const DEUX_SECONDES = { impulsions: 24 * 8 };
    const partie = () => jusqua(() => karma.etat.transport.joue, 2000);

    let t0 = performance.now();
    await lecture.lancer(DEUX_SECONDES);
    ok(await partie() && await jusqua(() => !karma.etat.transport.joue, 5000) && performance.now() - t0 > 1700 && performance.now() - t0 < 3200, `laissée seule, elle s’arrête à sa fin (${Math.round(performance.now() - t0)} ms)`);
    await attendre(900);

    t0 = performance.now();
    await lecture.lancer(DEUX_SECONDES);
    const vues = [await partie()];
    await attendre(800);                                         // le départ est constaté
    await x.toucherPlay();
    vues.push(await jusqua(() => !karma.etat.transport.joue, 500));
    await x.toucherPlay();
    vues.push(await partie());
    await attendre(Math.max(0, 3500 - (performance.now() - t0)));
    ok(vues.every(Boolean) && await x.joue(), `arrêtée puis relancée sur le FM-1 : elle continue après l’ancienne fin (${JSON.stringify(vues)}, ${await x.joue()})`);
    await lecture.arreter(); await attendre(900);

    // arrêtée et relancée ici, coup sur coup : l'arrêt d'avant n'efface pas la fin de la nouvelle
    await lecture.lancer({ impulsions: 24 * 400 });
    await partie(); await attendre(900);
    let relancee = false;
    // l'arrêt n'est vu à l'écran qu'une fois la relance partie
    x.apres = async (cmd, a, r) => { if (cmd !== CMD.STAT || lireU35(r, 40)) return; x.apres = null; t0 = performance.now(); await lecture.lancer(DEUX_SECONDES); relancee = true; };
    await lecture.basculer();
    await attendre(1200);
    const encore = await x.joue();
    ok(relancee && encore && await jusqua(() => !karma.etat.transport.joue, 4000) && performance.now() - t0 < 3400, `relancée aussitôt dans l’appli : elle s’arrête à sa fin (${encore}, ${Math.round(performance.now() - t0)} ms)`);
    ok(!x.dits.length, `rien à dire (${JSON.stringify(x.dits)})`);
    x.fermer();
  },
};

const voulues = process.argv.slice(2).filter((p) => PARTIES[p]);
await Promise.all((voulues.length ? voulues : Object.keys(PARTIES)).map(async (nom) => {
  const debut = Date.now();
  try { await PARTIES[nom](verificateur(nom)); } catch (e) { rates.push(`${nom} : ${e.stack.split('\n').slice(0, 4).join(' | ')}`); }
  comptes[nom] += ` (${Math.round((Date.now() - debut) / 1000)} s)`;
}));
for (const x of montees) x.fermer();
for (const r of rates) console.log(`✗   ${r}`);
console.log(JSON.stringify(comptes), `${rates.length} ratés`);
process.exit(rates.length ? 1 : 0);
