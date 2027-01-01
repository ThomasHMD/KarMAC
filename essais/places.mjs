// SPDX-License-Identifier: GPL-3.0-only
// Les trois places SONG dans la fenêtre « Chanson », à la souris, contre un KARMA qui les ouvre (commande 95) :
//   KARMA_SONGS=<fichier.wasm> node essais/places.mjs [partie…]     CAPTURES=<dossier> : une image de chaque état
// La preuve est relue dans la « machine » (pont.jumeau) et dans le dossier du Mac, jamais dans l'écran.
import { fileURLToPath } from 'node:url';
import { boucle, boucleEnFichier, chanson, enFichier, machine } from './chansons.mjs';
import { emballerProjet } from '../ihm/karma.js';

// avant de charger navigateur.mjs, qui sert ce KARMA à la page
process.env.KARMA_WASM = process.env.KARMA_SONGS || fileURLToPath(new URL('../ihm/jumeau/karma-3.2.wasm', import.meta.url));
const { SONGS } = await import('./wasm.mjs');
const { ouvrir } = await import('./navigateur.mjs');
const { avecMenus } = await import('./morceaux.mjs');
const attendre = (ms) => new Promise((r) => setTimeout(r, ms));
const egal = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// le même état, dans quelque ordre que le Mac liste ses fichiers
const pareil = (x, y) => egal({ ...x, mac: Object.entries(x.mac).sort() }, { ...y, mac: Object.entries(y.mac).sort() });
const ouvertes = new Set();
async function banc(etat, { largeur = 1440, hauteur = 900, sans = false, repond = null, memoire = {} } = {}) {
  const nue = await ouvrir({ largeur, hauteur });
  const quitter = nue.fermer;
  ouvertes.add(nue);
  nue.fermer = () => { ouvertes.delete(nue); return quitter(); };
  if (sans) etat.ignorees = [95];               // ce KARMA se tait sur la commande 95
  if (repond) etat.reponses = { 95: repond };   // ou répond une erreur
  {
    await nue.cdp('Page.addScriptToEvaluateOnNewDocument', { source: `{
      const vrai = window.fetch; const etat = ${JSON.stringify(JSON.stringify(etat))};
      for (const [cle, valeur] of ${JSON.stringify(Object.entries(memoire))}) if (!sessionStorage.getItem('mis')) localStorage.setItem(cle, valeur);
      sessionStorage.setItem('mis', '1');
      window.fetch = (u, ...x) => (String(u).endsWith('/essai.json') ? Promise.resolve(new Response(etat)) : vrai(u, ...x));
    }` });
  }
  await nue.aller('?jumeau&sauvegarde=/essai.json');
  await nue.jusqua(() => window.fm1?.ctx.karma.etat.pret, 30000);
  await nue.eval(async () => {
    const { empreinteDe, deballerPlace } = await import('/places.js');
    const { lireChanson } = await import('/chanson.js');
    const { lireU35, u35, unpack7 } = await import('/karma.js');
    const { ctx } = window.fm1;
    const { jumeau } = ctx.pont;
    const brut = jumeau.sysex;                    // ce que l'essai lit ne compte pas
    window.essai = {
      trames: [], ecrits: [], corbeille: [], enLecture: 0, joue: false, refuser: null,
      async place(k) {
        const r = await brut(95, []);
        if (!r[4 + 12 * k]) return null;
        const len = lireU35(r, 6 + 12 * k);
        const d = new Uint8Array(len);
        for (let o = 0; o < len; o += 256) { const n = Math.min(256, len - o); d.set(unpack7((await brut(35, [40 + k, ...u35(o), n & 127, n >> 7])).slice(9)), o); }
        return empreinteDe(deballerPlace(d));
      },
      async enCours() {
        const [ta] = await ctx.karma.lireObjets({ objets: [0] });
        return empreinteDe({ boucle: { objet: ta }, ...await lireChanson(ctx.karma) });
      },
      async mac() {
        const l = await ctx.pont.appeler('fichiers.lister');
        const tout = {};
        for (const f of l) if (f.type === 'chanson') tout[f.titre] = empreinteDe(await ctx.pont.appeler('fichiers.lire', { nom: f.nom }));
        return tout;
      },
    };
    jumeau.sur('etat', (x) => { window.essai.joue = x.joue; });
    jumeau.sysex = (c, a = []) => { if (window.essai.joue && ((c === 95 && !a.length) || (c === 35 && a[0] >= 40 && a[0] <= 42))) window.essai.enLecture++; if (c === 36 || (c === 95 && a[0] >= 1 && a[0] <= 2)) window.essai.trames.push([c, a[0], a[1]]); return brut(c, a); };
    const appeler = ctx.pont.appeler;
    ctx.pont.appeler = (nom, args) => { if (nom === 'fichiers.ecrire') { window.essai.ecrits.push(args.nom); if (args.remplacer && !args.sansCorbeille && /chanson/.test(args.nom)) window.essai.corbeille.push(args.nom); if (window.essai.refuser && new RegExp(window.essai.refuser).test(args.nom)) return Promise.reject(new Error('Le disque est plein.')); } return appeler(nom, args); };
  });
  const page = avecMenus(nue);
  const b = {
    page,
    async repos(ms = 60000) { await attendre(200); await page.jusqua(() => !window.fm1.ctx.morceaux.enCours && !document.querySelector('.mx-attente'), ms); await attendre(150); },
    // au branchement, la barre bouge : le clic peut tomber à côté du bouton
    async montrer() { for (let n = 0; n < 4 && !await page.eval(() => document.getElementById('mx-menu').matches(':popover-open')); n++) { await page.clic('.mx-bouton'); await attendre(200); } },
    async ouvrir() { await b.montrer(); await page.jusqua(() => document.querySelectorAll('.pl-place').length === 3 || document.querySelector('.pl-zone:not([hidden]) .pl-places[hidden]'), 20000); await b.repos(); await attendre(400); },
    cartes: () => page.eval(() => [...document.querySelectorAll('.pl-place')].map((li) => ({ quoi: li.querySelector('.pl-geste').textContent, nom: li.querySelector('.pl-nom')?.textContent, detail: li.querySelector('.pl-detail').textContent }))),
    etat: () => page.eval(async () => ({ places: [await window.essai.place(0), await window.essai.place(1), await window.essai.place(2)], enCours: await window.essai.enCours(), mac: await window.essai.mac() })),
    clicPlace: async (k) => { await page.clic(`.pl-corps[data-place="${k}"]`); await b.repos(); },
    mettre: async (nom, k) => { await page.clic(`.mx-liste li[data-nom="${nom}.fm1chanson.json"] .mx-mettre-song[data-place="${k}"]`); await b.repos(); },
    message: () => page.eval(() => document.getElementById('messages')?.textContent ?? ''),
    question: () => page.eval(() => document.querySelector('dialog.confirmation[open]:not(.mx-attente) h2')?.textContent ?? null),
    async defaire() { await page.eval(() => document.activeElement?.blur?.()); await page.frapper('z', { code: 'KeyZ', modifiers: 4 }); await b.repos(); },
    trames: () => page.eval(() => window.essai.trames.splice(0)),
    ecrits: () => page.eval(() => window.essai.ecrits.splice(0)),
    corbeille: () => page.eval(() => window.essai.corbeille.splice(0)),
    async refaire() { await page.eval(() => document.activeElement?.blur?.()); await page.frapper('z', { code: 'KeyZ', modifiers: 12 }); await b.repos(); },
    // un geste fait sur le FM-1, sans l'appli : ses trames ne comptent pas
    async surLeFm1(trames) { await page.eval(async (l) => { const { jumeau } = window.fm1.ctx.pont; const n = window.essai.trames.length; for (const [c, a] of l) { await jumeau.sysex(c, a); await jumeau.avancer(4); } window.essai.trames.length = n; }, trames); },
    async image(nom) { if (process.env.CAPTURES) await page.capture(`${process.env.CAPTURES}/${nom}-${largeur}.png`); },
    retoucher: (n) => page.eval(async (x) => { const { karma } = window.fm1.ctx; await karma.reglerPas(0, x % 16, { notes: [36 + (x % 40)], temps: 'note', velocite: 77 }); await karma.vider(); }, n),
  };
  return b;
}

const comptes = {};
const rates = [];
function verificateur(partie) {
  comptes[partie] = 0;
  return (vrai, quoi) => { if (vrai) comptes[partie]++; else rates.push(`${partie} : ${quoi}`); };
}
const e = async (c) => { const { empreinteDe } = await import('../ihm/places.js'); return empreinteDe(c); };

