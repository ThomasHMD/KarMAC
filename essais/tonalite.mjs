// Essai de la tonalité et de l'import / export, contre le jumeau (jamais la vraie machine) : node essais/tonalite.mjs
// Parties indépendantes, en parallèle : la matrice 12 toniques × 16 gammes (sans navigateur), le menu à la souris
// dans un Chromium sans tête (avec et sans générateur, transposition, annulations), les fichiers, les tailles.
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const PARTIES = ['matrice1', 'matrice2', 'matrice3', 'matrice4', 'gammes', 'generateurs', 'acid', 'menu', 'fichiers', 'tailles'];
const partie = process.argv[2];
if (!partie) {
  const debut = Date.now();
  const sorties = await Promise.all(PARTIES.map((p) => new Promise((resoudre) => {
    const fils = spawn(process.execPath, [fileURLToPath(import.meta.url), p], { stdio: ['ignore', 'pipe', 'inherit'] });
    let texte = '';
    fils.stdout.on('data', (d) => { texte += d; });
    fils.on('close', () => {
      try { resoudre(JSON.parse(texte.trim().split('\n').at(-1))); } catch { resoudre({ comptes: [[p, { ok: 0, ko: 1 }]], rates: [`${p} : partie interrompue`] }); }
    });
  })));
  let ok = 0;
  let ko = 0;
  for (const [nom, c] of sorties.flatMap((x) => x.comptes)) {
    console.log(`${c.ko ? 'KO' : 'ok'}  ${nom.padEnd(28)} ${c.ok} / ${c.ok + c.ko}`);
    ok += c.ok;
    ko += c.ko;
  }
  for (const r of sorties.flatMap((x) => x.rates)) console.log(`✗   ${r}`);
  console.log(`\n${ok} réussis, ${ko} ratés (${Math.round((Date.now() - debut) / 1000)} s)`);
  process.exit(ko ? 1 : 0);
}

const comptes = new Map();
const rates = [];
let groupe = '';
const titre = (t) => { groupe = t; comptes.set(t, { ok: 0, ko: 0 }); };
function verifier(condition, quoi) {
  if (condition) comptes.get(groupe).ok++;
  else { comptes.get(groupe).ko++; rates.push(`${groupe} : ${quoi}`); }
}
const attendre = (ms) => new Promise((r) => setTimeout(r, ms));
const egal = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const rendre = () => { console.log(JSON.stringify({ comptes: [...comptes], rates })); };

// Les notes de chaque gamme, recopiées des masques de seq.c (et non de l'appli : sinon l'essai se vérifie lui-même).
const MASQUES = [
  [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11], [0, 2, 4, 5, 7, 9, 11], [0, 2, 3, 5, 7, 8, 10], [0, 2, 3, 5, 7, 9, 10],
  [0, 2, 4, 5, 7, 9, 10], [0, 2, 4, 7, 9], [0, 3, 5, 7, 10], [0, 2, 3, 5, 7, 8, 11], [0, 1, 3, 5, 7, 8, 10],
  [0, 2, 4, 6, 7, 9, 11], [0, 1, 3, 5, 6, 8, 10], [0, 2, 3, 5, 7, 9, 11], [0, 3, 5, 6, 7, 10], [0, 2, 4, 6, 8, 10],
  [0, 1, 3, 4, 6, 7, 9, 10], [0, 2, 3, 5, 6, 8, 9, 11],
];
// Le mode de HARMONY (SCL de piste) que la machine écrit dans les parties en générateur, par gamme.
const PROCHE = [2, 1, 2, 3, 4, 1, 2, 2, 8, 1, 8, 3, 2, 4, 8, 3];

if (partie.startsWith('matrice')) {
  const { Karma, CMD, lireV14 } = await import('../ihm/karma.js');
  const { creerPont } = await import('../ihm/pont-jumeau.js');
  const { poserTonalite } = await import('../ihm/composants/tonalite.js');
  const { readFile } = await import('node:fs/promises');
  const n = Number(partie.at(-1)) - 1;
  titre(`matrice ${n + 1} (toniques ${n * 3} à ${n * 3 + 2})`);
  const pont = await creerPont({ sauvegarde: JSON.parse(await readFile(new URL('./reference.json', import.meta.url))) });
  const karma = new Karma(pont);
  await karma.connecter();
  await karma.vider();
  const lire = async (t, id) => lireV14(await pont.sysex(CMD.TRACK_PARAM, [t, id]), 2);
  const notes = async () => Promise.all([0, 1, 2].map(async (t) => {
    const out = [];
    for (let i = 0; i < 64; i++) out.push(Array.from(await pont.sysex(CMD.TRACK_STEP, [t, i])).join(' '));
    return out.join('|');
  }));
  const depart = await notes();
  for (let root = n * 3; root < n * 3 + 3; root++) {
    for (let scl = 0; scl < 16; scl++) {
      await poserTonalite(karma, root, scl);
      await pont.jumeau.avancer(4);
      const lus = await Promise.all([0, 1, 2].flatMap((t) => [lire(t, 25), lire(t, 26)]));
      verifier(egal(lus, [root, scl, root, scl, root, scl]), `tonique ${root} gamme ${scl} : relu ${lus}`);
    }
  }
  verifier(egal(await notes(), depart), 'sans générateur, aucune note des séquences n’a bougé');
  karma.fermer();
  pont.simuler.arreter();
  rendre();
  process.exit(0);
}

