// SPDX-License-Identifier: GPL-3.0-only
// L'écran simulé suit la machine (ihm/jumeau/miroir.js), et une restauration faite se dit faite (sauvegardes.js) :
//   node essais/miroir.mjs [partie…]
// La preuve est relue dans la mémoire du dessin (ctx.jumeau), comparée à celle de la « machine » (pont.jumeau).
import { fileURLToPath } from 'node:url';
import { chanson, machine } from './chansons.mjs';

// avant de charger navigateur.mjs, qui sert ce KARMA à la page
process.env.KARMA_WASM = process.env.KARMA_SONGS || fileURLToPath(new URL('../ihm/jumeau/karma-3.2.wasm', import.meta.url));
const { SONGS } = await import('./wasm.mjs');
const { ouvrir } = await import('./navigateur.mjs');
const attendre = (ms) => new Promise((r) => setTimeout(r, ms));

const ouvertes = new Set();
// SONG 1 : x. SONG 2 : mêmes boucles A et B, autre contenu et autre ordre. SONG 3 : x dans un autre ordre.
const X = chanson('AB', { ordre: 'AB', graine: 1 });
const Y = chanson('AB', { ordre: 'BA', graine: 4, bpm: 95 });
const Z = chanson('AB', { ordre: 'ABBA', graine: 1 });

async function banc() {
  const page = await ouvrir();
  ouvertes.add(page);
  const etat = await machine(SONGS, { enCours: X, places: [X, Y, Z] });
  await page.cdp('Page.addScriptToEvaluateOnNewDocument', { source: `{
    const vrai = window.fetch; const etat = ${JSON.stringify(JSON.stringify(etat))};
    window.fetch = (u, ...x) => (String(u).endsWith('/essai.json') ? Promise.resolve(new Response(etat)) : vrai(u, ...x));
  }` });
  await page.aller('?jumeau&sauvegarde=/essai.json');
  await page.jusqua(() => window.fm1?.ctx.karma.etat.pret, 30000);
  await page.eval(async () => {
    const { lireObjets, restaurerObjets } = await import('/karma.js');
    const { ctx } = window.fm1;
    const machineBrute = ctx.pont.jumeau.sysex;            // ce que l'essai lit ne compte pas
    const dessinBrut = ctx.jumeau.sysex;
    const lire = async (sysex) => (await lireObjets((c, a) => sysex(c, a), { objets: [1, 2, 3, 4, 5] })).map((o) => `${o.id}:${o.len}:${o.crc}`);
    const e = window.essai = {
      listes: 0, lues: 0, ecrites: 0, enLecture: 0, comparaisons: 0, rater: 0, debrancher: false,
      async ecart() {
        const m = await lire(machineBrute);
        const d = await lire(dessinBrut);
        return m.filter((x) => !d.includes(x));
      },
      // un projet écrit sur la machine sans qu'elle le dise
      async ecrire(id, objet) {
        const la = await lireObjets(machineBrute, { objets: [0, 1] });
        await restaurerObjets(machineBrute, { format: 'sloop-backup', version: 1, objects: [...la, { ...objet, id }] }, { objets: [id] });
      },
      zero() { e.listes = e.lues = e.ecrites = e.enLecture = e.comparaisons = 0; },
    };
    ctx.pont.jumeau.sysex = (c, a = []) => {
      if (c === 34) e.listes++;
      if (c === 35 && a[0] >= 1 && a[0] <= 5) e.lues++;
      if ((c === 34 || c === 35) && ctx.karma.etat.transport.joue) e.enLecture++;
      return machineBrute(c, a);
    };
    ctx.jumeau.sysex = (c, a) => { if (c === 36) e.ecrites++; return dessinBrut(c, a); };
    // les lectures du dessin : celles des seuls objets 1 à 5 (réponses perdues, débranchement)
    const brut = ctx.karma.lireObjets.bind(ctx.karma);
    ctx.karma.lireObjets = (o) => {
      if (!o?.objets?.every((id) => id >= 1 && id <= 5)) return brut(o);
      e.comparaisons++;
      if (e.debrancher) { e.debrancher = false; ctx.pont.simuler.brancher(false); }
      if (e.rater > 0) { e.rater--; return Promise.reject(new Error('réponse perdue')); }
      return brut(o);
    };
  });
  await attendre(1500);
  const b = {
    page,
    ecart: () => page.eval(() => window.essai.ecart()),
    // l'écart une fois le dessin à jour, ou celui qui reste après `ms`
    async suivi(ms = 6000) {
      const fin = Date.now() + ms;
      let reste = await b.ecart();
      while (reste.length && Date.now() < fin) { await attendre(250); reste = await b.ecart(); }
      return reste;
    },
    ouvrir: (k) => page.eval((n) => window.fm1.ctx.karma.chargerPlace(n), k),
    relire: () => page.eval(() => window.fm1.ctx.karma.relire()),
    compte: () => page.eval(() => ({ ...window.essai, ecart: undefined, ecrire: undefined, zero: undefined })),
    zero: () => page.eval(() => window.essai.zero()),
    async fermer(ok) {
      ok(!page.erreurs.filter((x) => !/réponse perdue/.test(x)).length, `aucune erreur (${page.erreurs[0]})`);
      ouvertes.delete(page);
      await page.fermer();
    },
  };
  return b;
}

