// SPDX-License-Identifier: GPL-3.0-only
// Le bouton Random. Deux parties : les tirages en nombre, rejoués et mesurés dans le firmware simulé (node seul), puis
// le bouton dans l'écran (Chromium sans tête). node essais/hasard.mjs [tirages [karma.wasm | karma-3.2.wasm] | ecran]
import { readFile } from 'node:fs/promises';
import { creerLabo } from '../ihm/jumeau/labo.js';
import { tirer, REGLAGES_DU_SON } from '../ihm/jumeau/tirage.js';
import { jeuDe } from '../ihm/hasard.js';
import { MOTEURS } from '../ihm/catalogue.js';
import { ouvrir } from './navigateur.mjs';

const [, , partie, seul, serie = 0] = process.argv;         // série : d'autres tirages que ceux de tous les jours
let [ok, ko] = [0, 0];
const verifier = (vrai, quoi) => { if (vrai) ok++; else { ko++; console.log(`✗   ${quoi}`); } };
const graine = (n) => () => { n = (n + 0x6D2B79F5) | 0; let t = Math.imul(n ^ (n >>> 15), 1 | n); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32; };
const PISTES = [[0, 'ACID'], [0, 'JUNO'], [1, 'ELEMENTS'], [2, 'PLAITS']];

async function tirages() {
  for (const wasm of ['karma.wasm', 'karma-3.2.wasm'].filter((w) => !seul || w === seul)) {
    const octets = await readFile(new URL(`../ihm/jumeau/${wasm}`, import.meta.url));
    const [labo, juge] = [await creerLabo(octets), await creerLabo(octets)];          // le juge : un autre firmware, neuf
    for (const [piste, nom] of PISTES) {
      const numero = labo.moteurs()[nom];
      const presets = MOTEURS[nom].sons.map((s) => s.brut);
      const alea = graine(Number(serie) * 1000 + piste * 100 + numero);
      const params = Array(71).fill(0);
      params[44] = 40;
      let evite = [];
      const [vus, essais, bornes] = [[], [], []];
      for (let i = 0; i < 80; i++) {
        const jeu = [{ notes: [36, 43, 48], duree: 120 }, { notes: [60, 64, 67], duree: 400 }, { notes: [72], duree: 250 }][i % 3];
        const r = tirer(labo, { piste, moteur: numero, nom, presets, params: [...params], evite, ...jeu }, alea);
        essais.push(r.essais);
        const dehors = Object.entries(r.son).filter(([id, v]) => {
          const p = [1, 2, 3, 4, 9, 11, 12, 16].includes(Number(id)) || id >= 64 ? [0, 127] : id === '63' ? [0, 23] : [-64, 127];
          return !REGLAGES_DU_SON.includes(Number(id)) || !Number.isInteger(v) || v < p[0] || v > p[1];
        });
        if (dehors.length) bornes.push(dehors);
        const e = juge.ecouter(piste, numero, { 28: 0, 37: 0, 38: 0, 41: 0, 42: 0, 43: 0, 44: 40, ...r.son }, jeu);
        vus.push({ son: r.son, modele: r.modele, bas: Math.min(...e.map((x) => x.niveau)), sature: Math.max(...e.map((x) => x.sature)), traine: e.some((x) => x.queue > x.niveau - 12) });
        for (const id in r.son) params[id] = r.son[id];
        if (r.modele !== null) evite = [r.modele, ...evite].slice(0, nom === 'PLAITS' ? 5 : 2);
      }
      const dit = `${nom} (${wasm})`;
      verifier(!bornes.length, `${dit} : réglages du son seulement, dans leurs bornes ${JSON.stringify(bornes[0])}`);
      // Un archet, un rebond ou un patch DX ne part jamais deux fois pareil : le juge peut en entendre un ou deux de travers.
      const [faibles, satures] = [vus.filter((v) => v.bas < -26), vus.filter((v) => v.sature > 0.01)];
      verifier(!vus.some((v) => v.bas < -32) && faibles.length <= 2, `${dit} : aucun muet, deux discrets au plus (${faibles.map((v) => `modèle ${v.modele} à ${v.bas.toFixed(1)} dB`)})`);
      verifier(!vus.some((v) => v.sature > 0.05) && satures.length <= 2, `${dit} : aucun saturé, deux un peu forts au plus (${satures.map((v) => `modèle ${v.modele}, ${(v.sature * 100).toFixed(1)} %`)})`);
      verifier(!vus.some((v) => v.traine), `${dit} : tous s’éteignent (${vus.filter((v) => v.traine).length} sur 80)`);
      verifier(!essais.some((n) => n > 30), `${dit} : jamais à court (${Math.max(...essais)} essais au plus)`);
      verifier(new Set(vus.map((v) => JSON.stringify(v.son))).size === 80, `${dit} : quatre-vingts sons différents`);
      if (vus[0].modele !== null) {
        verifier(vus.every((v, i) => !i || v.modele !== vus[i - 1].modele), `${dit} : jamais deux fois de suite le même modèle`);
        verifier(new Set(vus.map((v) => v.modele)).size >= (nom === 'PLAITS' ? 14 : 5), `${dit} : tous les modèles sortent (${new Set(vus.map((v) => v.modele)).size})`);
        if (nom === 'PLAITS') verifier(!vus.some((v) => [0, 4, 18, 19, 20, 21, 22, 23].includes(v.modele)), `${dit} : ni FOLD, ni bruit, ni percussion, ni voix, ni accord tout fait`);
      }
      console.log(`${dit.padEnd(26)} ${essais.reduce((a, b) => a + b)} essais pour 80 sons`);
    }
  }
  // Ce que le tirage écoute : les notes et la durée de la séquence.
  const p = (pas, div = 2, gate = 64) => ({ params: Object.assign(Array(71).fill(0), { 29: pas.length, 30: div, 32: gate }), pas });
  const n = (...notes) => ({ temps: 'note', notes });
  const [v, l] = [{ temps: 'silence', notes: [] }, { temps: 'liaison', notes: [] }];
  verifier(JSON.stringify(jeuDe(p([v, v]), 120)) === '{"notes":[48,60,67],"duree":400}', 'sans séquence : do 3, do 4, sol 4');
  verifier(JSON.stringify(jeuDe(p([n(40), v, n(50, 60), n(45), n(70)]), 120).notes) === '[40,50,70]', 'séquence : la plus basse, celle du milieu, la plus haute');
  verifier(Math.abs(jeuDe(p([n(40), l, l, l]), 120).duree - (3 + 64 / 127) * 125) < 1, 'une note tenue sur quatre pas : sa vraie durée');
  verifier(jeuDe(p([n(40), v]), 240).duree === 110, 'notes très courtes : 110 ms au moins');
}