const { ouvrir } = await import('./navigateur.mjs');
const LARGEUR = partie === 'tailles' ? 2560 : 1440;
const page = await ouvrir({ largeur: LARGEUR, hauteur: partie === 'tailles' ? 1280 : 900 });
const calme = async (ms = 80) => { await attendre(ms); await page.eval(() => window.fm1.ctx.karma.vider()); await attendre(ms); };
const texte = (s) => page.eval((q) => document.querySelector(q)?.textContent ?? '', s);
const lire = () => page.eval(async () => {
  const { karma, pont } = window.fm1.ctx;
  const { CMD, lireV14 } = await import('./karma.js');
  await karma.vider();
  const j = pont.jumeau;
  const p = (t, id) => j.sysex(CMD.TRACK_PARAM, [t, id]).then((r) => lireV14(r, 2));
  const pistes = [];
  for (let t = 0; t < 4; t++) {
    const pas = [];
    for (let i = 0; i < 64; i++) pas.push(Array.from(await j.sysex(t === 3 ? CMD.DRUM_STEP : CMD.TRACK_STEP, t === 3 ? [i] : [t, i])).join(' '));
    pistes.push({ root: await p(t, 25), scl: await p(t, 26), qnt: await p(t, 27), pas, notes: t === 3 ? [] : pas.map((x) => x.split(' ').map(Number)).map((o) => o.slice(3, 3 + o[2])) });
  }
  return pistes;
});
const toniques = (e) => e.slice(0, 3).map((t) => t.root);
const gammes = (e) => e.slice(0, 3).map((t) => t.scl);
// Les octets d'un pas, sans les restes : les notes au-delà du compte ne sont ni lues ni jouées.
const pasUtile = (x, t) => (t === 3 ? x : x.split(' ').map((v, k, o) => (k >= 3 && k < 7 && k - 3 >= Number(o[2]) ? '0' : v)).join(' '));
const sequences = (e) => e.map((p, t) => p.pas.map((x) => pasUtile(x, t)));
// ⌘Z, puis l'état de la machine.
const annuler = async () => {
  const avant = await page.eval(() => window.fm1.ctx.histoire.dernier);
  await page.eval(() => document.activeElement?.blur());
  await page.frapper('z', { modifiers: 4 });
  await page.jusqua((l) => window.fm1.ctx.histoire.suivant === l, 8000, avant);
  await calme(300);
};
const ouvrirMenu = async () => {
  if (!await page.eval(() => document.querySelector('#tn-menu').matches(':popover-open'))) await page.clic('.tn-bouton');
  await page.jusqua(() => document.querySelector('#tn-menu').matches(':popover-open'));
};
// Un clic, puis la fin du geste : la machine a la valeur et l'écran est redessiné.
const geste = async (selecteur) => {
  const avant = await page.eval(() => window.fm1.ctx.histoire.dernier);
  await page.clic(selecteur);
  await page.jusqua((l) => window.fm1.ctx.histoire.dernier !== l, 8000, avant);
  await calme(150);
};
const tonique = (n) => `#tn-menu .tn-touche[data-root="${n}"]`;
const gamme = (v) => `#tn-menu .tn-gamme[data-scl="${v}"]`;
const poser = (root, scl) => page.eval(async (r, s) => {
  const { poserTonalite } = await import('./composants/tonalite.js');
  await poserTonalite(window.fm1.ctx.karma, r, s);
}, root, scl);
// Des séquences connues : quelques notes par synthé, sans générateur.
const sequencesConnues = (listes) => page.eval(async (l) => {
  const k = window.fm1.ctx.karma;
  for (let t = 0; t < 3; t++) for (let i = 0; i < 64; i++) {
    const n = l[t][i] ?? [];
    await k.reglerPas(t, i, { notes: n, temps: n.length ? 'note' : 'silence', velocite: 100 });
  }
  await k.vider();
}, listes).then(() => calme(200));