const PARTIES = {
  /* ---- l'appli se souvient d'une place qui n'est plus celle-là : elle n'y a aucun droit ---- */
  async memoire(ok) {
    const demo = chanson('AB', { ordre: 'AB', graine: 1 });
    const cours = structuredClone(demo);
    cours.ordre.blocs.push({ partie: 1, mesures: 4 });              // la suite du fichier du Mac
    const vieille = chanson('ABCD', { bpm: 95, graine: 8 });
    const fiche = { nom: 'Démo.fm1chanson.json', titre: 'Démo' };
    const souvenirs = { 'sans empreinte': undefined, 'empreinte d’un autre FM-1': [{ utilisee: true, len: 700, crc: 12345 }, { utilisee: false, len: 0, crc: 0 }, null], 'vide alors': [{ utilisee: false, len: 0, crc: 0 }, null, null] };
    await Promise.all(Object.entries(souvenirs).map(async ([cas, marques]) => {
      const b = await banc(await machine(SONGS, { enCours: cours, places: [vieille, null, null], fichiers: enFichier('Démo', demo) }), {
        memoire: { 'fm1.places': JSON.stringify({ ouverte: 0, fiches: [fiche, null, null], marques }), 'fm1.chanson': JSON.stringify(fiche) },
      });
      const avant = await b.etat();
      await b.ouvrir();
      const vues = [await b.cartes()];
      await attendre(9000); await b.repos();
      vues.push(await b.cartes());
      const [t, e2] = [await b.trames(), (await b.ecrits()).filter((n) => /chanson/.test(n))];
      ok(!t.length && !e2.length && egal(await b.etat(), avant), `${cas} : aucune trame d’écriture, aucun fichier (${JSON.stringify([t, e2])})`);
      for (const c of vues) ok(c[0].nom === 'Sans titre' && c[0].quoi === 'Mettre ici' && c[0].detail.startsWith('ABCD95 BPM'), `${cas} : la carte montre ce que SONG 1 contient vraiment (${JSON.stringify(c[0])})`);
      ok(!b.page.erreurs.length, `${cas} : aucune erreur (${b.page.erreurs[0]})`);
      await b.page.fermer();
    }));
  },

  /* ---- ⌘Z et ⇧⌘Z quand la place a été réécrite sur le FM-1 entre-temps ---- */
  async retour(ok) {
    const pas = (piste, i, note) => [30, [piste, i, 1, note, 0, 0, 0, 0, 0, 99, 0, 0, 0]];      // une note posée sur le FM-1
    const [demo, lune, vieille] = [chanson('AB', { graine: 1 }), chanson('A', { bpm: 95, graine: 3 }), chanson('ABCD', { bpm: 95, graine: 8 })];
    const b = await banc(await machine(SONGS, { enCours: demo, places: [vieille, null, null], fichiers: { ...enFichier('Démo', demo), ...enFichier('Lune', lune) } }));
    await b.ouvrir();
    await b.mettre('Lune', 2);
    // sur le FM-1 : une retouche, SAVE dans SONG 2, puis LOAD SONG 1
    await b.surLeFm1([pas(0, 5, 45), [95, [2, 1]], [95, [1, 0]]]);
    const travail = (await b.etat()).places[1];
    await attendre(7000); await b.repos();
    await b.trames(); await b.corbeille();
    await b.defaire();
    let la = await b.etat();
    let nom = /SONG 2 avait changé sur le FM-1 : ce qu’il y avait est gardé sur le Mac, « (.+?) »/.exec(await b.message())?.[1];
    // une version plus récente de « Démo » : son fichier se met à jour (pas de « Démo 2 »), l'ancienne version à la Corbeille
    ok(la.places[1] === null && la.mac[nom] === travail && nom === 'Démo' && egal(Object.keys(la.mac).sort(), ['Démo', 'Lune']) && (await b.corbeille()).includes('Démo.fm1chanson.json'), `⌘Z : ce que le FM-1 y avait sauvé est d’abord sur le Mac, sous le nom dit (${nom}, ${Object.keys(la.mac)}, ${await b.message()})`);
    ok(la.enCours === la.places[0], 'et la chanson ouverte sur le FM-1 n’a pas bougé');
    await b.refaire();
    ok((await b.etat()).places[1] === travail, '⇧⌘Z remet ce qui y était avant ⌘Z');
    await b.defaire();
    // entre ⌘Z et ⇧⌘Z, une autre chanson sauvée là sur le FM-1
    await b.surLeFm1([pas(0, 9, 50), [95, [2, 1]], pas(1, 9, 52)]);
    const encore = (await b.etat()).places[1];
    await b.refaire();
    la = await b.etat();
    nom = [...(await b.message()).matchAll(/SONG 2 avait changé sur le FM-1 : ce qu’il y avait est gardé sur le Mac, « (.+?) »/g)].at(-1)?.[1];
    ok(la.places[1] === travail && la.mac[nom] === encore, `⇧⌘Z pareil : gardé d’abord, et dit (${nom}, ${Object.keys(la.mac)})`);
    await attendre(7000); await b.repos();
    ok((await b.etat()).places[1] === travail, 'puis plus rien ne touche SONG 2');
    // le Mac refuse d'écrire : ⌘Z ne fait rien
    await b.page.eval(() => { window.essai.refuser = 'fm1chanson'; });
    await b.surLeFm1([pas(2, 3, 55), [95, [2, 1]]]);
    const avant = await b.etat();
    await b.trames();
    await b.defaire();
    ok(!(await b.trames()).length && egal((await b.etat()).places, avant.places) && /disque est plein/.test(await b.message()), `rien de gardé, rien d’effacé (${await b.message()})`);
    ok(!b.page.erreurs.length, `aucune erreur (${b.page.erreurs[0]})`);
    await b.page.fermer();
  },

  /* ---- une sauvegarde faite sur le FM-1 au milieu de l'écriture d'une place ---- */
  async pendant(ok) {
    const [demo, lune] = [chanson('AB', { graine: 1 }), chanson('A', { bpm: 95, graine: 3 })];
    const b = await banc(await machine(SONGS, { enCours: demo, fichiers: { ...enFichier('Démo', demo), ...enFichier('Lune', lune) } }));
    await b.ouvrir();
    await b.surLeFm1([[30, [0, 5, 1, 45, 0, 0, 0, 0, 0, 99, 0, 0, 0]]]);      // « Démo », retouchée sur le FM-1
    const travail = (await b.etat()).enCours;
    await b.page.eval(() => {
      const { jumeau } = window.fm1.ctx.pont; const suite = jumeau.sysex; let fait = false;
      jumeau.sysex = async (c, a = []) => { if (!fait && c === 36 && a[0] === 1 && a[1] === 41) { fait = true; await suite(95, [2, 1]); } return suite(c, a); };
    });
    await b.mettre('Lune', 2);
    const la = await b.etat();
    const dit = await b.message();
    const nom = /SONG 2 avait changé sur le FM-1 : ce qu’il y avait est gardé sur le Mac, « (.+?) »/.exec(dit)?.[1];
    ok(la.places[1] === null && la.mac[nom] === travail, `la place revient comme avant, et ce que le FM-1 venait d’y sauver est sur le Mac (${nom}, ${Object.keys(la.mac)}, ${dit})`);
    ok(/a interrompu l’écriture/.test(dit) && !/trop grande|n’a pas changé/.test(dit), `le message dit ce qui s’est passé (${dit})`);
    ok(!b.page.erreurs.length, `aucune erreur (${b.page.erreurs[0]})`);
    await b.page.fermer();
  },

  /* ---- la place ouverte vidée ou réécrite sur le FM-1 : l'appli ne la reprend pas ---- */
  async videe(ok) {
    const [x, y] = [chanson('AB', { graine: 1 }), chanson('ACD', { bpm: 95, graine: 2 })];
    for (const fenetre of [true, false]) {
      const b = await banc(await machine(SONGS, { enCours: x, places: [x, y, null], fichiers: enFichier('Démo', x) }));
      const cas = fenetre ? 'fenêtre ouverte' : 'fenêtre fermée';
      await b.ouvrir();
      ok((await b.cartes())[0].quoi === 'Ouverte', `${cas} : SONG 1 est ouverte`);
      if (!fenetre) await b.page.clic('.mx-fermer');
      await b.surLeFm1([[36, [0, 40, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]], [36, [2, 40]]]);      // KNOB 2 sur SONG 1
      ok((await b.etat()).places[0] === null, `${cas} : vidée sur le FM-1`);
      await b.retoucher(5); await attendre(9000); await b.repos();
      ok((await b.etat()).places[0] === null && !(await b.trames()).length, `${cas} : elle reste vide`);
      if (!fenetre) await b.ouvrir();
      const c = await b.cartes();
      ok(c[0].nom === 'Vide' && c[0].quoi === 'Mettre ici' && /n’est pas encore dans le FM-1/.test(await b.page.eval(() => document.querySelector('.pl-mot').textContent)), `${cas} : la chanson en cours cherche une place (${JSON.stringify(c[0])})`);
      await b.clicPlace(1);
      const la = await b.etat();
      ok(la.places[0] === la.enCours && la.mac['Démo'] === la.enCours && Object.keys(la.mac).length === 1, `${cas} : un clic l’y remet, sous son nom (${Object.keys(la.mac)})`);
      ok(!b.page.erreurs.length, `${cas} : aucune erreur (${b.page.erreurs[0]})`);
      await b.page.fermer();
    }
  },

  /* ---- l'écran simulé : ses lettres A à D sont celles de la chanson ouverte ---- */
  async ecran(ok) {
    const [x, y] = [chanson('AB', { graine: 1 }), chanson('A', { bpm: 95, graine: 2 })];
    const b = await banc(await machine(SONGS, { enCours: x, places: [x, y, null], fichiers: enFichier('Démo', x) }));
    const lettres = (voulu) => b.page.eval(async (v) => {
      const { ctx } = window.fm1; let vu = '';
      for (let n = 0; n < 20 && vu !== v; n++) {
        await new Promise((r) => setTimeout(r, 200)); vu = '';
        for (let k = 0; k < 4; k++) if ((await ctx.jumeau.sysex(9, [2, k]))[2] === 1) vu += 'ABCD'[k];
      }
      return vu;
    }, voulu);
    ok(await lettres('AB') === 'AB', 'à l’ouverture : A et B');
    await b.ouvrir();
    await b.clicPlace(2); let vu = await lettres('A'); ok(vu === 'A', `SONG 2 ouverte : A seule (${vu})`);
    await b.defaire(); vu = await lettres('AB'); ok(vu === 'AB', `annulé : A et B (${vu})`);
    await b.ouvrir(); await b.clicPlace(2); await b.clicPlace(1); vu = await lettres('AB'); ok(vu === 'AB', `aller-retour : A et B (${vu})`);
    ok(!b.page.erreurs.length, `aucune erreur (${b.page.erreurs[0]})`);
    await b.page.fermer();
  },

  /* ---- un autre FM-1 au bout du câble, avec la mémoire laissée par le premier ---- */
  async autreFm1(ok) {
    const [x, y] = [chanson('AB', { graine: 1 }), chanson('A', { bpm: 95, graine: 2 })];
    let b = await banc(await machine(SONGS, { enCours: x, places: [x, y, null], fichiers: enFichier('Démo', x) }));
    await b.ouvrir();
    await b.clicPlace(2); await b.clicPlace(1); await attendre(5500); await b.repos();
    const memoire = await b.page.eval(() => Object.fromEntries(['fm1.places', 'fm1.chanson'].map((c) => [c, localStorage.getItem(c)])));
    ok(JSON.parse(memoire['fm1.places']).ouverte === 0 && JSON.parse(memoire['fm1.places']).marques?.[0].crc > 0, `l’empreinte est retenue avec la place (${memoire['fm1.places']})`);
    await b.page.fermer();
    const suite = structuredClone(x);
    suite.ordre.blocs.push({ partie: 2, mesures: 4 });                    // la même chanson, plus avancée, sur l'autre FM-1
    for (const places of [[chanson('ABCD', { graine: 7 }), null, y], [null, null, null]]) {
      b = await banc(await machine(SONGS, { enCours: suite, places, fichiers: enFichier('Démo', x) }), { memoire });
      const avant = await b.etat();
      await b.ouvrir(); await attendre(9000); await b.repos();
      ok(!(await b.trames()).length && egal(await b.etat(), avant), `un autre FM-1, SONG 1 ${places[0] ? 'occupée' : 'vide'} : rien ne s’écrit seul`);
      ok((await b.cartes()).every((c) => c.quoi === 'Mettre ici'), `aucune place n’est dite ouverte (${JSON.stringify(await b.cartes())})`);
      await b.page.fermer();
    }
    // le même FM-1, retouché avant que l'appli ne garde : elle reprend où elle en était
    b = await banc(await machine(SONGS, { enCours: suite, places: [x, y, null], fichiers: enFichier('Démo', x) }), { memoire });
    await b.ouvrir(); await attendre(9000); await b.repos();
    const la = await b.etat();
    ok(la.places[0] === la.enCours && la.mac['Démo'] === la.enCours, `le même FM-1 : la suite est gardée dans SONG 1 (${JSON.stringify(await b.cartes())})`);
    ok(!b.page.erreurs.length, `aucune erreur (${b.page.erreurs[0]})`);
    await b.page.fermer();
  },

  /* ---- la Corbeille du Mac : la version trouvée en ouvrant, et celle dont une boucle s'en va ---- */
  async corbeille(ok) {
    const [x, y] = [chanson('AB', { graine: 1 }), chanson('A', { bpm: 95, graine: 2 })];
    const b = await banc(await machine(SONGS, { enCours: x, places: [x, y, null], fichiers: { ...enFichier('Démo', x), ...enFichier('Lune', y) } }));
    await b.ouvrir();
    const garder = async (n) => { await b.retoucher(n); await attendre(6500); await b.repos(); };
    await garder(3);
    ok((await b.corbeille()).join() === 'Démo.fm1chanson.json', 'au premier changement, la version trouvée en ouvrant va à la Corbeille');
    for (const n of [5, 7, 11]) await garder(n);
    let la = await b.etat();
    ok(!(await b.corbeille()).length && la.mac['Démo'] === la.enCours, 'les retouches suivantes se remplacent');
    await b.surLeFm1([[36, [0, 3, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]], [36, [2, 3]]]);      // la boucle B effacée
    await garder(13);
    la = await b.etat();
    ok((await b.corbeille()).length === 1 && la.mac['Démo'] === la.enCours, 'une boucle entière disparaît : la version d’avant va à la Corbeille');
    await garder(14);
    ok(!(await b.corbeille()).length, 'une seule fois');
    await b.clicPlace(2); await b.clicPlace(1);
    await b.corbeille();
    await garder(2);
    ok((await b.corbeille()).join() === 'Démo.fm1chanson.json', 'rouverte : une version de plus, celle de l’ouverture');
    ok(!b.page.erreurs.length, `aucune erreur (${b.page.erreurs[0]})`);
    await b.page.fermer();
  },

  /* ---- un KARMA d'avant : la commande 95 absente, ou une erreur en réponse ---- */
  async ancien(ok) {
    const x = chanson('AB', { graine: 1 });
    // KARMA_SONGS=<un KARMA d'avant> … ancien : tel quel ; sinon le silence et l'erreur sont simulés
    const cas = process.env.ANCIEN ? { 'tel quel': {} } : { 'se tait': { sans: true }, 'répond une erreur': { repond: [127, 1] }, 'répond vide': { repond: [] }, 'répond une liste sans place': { repond: [1, 0, 0, 0] } };
    await Promise.all(Object.entries(cas).map(async ([quoi, options]) => {
      const b = await banc(await machine(SONGS, { enCours: x, fichiers: enFichier('Démo', x) }), { ...options, memoire: { 'fm1.places': JSON.stringify({ ouverte: 0, fiches: [null, null, null] }) } });
      await b.montrer(); await attendre(3500);
      const la = await b.page.eval(() => ({
        mot: document.querySelector('.pl-mot').textContent, places: document.querySelectorAll('.pl-place').length, garder: document.querySelector('.mx-garder').checkVisibility(),
        charger: document.querySelector('.mx-charger')?.checkVisibility(), songs: document.querySelectorAll('.mx-mettre-song').length, cartes: document.querySelectorAll('.ch-carte svg').length, barre: document.querySelector('.btn.lecture').textContent, mode: document.querySelector('.mode-lecture').checkVisibility(),
      }));
      ok(/après la mise à jour de KARMA/.test(la.mot) && !la.places && !la.songs && la.garder && la.charger && la.cartes === 3 && la.barre === '▶ Lecture' && !la.mode, `${quoi} : la fenêtre d’avant (${JSON.stringify(la)})`);
      await b.retoucher(5); await attendre(6500);
      ok(!(await b.message()) && !(await b.trames()).length && !(await b.ecrits()).some((n) => /chanson/.test(n)), `${quoi} : aucun message d’erreur, rien ne se garde seul (${await b.message()})`);
      ok(!b.page.erreurs.length, `${quoi} : aucune erreur (${b.page.erreurs[0]})`);
      await b.page.fermer();
    }));
  },

  /* ---- première ouverture : la chanson en cours n'a pas de place, les trois sont pleines ---- */
  async premiere(ok) {
    const travail = chanson('AB', { ordre: 'AB', bpm: 100, graine: 1, ta: 99 });
    const [x, y, z] = [chanson('ABC', { bpm: 120, graine: 2 }), chanson('A', { bpm: 95, graine: 3 }), chanson('ABCD', { bpm: 140, graine: 4 })];
    const connue = chanson('A', { bpm: 95, graine: 3, ordre: 'A' });
    connue.parties[0] = null;                      // sur le Mac, avant d'avoir sauvé sa boucle dans A
    for (const [l, h] of process.env.CAPTURES ? [[2560, 1300], [1440, 900]] : [[1440, 900]]) {
      const b = await banc(await machine(SONGS, { enCours: travail, places: [x, y, z], fichiers: enFichier('Marée', connue) }), { largeur: l, hauteur: h });
      await b.ouvrir();
      await b.image('a-sans-place-trois-pleines');
      const avant = await b.etat();
      const c0 = await b.cartes();
      ok(c0.every((c) => c.quoi === 'Mettre ici'), `les trois places proposent « Mettre ici » (${JSON.stringify(c0)})`);
      ok(c0[1].nom === 'Marée', `la chanson continuée sur le FM-1 retrouve son nom (${c0[1].nom})`);
      ok(egal([c0[0].nom, c0[2].nom], ['Sans titre', 'Sans titre 2']) && c0[2].detail.startsWith('ABCD'), `les autres sont sans titre, avec leurs boucles (${JSON.stringify(c0)})`);
      ok(/n’est pas encore dans le FM-1/.test(await b.page.eval(() => document.querySelector('.pl-mot').textContent)), 'la phrase dit quoi faire');
      await attendre(6000);
      ok(egal((await b.etat()).places, avant.places) && !(await b.trames()).length, 'rien ne s’écrit tant qu’aucune place n’est choisie');
      if (l !== 1440) { await b.page.fermer(); continue; }
      await b.clicPlace(1);
      const apres = await b.etat();
      ok(apres.places[0] === avant.enCours && apres.enCours === avant.enCours, 'un clic : la chanson en cours est dans SONG 1, sans bouger');
      ok(Object.values(apres.mac).includes(avant.places[0]) && Object.values(apres.mac).includes(avant.enCours), `ce qu’il y avait dans SONG 1 est sur le Mac, elle aussi (${Object.keys(apres.mac)})`);
      ok(egal(apres.places.slice(1), avant.places.slice(1)), 'SONG 2 et 3 n’ont pas bougé');
      ok((await b.cartes()).map((c) => c.quoi).join() === 'Ouverte,Ouvrir,Ouvrir', `SONG 1 est ouverte (${JSON.stringify(await b.cartes())}, ${await b.message()})`);
      await b.defaire();
      const remis = await b.etat();
      ok(remis.places[0] === avant.places[0] && remis.enCours === avant.enCours, `un seul ⌘Z remet SONG 1 (${await b.message()})`);
      ok((await b.cartes())[0].quoi === 'Mettre ici', 'et la chanson cherche de nouveau sa place');
      ok(!b.page.erreurs.length, `aucune erreur (${b.page.erreurs[0]})`);
      await b.page.fermer();
    }
  },

  /* ---- déjà sauvée sur le FM-1 : reconnue toute seule ---- */
  async reconnue(ok) {
    const travail = chanson('AB', { ordre: 'ABBA', bpm: 100, graine: 1 });
    const autre = chanson('A', { bpm: 95, graine: 3 });
    for (const [l, h] of process.env.CAPTURES ? [[2560, 1300], [1440, 900]] : [[1440, 900]]) {
      const b = await banc(await machine(SONGS, { enCours: travail, places: [travail, autre, null], fichiers: { ...enFichier('Démo', travail), ...boucleEnFichier('Marée', boucle(0, 3 * 7, 95)), ...boucleEnFichier('Déjà dans Démo', travail.parties[1]) } }), { largeur: l, hauteur: h });
      await b.ouvrir();
      await b.image('b-song1-song2');
      const c = await b.cartes();
      ok(c.map((x) => x.quoi).join() === 'Ouverte,Ouvrir,Commencer ici', `SONG 1 est reconnue ouverte, sans clic ni question (${JSON.stringify(c)})`);
      ok(c[0].nom === 'Démo' && c[1].nom === 'Marée' && c[2].nom === 'Vide', `les noms viennent du Mac (${c.map((x) => x.nom)})`);
      ok(c[0].detail === 'AB100 BPM · ordre A B B A' && c[1].detail === 'A95 BPM · ordre A', `pastilles, tempo, ordre (${c.map((x) => x.detail)})`);
      ok(await b.question() === null, 'aucune question');
      const lignes = await b.page.eval(() => [...document.querySelectorAll('.mx-liste li')].map((x) => x.dataset.nom));
      ok(egal(lignes, ['Démo.fm1chanson.json', 'Marée.fm1morceau.json']), `sur le Mac, la boucle déjà dans une chanson n’est pas en double (${lignes})`);
      await attendre(7000);
      ok(!(await b.trames()).length && !(await b.ecrits()).some((n) => /chanson/.test(n)), 'rien n’a changé : rien ne s’écrit, ni sur le FM-1 ni sur le Mac');
      // la mise en page : rien ne dépasse, le contraste du bloc qui joue
      const mise = await b.page.eval(() => {
        const m = document.querySelector('.mx-menu').getBoundingClientRect();
        const dans = (s) => [...document.querySelectorAll(s)].filter((x) => x.checkVisibility()).every((x) => { const r = x.getBoundingClientRect(); return r.left >= m.left && r.right <= m.right && r.top >= m.top && r.bottom <= m.bottom + 1; });
        const droites = [...document.querySelectorAll('.pl-commencer .pl-geste')].map((x) => Math.round(x.closest('.pl-corps').getBoundingClientRect().right - x.getBoundingClientRect().right));
        const x = document.querySelector('.mx-fermer').getBoundingClientRect();
        return { zones: dans('.pl-zone, .pl-atelier, .ch-carte, .ch-ordre'), droites, fermer: Math.round(m.right - x.right), liste: document.querySelector('.mx-liste').getBoundingClientRect().bottom <= m.bottom };
      });
      ok(mise.zones && mise.liste && mise.fermer < 30 && mise.droites.every((d) => d < 20), `mise en page (${JSON.stringify(mise)})`);
      if (l !== 1440) { await b.page.fermer(); continue; }
      // renommer sur la place
      await b.page.clic('.pl-nommer');
      await attendre(200);
      await b.page.eval(() => { document.querySelector('.pl-champ').value = 'Neige'; });
      await b.page.frapper('Enter', { texte: '\r' });
      await b.repos();
      ok((await b.cartes())[0].nom === 'Neige' && 'Neige' in (await b.etat()).mac && !('Démo' in (await b.etat()).mac), `un clic sur le nom le change, sur la place et sur le Mac (${JSON.stringify(await b.cartes())})`);
      ok(!b.page.erreurs.length, `aucune erreur (${b.page.erreurs[0]})`);
      await b.page.fermer();
    }
  },

  /* ---- mettre une chanson du Mac dans une place qui n'est pas ouverte ---- */
  async mettre(ok) {
    const [travail, u, v] = [chanson('AB', { graine: 1 }), chanson('ABC', { bpm: 120, graine: 5 }), chanson('AD', { ordre: 'ADA', bpm: 80, graine: 6 })];
    const b = await banc(await machine(SONGS, { enCours: travail, places: [travail, v, null], fichiers: { ...enFichier('Démo', travail), ...enFichier('Lune', u) } }));
    await b.ouvrir();
    const avant = await b.etat();
    await b.trames();
    await b.mettre('Lune', 3);
    let la = await b.etat();
    ok(la.places[2] === await e(u) && la.enCours === avant.enCours && egal(la.places.slice(0, 2), avant.places.slice(0, 2)), `place vide : remplie, rien d’autre ne bouge (${await b.message()})`);
    ok((await b.trames()).every(([c, , id]) => c === 36 && (id === undefined || id === 42 || id > 5 || true)) && (await b.cartes())[2].nom === 'Lune', 'et porte son nom');
    await b.mettre('Lune', 2);
    la = await b.etat();
    ok(la.places[1] === await e(u) && Object.values(la.mac).includes(await e(v)) && la.enCours === avant.enCours, `place occupée : ce qu’elle contenait est sur le Mac (${await b.message()})`);
    await b.defaire();
    ok((await b.etat()).places[1] === avant.places[1], `⌘Z la remet (${await b.message()})`);
    await b.mettre('Lune', 1);
    la = await b.etat();
    ok(la.places[0] === await e(u) && la.enCours === await e(u) && la.mac['Démo'] === avant.enCours && (await b.cartes())[0].quoi === 'Ouverte', `dans la place ouverte : elle s’ouvre, l’ancienne reste sur le Mac (${await b.message()})`);
    // vider
    await b.page.clic('.pl-place[data-place="2"] .pl-vider');
    await b.repos();
    la = await b.etat();
    ok(la.places[1] === null && Object.values(la.mac).includes(await e(v)) && (await b.cartes())[1].quoi === 'Commencer ici', `vidée, gardée sur le Mac (${await b.message()})`);
    ok(!b.page.erreurs.length, `aucune erreur (${b.page.erreurs[0]})`);
    await b.page.fermer();
  },

  /* ---- dix allers-retours, en retouchant à chaque fois ---- */
  async allers(ok) {
    const [x, y] = [chanson('AB', { ordre: 'ABA', graine: 1 }), chanson('ACD', { ordre: 'ACD', bpm: 95, graine: 2 })];
    const b = await banc(await machine(SONGS, { enCours: x, places: [x, y, null], fichiers: {} }));
    await b.ouvrir();
    const attendu = [await e(x), await e(y)];
    let ouverte = 0;
    for (let n = 0; n < 10; n++) {
      if (n % 3 !== 2) { await b.retoucher(n * 5 + 1); attendu[ouverte] = await b.page.eval(() => window.essai.enCours()); }
      ouverte = 1 - ouverte;
      await b.clicPlace(ouverte + 1);
      const la = await b.etat();
      ok(la.enCours === attendu[ouverte] && egal(la.places.slice(0, 2), attendu) && la.places[2] === null, `aller ${n + 1} : rien de perdu (${await b.message()})`);
      if (n % 3 !== 2) ok(Object.values(la.mac).includes(attendu[1 - ouverte]), `aller ${n + 1} : la retouche est sur le Mac`);
    }
    const mac = Object.keys((await b.etat()).mac);
    ok(mac.length === 2, `une chanson, un fichier (${mac})`);
    const avant = await b.etat();
    await b.clicPlace(2 - ouverte);
    await b.defaire();
    ok((await b.etat()).enCours === avant.enCours && (await b.cartes())[ouverte].quoi === 'Ouverte', `un seul ⌘Z revient à la chanson d’avant (${await b.message()})`);
    await b.clicPlace(3);
    ok((await b.etat()).places[ouverte] === avant.enCours && (await b.cartes())[2].quoi === 'Ouverte' && (await b.cartes())[2].nom === 'Nouvelle chanson', `une place vide : une nouvelle chanson, l’autre gardée (${JSON.stringify(await b.cartes())})`);
    ok(!b.page.erreurs.length, `aucune erreur (${b.page.erreurs[0]})`);
    await b.page.fermer();
  },

  /* ---- la garde toute seule ---- */
  async garde(ok) {
    const x = chanson('AB', { graine: 1 });
    const b = await banc(await machine(SONGS, { enCours: x, places: [x, null, null], fichiers: enFichier('Démo', x) }));
    await b.ouvrir();
    await b.trames(); await b.ecrits();
    await b.retoucher(7); await attendre(1500); await b.retoucher(9);
    const voulu = await b.page.eval(() => window.essai.enCours());
    await attendre(9000); await b.repos();
    const la = await b.etat();
    ok(la.places[0] === voulu && la.mac['Démo'] === voulu, 'une retouche se garde seule, dans la place et sur le Mac');
    const sauvees = (await b.trames()).filter(([c, op]) => c === 95 && op === 2).length;
    const fichiers = (await b.ecrits()).filter((n) => /chanson/.test(n)).length;
    ok(sauvees === 1 && fichiers === 1, `deux gestes rapprochés, une seule écriture (${sauvees} sur le FM-1, ${fichiers} sur le Mac)`);
    await attendre(9000);
    ok(!(await b.trames()).length && !(await b.ecrits()).some((n) => /chanson/.test(n)), 'puis plus rien ne s’écrit');
    // on joue par-dessus : elle attend le silence
    await b.retoucher(3);
    for (let n = 0; n < 12; n++) { await attendre(500); await b.page.eval((x) => { for (const f of [100, 0]) window.fm1.ctx.pont.simuler.midi('fm1', [0x90, 60 + (x % 7), f]); }, n); }
    ok(!(await b.trames()).length, 'tant que des notes sont jouées, rien ne s’écrit');
    await attendre(7000); await b.repos();
    ok((await b.etat()).places[0] === await b.page.eval(() => window.essai.enCours()), 'le silence revenu, c’est gardé');
    await b.trames();
    // en lecture : elle attend l'arrêt
    await b.page.eval(() => window.fm1.ctx.pont.jumeau.sysex(95, [4, 1]));
    await attendre(800);
    await b.retoucher(12);
    await attendre(6500);
    ok(!(await b.trames()).length, 'pendant la lecture, rien ne s’écrit');
    await b.page.eval(() => window.fm1.ctx.pont.jumeau.sysex(95, [4, 0]));
    await attendre(9000); await b.repos();
    const apres = await b.etat();
    ok(apres.places[0] === apres.enCours && apres.enCours !== voulu, `à l’arrêt, elle est gardée (${await b.message()})`);
    ok(!b.page.erreurs.length, `aucune erreur (${b.page.erreurs[0]})`);
    await b.page.fermer();
  },

  /* ---- une autre place chargée puis retouchée sur le FM-1, sans l'appli ---- */
  async surLaMachine(ok) {
    const [x, y] = [chanson('AB', { graine: 1 }), chanson('ACD', { bpm: 95, graine: 2 })];
    const b = await banc(await machine(SONGS, { enCours: x, places: [x, y, null], fichiers: enFichier('Démo', x) }));
    await b.ouvrir();
    const avant = await b.etat();
    await b.page.eval(async () => { const { jumeau } = window.fm1.ctx.pont; await jumeau.sysex(95, [1, 1]); await jumeau.avancer(4); });
    await attendre(2500); await b.repos();
    ok((await b.cartes())[1].quoi === 'Ouverte', `chargée sur le FM-1 : SONG 2 devient la place ouverte (${JSON.stringify(await b.cartes())})`);
    await b.page.eval(() => window.fm1.ctx.pont.simuler.brancher(false));
    await b.page.eval(async () => { const { jumeau } = window.fm1.ctx.pont; await jumeau.sysex(95, [1, 0]); await jumeau.avancer(4); await jumeau.sysex(30, [0, 5, 45, 0, 0, 0, 1, 0, 1, 99]); await jumeau.avancer(4); });
    await b.page.eval(() => window.fm1.ctx.pont.simuler.brancher(true));
    await b.page.jusqua(() => window.fm1.ctx.karma.etat.pret, 30000);
    await attendre(9000); await b.repos();
    const la = await b.etat();
    ok((await b.cartes())[0].quoi === 'Ouverte', `débranchée, SONG 1 chargée et retouchée : reconnue au retour (${JSON.stringify(await b.cartes())})`);
    ok(la.places[1] === avant.places[1] && la.places[0] === la.enCours && la.mac['Démo'] === la.enCours, `SONG 2 intacte, la retouche est dans SONG 1 et sur le Mac (${await b.message()})`);
    ok(!b.page.erreurs.length, `aucune erreur (${b.page.erreurs[0]})`);
    await b.page.fermer();
  },

  /* ---- ce qui n'est pas une autre chanson, et ce qui en est une ---- */
  async doute(ok) {
    // une chanson neuve et maigre à côté d'une pleine : elle reste dans sa place, l'autre n'est pas touchée
    const x = chanson('AB', { graine: 1 });
    let b = await banc(await machine(SONGS, { enCours: x, places: [x, null, null], fichiers: enFichier('Démo', x) }));
    await b.ouvrir();
    const avant = await b.etat();
    await b.clicPlace(2);
    await b.page.eval(async () => { const { karma } = window.fm1.ctx; for (let i = 0; i < 16; i += 4) await karma.reglerPas(0, i, { notes: [48 + i], temps: 'note', velocite: 100 }); await karma.reglerGlobal(0, 95); await karma.vider(); });
    await attendre(7000); await b.repos();
    let la = await b.etat();
    ok(la.places[0] === avant.places[0] && la.mac['Démo'] === avant.enCours, 'une nouvelle chanson ne touche pas à SONG 1, ni à son fichier');
    ok(la.places[1] === la.enCours && (await b.cartes())[1].quoi === 'Ouverte', `elle est gardée dans SONG 2 (${JSON.stringify(await b.cartes())})`);
    await b.page.fermer();
    // une variante, chargée puis retouchée sur le FM-1 pendant que l'appli regarde
    const y = structuredClone(x);
    y.parties[1] = boucle(3, 55, 100);
    b = await banc(await machine(SONGS, { enCours: x, places: [x, y, null], fichiers: enFichier('Démo', x) }));
    await b.ouvrir();
    const p0 = (await b.etat()).places[0];
    await b.page.clic('.mx-fermer');
    await b.page.eval(async () => { const { jumeau } = window.fm1.ctx.pont; await jumeau.sysex(95, [1, 1]); await jumeau.avancer(4); });
    await attendre(2200);
    for (let n = 0; n < 6; n++) { await b.page.eval(async (i) => { const { jumeau } = window.fm1.ctx.pont; await jumeau.sysex(30, [0, i, 45 + i, 0, 0, 0, 1, 0, 1, 99]); await jumeau.avancer(4); }, n); await attendre(700); }
    await attendre(8000); await b.repos();
    la = await b.etat();
    ok(la.places[0] === p0 && la.mac['Démo'] === p0 && la.places[1] === la.enCours, 'une variante chargée sur le FM-1, fenêtre fermée : ses retouches vont dans sa place à elle');
    // une chanson sans rapport arrivée sans l'appli : rien ne s'écrit sans un clic
    await b.page.eval(() => window.fm1.ctx.pont.simuler.brancher(false));
    await b.page.eval(async (ps) => { const { jumeau } = window.fm1.ctx.pont; await jumeau.sysex(95, [1, 1]); await jumeau.avancer(4); for (const t of [0, 1, 2]) for (let i = 0; i < 64; i++) await jumeau.sysex(30, [t, i, i % 3 ? 0 : 30 + ((i * 7 + t) % 60), 0, 0, 0, i % 3 ? 0 : 1, 1, 2, 33]); for (const n of [2, 3, 4, 5]) { await jumeau.sysex(36, [0, n, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]); await jumeau.sysex(36, [2, n]); } await jumeau.avancer(4); });
    const seule = await b.etat().catch(() => null);
    await b.page.eval(() => window.fm1.ctx.pont.simuler.brancher(true));
    await b.page.jusqua(() => window.fm1.ctx.karma.etat.pret, 30000);
    await attendre(8000); await b.repos();
    const fin = await b.etat();
    ok(egal(fin.places.slice(0, 2), la.places.slice(0, 2)) && !seule, 'une autre chanson au retour du câble : aucune place n’est écrasée');
    ok(!b.page.erreurs.length, `aucune erreur (${b.page.erreurs[0]})`);
    await b.page.fermer();
  },

  /* ---- un mélange d'hier dans SONG 1, la chanson en cours plus avancée que son fichier ---- */
  async melange(ok) {
    const lune = chanson('A', { bpm: 95, graine: 3 });
    const demo = chanson('A', { graine: 1 });
    const cours = chanson('AB', { ordre: 'ABBA', graine: 1 });
    const vieux = chanson('ABCD', { bpm: 95, graine: 8, ta: 21 });      // sa boucle en cours est celle de Lune
    const b = await banc(await machine(SONGS, { enCours: cours, places: [vieux, null, null], fichiers: { ...enFichier('Démo', demo), ...enFichier('Lune', lune) } }));
    await b.ouvrir();
    const avant = await b.etat();
    const c = await b.cartes();
    ok(c[0].nom === 'Sans titre' && c[0].quoi === 'Mettre ici', `une boucle commune ne donne pas son nom au mélange (${JSON.stringify(c)})`);
    await attendre(6500); await b.repos();
    const [t, e] = [await b.trames(), await b.ecrits()];
    // la copie « Automatique » de la connexion (sauvegarde-directe.js) arrive parfois après le début de l'essai
    ok(!t.length && e.every((n) => /^Automatique /.test(n)), `à l’ouverture, rien ne s’écrit (${JSON.stringify([t, e])})`);
    await b.mettre('Lune', 2);
    await b.clicPlace(3);
    let la = await b.etat();
    ok(la.places[0] === avant.places[0] && la.places[1] === avant.mac.Lune && la.places[2] === avant.enCours && la.enCours === avant.enCours, 'Lune dans SONG 2, la chanson en cours dans SONG 3, SONG 1 intacte');
    ok((await b.cartes())[2].nom === 'Démo' && la.mac['Démo'] === avant.enCours && Object.keys(la.mac).length === 2, `sous son nom, son fichier à jour (${Object.keys(la.mac)})`);
    await b.clicPlace(2); await b.clicPlace(3);
    ok(egal(await b.etat(), la), 'SONG 2 ouverte puis retour à SONG 3 : tout pareil');
    ok(!b.page.erreurs.length, `aucune erreur (${b.page.erreurs[0]})`);
    await b.page.fermer();
  },

  /* ---- pendant la lecture, la mémoire des places n'est jamais relue ---- */
  async enLecture(ok) {
    const [x, y] = [chanson('AB', { graine: 1 }), chanson('A', { bpm: 95, graine: 2 })];
    const b = await banc(await machine(SONGS, { enCours: x, places: [x, y, null], fichiers: { ...enFichier('Démo', x), ...enFichier('Lune', chanson('ABC', { graine: 5 })) } }));
    const lues = () => b.page.eval(() => window.essai.enLecture);
    const vu = () => b.page.eval(() => ({
      mot: document.querySelector('.pl-mot').textContent, places: document.querySelectorAll('.pl-place').length, grises: document.querySelectorAll('.pl-inconnue').length,
      arreter: document.querySelector('.pl-arreter').checkVisibility(), vides: [...document.querySelectorAll('.mx-menu *')].filter((x) => !x.children.length && x.textContent === 'Vide' && x.checkVisibility()).length,
      cartes: [...document.querySelectorAll('.ch-carte svg')].filter((x) => x.checkVisibility()).length, charger: [...document.querySelectorAll('.mx-liste .mx-charger')].filter((x) => x.checkVisibility()).length,
      songs: [...document.querySelectorAll('.mx-liste .mx-mettre-song')].map((x) => x.getAttribute('aria-disabled') === 'true'),
    }));
    const lancer = async () => { await b.page.eval(() => window.fm1.ctx.pont.jumeau.sysex(95, [4, 1])); await b.page.jusqua(() => window.fm1.ctx.karma.etat.transport.joue && window.essai.joue, 5000); };
    // lue d'avance à la connexion, fenêtre jamais ouverte : ouverte en pleine lecture, elle montre tout
    await attendre(3500); await b.repos();
    ok(!(await b.trames()).length && !(await b.ecrits()).some((n) => !/^Automatique /.test(n)), 'lue d’avance, sans rien écrire');
    await lancer();
    await b.montrer(); await attendre(2000);
    await b.image('d-ouverte-en-lecture');
    let v = await vu();
    ok(v.places === 3 && !v.grises && !v.arreter && v.cartes === 3 && v.vides === 3 && !v.charger && v.songs.length === 6 && !v.songs.includes(true) && (await b.cartes())[0].nom === 'Démo', `ouverte pendant que ça joue : places, boucles et chansons connues (${JSON.stringify(v)})`);
    ok(await lues() === 0, `sans rien relire (${await lues()})`);
    await b.page.clic('.mx-fermer');
    // branché alors qu'il joue déjà : rien n'est connu, et c'est dit
    await b.page.eval(() => window.fm1.ctx.pont.simuler.brancher(false)); await attendre(600);
    await b.page.eval(() => window.fm1.ctx.pont.simuler.brancher(true));
    await b.page.jusqua(() => window.fm1.ctx.karma.etat.pret && window.fm1.ctx.karma.etat.transport.joue, 20000);
    await b.montrer(); await attendre(3000);
    await b.image('e-branche-en-lecture');
    v = await vu();
    ok(v.grises === 3 && v.arreter && !v.vides && !v.cartes && !v.charger && v.songs.length === 6 && !v.songs.includes(false) && v.mot === 'Arrête la lecture pour voir tes chansons et tes boucles.', `branché en lecture : trois places grisées, ni « Vide » ni « Charger » (${JSON.stringify(v)})`);
    await b.retoucher(4); await attendre(4000);
    ok(await lues() === 0, `toujours aucune relecture (${await lues()})`);
    await b.page.clic('.pl-arreter');
    await b.page.jusqua(() => document.querySelectorAll('.pl-place:not(.pl-inconnue)').length === 3 && document.querySelector('.ch-carte svg')?.checkVisibility(), 15000).then(() => ok(true, ''), () => ok(false, '« Arrêter » : tout s’affiche'));
    await attendre(6000); await b.repos();
    // les deux boutons, la barre, la fenêtre fermée et rouverte, une question refusée, un réglage
    for (const quoi of ['boucle', 'chanson']) {
      await b.page.clic(`[data-quoi="${quoi}"]`);
      await b.page.jusqua(() => window.essai.joue, 5000);
      await b.page.clic('.mx-fermer'); await attendre(400);
      await b.montrer(); await attendre(1800);
      ok((await b.cartes()).length === 3, `${quoi} : les places connues restent à l’écran`);
      await b.page.clic('.mx-liste li[data-nom="Lune.fm1chanson.json"] .mx-mettre-song[data-place="3"]'); await attendre(500);
      await b.page.clic('dialog.confirmation[open] button[value="non"]'); await attendre(300);
      await b.retoucher(9); await attendre(5500);
      await b.page.eval(() => window.fm1.ctx.lecture.arreter()); await attendre(5000); await b.repos();
    }
    ok(await lues() === 0, `zéro commande 95 sans argument et zéro lecture des places pendant que ça joue (${await lues()})`);
    ok(!b.page.erreurs.length, `aucune erreur (${b.page.erreurs[0]})`);
    await b.page.fermer();
  },

  /* ---- le Mac n'écrit pas : le FM-1 non plus ---- */
  async disque(ok) {
    const [x, y, u] = [chanson('AB', { graine: 1 }), chanson('ACD', { bpm: 95, graine: 2 }), chanson('ABC', { bpm: 120, graine: 5 })];
    for (const refus of ['.', 'fm1chanson']) {          // tout est refusé ; ou seulement la copie des chansons, après la sauvegarde d'avant
      for (const ouverte of [true, false]) {
        const b = await banc(await machine(SONGS, { enCours: ouverte ? x : u, places: [x, y, null], fichiers: enFichier('Lune', u) }));
        await b.ouvrir();
        await b.page.eval((q) => { window.essai.refuser = q; }, refus);
        if (ouverte) await b.retoucher(6);
        await b.trames();
        const avant = await b.etat();
        const cas = `${refus === '.' ? 'disque plein' : 'copie refusée'}, ${ouverte ? 'SONG 1 ouverte' : 'sans place'}`;
        await b.clicPlace(2);
        ok(!(await b.trames()).length, `${cas} : cliquer SONG 2 n’écrit rien (${await b.message()})`);
        await b.mettre('Lune', 2);
        ok(!(await b.trames()).length, `${cas} : mettre dans SONG 2 occupée n’écrit rien (${await b.message()})`);
        await b.page.clic('.pl-place[data-place="2"] .pl-vider'); await b.repos();
        ok(!(await b.trames()).length, `${cas} : vider SONG 2 n’écrit rien (${await b.message()})`);
        ok(/disque est plein/.test(await b.message()), `${cas} : et c’est dit (${await b.message()})`);
        await attendre(6500); await b.repos();
        ok(!(await b.trames()).length && egal(await b.etat(), avant), `${cas} : la garde toute seule non plus`);
        await b.page.fermer();
      }
    }
  },

  /* ---- débranché en pleine écriture ---- */
  async coupure(ok) {
    const [x, y, u] = [chanson('AB', { graine: 1 }), chanson('ACD', { bpm: 95, graine: 2 }), chanson('ABC', { bpm: 120, graine: 5 })];
    for (const [quoi, trames] of [['ouvrir', 8], ['ouvrir', 40], ['mettre', 4], ['mettre', 14]]) {
      const b = await banc(await machine(SONGS, { enCours: x, places: [x, y, null], fichiers: { ...enFichier('Démo', x), ...enFichier('Lune', u), ...enFichier('Marée', y) } }));
      await b.ouvrir();
      const avant = await b.etat();
      await b.page.eval((n) => {
        const { karma, pont } = window.fm1.ctx;
        for (const m of ['chargerPlace', 'ecrireOctetsPlace']) { const brut = karma[m].bind(karma); karma[m] = (...a) => { karma[m] = brut; pont.simuler.couperDans(m === 'chargerPlace' ? Math.min(n, 1) : n); return brut(...a); }; }
      }, trames);
      if (quoi === 'ouvrir') await b.page.clic('.pl-corps[data-place="2"]'); else await b.page.clic('.mx-liste li[data-nom="Lune.fm1chanson.json"] .mx-mettre-song[data-place="2"]');
      await b.page.jusqua(() => !window.fm1.ctx.karma.etat.connecte, 30000).catch(() => ok(false, `${quoi} : la coupure n’a pas eu lieu`));
      await attendre(1200);
      await b.page.eval(() => window.fm1.ctx.pont.simuler.brancher(true));
      await b.page.jusqua(() => window.fm1.ctx.karma.etat.pret, 30000);
      await b.repos(); await attendre(6500); await b.repos();
      const la = await b.etat();
      const connues = [...avant.places, avant.enCours, await e(u)];
      ok(connues.includes(la.enCours) && la.places.every((p) => p === null || connues.includes(p)), `${quoi}, coupé à ${trames} : aucune chanson abîmée (${await b.message()})`);
      ok([avant.places[0], avant.places[1], await e(u)].every((c) => [...Object.values(la.mac), ...la.places].includes(c)), `${quoi}, coupé à ${trames} : rien de perdu`);
      ok(la.places[0] === avant.places[0], `${quoi}, coupé à ${trames} : SONG 1 intacte (${JSON.stringify(await b.cartes())})`);
      await b.page.fermer();
    }
  },

  /* ---- SONG choisi dans la barre, l'ordre ne joue qu'une boucle vide ---- */
  async sansOrdre(ok) {
    const b = await banc(await machine(SONGS, { enCours: chanson('') }));
    await b.repos(); await attendre(2500);
    await b.page.eval(() => [...document.querySelectorAll('.mode-lecture button')][1].click());
    await attendre(800);
    await b.page.clic('.btn.lecture');
    await attendre(2500);
    const la = await b.page.eval(async () => ({ joue: await window.fm1.ctx.karma.enLecture(), mode: window.fm1.ctx.karma.etat.modeChanson, texte: document.querySelector('.btn.lecture').textContent }));
    ok(la.mode === true && !la.joue && la.texte === '▶ Lecture' && /A est vide/.test(await b.message()), `rien à jouer : Lecture dit pourquoi (${JSON.stringify(la)}, ${await b.message()})`);
    await b.page.fermer();
  },

  /* ---- écouter : LOOP et SONG ---- */
  async ecouter(ok) {
    const x = chanson('AB', { ordre: 'AB', bpm: 240, graine: 1, mesures: 1 });
    const b = await banc(await machine(SONGS, { enCours: x, places: [x, null, null], fichiers: enFichier('Démo', x) }));
    await b.ouvrir();
    const joue = () => b.page.eval(async () => (await window.fm1.ctx.karma.enLecture()));
    const bouton = () => b.page.eval(() => `${document.querySelector('.btn.lecture').textContent} · ${document.querySelector('.mode-lecture [aria-pressed="true"]')?.textContent}`);
    const surMachine = () => b.page.eval(async () => (await window.fm1.ctx.pont.jumeau.sysex(95, []))[2]);
    const choisir = (nom) => b.page.eval((n) => [...document.querySelectorAll('.mode-lecture button')].find((x) => x.textContent === n).click(), nom);
    ok(await bouton() === '▶ Lecture · LOOP', `la barre dit ce qu’elle joue (${await bouton()})`);
    // LOOP ou SONG choisi sur le FM-1 : la barre le dit à l'arrêt (en lecture, rien ne se demande)
    await b.page.eval(async () => { const { jumeau } = window.fm1.ctx.pont; await jumeau.sysex(95, [3, 1]); await jumeau.sysex(95, [4, 1]); });
    while (await joue()) await attendre(100);
    await attendre(1500);
    ok(await bouton() === '▶ Lecture · SONG', `SONG MODE choisi sur le FM-1 : la barre suit (${await bouton()})`);
    // LOOP / SONG, à côté de Lecture : change le mode sans lancer le son
    await choisir('LOOP');
    await attendre(600);
    ok(await surMachine() === 0 && await bouton() === '▶ Lecture · LOOP' && !await joue(), `LOOP choisi dans la barre : LOOP MODE, sans son (${await bouton()})`);
    await choisir('SONG');
    await attendre(600);
    ok(await surMachine() === 1 && await bouton() === '▶ Lecture · SONG' && !await joue(), `SONG choisi dans la barre : SONG MODE, sans son (${await bouton()})`);
    // refusé par le FM-1 (REC allumé, sauvegarde en cours) : le mode affiché reste le vrai, et c'est dit
    await b.page.eval(() => { const { jumeau } = window.fm1.ctx.pont; const brut = jumeau.sysex; jumeau.sysex = (cmd, args, o) => { if (cmd !== 95 || args?.[0] !== 3) return brut(cmd, args, o); jumeau.sysex = brut; return Promise.resolve(Uint8Array.from([3, args[1], 3])); }; });
    await choisir('LOOP');
    await attendre(600);
    ok(await surMachine() === 1 && await bouton() === '▶ Lecture · SONG' && /Éteins REC/.test(await b.message()), `refusé par le FM-1 : rien ne change, et c’est dit (${await bouton()}, ${await b.message()})`);
    // débranché : grisé, comme Lecture
    const eteints = () => b.page.eval(() => [...document.querySelectorAll('.mode-lecture button')].map((x) => x.disabled).join());
    await b.page.eval(() => window.fm1.ctx.pont.simuler.brancher(false));
    await b.page.jusqua(() => !window.fm1.ctx.karma.etat.connecte, 5000);
    await attendre(400);
    ok(await eteints() === 'true,true', `débranché : LOOP et SONG éteints (${await eteints()})`);
    await b.page.eval(() => window.fm1.ctx.pont.simuler.brancher(true));
    await b.page.jusqua(() => window.fm1.ctx.karma.etat.pret, 30000);
    await b.repos(); await attendre(1500);
    ok(await eteints() === 'false,false' && await bouton() === '▶ Lecture · SONG', `rebranché : il dit le mode du FM-1 (${await bouton()})`);
    await b.page.clic('[data-quoi="chanson"]');
    await b.page.jusqua(() => document.querySelector('[data-quoi="chanson"]').textContent === '■ Arrêter', 5000);
    ok(await bouton() === '■ Arrêt · SONG', `en lecture (${await bouton()})`);
    const vus = new Set();
    const debut = Date.now();
    while (await joue() && Date.now() - debut < 12000) { vus.add(await b.page.eval(() => [...document.querySelectorAll('.ch-bloc')].findIndex((l) => l.hasAttribute('data-joue')))); await attendre(60); }
    ok(Date.now() - debut < 6000 && !await joue(), `la chanson s’arrête à sa fin (${Date.now() - debut} ms pour 2 s de musique)`);
    ok(vus.has(0) && vus.has(1), `les blocs s’allument l’un après l’autre (${[...vus]})`);
    await attendre(500);
    await b.page.clic('[data-quoi="boucle"]');
    await attendre(5000);
    ok(await joue() && await bouton() === '■ Arrêt · LOOP', `ta boucle tourne jusqu’à l’arrêt (${await bouton()})`);
    // En lecture, KARMA passerait à la chanson sans mettre ta boucle de côté : rien ne part, et c'est dit.
    const gris = () => b.page.eval(() => document.querySelectorAll('.mode-lecture [aria-disabled="true"]').length);
    await choisir('SONG');
    await attendre(600);
    ok(await surMachine() === 0 && await gris() === 2 && /Arrête la lecture/.test(await b.message()), `en lecture, le mode ne change pas (${await b.message()})`);
    const clair = await b.page.eval(() => {
      const lum = (c) => { const [r, g, bl] = c.map((v) => { const x = v / 255; return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * bl; };
      const px = (couleur) => { const t = document.createElement('canvas').getContext('2d', { willReadFrequently: true }); t.fillStyle = couleur; t.fillRect(0, 0, 1, 1); return [...t.getImageData(0, 0, 1, 1).data].slice(0, 3); };
      const li = document.querySelector('.ch-bloc');
      const garde = li.dataset.lettre;
      li.setAttribute('data-joue', '');
      const l = ['A', 'B', 'C', 'D'].map((x) => { li.dataset.lettre = x; const [f, t] = [lum(px(getComputedStyle(li).backgroundColor)), lum(px(getComputedStyle(li.querySelector('.ch-duree')).color))]; return Math.round(((Math.max(f, t) + 0.05) / (Math.min(f, t) + 0.05)) * 10) / 10; });
      li.dataset.lettre = garde; li.removeAttribute('data-joue');
      return l;
    });
    ok(clair.every((c) => c >= 7), `le bloc qui joue se lit dans les quatre couleurs (${clair})`);
    await b.page.clic('[data-quoi="boucle"]');
    await b.page.jusqua(() => document.querySelector('.btn.lecture').textContent.startsWith('▶'), 5000).catch(() => {});
    ok(!await joue(), 'le même bouton l’arrête');
    // Synchro cochée, le Mac bat la mesure : elle s'arrête quand même à sa fin
    await b.page.eval(() => [...document.querySelectorAll('button')].find((x) => x.matches('.bascule') && x.textContent === 'Synchro').click());
    await attendre(2500); await b.repos();
    const sync = await b.page.eval(() => [...document.querySelectorAll('button')].find((x) => x.matches('.bascule') && x.textContent === 'Synchro').getAttribute('aria-pressed'));
    await b.page.eval(() => window.fm1.ctx.pont.appeler('tempo.bpm', { bpm: 240 })); await attendre(1500);
    await b.page.clic('[data-quoi="chanson"]');
    await attendre(700);
    const parti = await joue();
    const t0 = Date.now();
    while (await joue() && Date.now() - t0 < 12000) await attendre(60);
    ok(sync === 'true' && parti && Date.now() - t0 < 6000, `avec Synchro aussi (${sync}, ${parti}, ${Date.now() - t0} ms)`);
    ok(!b.page.erreurs.length, `aucune erreur (${b.page.erreurs[0]})`);
    await b.page.fermer();
  },

  /* ---- SONG 2 chargée sur le FM-1 au moment où l'appli finit de garder SONG 1, puis retouchée aussitôt ---- */
  async justeApres(ok) {
    const [x, y] = [chanson('AB', { graine: 1 }), chanson('ACD', { bpm: 95, graine: 2 })];
    const b = await banc(await machine(SONGS, { enCours: x, places: [x, y, null], fichiers: { ...enFichier('Démo', x), ...enFichier('Lune', y) } }));
    await b.ouvrir();
    await b.page.clic('.mx-fermer');
    await b.retoucher(3);
    const un = await b.page.eval(() => window.essai.enCours());
    await b.page.jusqua(() => window.essai.trames.some(([c, op]) => c === 95 && op === 2), 15000);
    await b.surLeFm1([[95, [1, 1]]]);
    await attendre(900);
    for (let n = 0; n < 5; n++) { await b.surLeFm1([[30, [0, n, 1, 45 + n, 0, 0, 0, 0, 0, 99, 0, 0, 0]]]); await attendre(700); }
    await attendre(9000); await b.repos();
    const la = await b.etat();
    ok(la.places[0] === un && la.mac['Démo'] === un, `SONG 1 garde sa chanson, son fichier aussi (${await b.message()})`);
    ok(la.places[1] === la.enCours && la.mac.Lune === la.enCours && la.enCours !== await e(y), 'les retouches vont dans SONG 2');
    ok(!b.page.erreurs.length, `aucune erreur (${b.page.erreurs[0]})`);
    await b.page.fermer();
  },

  /* ---- le FM-1 change entre la photo de l'appli et son SAVE ---- */
  async pendantSave(ok) {
    const [x, y] = [chanson('AB', { graine: 1 }), chanson('ACD', { bpm: 95, graine: 2 })];
    const glisser = (b, trames) => b.page.eval((l) => {
      const { jumeau } = window.fm1.ctx.pont; const suite = jumeau.sysex; let fait = false;
      jumeau.sysex = async (c, a = []) => {
        if (!fait && c === 95 && a[0] === 2) { fait = true; for (const [d, args] of l) { await suite(d, args); await jumeau.avancer(4); } }
        return suite(c, a);
      };
    }, trames);
    for (const fenetre of [true, false]) {
      const cas = fenetre ? 'fenêtre ouverte' : 'fenêtre fermée';
      // une note de plus : la place la porte, et la suite se garde encore toute seule
      let b = await banc(await machine(SONGS, { enCours: x, places: [x, y, null], fichiers: enFichier('Démo', x) }));
      await b.ouvrir();
      if (!fenetre) await b.page.clic('.mx-fermer');
      await glisser(b, [[30, [0, 7, 1, 52, 0, 0, 0, 0, 0, 99, 0, 0, 0]]]);
      await b.retoucher(3); await b.page.jusqua(() => window.essai.trames.some(([c, op]) => c === 95 && op === 2), 15000);
      await attendre(600); await b.retoucher(11);
      await attendre(11000); await b.repos();
      let la = await b.etat();
      ok(la.places[0] === la.enCours && la.mac['Démo'] === la.enCours, `${cas}, une note pendant SAVE : tout finit dans SONG 1 et sur le Mac (${await b.message()})`);
      if (!fenetre) await b.ouvrir();
      ok((await b.cartes())[0].quoi === 'Ouverte', `${cas} : et SONG 1 reste ouverte (${JSON.stringify(await b.cartes())})`);
      ok(!b.page.erreurs.length, `${cas} : aucune erreur (${b.page.erreurs[0]})`);
      await b.page.fermer();
      // SONG 2 chargée à cet instant : SAVE la mettrait dans SONG 1
      b = await banc(await machine(SONGS, { enCours: x, places: [x, y, null], fichiers: enFichier('Démo', x) }));
      await b.ouvrir();
      if (!fenetre) await b.page.clic('.mx-fermer');
      await glisser(b, [[95, [1, 1]]]);
      await b.retoucher(3);
      const un = await b.page.eval(() => window.essai.enCours());
      await b.page.jusqua(() => window.essai.trames.some(([c, op]) => c === 95 && op === 2), 15000);
      await attendre(11000); await b.repos();
      la = await b.etat();
      ok(la.places[0] === un && la.mac['Démo'] === un && la.places[1] === await e(y) && la.enCours === await e(y), `${cas}, SONG 2 chargée pendant SAVE : chacune dans sa place (${await b.message()})`);
      if (!fenetre) await b.ouvrir();
      ok((await b.cartes())[1].quoi === 'Ouverte', `${cas} : SONG 2 est ouverte (${JSON.stringify(await b.cartes())})`);
      ok(!b.page.erreurs.length, `${cas} : aucune erreur (${b.page.erreurs[0]})`);
      await b.page.fermer();
    }
  },

  /* ---- Synchro cochée : une chanson chargée sur le FM-1 garde son tempo ---- */
  async tempoCharge(ok) {
    const [x, y] = [chanson('AB', { graine: 1 }), chanson('ACD', { bpm: 95, graine: 2 })];
    for (const fenetre of [true, false]) {
      const cas = fenetre ? 'fenêtre ouverte' : 'fenêtre fermée';
      const b = await banc(await machine(SONGS, { enCours: x, places: [x, y, null], fichiers: { ...enFichier('Démo', x), ...enFichier('Lune', y) } }));
      await b.ouvrir();
      await b.page.eval(async () => { const { appeler } = window.fm1.ctx.pont; await appeler('tempo.bpm', { bpm: 100 }); await appeler('tempo.synchro', { synchro: true }); });
      await attendre(1500); await b.repos();
      if (!fenetre) await b.page.clic('.mx-fermer');
      const avant = await b.etat();
      await b.trames();
      const horloge = [3, [1, 0, (100 + 8192) & 127, (100 + 8192) >> 7]];        // l'horloge du Mac : la machine passe à 100
      await b.surLeFm1([[95, [1, 1]], horloge]);
      await attendre(9000); await b.repos();
      let la = await b.etat();
      ok(egal(la.places, avant.places) && egal(la.mac, avant.mac), `${cas} : SONG 2 et son fichier restent à 95 (${await b.message()})`);
      const bpm = () => b.page.eval(() => new Promise((f) => { window.fm1.ctx.pont.sur('etat', (x) => f(x.tempo.bpm)); window.fm1.ctx.pont.appeler('etat').catch(() => {}); setTimeout(() => f(null), 1000); }));
      ok(await bpm() === 95, `${cas} : le Mac prend son tempo (${await bpm()})`);
      // ce tempo changé sur le Mac, exprès : il est gardé
      await b.page.eval(() => window.fm1.ctx.pont.appeler('tempo.bpm', { bpm: 110 }));
      await b.retoucher(5); await attendre(9000); await b.repos();
      la = await b.etat();
      ok(la.places[1] === la.enCours && la.places[1] !== avant.places[1] && await bpm() === 110, `${cas} : changé sur le Mac, il est gardé dans SONG 2 (${[la.places[1] === la.enCours, la.places[1] !== avant.places[1], await bpm()]})`);
      ok(la.places[0] === avant.places[0], `${cas} : SONG 1 n’a pas bougé`);
      // le FM-1 reste à un autre tempo (horloge pas encore prise) : une seule écriture, au tempo du Mac
      const setBpm = (v) => [3, [1, 0, (v + 8192) & 127, (v + 8192) >> 7]];
      await b.page.eval(() => window.fm1.ctx.pont.appeler('tempo.bpm', { bpm: 130 }));
      await b.surLeFm1([setBpm(120)]);
      await b.trames();
      await b.retoucher(8); await attendre(14000); await b.repos();
      const fois = (await b.trames()).filter(([c, op]) => (c === 95 && op === 2) || (c === 36 && op === 2)).length;
      const tempos = await b.page.eval(async () => { const { ctx } = window.fm1; const { lirePlace } = await import('/places.js'); const { tempoDe } = await import('/morceaux.js'); return tempoDe((await lirePlace(ctx.karma, 1)).boucle.objet); });
      ok(fois === 1 && tempos === 130, `${cas} : FM-1 pas encore au tempo du Mac : une écriture, au bon tempo (${fois}, ${tempos})`);
      // changé sur le Mac pendant la lecture : l'arrêt ne le ramène pas
      await b.surLeFm1([setBpm(130)]);
      await b.page.eval(() => window.fm1.ctx.pont.appeler('tempo.lecture', { joue: true }));
      await attendre(1200);
      await b.page.eval(() => window.fm1.ctx.pont.appeler('tempo.bpm', { bpm: 140 }));
      await attendre(1200);
      await b.page.eval(() => window.fm1.ctx.lecture.arreter());
      await attendre(6000); await b.repos();
      ok(await bpm() === 140, `${cas} : tempo changé en jouant, gardé à l’arrêt (${await bpm()})`);
      ok(!b.page.erreurs.length, `${cas} : aucune erreur (${b.page.erreurs[0]})`);
      await b.page.fermer();
    }
  },

  /* ---- générateurs et sens de lecture : ceux du FM-1, jamais ceux d'une autre chanson ---- */
  async generateurs(ok) {
    const [x, y] = [chanson('AB', { graine: 1 }), chanson('ACD', { bpm: 95, graine: 2 })];
    const GEN = 83;
    const poserGen = (b, piste, v) => b.page.eval(async ([p, id, w]) => {
      const { jumeau } = window.fm1.ctx.pont; const [la] = await jumeau.sysex(window.essaiTrack, []);
      await jumeau.sysex(window.essaiTrack, [p]); await jumeau.avancer(4);
      await jumeau.sysex(3, [1, id, (w + 8192) & 127, (w + 8192) >> 7]); await jumeau.avancer(4);
      await jumeau.sysex(window.essaiTrack, [la]); await jumeau.avancer(4);
    }, [piste, GEN, v]);
    const garde = (b, titre) => b.page.eval(async (t) => {
      const l = await window.fm1.ctx.pont.appeler('fichiers.lister');
      const f = l.find((z) => z.type === 'chanson' && z.titre === t);
      return f ? (await window.fm1.ctx.pont.appeler('fichiers.lire', { nom: f.nom })).boucle.globaux.pistes.map((p) => p[83]) : null;
    }, titre);
    const pret = async (etat) => { const b = await banc(etat); await b.page.eval(async () => { window.essaiTrack = (await import('/karma.js')).CMD.TRACK; }); return b; };
    // allumé sur la piste 3 avant que l'appli n'arrive, jamais choisie depuis ; la chanson n'a pas de fichier
    let b = await pret(await machine(SONGS, { enCours: x, places: [x, null, null], fichiers: {} }));
    await attendre(4000); await b.repos();
    await b.page.eval(() => window.fm1.ctx.pont.simuler.brancher(false));
    await poserGen(b, 2, 1);
    await b.page.eval(() => window.fm1.ctx.pont.simuler.brancher(true));
    await b.page.jusqua(() => window.fm1.ctx.karma.etat.pret, 30000);
    await b.ouvrir();
    const choisie = await b.page.eval(() => window.fm1.ctx.karma.etat.selection);
    await b.retoucher(5); await attendre(8000); await b.repos();
    const titre = Object.keys((await b.etat()).mac)[0];
    let lus = await garde(b, titre);
    ok(egal(lus, [0, 0, 1, 0]) || egal(lus?.slice(0, 3), [0, 0, 1]), `première copie : le générateur de la piste 3 est noté allumé (${titre}, ${JSON.stringify(lus)})`);
    ok(await b.page.eval(() => window.fm1.ctx.karma.etat.selection) === choisie, 'et la piste choisie est la même qu’avant');
    ok(!b.page.erreurs.length, `aucune erreur (${b.page.erreurs[0]})`);
    await b.page.fermer();
    // éteint puis rallumé avec une autre chanson : ses générateurs à elle, ceux de son fichier
    b = await pret(await machine(SONGS, { enCours: x, places: [x, y, null], fichiers: { ...enFichier('Démo', x), ...enFichier('Lune', y) } }));
    await b.ouvrir();
    await b.page.eval(async () => { const { karma } = window.fm1.ctx; const main = () => new Promise((f) => { setTimeout(f, 500); });      // le temps d'une main
      await karma.choisirPiste(2); await main(); while (karma.etat.globauxDe !== 2) await main(); await karma.reglerGlobal(83, 1); await karma.vider(); await main(); await karma.choisirPiste(0); });
    await attendre(8000); await b.repos();
    lus = await garde(b, 'Démo');
    ok(lus?.[2] === 1, `allumé depuis l’appli : noté dans la chanson ouverte (${JSON.stringify(lus)})`);
    await b.page.eval(() => window.fm1.ctx.pont.simuler.brancher(false));
    await poserGen(b, 2, 0);
    await b.surLeFm1([[95, [1, 1]]]);
    await b.page.eval(() => window.fm1.ctx.pont.simuler.brancher(true));
    await b.page.jusqua(() => window.fm1.ctx.karma.etat.pret, 30000);
    await attendre(4000); await b.repos();
    await b.retoucher(5); await attendre(8000); await b.repos();
    const la = await b.etat();
    lus = await garde(b, 'Lune');
    ok(la.mac.Lune === la.enCours && lus?.[2] === 0, `rebranché avec SONG 2 : le générateur de l’autre chanson n’y va pas (${JSON.stringify(lus)})`);
    ok(!b.page.erreurs.length, `aucune erreur (${b.page.erreurs[0]})`);
    await b.page.fermer();
  },

  /* ---- envoyer une boucle dans une autre chanson ---- */
  async envoyer(ok) {
    const { avecBoucle } = await import('../ihm/places.js');
    const x = chanson('AB', { graine: 1, ta: 40 });                             // ta boucle n'est dans aucune chanson du Mac
    x.boucle.objet = boucle(0, 40, 172);
    const y = chanson('ACD', { ordre: 'ACD', bpm: 95, graine: 2 });
    const fichiers = () => ({ ...enFichier('Démo', x), ...enFichier('Lune', y) });
    const b = await banc(await machine(SONGS, { enCours: x, places: [x, y, null], fichiers: fichiers() }));
    await b.ouvrir();
    const avant = await b.etat();
    const ouvrirChoix = async (i) => { await b.page.clic(`.en-envoyer[data-partie="${i}"]`); await b.page.jusqua(() => document.querySelector('dialog.en-ou[open]'), 5000); await attendre(150); };
    const poser = async (k, l) => { await b.page.clic(`dialog.en-ou .en-tuile[data-place="${k}"][data-lettre="${l}"]`); await attendre(500); };
    const repondre = async (v) => { await b.page.clic(`dialog.confirmation[open]:not(.en-ou) button[value="${v}"]`); await b.repos(); };
    const reste = async (la, k) => la.enCours === avant.enCours && la.places.every((p, i) => i === k || p === avant.places[i]) && (await b.cartes())[0].quoi === 'Ouverte' && (await b.cartes())[0].nom === 'Démo';
    ok(/au tempo de ta boucle : 172 BPM. Pour revenir à 100 BPM, charge A/.test(await b.page.eval(() => document.querySelector('.mx-menu').textContent)), 'ta boucle à un autre tempo que la chanson : c’est dit');
    // le choix : les deux autres chansons, leurs lettres
    await ouvrirChoix(0);
    const choix = await b.page.eval(() => ({ titre: document.querySelector('.en-ou h2').textContent, songs: [...document.querySelectorAll('.en-song h3')].map((n) => n.textContent), vides: [...document.querySelectorAll('.en-tuile.en-vide')].map((n) => n.dataset.place + n.dataset.lettre), debord: document.querySelector('.en-ou').scrollHeight - document.querySelector('.en-ou').clientHeight }));
    ok(egal(choix, { titre: 'Envoyer ta boucle dans une autre chanson', songs: ['SONG 2Lune', 'SONG 3Vide'], vides: ['2B', '3A', '3B', '3C', '3D'], debord: 0 }), `le choix montre les autres chansons (${JSON.stringify(choix)})`);
    await b.image('e-choix');
    await b.trames();
    await b.page.clic('.en-non'); await b.repos();
    ok(!(await b.trames()).length && pareil(await b.etat(), avant), 'Annuler : rien ne bouge');
    // dans une SONG vide
    await ouvrirChoix(0); await poser(3, 'A'); await b.repos();
    let la = await b.etat();
    const neuve = avecBoucle(null, 1, x.boucle.objet);
    ok(la.places[2] === await e(neuve) && await reste(la, 2), `SONG vide : ta boucle y est en A, la chanson ouverte ne bouge pas (${await b.message()})`);
    ok(la.mac['Sans titre'] === la.places[2] && la.mac.Démo === avant.mac.Démo, `et elle est sur le Mac (${JSON.stringify(Object.keys(la.mac))})`);
    ok(/^.*Ta boucle est dans SONG 3, boucle A\..*Ouvrir SONG 3/.test(await b.message()), `le message dit où, et propose de l’ouvrir (${await b.message()})`);
    await b.image('e-envoyee');
    await b.defaire();
    ok(pareil(await b.etat(), avant), `⌘Z : la place est vide et le fichier s’en va (${await b.message()})`);
    await b.refaire();
    la = await b.etat();
    ok(la.places[2] === await e(neuve) && Object.values(la.mac).includes(la.places[2]) && await reste(la, 2), `⇧⌘Z la remet, avec son fichier (${await b.message()})`);
    await b.defaire();
    // dans une chanson, à une lettre vide : pas de question, et son fichier suit
    await b.corbeille();
    await ouvrirChoix(2); await poser(2, 'B'); await b.repos();
    const yB = avecBoucle(y, 2, x.parties[1]);
    la = await b.etat();
    ok(la.places[1] === await e(yB) && la.mac.Lune === la.places[1] && await reste(la, 1), `lettre vide : B s’ajoute, le fichier du Mac suit (${await b.message()})`);
    ok(egal(yB.ordre, y.ordre) && yB.boucle === y.boucle && /SONG 2 est à 95 BPM : elle y jouera à ce tempo/.test(await b.message()) && !(await b.corbeille()).length, 'son ordre et sa boucle de travail restent ; le tempo est dit');
    await b.defaire();
    ok(pareil(await b.etat(), avant), `⌘Z remet la place et son fichier (${await b.message()})`);
    // à une lettre prise : une question, qui nomme la chanson
    await ouvrirChoix(0); await poser(2, 'C');
    ok(await b.question() === 'Remplacer la boucle C de « Lune » ?', `lettre prise : une question (${await b.question()})`);
    await b.trames(); await repondre('non');
    ok(!(await b.trames()).length && pareil(await b.etat(), avant), 'non : rien ne bouge');
    await b.corbeille();
    await ouvrirChoix(0); await poser(2, 'C'); await repondre('oui');
    la = await b.etat();
    ok(la.places[1] === await e(avecBoucle(y, 3, x.boucle.objet)) && la.mac.Lune === la.places[1] && egal(await b.corbeille(), ['Lune.fm1chanson.json']) && await reste(la, 1), `oui : C remplacée, l’ancienne version à la Corbeille (${await b.message()})`);
    await b.defaire();
    ok(pareil(await b.etat(), avant), '⌘Z remet la boucle C');
    // une nouvelle chanson, sur le Mac seulement
    await b.trames();
    await ouvrirChoix(0); await b.page.clic('.en-neuve'); await b.repos();
    la = await b.etat();
    ok(!(await b.trames()).length && egal(la.places, avant.places) && la.enCours === avant.enCours && la.mac['Sans titre'] === await e(neuve), `nouvelle chanson : un fichier de plus, rien d’écrit sur le FM-1 (${await b.message()})`);
    ok(await b.page.eval(() => document.activeElement?.matches('.mx-liste input') && document.activeElement.value === 'Sans titre'), 'son nom attend d’être tapé');
    await b.image('e-nouvelle');
    // et le bouton du message
    await b.page.frapper('Escape', { code: 'Escape' }).catch(() => {});
    await b.ouvrir();
    await ouvrirChoix(0); await poser(3, 'A'); await b.repos();
    await b.page.clic('#messages .message:last-of-type button'); await b.repos();
    la = await b.etat();
    ok(la.enCours === la.places[2] && (await b.cartes())[2].quoi === 'Ouverte' && la.places[0] === avant.enCours && la.mac.Démo === avant.enCours, `« Ouvrir SONG 3 » l’ouvre, « Démo » est gardée (${JSON.stringify([la.enCours === la.places[2], (await b.cartes())[2], la.places[0] === avant.enCours, la.mac.Démo === avant.enCours])}, ${await b.message()})`);
    ok(!b.page.erreurs.length, `aucune erreur (${b.page.erreurs[0]})`);
    await b.page.fermer();
  },
  /* ---- envoyer : ce qui peut mal tourner ---- */
  async envoiRate(ok) {
    const { avecBoucle } = await import('../ihm/places.js');
    const [x, y] = [chanson('AB', { graine: 1 }), chanson('ACD', { ordre: 'ACD', bpm: 95, graine: 2 })];
    const envoyer = async (b, i, k, l) => { await b.page.clic(`.en-envoyer[data-partie="${i}"]`); await b.page.jusqua(() => document.querySelector('dialog.en-ou[open]'), 5000); await attendre(150); await b.page.clic(`dialog.en-ou .en-tuile[data-place="${k}"][data-lettre="${l}"]`); await attendre(500); };
    const cas = {
      // le fichier de la chanson ouverte est aussi celui de SONG 2 : il n'est pas touché
      async jumelles() {
        const b = await banc(await machine(SONGS, { enCours: x, places: [x, x, null], fichiers: enFichier('Démo', x) }));
        await b.ouvrir();
        const avant = await b.etat();
        await envoyer(b, 1, 2, 'D'); await b.repos();
        const la = await b.etat();
        const voulue = await e(avecBoucle(x, 4, x.parties[0]));
        ok(la.places[1] === voulue && la.places[0] === avant.places[0] && la.mac.Démo === avant.mac.Démo && Object.values(la.mac).includes(voulue) && Object.keys(la.mac).length === 2, `la même chanson dans deux SONG : l’autre devient une chanson à part (${JSON.stringify(Object.keys(la.mac))}, ${await b.message()})`);
        const c = await b.cartes();
        ok(c[0].nom === 'Démo' && c[1].nom !== 'Démo', `deux noms différents (${c[0].nom}, ${c[1].nom})`);
        await b.defaire();
        ok(pareil(await b.etat(), avant), `⌘Z (${await b.message()})`);
        return b;
      },
      // SONG 2 n'est pas sur le Mac : ce qu'elle contient y passe d'abord
      async inconnue() {
        const b = await banc(await machine(SONGS, { enCours: x, places: [x, y, null], fichiers: enFichier('Démo', x) }));
        await b.ouvrir();
        const avant = await b.etat();
        await envoyer(b, 0, 2, 'B'); await b.repos();
        const la = await b.etat();
        ok(la.places[1] === await e(avecBoucle(y, 2, x.boucle.objet)) && Object.values(la.mac).includes(la.places[1]), `une SONG sans fichier : elle en a un (${JSON.stringify(Object.keys(la.mac))}, ${await b.message()})`);
        await b.defaire();
        const fin = await b.etat();
        ok(egal(fin.places, avant.places) && Object.keys(fin.mac).length === 2 && Object.values(fin.mac).includes(avant.places[1]), `⌘Z la remet, sans fichier en trop (${JSON.stringify(Object.keys(fin.mac))})`);
        return b;
      },
      async change() {
        const b = await banc(await machine(SONGS, { enCours: x, places: [x, y, null], fichiers: { ...enFichier('Démo', x), ...enFichier('Lune', y) } }));
        await b.ouvrir();
        await b.page.clic('.en-envoyer[data-partie="0"]'); await b.page.jusqua(() => document.querySelector('dialog.en-ou[open]'), 5000);
        await b.surLeFm1([[95, [2, 1]]]);                 // SAVE dans SONG 2, sur le FM-1, la fenêtre ouverte
        await b.trames();
        await b.page.clic('dialog.en-ou .en-tuile[data-place="2"][data-lettre="B"]'); await b.repos();
        ok(!(await b.trames()).length && /SONG 2 vient de changer sur le FM-1/.test(await b.message()), `SONG 2 changée entre-temps : rien d’écrit, et c’est dit (${await b.message()})`);
        return b;
      },
      async grosse() {
        const pleine4 = (id, g) => {
          const o = boucle(id, g, 95); const d = Uint8Array.from(atob(o.data), (c) => c.charCodeAt(0));
          let s = g * 7919 + 1; const r = (n) => { s = (s * 1103515245 + 12345) % 2147483648; return Math.floor(s / 65536) % n; };
          for (let p = 0; p < 2; p++) for (let i = 0; i < 64; i++) d.set([36 + r(48), 36 + r(48), 36 + r(48), 36 + r(48), 4, 0, r(4), 1 + r(127)], 76 + p * 934 + 134 + 10 * i);
          return emballerProjet(d, id);
        };
        const lourde = chanson('A', { bpm: 95, graine: 2 });
        const remplir = { ...lourde, parties: lourde.parties.map((p, n) => (n < 1 ? pleine4(n + 2, n + 3) : null)) };
        const deux = chanson('AB', { graine: 1 }); deux.parties[1] = pleine4(3, 9);
        const b = await banc(await machine(SONGS, { enCours: deux, places: [null, remplir, null], fichiers: { ...enFichier('Démo', deux), ...enFichier('Lune', remplir) } }));
        await b.ouvrir();
        const avant = await b.etat();
        await b.trames(); await b.corbeille();
        await envoyer(b, 2, 2, 'B'); await b.repos();
        ok(!(await b.trames()).length && !(await b.corbeille()).length && pareil(await b.etat(), avant) && /trop grande pour une place du FM-1/.test(await b.message()), `trop grande : refusée avant d’écrire (${await b.message()})`);
        return b;
      },
      async disque() {
        const b = await banc(await machine(SONGS, { enCours: x, places: [x, y, null], fichiers: { ...enFichier('Démo', x), ...enFichier('Lune', y) } }));
        await b.ouvrir();
        const avant = await b.etat();
        await b.page.eval(() => { window.essai.refuser = 'fm1chanson'; });
        await envoyer(b, 0, 2, 'B'); await b.repos();
        ok(pareil(await b.etat(), avant) && /disque est plein/.test(await b.message()), `disque plein : SONG 2 et son fichier comme avant, et c’est dit (${await b.message()})`);
        return b;
      },
      async joue() {
        const b = await banc(await machine(SONGS, { enCours: x, places: [x, y, null], fichiers: { ...enFichier('Démo', x), ...enFichier('Lune', y) } }));
        await b.ouvrir();
        await b.page.eval(() => window.fm1.ctx.pont.jumeau.sysex(95, [4, 1])); await attendre(900);
        await envoyer(b, 0, 2, 'B');
        ok(/^Le FM-1 joue\. L’arrêter et envoyer ta boucle dans SONG 2 \?/.test(await b.question() ?? ''), `en lecture : une question (${await b.question()})`);
        await b.page.clic('dialog.confirmation[open] button[value="oui"]'); await b.repos();
        ok((await b.etat()).places[1] === await e(avecBoucle(y, 2, x.boucle.objet)), `arrêtée puis envoyée (${await b.message()})`);
        return b;
      },
    };
    for (const n of [1, 4, 14]) {
      cas[`coupe ${n}`] = async () => {
        const b = await banc(await machine(SONGS, { enCours: x, places: [x, y, null], fichiers: { ...enFichier('Démo', x), ...enFichier('Lune', y) } }));
        await b.ouvrir();
        const avant = await b.etat();
        await b.page.eval((q) => { const { karma, pont } = window.fm1.ctx; const brut = karma.ecrireOctetsPlace.bind(karma); karma.ecrireOctetsPlace = (...a) => { karma.ecrireOctetsPlace = brut; pont.simuler.couperDans(q); return brut(...a); }; }, n);
        await envoyer(b, 0, 2, 'B');
        await b.page.jusqua(() => !window.fm1.ctx.karma.etat.connecte, 30000).catch(() => ok(false, `coupé à ${n} : la coupure n’a pas eu lieu`));
        await attendre(1200);
        await b.page.eval(() => window.fm1.ctx.pont.simuler.brancher(true));
        await b.page.jusqua(() => window.fm1.ctx.karma.etat.pret, 30000);
        await b.repos(); await attendre(6500); await b.repos();
        if (await b.question()) { await b.page.clic('dialog.confirmation[open] button[value="oui"]'); await b.repos(); }
        const la = await b.etat();
        const envoyee = await e(avecBoucle(y, 2, x.boucle.objet));
        ok([avant.places[1], envoyee].includes(la.places[1]) && la.enCours === avant.enCours && la.places[0] === avant.places[0], `coupé à ${n} : SONG 2 est entière (${await b.message()})`);
        ok(la.mac.Lune === la.places[1], `coupé à ${n} : son fichier dit la même chose qu’elle`);
        return b;
      };
    }
    await Promise.all(Object.entries(cas).map(async ([nom, faire]) => {
      const b = await faire();
      ok(!b.page.erreurs.length, `${nom} : aucune erreur (${b.page.erreurs[0]})`);
      await b.page.fermer();
    }));
  },

  /* ---- envoyer, y travailler, puis ⌘Z : ce qui a été fait depuis reste (trouvé à la relecture) ---- */
  async envoiApres(ok) {
    const x = chanson('AB', { graine: 1, ta: 40 });
    x.boucle.objet = boucle(0, 40, 172);
    const y = chanson('ACD', { ordre: 'ACD', bpm: 95, graine: 2 });
    const { avecBoucle } = await import('../ihm/places.js');
    const { avecTempo } = await import('../ihm/morceaux.js');
    const choisir = async (b, i) => { await b.page.clic(`.en-envoyer[data-partie="${i}"]`); await b.page.jusqua(() => document.querySelector('dialog.en-ou[open]'), 5000); await attendre(150); };
    const tuile = async (b, k, l) => { await b.page.clic(`dialog.en-ou .en-tuile[data-place="${k}"][data-lettre="${l}"]`); await attendre(500); await b.repos(); };
    const pret = async (places, fichiers) => {
      const b = await banc(await machine(SONGS, { enCours: x, places, fichiers }));
      await b.ouvrir();
      await b.page.eval(() => { const { ctx } = window.fm1; const a = ctx.pont.appeler; window.essai.jetes = []; ctx.pont.appeler = (nom, args) => { if (nom === 'fichiers.corbeille') window.essai.jetes.push(args.nom); return a(nom, args); }; });
      return b;
    };
    const deux = { ...enFichier('Démo', x), ...enFichier('Lune', y) };
    const cas = {
      // chargée sur le FM-1, retravaillée : un seul ⌘Z
      async ouverte() {
        const b = await pret([x, null, null], enFichier('Démo', x));
        await choisir(b, 0); await tuile(b, 3, 'A');
        await b.surLeFm1([[95, [1, 2]]]);
        await attendre(9000); await b.repos();
        await b.retoucher(5); await attendre(9000); await b.repos();
        const la = await b.etat();
        ok(la.places[2] === la.enCours && Object.values(la.mac).includes(la.enCours), 'SONG 3 ouverte et retravaillée : gardée dans sa place et sur le Mac');
        await b.trames();
        await b.defaire();
        ok(pareil(await b.etat(), la) && !(await b.trames()).length && !(await b.page.eval(() => window.essai.jetes.length)) && (await b.cartes())[2].quoi === 'Ouverte', `⌘Z : rien ne bouge, elle reste ouverte (${await b.message()})`);
        ok(/SONG 3 est ouverte maintenant : rien n’a bougé/.test(await b.message()), `et c’est dit (${await b.message()})`);
        return b;
      },
      // ouverte par le message, retravaillée, quittée par ⌘Z : le deuxième ⌘Z ne défait pas l'envoi
      async quittee() {
        const b = await pret([x, null, null], enFichier('Démo', x));
        await choisir(b, 0); await tuile(b, 3, 'A');
        await b.page.clic('#messages .message:last-of-type button'); await b.repos();
        await b.retoucher(5); await attendre(9000); await b.repos();
        const travail = (await b.etat()).enCours;
        await b.defaire();
        const la = await b.etat();
        ok(la.places[2] === travail && la.enCours === await e(x), `un ⌘Z revient à « Démo », SONG 3 garde le travail (${await b.message()})`);
        await b.trames(); await b.defaire();
        ok(pareil(await b.etat(), la) && !(await b.trames()).length && /SONG 3 a changé depuis : rien n’a bougé/.test(await b.message()), `le suivant n’annule pas l’envoi, et c’est dit (${await b.message()})`);
        return b;
      },
      async quitteePleine() {
        const b = await pret([x, y, null], deux);
        await choisir(b, 0); await tuile(b, 2, 'B');
        await b.clicPlace(2);
        await b.retoucher(5); await attendre(9000); await b.repos();
        const travail = (await b.etat()).enCours;
        await b.defaire(); await b.corbeille(); await b.defaire();
        const la = await b.etat();
        ok(la.places[1] === travail && la.mac.Lune === travail && !(await b.corbeille()).length, `dans une SONG pleine : la place et « Lune » gardent le travail (${await b.message()})`);
        return b;
      },
      // une autre chanson chargée sur le FM-1 pendant que la fenêtre attend
      async chargee() {
        const b = await pret([x, y, null], deux);
        const avant = await b.etat();
        await choisir(b, 0);
        await b.surLeFm1([[95, [1, 1]]]);
        await attendre(7000);
        await b.trames();
        await tuile(b, 2, 'B');
        const la = await b.etat();
        ok(!(await b.trames()).length && egal(la.places, avant.places) && /a été chargée sur le FM-1 : rien n’est envoyé|vient de changer sur le FM-1/.test(await b.message()), `rien d’envoyé, et c’est dit (${await b.message()})`);
        return b;
      },
      // la chanson joue en SONG et passe d'une boucle à l'autre pendant le choix : B part quand même, ta boucle non
      async enLecture() {
        const b = await pret([x, y, null], deux);
        await b.page.clic('.pl-jouer[data-quoi="chanson"]'); await attendre(1500);
        const passages = () => b.page.eval(() => window.fm1.ctx.karma.etat.remplacements);
        const avant = await passages();
        await b.page.clic('.pt-bouton[aria-label="Autres actions pour la boucle B"]'); await attendre(300);
        await choisir(b, 2);
        await b.page.jusqua((v) => window.fm1.ctx.karma.etat.remplacements > v, 20000, avant);
        await tuile(b, 3, 'A');
        ok(/L’arrêter et envoyer la boucle B dans SONG 3/.test(await b.question() ?? ''), `la boucle B : demande d’arrêter la lecture (${await b.question() ?? await b.message()})`);
        await b.page.clic('dialog.confirmation[open]:not(.en-ou) button[value="oui"]'); await b.repos();
        const la = await b.etat();
        ok(la.places[2] !== null && la.places[2] === await e(avecBoucle(null, 1, avecTempo(x.parties[1], 172))), `et c’est bien B qui est en SONG 3, au tempo où elle jouait (${await b.message()})`);
        return b;
      },
      // le même fichier pour deux SONG fermées
      async pareilles() {
        const b = await pret([x, y, y], deux);
        const avant = await b.etat();
        await choisir(b, 0); await tuile(b, 2, 'B');
        const la = await b.etat();
        const c = await b.cartes();
        ok(la.places[1] === await e(avecBoucle(y, 2, x.boucle.objet)) && la.mac.Lune === avant.places[2] && Object.values(la.mac).includes(la.places[1]) && c[2].nom === 'Lune' && c[1].nom !== 'Lune', `SONG 3 garde « Lune » et son fichier, SONG 2 devient une chanson à part (${JSON.stringify([c[1].nom, c[2].nom, Object.keys(la.mac)])})`);
        await b.defaire();
        ok(pareil(await b.etat(), avant), `⌘Z remet tout (${JSON.stringify(Object.keys((await b.etat()).mac))})`);
        return b;
      },
    };
    await Promise.all(Object.entries(cas).map(async ([nom, faire]) => {
      const b = await faire();
      ok(!b.page.erreurs.length, `${nom} : aucune erreur (${b.page.erreurs[0]})`);
      await b.page.fermer();
    }));
  },

  /* ---- Lecture : le mode du moment, et jamais un ordre qui n'est pas passé ---- */
  async lancer(ok) {
    const x = chanson('AB', { ordre: 'AB', bpm: 240, graine: 1, mesures: 1 });
    const b = await banc(await machine(SONGS, { enCours: x, places: [x, null, null], fichiers: enFichier('Démo', x) }));
    await b.ouvrir();
    await b.page.clic('.mx-fermer');
    const joue = () => b.page.eval(async () => (await window.fm1.ctx.karma.enLecture()));
    const synchro = () => b.page.eval(() => [...document.querySelectorAll('button')].find((z) => z.matches('.bascule') && z.textContent === 'Synchro').getAttribute('aria-pressed'));
    await b.surLeFm1([[95, [3, 1]]]);                 // SONG MODE, choisi sur la machine à l'arrêt, fenêtre fermée
    await b.page.clic('.btn.lecture');
    await b.page.jusqua(() => window.essai.joue, 5000).catch(() => {});
    ok(await joue() && await synchro() === 'false', 'SONG MODE choisi sur la machine : elle joue seule, sans l’horloge du Mac');
    const t0 = Date.now();
    while (await joue() && Date.now() - t0 < 12000) await attendre(60);
    ok(Date.now() - t0 < 6000, `et la chanson s’arrête à sa fin (${Date.now() - t0} ms)`);
    await attendre(1200);
    await b.surLeFm1([[95, [3, 0]]]);                 // retour en LOOP MODE
    await b.page.clic('.btn.lecture');
    await b.page.jusqua(() => window.essai.joue, 5000).catch(() => {});
    await attendre(4000);
    ok(await joue() && await b.page.eval(() => window.fm1.ctx.karma.etat.modeChanson) === false, 'LOOP MODE choisi sur la machine : ta boucle tourne');
    await b.page.clic('.btn.lecture');
    await b.page.jusqua(() => !window.essai.joue, 5000).catch(() => {});
    await attendre(1500);
    // deux clics de suite : rien ne reste en lecture
    await b.page.eval(() => { const l = document.querySelector('.btn.lecture'); l.click(); l.click(); });
    await attendre(2500);
    ok(!await joue(), 'deux clics coup sur coup : à l’arrêt');
    // l'ordre ne passe pas : ni le bouton de la fenêtre, ni celui de la barre ne jouent l'ancien
    await b.ouvrir();
    await b.surLeFm1([[95, [3, 1]]]);
    await b.page.eval(() => {
      const { jumeau } = window.fm1.ctx.pont; const suite = jumeau.sysex;
      window.essai.ordreRefuse = true;
      jumeau.sysex = (c, a = []) => (window.essai.ordreRefuse && c === 36 && a[0] === 0 && a[1] === 1 ? Promise.reject(new Error('Le FM-1 ne répond pas.')) : suite(c, a));
    });
    await b.page.clic('.ch-ajouts button');
    const partie = () => b.page.jusqua(() => window.essai.joue, 2500).then(() => true, () => false);      // elle dure deux secondes
    await b.page.clic('[data-quoi="chanson"]');
    ok(!await partie() && /ordre/.test(await b.message()), `▶ Toute la chanson : rien ne part, et c’est dit (${await b.message()})`);
    await b.page.clic('.btn.lecture');
    ok(!await partie(), 'Lecture : pareil');
    await b.ouvrir();
    await b.page.clic('[data-quoi="boucle"]');
    await b.page.jusqua(() => window.essai.joue, 5000).catch(() => {});
    ok(await joue(), '▶ Ta boucle, elle, joue : l’ordre ne la concerne pas');
    await b.page.clic('[data-quoi="boucle"]');
    await b.page.jusqua(() => !window.essai.joue, 5000).catch(() => {});
    await b.page.eval(() => { window.essai.ordreRefuse = false; });
    await attendre(1500);
    await b.page.clic('[data-quoi="chanson"]');
    await b.page.jusqua(() => window.essai.joue, 5000).catch(() => {});
    ok(await joue(), 'l’ordre passé, la chanson part');
    await b.page.eval(() => window.fm1.ctx.lecture.arreter());
    ok(!b.page.erreurs.length, `aucune erreur (${b.page.erreurs[0]})`);
    await b.page.fermer();
  },

  /* ---- un nom qui se tape quand la garde finit ---- */
  async frappe(ok) {
    const x = chanson('AB', { graine: 1 });
    const b = await banc(await machine(SONGS, { enCours: x, places: [x, null, null], fichiers: { ...enFichier('Démo', x), ...enFichier('Lune', chanson('ACD', { graine: 5 })) } }));
    const taper = async (texte) => { for (const l of texte) { await b.page.eval((z) => document.execCommand('insertText', false, z), l); await attendre(20); } };
    await b.ouvrir();
    await b.clicPlace(3);                              // une nouvelle chanson, sans fichier
    await b.retoucher(4);
    await b.page.clic('.pl-nommer'); await attendre(300);
    await taper('Ma cha');
    await b.page.jusqua(async () => Object.keys(await window.essai.mac()).length > 2, 15000).catch(() => {});
    await attendre(1500);
    await taper('nson');
    await b.page.frapper('Enter', { texte: '\r' });
    await attendre(1500); await b.repos();
    let la = await b.etat();
    ok('Ma chanson' in la.mac && Object.keys(la.mac).length === 3 && (await b.cartes())[2].nom === 'Ma chanson', `le nom tapé pendant la première garde est entier (${Object.keys(la.mac)}, ${JSON.stringify((await b.cartes())[2])})`);
    // Échap : le nom d'avant
    await b.page.clic('.pl-nommer'); await attendre(300);
    await taper('Zut');
    await b.page.frapper('Escape');
    await attendre(500);
    ok((await b.cartes())[2].nom === 'Ma chanson' && await b.page.eval(() => document.getElementById('mx-menu').matches(':popover-open')), 'Échap remet le nom, la fenêtre reste ouverte');
    // une chanson chargée sur le FM-1 pendant la saisie : Entrée n'ouvre rien, n'écrit rien
    await b.page.clic('.pl-nommer'); await attendre(300);
    await taper('Aut');
    await b.surLeFm1([[95, [1, 0]]]);
    await b.page.jusqua(() => !document.querySelector('.pl-champ'), 6000).catch(() => {});
    await attendre(300); await b.trames();
    const porte = (await b.etat()).enCours;
    await b.page.frapper('Enter', { texte: '\r' });
    await attendre(1500); await b.repos();
    ok((await b.cartes())[0].quoi === 'Ouverte' && !(await b.trames()).length && (await b.etat()).enCours === porte, `SONG 1 chargée sur le FM-1 en pleine frappe, puis Entrée : rien ne s’ouvre (${JSON.stringify(await b.cartes())})`);
    await b.page.frapper('Escape'); await attendre(300);
    await b.ouvrir();
    await b.clicPlace(3);
    // dans la liste « Sur le Mac »
    await b.retoucher(9);
    await b.page.clic('.mx-liste li[data-nom="Lune.fm1chanson.json"] .mx-renommer'); await attendre(300);
    await taper('Pleine ');
    await attendre(7500);
    await taper('lune');
    await b.page.frapper('Enter', { texte: '\r' });
    await attendre(1500); await b.repos();
    la = await b.etat();
    ok('Pleine lune' in la.mac && la.mac['Ma chanson'] === la.enCours && la.places[2] === la.enCours, `dans la liste aussi, et la garde est passée (${Object.keys(la.mac)})`);
    ok(!b.page.erreurs.length, `aucune erreur (${b.page.erreurs[0]})`);
    await b.page.fermer();
  },

  /* ---- une séquence tourne ; un KARMA sans la commande ---- */
  /* ---- une chanson = une ligne (2.8.0) : un morceau déjà sur le Mac ne fait pas un fichier de plus ---- */
  async doublons(ok) {
    const { memeMorceau } = await import('../ihm/places.js');
    const air = chanson('ABCD', { ordre: 'ABCD', graine: 1 });
    // la même, C et D échangées : « Can't Stop 2 »
    const croisee = structuredClone(air);
    [croisee.parties[2], croisee.parties[3]] = [{ ...air.parties[3], id: 4 }, { ...air.parties[2], id: 5 }];
    const [lune, travail] = [chanson('A', { bpm: 95, graine: 3 }), chanson('AB', { graine: 9 })];
    ok(memeMorceau(air, croisee) && memeMorceau(croisee, air), 'C et D échangées : le même morceau');
    ok(!memeMorceau(air, chanson('ABCD', { graine: 40 })) && !memeMorceau(lune, lune), 'un autre morceau, ou une seule boucle : non');
    // ce qui quitte le dossier (Corbeille, remplacement) est noté avec son contenu
    const suivre = (b) => b.page.eval(async () => {
      const { empreinteDe } = await import('/places.js');
      const { ctx } = window.fm1; const a = ctx.pont.appeler;
      window.essai.jete = [];
      ctx.pont.appeler = async (nom, args) => {
        if (nom === 'fichiers.corbeille' || (nom === 'fichiers.ecrire' && args.remplacer && !args.sansCorbeille)) {
          try { const c = await a('fichiers.lire', { nom: args.nom }); if (c.format === 'fm1-chanson') window.essai.jete.push(empreinteDe(c)); } catch { /* pas encore là */ }
        }
        return a(nom, args);
      };
    });
    const jete = (b) => b.page.eval(() => window.essai.jete.splice(0));
    const banc2 = async (etat, o) => { const b = await banc(etat, o); await suivre(b); await b.ouvrir(); return b; };

    // sauvée sur le FM-1 sous une autre version, puis remplacée : le fichier se met à jour, l'ancienne à la Corbeille
    let b = await banc2(await machine(SONGS, { enCours: travail, places: [null, croisee, null], fichiers: { ...enFichier('Air', air), ...enFichier('Lune', lune) } }));
    await b.mettre('Lune', 2);
    let la = await b.etat();
    ok(egal(Object.keys(la.mac).sort(), ['Air', 'Lune']) && la.mac.Air === await e(croisee) && (await jete(b)).includes(await e(air)), `version plus récente : « Air » à jour, l’ancienne à la Corbeille (${Object.keys(la.mac)}, ${await b.message()})`);
    await b.defaire();
    ok((await b.etat()).places[1] === await e(croisee), `⌘Z remet la place (${await b.message()})`);
    await b.page.fermer();

    // l'appli l'a mise dans la place, puis le fichier a été réécrit : le plus ancien passe par la Corbeille, le fichier reste
    b = await banc2(await machine(SONGS, { enCours: travail, fichiers: { ...enFichier('Air', air), ...enFichier('Lune', lune) } }));
    await b.mettre('Air', 2);
    await b.page.eval(async (f) => { await window.fm1.ctx.pont.appeler('fichiers.ecrire', { nom: 'Air.fm1chanson.json', contenu: { ...f, date: new Date().toISOString() }, remplacer: true, sansCorbeille: true }); }, enFichier('Air', croisee)['Air.fm1chanson.json']);
    await jete(b);
    await b.mettre('Lune', 2);
    la = await b.etat();
    ok(egal(Object.keys(la.mac).sort(), ['Air', 'Lune']) && la.mac.Air === await e(croisee) && (await jete(b)).includes(await e(air)), `version plus ancienne : « Air » ne bouge pas, l’ancienne est à la Corbeille (${await b.message()})`);
    ok(/L’ancienne version de « Air » est dans la Corbeille/.test(await b.message()), `et c’est dit (${await b.message()})`);
    await b.page.fermer();

    // son fichier est celui d'une autre place, et les deux diffèrent vraiment : la seule fois où l'on numérote
    b = await banc2(await machine(SONGS, { enCours: travail, places: [air, croisee, null], fichiers: { ...enFichier('Air', air), ...enFichier('Lune', lune) } }));
    await b.mettre('Lune', 2);
    la = await b.etat();
    ok(la.mac.Air === await e(air) && la.mac['Air 2'] === await e(croisee), `tenu par SONG 1 : « Air 2 » (${Object.keys(la.mac)}, ${await b.message()})`);
    await b.page.fermer();

    // la chanson en cours, sans fichier à son nom, mise dans une place : « Air » se met à jour
    b = await banc2(await machine(SONGS, { enCours: croisee, fichiers: enFichier('Air', air) }));
    await b.clicPlace(3);
    la = await b.etat();
    ok(egal(Object.keys(la.mac), ['Air']) && la.mac.Air === la.places[2] && (await jete(b)).includes(await e(air)), `mise dans une place : pas de fichier de plus (${Object.keys(la.mac)}, ${await b.message()})`);
    await b.defaire();
    ok((await b.etat()).places[2] === null, '⌘Z vide la place');
    await b.page.fermer();

    // importer une chanson déjà là : une question
    const importer = async (b, titre, c) => {
      await b.page.eval(async (f) => { const { ctx } = window.fm1; const r = await ctx.pont.appeler('fichiers.ecrire', { nom: 'Air.fm1chanson.json', contenu: f }); ctx.morceaux.recevoir(r.nom); }, enFichier(titre, c)[`${titre}.fm1chanson.json`]);
      await b.page.jusqua(() => document.querySelector('dialog.confirmation[open]'), 10000);
    };
    for (const [reponse, noms] of [['non', ['Air', 'Air 2']], ['oui', ['Air']]]) {
      b = await banc2(await machine(SONGS, { enCours: travail, fichiers: enFichier('Air', air) }));
      await importer(b, 'Air', croisee);
      ok(await b.question() === '« Air » est déjà sur le Mac', `import : une question (${await b.question()})`);
      const boutons = await b.page.eval(() => [...document.querySelectorAll('dialog.confirmation[open] button')].map((x) => x.textContent));
      ok(egal(boutons, ['Garder les deux', 'Remplacer']), `ses deux réponses (${boutons})`);
      await b.page.clic(`dialog.confirmation[open] button[value="${reponse}"]`); await b.repos(); await attendre(500);
      la = await b.etat();
      ok(egal(Object.keys(la.mac).sort(), noms) && Object.values(la.mac).includes(await e(croisee)), `${reponse} : ${Object.keys(la.mac)}`);
      if (reponse === 'oui') ok((await jete(b)).includes(await e(air)), 'l’ancienne à la Corbeille');
      ok(!b.page.erreurs.length, `aucune erreur (${b.page.erreurs[0]})`);
      await b.page.fermer();
    }
  },

  /* ---- les doublons déjà sur le Mac : un bouton, qui dit ce qu'il garde ---- */
  async reunir(ok) {
    const air = chanson('ABCD', { ordre: 'ABCD', graine: 1 });
    const croisee = structuredClone(air);
    [croisee.parties[2], croisee.parties[3]] = [{ ...air.parties[3], id: 4 }, { ...air.parties[2], id: 5 }];
    const [autre, travail] = [chanson('ABCD', { bpm: 95, graine: 40 }), chanson('AB', { graine: 9 })];
    const daté = (nom, c, jour) => { const f = enFichier(nom, c); Object.values(f)[0].date = `2026-12-${jour}T10:00:00.000Z`; return f; };
    const fichiers = () => ({ ...daté('Air', air, '20'), ...daté('Air 2', croisee, '30'), ...daté('Air 3', autre, '31') });
    const bouton = (b) => b.page.eval(() => { const x = document.querySelector('.mx-reunir'); return x.checkVisibility() ? x.textContent : null; });
    let b = await banc(await machine(SONGS, { enCours: travail, fichiers: fichiers() }));
    await b.ouvrir();
    ok(await bouton(b) === 'Réunir 1 doublon', `le bouton (${await bouton(b)})`);
    await b.image('r-avant');
    await b.page.clic('.mx-reunir'); await attendre(300);
    const texte = await b.page.eval(() => document.querySelector('dialog.confirmation[open] p').textContent);
    ok(texte === 'Gardée : « Air 2 », sous le nom « Air » ; à la Corbeille du Mac : « Air ».', `il dit d’abord (${texte})`);
    await b.image('r-question');
    await b.page.clic('dialog.confirmation[open] button[value="non"]'); await b.repos();
    ok(Object.keys((await b.etat()).mac).length === 3, 'annuler : rien ne bouge');
    await b.page.clic('.mx-reunir'); await attendre(300);
    await b.page.clic('dialog.confirmation[open] button[value="oui"]'); await b.repos(); await attendre(9000); await b.repos();
    let la = await b.etat();
    ok(egal(Object.keys(la.mac).sort(), ['Air', 'Air 3']) && la.mac.Air === await e(croisee) && la.mac['Air 3'] === await e(autre), `réunis, la garde ne recrée rien (${Object.keys(la.mac)}, ${await b.message()})`);
    ok(await bouton(b) === null, 'plus de bouton');
    ok(!b.page.erreurs.length, `aucune erreur (${b.page.erreurs[0]})`);
    await b.page.fermer();

    // celle qui est dans une place est gardée, même plus ancienne ; son nom la suit
    b = await banc(await machine(SONGS, { enCours: travail, places: [null, air, null], fichiers: fichiers() }));
    await b.ouvrir();
    await b.page.clic('.mx-reunir'); await attendre(300);
    await b.page.clic('dialog.confirmation[open] button[value="oui"]'); await b.repos();
    la = await b.etat();
    ok(egal(Object.keys(la.mac).sort(), ['Air', 'Air 3']) && la.mac.Air === await e(air) && (await b.cartes())[1].nom === 'Air', `la place garde la sienne (${Object.keys(la.mac)}, ${JSON.stringify(await b.cartes())})`);
    await b.page.fermer();

    // les deux dans des places : on n'y touche pas
    b = await banc(await machine(SONGS, { enCours: travail, places: [air, croisee, null], fichiers: fichiers() }));
    await b.ouvrir();
    ok(await bouton(b) === null, `deux dans des places : pas de bouton (${await bouton(b)})`);
    ok(!b.page.erreurs.length, `aucune erreur (${b.page.erreurs[0]})`);
    await b.page.fermer();
  },

  /* ---- « Déplacer sur le Mac » : la place se libère, la chanson est sur le Mac ---- */
  async deplacer(ok) {
    const [x, y] = [chanson('AB', { graine: 1 }), chanson('A', { bpm: 95, graine: 2 })];
    const b = await banc(await machine(SONGS, { enCours: x, places: [x, y, null], fichiers: { ...enFichier('Démo', x), ...enFichier('Lune', y) } }));
    await b.ouvrir();
    const avant = await b.etat();
    const boutons = await b.page.eval(() => [...document.querySelectorAll('.pl-place')].map((li) => [li.querySelector('.pl-vider')?.textContent ?? null, Boolean(li.querySelector('.pt-bouton'))]));
    ok(egal(boutons, [['Déplacer sur le Mac', false], ['Déplacer sur le Mac', false], [null, false]]), `un bouton par place occupée, plus de « … » (${JSON.stringify(boutons)})`);
    ok(!/slot/i.test(await b.page.eval(() => document.body.textContent)), 'jamais « slot »');
    await b.image('v-places');
    await b.page.clic('.pl-place[data-place="2"] .pl-vider'); await b.repos();
    let la = await b.etat();
    ok(la.places[1] === null && la.enCours === avant.enCours && (await b.cartes())[0].quoi === 'Ouverte' && la.mac.Lune === avant.places[1], `place fermée : libre, sans l’ouvrir (${await b.message()})`);
    ok(/SONG 2 est libre\. « Lune » est sur le Mac\./.test(await b.message()), `le message (${await b.message()})`);
    await b.defaire();
    ok(pareil(await b.etat(), avant), `⌘Z la remet (${await b.message()})`);
    await b.page.clic('.pl-place[data-place="1"] .pl-vider'); await b.repos();
    la = await b.etat();
    ok(la.places[0] === null && la.enCours !== avant.enCours && Object.values(la.mac).includes(avant.enCours), `place ouverte : libre, la chanson est sur le Mac (${await b.message()})`);
    ok(/SONG 1 est libre\. « Démo » est sur le Mac\. Ta boucle repart à zéro : ⌘Z remet tout\./.test(await b.message()), `le message (${await b.message()})`);
    await b.defaire();
    await attendre(9000); await b.repos();
    la = await b.etat();
    ok(pareil(la, avant), `⌘Z remet tout (${JSON.stringify([avant, la])} ${await b.message()})`);
    ok(!b.page.erreurs.length, `aucune erreur (${b.page.erreurs[0]})`);
    await b.page.fermer();
  },

  async refus(ok) {
    const [x, y] = [chanson('AB', { graine: 1 }), chanson('A', { bpm: 95, graine: 2 })];
    let b = await banc(await machine(SONGS, { enCours: x, places: [x, y, null], fichiers: enFichier('Démo', x) }));
    await b.ouvrir();
    const avant = await b.etat();
    await b.page.eval(() => window.fm1.ctx.pont.jumeau.sysex(95, [4, 1]));
    await attendre(900);
    await b.page.clic('.pl-corps[data-place="2"]');
    await attendre(500);
    ok(/^Le FM-1 joue\. L’arrêter et ouvrir/.test(await b.question() ?? ''), `en lecture : une question (${await b.question()})`);
    await b.page.clic('dialog.confirmation[open] button[value="non"]'); await b.repos();
    ok(egal((await b.etat()).places, avant.places) && await b.page.eval(() => window.fm1.ctx.karma.enLecture()), 'non : rien ne bouge, elle joue encore');
    await b.page.clic('.pl-corps[data-place="2"]'); await attendre(500);
    await b.page.clic('dialog.confirmation[open] button[value="oui"]'); await b.repos();
    ok((await b.etat()).enCours === avant.places[1], `oui : arrêtée puis ouverte (${await b.message()})`);
    await b.page.fermer();
    // un KARMA qui n'ouvre pas ses places : la fenêtre d'avant, avec une ligne qui le dit
    b = await banc(await machine(SONGS, { enCours: x, fichiers: enFichier('Démo', x) }), { sans: true });
    await b.ouvrir();
    const la = await b.page.eval(() => ({
      mot: document.querySelector('.pl-mot').textContent, places: document.querySelectorAll('.pl-place').length, garder: document.querySelector('.mx-garder').checkVisibility(),
      charger: document.querySelector('.mx-charger')?.checkVisibility(), play: [...document.querySelectorAll('.pl-jouer')].some((p) => p.checkVisibility()), barre: document.querySelector('.btn.lecture').textContent, ecouter: document.querySelector('.ch-ecouter').checkVisibility(),
    }));
    ok(/après la mise à jour de KARMA/.test(la.mot) && !la.places && la.garder && la.charger && !la.play && la.ecouter && la.barre === '▶ Lecture', `KARMA sans les places : comme avant, et c’est dit (${JSON.stringify(la)})`);
    await b.image('c-karma-pas-a-jour');
    await b.retoucher(5); await attendre(7000);
    ok(!(await b.ecrits()).some((n) => /chanson/.test(n)), 'et rien ne se garde tout seul');
    ok(!b.page.erreurs.length, `aucune erreur (${b.page.erreurs[0]})`);
    await b.page.fermer();
  },
};

const voulues = process.argv.slice(2).filter((p) => PARTIES[p]);
await Promise.all((voulues.length ? voulues : Object.keys(PARTIES)).map(async (nom) => {
  const debut = Date.now();
  try { await PARTIES[nom](verificateur(nom)); } catch (x) { rates.push(`${nom} : ${x.stack.split('\n').slice(0, 4).join(' | ')}`); }
  comptes[nom] += ` (${Math.round((Date.now() - debut) / 1000)} s)`;
}));
for (const p of ouvertes) await p.fermer();
for (const r of rates) console.log(`✗   ${r}`);
console.log(JSON.stringify(comptes), `${rates.length} ratés`);
process.exit(rates.length ? 1 : 0);