const comptes = {};
const rates = [];
function verificateur(partie) {
  comptes[partie] = 0;
  return (vrai, quoi) => { if (vrai) comptes[partie]++; else rates.push(`${partie} : ${quoi}`); };
}

/* ---- la fenêtre des sauvegardes : une version gardée, puis restaurée pendant qu'une relecture échoue ---- */
async function restauration(ok, casser) {
  const b = await banc();
  const { page } = b;
  await page.clic('.sv-sauver');
  await page.jusqua(async () => (await window.fm1.ctx.pont.appeler('fichiers.lister')).length > 0, 20000);
  await attendre(500);
  const nom = await page.eval(async () => (await window.fm1.ctx.pont.appeler('fichiers.lister'))[0].nom);
  await b.ouvrir(1);
  await page.clic('.sv-voir');
  const li = `.sv-liste li[data-nom="${nom}"]`;
  await page.jusqua((s) => document.querySelector(`${s} .sv-diff`)?.textContent.startsWith('Diffère'), 20000, li);
  await page.eval((quoi) => {
    const { ctx } = window.fm1;
    window.dits = [];
    window.etats = [];
    const etat = document.querySelector('.sv-etat');
    // chaque texte posé, même remplacé dans la foulée
    new MutationObserver((l) => { for (const m of l) for (const n of m.addedNodes) window.etats.push(n.textContent); }).observe(etat, { childList: true });
    const dire = ctx.dire;
    ctx.dire = (...x) => {
      window.dits.push(x[0]);
      // à partir d'ici, la machine est restaurée : seules les relectures d'après échouent
      if (String(x[0]).startsWith('Restauré') && quoi === 'liste') {
        const appeler = ctx.pont.appeler;
        ctx.pont.appeler = (n, a) => (n === 'fichiers.lister' ? Promise.reject(new Error('dossier illisible')) : appeler(n, a));
      }
      if (String(x[0]).startsWith('Restauré') && quoi === 'machine') ctx.karma.lireObjets = () => Promise.reject(new Error('mémoire illisible'));
      return dire.apply(ctx, x);
    };
    if (quoi === 'globaux') ctx.karma.relireGlobaux = () => Promise.reject(new Error('réglages illisibles'));
  }, casser);
  await page.clic(`${li} .sv-restaurer`);
  await page.clic(`${li} .sv-go`);
  await page.jusqua(() => document.querySelector('dialog.confirmation[open] button[value="oui"]') !== null);
  await page.clic('dialog.confirmation[open] button[value="oui"]');
  await page.jusqua(() => !document.querySelector('.sv-fermer').disabled && window.etats.some((x) => /Restauration terminée|illisible/.test(x)), 60000);
  await attendre(1500);
  const la = await page.eval(() => ({ dits: window.dits, etats: window.etats, etat: document.querySelector('.sv-etat').textContent, liste: document.querySelector('.sv-liste').textContent }));
  ok(la.dits.some((x) => String(x).startsWith('Restauré')), `« Restauré » est dit (${JSON.stringify(la.dits)})`);
  ok(la.etats.some((x) => x.startsWith('Restauration terminée')), `la fenêtre le dit aussi (${JSON.stringify(la.etats)})`);
  // lirePresent() signale lui-même son échec : là, on vérifie seulement que la restauration reste dite faite
  if (casser !== 'machine') ok(/illisible/.test(la.etat), `et l’échec de relecture est dit en dernier (${la.etat})`);
  if (casser !== 'liste') ok(la.liste.includes('Avant restauration'), 'la liste est à jour');
  page.erreurs.length = 0;
  await b.fermer(ok);
}