try {
  await page.aller('?jumeau&sauvegarde=/reference.json');
  await page.jusqua(() => window.fm1.ctx.karma.etat.pret);
  await calme(300);

  if (partie === 'gammes') {
    titre('menu : toniques et gammes');
    await ouvrirMenu();
    await geste(tonique(9));
    await geste(gamme(1));
    await geste(gamme(2));
    verifier(egal(toniques(await lire()), [9, 9, 9]) && egal(gammes(await lire()), [2, 2, 2]), 'La mineur au clic sur les trois pistes');
    verifier(await texte('.tn-nom') === 'La mineur' && await texte('.tn-titre-nom') === 'La mineur', `nom : ${await texte('.tn-nom')}`);
    let avant = await lire();
    for (let k = 0; k < 12; k++) {
      const n = (10 + k) % 12;                  // on part de La : chaque clic change quelque chose
      await geste(tonique(n));
      const e = await lire();
      verifier(egal(toniques(e), [n, n, n]) && egal(sequences(e), sequences(avant)), `tonique ${n} sur les trois pistes, notes immobiles`);
    }
    for (let v = 0; v < 16; v++) {
      if (v === 2) continue;
      await geste(gamme(v));
      const e = await lire();
      verifier(egal(gammes(e), [v, v, v]) && egal(sequences(e), sequences(avant)), `gamme ${v} sur les trois pistes, notes immobiles`);
      const prevu = e.slice(0, 3).reduce((n, t, k) => n + t.notes.slice(0, 64).flat().filter((x) => !MASQUES[v].includes((x - t.root + 120) % 12)).length, 0);
      const dit = await page.eval(() => [...document.querySelectorAll('.tn-hors p:not(.tn-note)')].reduce((s, p) => s + Number(/: (\d+) note/.exec(p.textContent)?.[1] ?? 0), 0));
      verifier(prevu >= dit && (prevu === 0) === (dit === 0), `gamme ${v} : notes hors gamme signalées (${dit} sur la boucle, ${prevu} sur les 64 pas)`);
    }
    titre('noms');
    const noms = [[10, 1, 'Si♭ majeur'], [10, 2, 'Si♭ mineur'], [1, 2, 'Do♯ mineur'], [1, 1, 'Ré♭ majeur'], [6, 1, 'Fa♯ majeur'], [6, 2, 'Fa♯ mineur'],
      [3, 1, 'Mi♭ majeur'], [3, 2, 'Mi♭ mineur'], [8, 2, 'Sol♯ mineur'], [2, 3, 'Ré dorien'], [0, 0, 'Do, toutes les notes'], [4, 6, 'Mi pentatonique mineure']];
    for (const [r, s, nom] of noms) {
      await poser(r, s);
      await calme(150);
      verifier(await texte('.tn-nom') === nom, `${r}/${s} : « ${await texte('.tn-nom')} » au lieu de « ${nom} »`);
    }
    verifier(!(await texte('.tn-nom')).includes('mineur,'), 'toutes les notes ne dit pas mineur');

    titre('annuler');
    await poser(0, 1);
    await calme(150);
    avant = await lire();
    await geste(tonique(4));
    await annuler();
    let e = await lire();
    verifier(egal(toniques(e), [0, 0, 0]) && egal(gammes(e), [1, 1, 1]) && egal(sequences(e), sequences(avant)), `un ⌘Z remet la tonique (${toniques(e)})`);
    await geste(gamme(6));
    await annuler();
    e = await lire();
    verifier(egal(gammes(e), [1, 1, 1]) && egal(toniques(e), [0, 0, 0]), `un ⌘Z remet la gamme (${gammes(e)})`);
  }

  if (partie === 'generateurs') {
    titre('générateurs actifs');
    for (let t = 0; t < 3; t++) {
      await page.eval(async (p) => { const k = window.fm1.ctx.karma; await k.choisirPiste(p); await k.vider(); await k.reglerGlobal(83, 1); }, t);
      await calme(300);
    }
    await page.eval(() => window.fm1.ctx.choix.choisirPiste(0));
    await calme(300);
    await ouvrirMenu();
    await poser(0, 1);
    await calme(200);
    // Les notes écrites par le générateur tiennent dans la gamme proche ; les pistes ont la gamme exacte.
    const juste = (e, r, s) => egal(toniques(e), [r, r, r]) && egal(gammes(e), [s, s, s])
      && e.slice(0, 3).every((t) => t.notes.flat().length && t.notes.flat().every((n) => MASQUES[PROCHE[s]].includes((n - r + 120) % 12)));
    const cas = [[9, 1], [9, 2], [2, 3], [7, 4], [5, 5], [3, 6], [11, 7], [1, 8], [6, 9], [4, 10], [8, 11], [10, 12], [0, 13], [9, 14], [2, 15], [7, 0]];
    let root = 0;
    let scl = 1;
    for (const [r, s] of cas) {
      if (r !== root) await geste(tonique(r));
      if (s !== scl) await geste(gamme(s));
      [root, scl] = [r, s];
      const e = await lire();
      verifier(juste(e, r, s), `tonique ${r} gamme ${s} : pistes ${toniques(e)} ${gammes(e)}, notes ${[...new Set(e.slice(0, 3).flatMap((t) => t.notes.flat()).map((n) => (n - r + 120) % 12))].join()}`);
    }
    // Gamme dont la proche est la même que celle d'avant : la piste 1 dit déjà « mineur » à HARMONY (reflet).
    await poser(0, 5);
    await calme(200);
    await geste(gamme(2));
    verifier(juste(await lire(), 0, 2), 'de la pentatonique majeure au mineur, les parties sont réécrites');
    const avant = await lire();
    await geste(tonique(5));
    verifier(!egal(sequences(await lire()), sequences(avant)), 'les parties générées suivent la nouvelle tonique');
    await annuler();
    const e = await lire();
    verifier(egal(toniques(e), toniques(avant)) && egal(gammes(e), gammes(avant)), `un ⌘Z remet la tonalité (${toniques(e)} ${gammes(e)})`);
    const ecarts = sequences(e).flatMap((l, t) => l.map((x, i) => (x === sequences(avant)[t][i] ? null : `${t}:${i} ${x} ≠ ${sequences(avant)[t][i]}`))).filter(Boolean);
    verifier(!ecarts.length, `un ⌘Z remet aussi les notes que le générateur avait réécrites : ${ecarts.length} pas, ${ecarts.slice(0, 4).join(' ; ')}`);
  }

  if (partie === 'acid') {
    titre('note puis gamme, sans attendre');
    await poser(0, 1);
    await calme(300);
    await ouvrirMenu();
    const vite = await page.eval(async (a, b) => {
      const allumes = () => [...document.querySelectorAll('#tn-menu .tn-touche[aria-pressed="true"], #tn-menu .tn-gamme[aria-pressed="true"]')].map((x) => x.dataset.root ?? x.dataset.scl).join('/');
      document.querySelector(a).click();
      const un = allumes();
      await new Promise((r) => setTimeout(r, 30));
      document.querySelector(b).click();
      return [un, allumes(), document.querySelector('.tn-nom').textContent];
    }, tonique(9), gamme(2));
    verifier(egal(vite, ['9/1', '9/2', 'La mineur']), `le menu et la barre répondent au clic (${vite})`);
    await page.jusqua(() => window.fm1.ctx.histoire.dernier === 'Tonalité : La mineur', 8000).catch(() => {});
    await calme(500);
    const v = await lire();
    verifier(egal(toniques(v), [9, 9, 9]) && egal(gammes(v), [2, 2, 2]), `La puis Mineur cliqués de suite : La mineur (${toniques(v)} ${gammes(v)})`);
    await page.eval(() => document.querySelector('#tn-menu').hidePopover());
    titre('tonalité et piste choisie au même instant');
    for (const [nom, tonaliteDAbord, id] of [['piste puis KEY', false, 104], ['piste puis MODE', false, 105], ['KEY puis piste', true, 104]]) for (const cible of [1, 3, 2, 0]) {
      const r = await page.eval(async (dabord, g, c) => {
        const { ctx } = window.fm1;
        const v = (ctx.karma.etat.globaux[g] + 1) % 5;
        if (dabord) ctx.karma.reglerGlobal(g, v);
        document.querySelector(`.piste[data-piste="${c}"]`)?.click();
        ctx.choix.choisirPiste(c);
        if (!dabord) ctx.karma.reglerGlobal(g, v);
        await new Promise((f) => setTimeout(f, 1200));
        await ctx.karma.vider();
        return [Array.from(await ctx.pont.jumeau.sysex(27, []))[0], ctx.karma.etat.selection, ctx.choix.piste, ctx.karma.etat.globaux[g] === v || c === 3];
      }, tonaliteDAbord, id, cible);
      verifier(r[0] === cible && r[1] === cible && r[2] === cible, `${nom}, vers la piste ${cible + 1} : machine, appli et écran d’accord (${r})`);
    }
    titre('page ACID GEN ouverte');
    const lignes = async () => JSON.stringify((await lire()).slice(0, 3).map((x) => x.notes));
    // la preuve que la page est bien ouverte : la tonalité écrite sans précaution réécrit la ligne de la piste choisie
    const sansAbri = async (mode) => { await page.eval(async (v) => { const { CMD, v14 } = await import('./karma.js'); await window.fm1.ctx.pont.jumeau.sysex(CMD.SET, [1, 105, ...v14(v)]); }, mode); await calme(400); };
    const CONNUES = [{ 0: [48], 4: [52], 8: [55] }, { 0: [60, 64, 67] }, { 0: [72], 2: [74] }];
    for (const machine of ['jumeau de la machine', 'machine dessinée']) {
      await sequencesConnues(CONNUES);
      await poser(0, 2);
      await page.eval(() => window.fm1.ctx.choix.choisirPiste(0));
      await calme(300);
      const depart = await lignes();
      await page.eval(async (vraie) => {
        const j = vraie ? window.fm1.ctx.pont.jumeau : window.fm1.ctx.jumeau;
        for (let n = 0; n < 4; n++) { await j.boutons(1 << 9); await new Promise((r) => setTimeout(r, 90)); await j.boutons(0); await new Promise((r) => setTimeout(r, 200)); }
      }, machine === 'jumeau de la machine');
      await calme(300);
      verifier(await lignes() === depart, `${machine} : ouvrir la page n’écrit rien`);
      if (machine === 'jumeau de la machine') {
        await sansAbri(1);
        verifier(await lignes() !== depart, 'preuve : écrite sans précaution, la tonalité réécrit bien la ligne');
        await sansAbri(0);
        await page.eval(() => window.fm1.ctx.karma.relire());
        await sequencesConnues(CONNUES);
        verifier(await lignes() === depart, 'séquences reposées, page toujours ouverte');
      }
      await ouvrirMenu();
      await geste(tonique(5));
      verifier(await lignes() === depart, `${machine} : la note de base change, les séquences restent`);
      await geste(gamme(3));
      verifier(await lignes() === depart, `${machine} : la gamme change, les séquences restent`);
      const selection = await page.eval(async () => Array.from(await window.fm1.ctx.pont.jumeau.sysex(27, []))[0]);
      verifier(selection === 0, `${machine} : la piste choisie est rendue (${selection})`);
      await annuler();
      await annuler();
      const e = await lire();
      verifier(await lignes() === depart && egal(toniques(e), [0, 0, 0]) && egal(gammes(e), [2, 2, 2]), `${machine} : deux ⌘Z, séquences et tonalité d’avant`);
      // le réglage du panneau (Suite d’accords) passe par le même chemin
      await page.eval(async () => { const { ctx } = window.fm1; await ctx.transaction('KEY', () => ctx.karma.reglerGlobal(104, 7)); });
      await calme(300);
      verifier(await lignes() === depart, `${machine} : réglage du panneau, les séquences restent`);
      await page.eval(() => window.fm1.ctx.histoire.annuler());
      await calme(500);
      verifier(await lignes() === depart, `${machine} : réglage du panneau annulé`);
      await page.eval(() => window.fm1.ctx.karma.relire());
      await calme(300);
    }
  }

  if (partie === 'menu') {
    titre('piste à part, aligner');
    const M = [{ 0: [48], 4: [52], 8: [55] }, { 0: [60, 64, 67] }, { 0: [72], 2: [74] }];
    await sequencesConnues(M);
    await poser(9, 2);
    await calme(200);
    await page.eval(async () => { const k = window.fm1.ctx.karma; await k.regler(1, 25, 2); await k.regler(1, 26, 3); });
    await calme(200);
    verifier(await texte('.tn-apart') === '+ 1 piste à part', `barre : ${await texte('.tn-apart')}`);
    await ouvrirMenu();
    verifier((await texte('.tn-aparts')).includes('Piste 2 : Ré dorien'), `menu : ${await texte('.tn-aparts')}`);
    verifier(await texte('.tn-pistes h3') === 'Pistes à part' && await texte('.tn-aligner') === 'Aligner sur La mineur', `section et bouton : ${await texte('.tn-pistes h3')} / ${await texte('.tn-aligner')}`);
    await geste('.tn-aligner');
    let e = await lire();
    verifier(egal(toniques(e), [9, 9, 9]) && egal(gammes(e), [2, 2, 2]), 'Aligner');
    verifier(await texte('.tn-apart') === '' && await texte('.tn-aparts') === '' && await page.eval(() => document.querySelector('.tn-pistes').hidden), 'plus de piste à part, plus de titre');
    await annuler();
    e = await lire();
    verifier(e[1].root === 2 && e[1].scl === 3, 'un ⌘Z défait l’alignement');

    titre('transposer');
    await poser(0, 1);
    await sequencesConnues([{ 0: [36], 4: [40], 8: [43] }, { 0: [60, 64, 67], 8: [65, 69, 72] }, { 0: [72], 2: [76] }]);
    let avant = await lire();
    const drum = avant[3].pas;
    verifier(await page.eval(() => { const b = document.querySelector('.tn-transposer'); return b.getAttribute('aria-disabled') === 'true' && !b.classList.contains('pri') && /suivent déjà/.test(b.dataset.bulle); }), 'rien à transposer au départ : grisé, pas principal, et dit pourquoi');
    await geste(tonique(3));
    verifier(await page.eval(() => document.querySelector('.tn-ecart').textContent).then((t) => t.includes('+ 3 demi-tons, 3 pistes')), `annonce : ${await texte('.tn-ecart')}`);
    const posee = await lire();
    await geste('.tn-transposer');
    e = await lire();
    const plus = (etat, d) => etat.slice(0, 3).map((t) => t.notes.map((l) => l.map((n) => n + d)));
    const notes = (etat) => etat.slice(0, 3).map((t) => t.notes);
    verifier(egal(notes(e), plus(posee, 3)) && egal(e[3].pas, drum), 'montée de 3 demi-tons, accords compris, batterie intacte');
    verifier(await page.eval(() => document.querySelector('.tn-transposer').getAttribute('aria-disabled') === 'true'), 'puis plus rien à transposer');
    await annuler();
    e = await lire();
    verifier(egal(sequences(e), sequences(posee)) && egal(toniques(e), [3, 3, 3]), 'un ⌘Z défait la transposition (la tonalité reste)');
    verifier(await page.eval(() => { const b = document.querySelector('.tn-transposer'); return !b.hasAttribute('aria-disabled') && b.classList.contains('pri') && !b.dataset.bulle; }), 'le bouton revient, principal');
    await geste(tonique(10));
    verifier((await texte('.tn-ecart')).includes('− 2 demi-tons'), `annonce descendante : ${await texte('.tn-ecart')}`);
    avant = await lire();
    await geste('.tn-transposer');
    verifier(egal(notes(await lire()), plus(avant, -2)), 'descente de 2 demi-tons (au plus court)');
    await annuler();

    titre('bornes et pistes vides');
    await poser(0, 1);
    await sequencesConnues([{ 0: [126], 1: [60] }, { 0: [1], 1: [72] }, {}]);
    await geste(tonique(3));
    verifier((await texte('.tn-ecart')).includes('Piste 1 : − 9') && (await texte('.tn-ecart')).includes('Piste 2 : + 3'), `repli annoncé : ${await texte('.tn-ecart')}`);
    await geste('.tn-transposer');
    e = await lire();
    verifier(egal(notes(e)[0].slice(0, 2), [[117], [51]]) && egal(notes(e)[1].slice(0, 2), [[4], [75]]) && !notes(e)[2].flat().length, `repli : ${JSON.stringify(notes(e).map((t) => t.slice(0, 2)))}`);
    await annuler();

    titre('touches du FM-1');
    const jouait = (await lire()).slice(0, 3).map((t) => t.qnt);
    await geste('#tn-menu .tn-jeu-choix[data-qnt="1"]');
    e = await lire();
    verifier(egal(e.slice(0, 3).map((t) => t.qnt), [1, 1, 1]), 'les trois pistes');
    verifier(await page.eval(() => document.querySelector('.tn-jeu-choix[data-qnt="1"]').getAttribute('aria-pressed') === 'true'), 'bouton allumé');
    await annuler();
    e = await lire();
    verifier(egal(e.slice(0, 3).map((t) => t.qnt), jouait), 'un ⌘Z');

    titre('clavier et ouverture');
    await poser(9, 2);
    await calme(200);
    await page.frapper('Escape');
    await calme();
    const marques = await page.eval(() => [...document.querySelectorAll('.cl-touche')].map((t) => [Number(t.dataset.n) % 12, t.classList.contains('cl-tonique'), t.classList.contains('cl-gamme')]));
    verifier(marques.every(([n, t, g]) => t === (n === 9) && g === [0, 2, 4, 5, 7, 11].includes(n)), 'tonique et gamme marquées sur le clavier à l’écran');
    await poser(9, 0);
    await calme(200);
    verifier(await page.eval(() => !document.querySelector('.cl-touche.cl-gamme') && Boolean(document.querySelector('.cl-touche.cl-tonique'))), 'toutes les notes : la tonique seule');
    verifier(!await page.eval(() => document.querySelector('#tn-menu').matches(':popover-open')), 'Échap ferme');
    await page.eval(() => window.fm1.ctx.pont.simuler.brancher(false));
    await calme(200);
    await page.clic('.tn-bouton');
    verifier(await page.eval(() => [...document.querySelectorAll('#tn-menu .tn-touche, #tn-menu .tn-gamme')].every((b) => b.disabled) && document.querySelector('.tn-transposer').getAttribute('aria-disabled') === 'true'), 'débranché : tout est gelé');
    verifier(await texte('.tn-nom') === 'Tonalité', 'débranché : pas de tonalité inventée');
  }

  if (partie === 'fichiers') {
    const dossier = await mkdtemp(join(tmpdir(), 'fm1-depot-'));
    const liste = () => page.eval(() => window.fm1.ctx.pont.appeler('fichiers.lister'));
    const dernier = () => page.eval(() => window.fm1.ctx.pont.simuler.dernierExport);
    const messages = () => page.eval(() => document.querySelector('#messages')?.textContent ?? '');
    const vider = () => page.eval(() => { for (const m of document.querySelectorAll('#messages p')) m.remove(); });
    const deposer = async (chemins) => {
      const data = { items: [], files: chemins, dragOperationsMask: 1 };
      for (const type of ['dragEnter', 'dragOver', 'drop']) await page.cdp('Input.dispatchDragEvent', { type, x: 600, y: 500, data });
      await calme(400);
    };
    const ouvrirFenetre = async () => { await page.clic('.sv-voir'); await page.jusqua(() => document.querySelector('.sv-boite').open); await calme(300); };
    const fermerFenetre = () => page.eval(() => document.querySelector('.sv-boite').close());
    const menu = async (action) => { await page.eval((a) => window.fm1.ctx.pont.simuler.menu(a), action); await calme(500); };

    titre('exporter');
    await ouvrirFenetre();
    verifier(await page.eval(() => [...document.querySelectorAll('.sv-groupe h3')].map((h) => h.textContent).join() === 'Garder,Importer,Exporter'), 'trois groupes nommés');
    verifier((await texte('.sv-actions')).includes('éditeur en ligne de KARMA') && !(await texte('.sv-actions')).includes('sloop'), 'la compatibilité est dite, sans jargon');
    const n0 = (await liste()).filter((f) => !f.auto).length;
    await page.clic('.sv-tout');
    await page.jusqua(() => window.fm1.ctx.pont.simuler.dernierExport);
    await calme(300);
    let x = await dernier();
    verifier(x.contenu.format === 'sloop-backup' && x.contenu.objects.length >= 6 && x.propose.startsWith('FM-1 '), `tout : ${x.propose}`);
    verifier(await page.eval(async (c) => { const { verifierSauvegarde } = await import('./karma.js'); verifierSauvegarde(c); return true; }, x.contenu), 'sauvegarde complète et contrôlée');
    verifier((await liste()).filter((f) => !f.auto).length === n0, 'rien ajouté à la liste');
    const sauvegarde = x.contenu;
    await page.clic('.sv-son-exporter');
    await page.jusqua(() => window.fm1.ctx.pont.simuler.dernierExport.contenu.format === 'fm1-son');
    x = await dernier();
    verifier(x.propose.endsWith('.fm1son.json') && x.contenu.params.length > 60, `son : ${x.propose}`);
    verifier((await liste()).filter((f) => !f.auto).length === n0, 'le son n’est pas ajouté à la liste');
    const son = x.contenu;
    await fermerFenetre();

    titre('menu Fichier');
    await page.eval(() => { window.fm1.ctx.pont.simuler.dernierExport = null; });
    await menu('exporter');
    await page.jusqua(() => window.fm1.ctx.pont.simuler.dernierExport);
    verifier((await dernier()).contenu.format === 'sloop-backup', 'Exporter tout');
    await menu('son');
    verifier((await dernier()).contenu.format === 'fm1-son', 'Exporter le son');
    await menu('garder');
    await page.jusqua(() => window.fm1.ctx.pont.appeler('fichiers.lister').then((l) => l.filter((f) => !f.auto).length === 1), 20000);
    verifier(true, 'Garder une version');

    titre('importer');
    await page.eval((s) => {
      const p = window.fm1.ctx.pont;
      window.__importer = async () => { const r = await p.appeler('fichiers.ecrire', { nom: 'venu.json', contenu: s }); return { nom: r.nom, contenu: s }; };
      const brut = p.appeler.bind(p);
      p.appeler = (n, a) => (n === 'fichiers.importer' ? window.__importer() : brut(n, a));
    }, { ...sauvegarde, fm1: { nom: 'Venu' } });
    await menu('importer');
    await page.jusqua(() => document.querySelector('.sv-propose-go'));
    verifier(await page.eval(() => document.querySelector('.sv-boite').open && document.querySelector('.sv-propose-go').textContent === 'Restaurer…'), 'le bouton natif : la fenêtre propose « Restaurer… »');
    verifier(await page.eval(() => Boolean(document.querySelector('.sv-restauration .sv-go'))), 'les parties à restaurer sont ouvertes');
    await fermerFenetre();

    titre('glisser-déposer');
    const ecrire = async (nom, contenu) => { const f = join(dossier, nom); await writeFile(f, contenu); return f; };
    const bon = await ecrire('posee.json', JSON.stringify({ ...sauvegarde, fm1: { nom: 'Posée', automatique: true, pour: 'x' } }));
    const bonSon = await ecrire('mon-son.fm1son.json', JSON.stringify(son));
    const url = await page.eval(() => location.href);
    await deposer([bon]);
    verifier(await page.eval(() => location.href) === url, 'la page n’est pas remplacée par le fichier');
    let l = await liste();
    const posee = l.find((f) => f.nom === 'posee.json');
    verifier(posee && !posee.auto && posee.type === 'sauvegarde', 'sauvegarde déposée : dans la liste, ni automatique');
    verifier(await page.eval(() => document.querySelector('.sv-propose-go')?.textContent === 'Restaurer…'), 'Restaurer proposé');
    await deposer([bonSon]);
    verifier(await page.eval(() => document.querySelector('.sv-propose-go')?.textContent.startsWith('Charger sur la piste 1')), 'son déposé : Charger sur la piste proposé');
    const avant = (await liste()).length;
    for (const [nom, contenu, message] of [
      ['casse.json', '{"format": "sloop-backup"', 'abîmé'],
      ['autre.json', '{"format": "autre"}', 'ni une sauvegarde'],
      ['liste.json', '[1,2]', 'ni une sauvegarde'],
      ['vide-objets.json', JSON.stringify({ format: 'sloop-backup', version: 1, objects: [] }), ''],
      ['image.png', 'PNG', 'ni une sauvegarde'],
      ['gros.json', `{"a":"${'x'.repeat(20_100_000)}"}`, 'trop gros'],
    ]) {
      await vider();
      await deposer([await ecrire(nom, contenu)]);
      verifier((await liste()).length === avant && (await messages()).includes(message), `${nom} refusé (« ${await messages()} »)`);
    }
    await vider();
    await deposer([bon, bonSon]);
    verifier((await liste()).length === avant && (await messages()).includes('un seul'), 'deux fichiers refusés');
    const piege = await ecrire('piege.fm1son.json', JSON.stringify({ ...son, fm1: { nom: '<img src=x onerror=alert(1)>' } }));
    await deposer([piege]);
    verifier(await page.eval(() => !document.querySelector('.sv-boite img')), 'un nom piégé reste du texte');

    titre('débranché');
    await fermerFenetre();
    await page.eval(() => window.fm1.ctx.pont.simuler.brancher(false));
    await calme(300);
    await ouvrirFenetre();
    verifier(await page.eval(() => [...document.querySelectorAll('.sv-tout, .sv-son-exporter, .sv-garder-version, .sv-son-garder')].every((b) => b.disabled)), 'Garder et Exporter gelés');
    verifier(await page.eval(() => !document.querySelector('.sv-importer').disabled), 'Importer reste possible');
    const n1 = (await liste()).length;
    await deposer([await ecrire('encore.json', JSON.stringify(sauvegarde))]);
    verifier((await liste()).length === n1 + 1 && await page.eval(() => document.querySelector('.sv-propose-go').disabled), 'importé sans machine, Restaurer attend le FM-1');
    await fermerFenetre();
    await vider();
    await page.eval(() => { window.fm1.ctx.pont.simuler.dernierExport = null; });
    await menu('exporter');
    verifier(!await dernier() && (await messages()).includes('Branche'), 'menu débranché : dit de brancher');
    await rm(dossier, { recursive: true, force: true });
  }

  if (partie === 'tailles') {
    // Rien de coupé, rien qui défile : la barre (avec la tonalité la plus longue), le menu et la fenêtre.
    await poser(6, 14);
    await page.eval(async () => { const k = window.fm1.ctx.karma; await k.regler(1, 25, 2); await k.regler(2, 25, 4); });
    await calme(200);
    for (const [l, h] of [[2560, 1280], [1440, 900], [1280, 800]]) {
      titre(`${l}×${h}`);
      await page.taille(l, h);
      await calme(200);
      const barre = () => page.eval(() => {
        const b = document.querySelector('#barre');
        const dehors = [...b.querySelectorAll('.btn, select, input, .modifie, .sv-direct, .tn-bouton')].filter((e) => {
          const r = e.getBoundingClientRect();
          return r.width && (r.right > innerWidth + 0.5 || r.left < -0.5);
        }).map((e) => e.className);
        const coupes = [...b.querySelectorAll('.btn')].filter((e) => e.getClientRects().length && e.scrollWidth > e.clientWidth + 1).map((e) => e.textContent);
        return { deborde: b.scrollWidth - b.clientWidth, dehors, coupes };
      });
      let r = await barre();
      verifier(r.deborde <= 0 && !r.dehors.length && !r.coupes.length, `barre : ${JSON.stringify(r)}`);
      verifier((await texte('.tn-nom')).length > 8, `le nom est entier : ${await texte('.tn-nom')}`);
      const boite = (sel) => page.eval((q) => {
        const e = document.querySelector(q);
        const r = e.getBoundingClientRect();
        const coupes = [...e.querySelectorAll('.btn, .tn-touche, h3, p')].filter((x) => x.getClientRects().length && (x.scrollWidth > x.clientWidth + 1)).map((x) => x.textContent.slice(0, 30));
        return { entiere: r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight, defile: e.scrollHeight - e.clientHeight, coupes };
      }, sel);
      await page.clic('.tn-bouton');
      await calme(200);
      r = await boite('#tn-menu');
      verifier(r.entiere && r.defile <= 0 && !r.coupes.length, `menu : ${JSON.stringify(r)}`);
      await page.frapper('Escape');
      await page.clic('.sv-voir');
      await calme(400);
      r = await boite('.sv-actions');
      verifier(r.entiere && r.defile <= 0 && !r.coupes.length, `fenêtre : ${JSON.stringify(r)}`);
      await page.eval(() => document.querySelector('.sv-boite').close());
    }
    titre('cartes à 1440×900');
    await page.taille(1440, 900);
    await page.eval(async () => { const k = window.fm1.ctx.karma; await k.regler(1, 64, 1); });
    await calme(300);
    const coupes = await page.eval(() => [...document.querySelectorAll('.pistes [data-piste="1"] *')].filter((e) => !e.children.length && e.textContent.trim() && e.getClientRects().length && e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).overflow !== 'visible').map((e) => e.textContent));
    verifier(!coupes.length, `carte 2 : ${coupes}`);
  }

  titre(`${partie} : sans erreur dans la page`);
  verifier(!page.erreurs.length, page.erreurs.slice(0, 3).join(' | '));
} catch (erreur) {
  titre(`${partie} : interrompu`);
  verifier(false, erreur.stack.split('\n').slice(0, 3).join(' '));
} finally {
  await page.fermer();
}
rendre();