async function ecran() {
  const page = await ouvrir({ largeur: 1440, hauteur: 900 });
  const attendre = (ms) => new Promise((r) => setTimeout(r, ms));
  await page.aller('?jumeau');
  await page.eval(async () => { while (!window.pretPourCapture) await new Promise((r) => setTimeout(r, 50)); });
  const machine = () => page.eval(async () => {
    const { karma: k } = window.fm1.ctx;
    await k.vider();
    await k.relire();
    return { params: k.etat.pistes.map((p) => [...p.params]), pas: JSON.stringify(k.etat.pistes.map((p) => p.pas)), globaux: k.etat.globaux.filter((_, i) => i !== 15), sel: k.etat.selection };
  });
  const attendreHistoire = (libelle) => page.jusqua((x) => window.fm1.ctx.histoire.dernier === x, 8000, libelle);
  const nom = (t) => page.eval((x) => document.querySelector(`.pistes [data-piste="${x}"] .son b`).textContent, t);
  const ecarts = (a, b, t) => a.params[t].flatMap((v, id) => (v !== b.params[t][id] ? [id] : []));
  await page.eval(async () => {
    const { karma: k } = window.fm1.ctx;
    for (const i of [0, 4, 7]) await k.reglerPas(0, i, { notes: [48 + i], temps: 'note' });
    await k.vider();
  });
  for (const t of [0, 1, 2]) {
    const [avant, titre] = [await machine(), await nom(t)];
    await page.clic(`.pistes [data-piste="${t}"] .de`);
    await attendreHistoire(`Son au hasard, piste ${t + 1}`);
    await attendre(300);
    const apres = await machine();
    const change = ecarts(avant, apres, t);
    verifier(change.length > 3 && change.every((id) => REGLAGES_DU_SON.includes(id)), `piste ${t + 1} : le son change, lui seul (${change})`);
    verifier([0, 1, 2, 3].filter((x) => x !== t).every((x) => !ecarts(avant, apres, x).length) && avant.pas === apres.pas && String(avant.globaux) === String(apres.globaux) && avant.sel === apres.sel, `piste ${t + 1} : autres pistes, séquences, réglages généraux et piste choisie intacts`);
    verifier(await nom(t) === 'Au hasard', `piste ${t + 1} : le nom le dit (${await nom(t)})`);
    await page.eval(() => window.fm1.ctx.histoire.annuler());
    await attendre(300);
    verifier(!ecarts(avant, await machine(), t).length && await nom(t) === titre, `piste ${t + 1} : ⌘Z remet le son et son nom (${await nom(t)})`);
    await page.eval(() => window.fm1.ctx.histoire.refaire());
    await attendre(300);
    verifier(!ecarts(apres, await machine(), t).length && await nom(t) === 'Au hasard', `piste ${t + 1} : ⇧⌘Z le rend`);
  }
  // la flèche : un son d'usine, tel quel
  await page.clic('.pistes [data-piste="1"] .fleche:nth-of-type(4)').catch(() => page.eval(() => document.querySelectorAll('.pistes [data-piste="1"] .fleche')[1].click()));
  await attendre(900);
  verifier(await nom(1) !== 'Au hasard', `son suivant après un Random : son d’usine (${await nom(1)})`);
  // la batterie : un autre kit, jamais un kit de l'utilisateur
  const kits = [];
  for (let i = 0; i < 12; i++) {
    await page.clic('.pistes [data-piste="3"] .de');
    await attendre(220);
    kits.push((await machine()).params[3][63]);
  }
  verifier(kits.every((k, i) => k < 37 && k !== kits[i - 1]) && new Set(kits.slice(0, 10)).size === 10, `batterie : dix kits différents, aucun des siens (${kits})`);
  // quatre clics d'affilée : rien de perdu ni de mélangé, le dernier son est entier
  const avant = await machine();
  for (let i = 0; i < 4; i++) await page.clic('.pistes [data-piste="2"] .de');
  await attendre(2500);
  verifier(ecarts(avant, await machine(), 2).every((id) => REGLAGES_DU_SON.includes(id)), 'quatre clics d’affilée : le son seul');
  verifier(await page.eval(() => !document.querySelector('#messages .erreur')), 'aucun message d’erreur');
  // en lecture
  await page.eval(() => window.fm1.ctx.lecture.basculer());
  await attendre(700);
  await page.clic('.pistes [data-piste="0"] .de');
  await attendre(900);
  verifier(await page.eval(() => window.fm1.ctx.karma.etat.transport.joue), 'en lecture : elle continue');
  verifier(await page.eval(() => document.querySelector('.pistes [data-piste="0"] .de').getAttribute('aria-label')) === 'Random : un son au hasard, piste 1', 'le bouton dit ce qu’il fait');
  await page.fermer();
}

if (partie !== 'ecran') await tirages();
if (partie !== 'tirages') await ecran();
console.log(`\n${ok} réussis, ${ko} ratés`);
process.exit(ko ? 1 : 0);