const PARTIES = {
  /* ---- une autre chanson aux mêmes boucles, puis retour, puis un autre ordre seul ---- */
  async chansons(ok) {
    const b = await banc();
    let r = await b.suivi();
    ok(!r.length, `à l’ouverture : le dessin porte la machine (${r})`);
    await b.ouvrir(1); r = await b.suivi(); ok(!r.length, `autre chanson, mêmes A et B : boucles et ordre suivis (restent ${r})`);
    await b.ouvrir(0); r = await b.suivi(); ok(!r.length, `retour à la première (restent ${r})`);
    await attendre(1500); await b.zero();
    await b.ouvrir(2); r = await b.suivi(); ok(!r.length, `mêmes boucles, autre ordre (restent ${r})`);
    await b.fermer(ok);
  },

  async rien(ok) {
    const b = await banc();
    await b.suivi();
    await attendre(1500); await b.zero();
    await b.relire(); await attendre(2000);
    const c = await b.compte();
    ok(c.comparaisons === 1 && !c.lues && !c.ecrites, `rien ne diffère : une liste, aucun objet relu ni récrit (${JSON.stringify(c)})`);
    await b.fermer(ok);
  },

  /* ---- un changement vu pendant la lecture ---- */
  async lecture(ok) {
    const b = await banc();
    await b.suivi();
    await b.page.eval((o) => window.essai.ecrire(3, o), Y.parties[1]);
    await b.page.eval(() => window.fm1.ctx.pont.jumeau.sysex(95, [4, 1]));
    await b.page.jusqua(() => window.fm1.ctx.karma.etat.transport.joue && window.fm1.ctx.miroir.joue, 5000);
    await b.zero();
    await b.relire(); await attendre(2000);
    let c = await b.compte();
    ok(!c.comparaisons && !c.enLecture && !c.ecrites, `en lecture : la mémoire n’est pas lue (${JSON.stringify(c)})`);
    await b.page.eval(() => window.fm1.ctx.pont.jumeau.sysex(95, [4, 0]));
    const r = await b.suivi(); c = await b.compte();
    ok(!r.length && !c.enLecture, `à l’arrêt : recopié (restent ${r})`);
    await b.fermer(ok);
  },

  /* ---- lecture ratée : reprise seule, une fois ---- */
  async reprise(ok) {
    const b = await banc();
    await b.suivi();
    await b.page.eval(() => { window.essai.rater = 1; });
    await b.page.eval((o) => window.essai.ecrire(4, o), Y.parties[0]);
    await b.relire();
    const r = await b.suivi(8000);
    ok(!r.length, `une réponse perdue : reprise seule (restent ${r})`);
    await b.fermer(ok);
  },

  /* ---- les deux essais ratent : refait au changement suivant ---- */
  async suivant(ok) {
    const b = await banc();
    await b.suivi();
    await b.zero();
    await b.page.eval(() => { window.essai.rater = 99; });
    await b.page.eval((o) => window.essai.ecrire(4, o), Y.parties[0]);
    await b.relire(); await attendre(5000);
    const c = await b.compte();
    ok(c.comparaisons === 2 && (await b.ecart()).length, `raté : une seule reprise (${c.comparaisons} essais)`);
    await b.page.eval(() => { window.essai.rater = 0; });
    await b.relire();
    const r = await b.suivi();
    ok(!r.length, `au changement suivant : recopié (restent ${r})`);
    await b.fermer(ok);
  },

  async debranche(ok) {
    const b = await banc();
    await b.suivi();
    await b.page.eval((o) => window.essai.ecrire(4, o), Y.parties[0]);
    await b.page.eval(() => { window.essai.debrancher = true; });
    await b.relire().catch(() => {}); await attendre(3000);
    await b.page.eval(() => window.fm1.ctx.pont.simuler.brancher(true));
    await b.page.jusqua(() => window.fm1.ctx.karma.etat.pret, 30000);
    const r = await b.suivi();
    ok(!r.length, `débranché en pleine comparaison, rebranché : à jour (restent ${r})`);
    b.page.erreurs.length = 0;
    await b.fermer(ok);
  },

  globaux: (ok) => restauration(ok, 'globaux'),
  liste: (ok) => restauration(ok, 'liste'),
  machine: (ok) => restauration(ok, 'machine'),
};

const voulues = process.argv.slice(2).filter((p) => PARTIES[p]);
for (const nom of voulues.length ? voulues : Object.keys(PARTIES)) {
  const debut = Date.now();
  try { await PARTIES[nom](verificateur(nom)); } catch (x) { rates.push(`${nom} : ${x.stack.split('\n').slice(0, 4).join(' | ')}`); }
  for (const p of ouvertes) { ouvertes.delete(p); await p.fermer(); }
  comptes[nom] += ` (${Math.round((Date.now() - debut) / 1000)} s)`;
}
for (const r of rates) console.log(`✗   ${r}`);
console.log(JSON.stringify(comptes), `${rates.length} ratés`);
process.exit(rates.length ? 1 : 0);
