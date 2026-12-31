// Essai de bout en bout des composants de jeu, dans l'écran assemblé et un Chromium sans tête, contre le jumeau
// (jamais la vraie machine) : node essais/composants.mjs
// Chaque geste est fait à la souris ou au clavier, puis relu sur la « machine » (pont.jumeau) et annulé.
import { ouvrir } from './navigateur.mjs';
import { spawn } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

// Sans argument : les parties tournent en parallèle, chacune avec son navigateur et son jumeau.
const PARTIES = ['sequence', 'selection', 'ecran', 'facade', 'dessin', 'parties', 'sauvegardes', 'sons', 'lecture', 'morceaux', 'carte', 'retouches'];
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
    console.log(`${c.ko ? 'KO' : 'ok'}  ${nom.padEnd(18)} ${c.ok} / ${c.ok + c.ko}`);
    ok += c.ok;
    ko += c.ko;
  }
  for (const r of sorties.flatMap((x) => x.rates)) console.log(`✗   ${r}`);
  console.log(`\n${ok} réussis, ${ko} ratés (${Math.round((Date.now() - debut) / 1000)} s)`);
  process.exit(ko ? 1 : 0);
}

const page = await ouvrir({ largeur: 1440, hauteur: 900 });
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

// Laisse les écritures partir et l'écran se redessiner.
const calme = async (ms = 90) => { await attendre(ms); await page.eval(() => window.fm1.ctx.karma.vider()); await attendre(ms); };
// L'état d'une piste tel que la machine le dit : pas, décalages, conditions, verrous.
const machine = (piste) => page.eval(async (t) => {
  const j = window.fm1.ctx.pont.jumeau;
  const out = [];
  for (let i = 0; i < 64; i++) out.push(Array.from(await j.sysex(t === 3 ? 33 : 30, t === 3 ? [i] : [t, i])).join(' '));
  for (const cmd of [39, 41, 37]) out.push(Array.from(await j.sysex(cmd, [t])).join(' '));
  return out;
}, piste);
const unPas = async (piste, i) => {
  const d = await page.eval(async (t, k) => {
    await window.fm1.ctx.karma.vider();
    const k_ = window.fm1.ctx.karma;
    const r = await window.fm1.ctx.pont.jumeau.sysex(t === 3 ? 33 : 30, t === 3 ? [k] : [t, k]);
    const micro = await window.fm1.ctx.pont.jumeau.sysex(39, [t]);
    const vu = k_.etat.pistes[t].pas[k];
    return { octets: Array.from(r), micro: micro[1 + k] - 64, vu };
  }, piste, i);
  if (piste === 3) {
    const a = d.octets.slice(1);
    return { on: a[0] | (a[1] << 7) | (a[2] << 14), vu: d.vu, micro: d.micro };
  }
  const [n, n0, n1, n2, n3, temps, drapeaux, velocite, lvl, , rat] = d.octets.slice(2);
  return { notes: [n0, n1, n2, n3].slice(0, n), temps: ['note', 'liaison', 'silence'][temps], accent: Boolean(drapeaux & 1), glisse: Boolean(drapeaux & 2), velocite, niveau: lvl & 3, rat: rat & 3, micro: d.micro, vu: d.vu };
};
const annuler = async () => { await page.eval(() => window.fm1.ctx.histoire.annuler()); await calme(120); };
const centre = async (s) => { const p = await page.centre(s); if (!p) throw new Error(`introuvable : ${s}`); return p; };
const confirmer = async () => { await page.jusqua(() => document.querySelector('dialog.confirmation[open]') !== null); await page.clic('dialog.confirmation[open] button[value="oui"]'); };
const params = () => page.eval(async () => Promise.all([0, 1, 2, 3].map(async (t) => Array.from(await window.fm1.ctx.pont.jumeau.sysex(29, [t])).join(' '))));
const fichiers = () => page.eval(() => window.fm1.ctx.pont.appeler('fichiers.lister'));

// Un geste, ce qu'il doit donner sur la machine, puis l'annulation qui remet la piste à l'identique.
async function geste(nom, piste, i, faire, attendu) {
  const avant = await machine(piste);
  await faire();
  await calme();
  const apres = await unPas(piste, i);
  verifier(attendu(apres), `${nom} : écrit (${JSON.stringify({ ...apres, vu: undefined })})`);
  await annuler();
  verifier(egal(await machine(piste), avant), `${nom} : annulé, piste à l'identique`);
}

try {
  await page.aller('?jumeau&sauvegarde=/reference.json');
  await page.jusqua(() => window.fm1.ctx.karma.etat.pret);
  await calme(300);

  if (partie === 'sequence') {
  /* ---- la séquence d'une piste de synthé ---- */
  titre('séquence');
  // Des pas connus : 1 = vide, 2 = une note.
  await page.eval(async () => {
    const k = window.fm1.ctx.karma;
    await k.regler(0, 29, 16);
    for (let i = 0; i < 16; i++) await k.reglerPas(0, i, { notes: [], temps: 'silence', accent: false, glisse: false, niveaux: [0, 0, 0, 0], repetitions: [0, 0, 0, 0], decalage: 0, condition: 0 });
    await k.reglerPas(0, 4, { notes: [48], temps: 'note', velocite: 100 });
  });
  await calme();
  const cse = (i) => `#seq [data-i="${i}"]`;
  verifier(await page.eval(() => document.querySelectorAll('#seq [data-i]').length) === 16, 'les seuls pas de la boucle');
  await geste('clic sur un pas vide', 0, 1, () => page.clic(cse(1)), (p) => p.temps === 'note' && p.notes.length === 1);
  await geste('clic sur une note', 0, 4, () => page.clic(cse(4)), (p) => p.temps === 'silence' && !p.notes.length);
  await geste('glisser vers le haut', 0, 4, async () => { const c = await centre(cse(4)); await page.glisser(c, { x: c.x, y: c.y - 30 }); }, (p) => p.notes[0] > 48);
  const bord = async (i) => page.eval((q) => { const r = document.querySelector(q).getBoundingClientRect(); return { x: r.right - 4, y: r.y + r.height / 2 }; }, cse(i));
  // la boucle en un mot : numéro de note, « ~ » liaison, « . » silence
  const boucle = async () => (await Promise.all(Array.from({ length: 16 }, (_, i) => unPas(0, i)))).map((p) => (p.temps === 'note' ? p.notes.join('+') : p.temps === 'liaison' ? '~' : '.')).join(' ').replace(/( \.)+$/, '');
  const mene = async (nom, faire, attendu) => {
    const avant = await machine(0);
    await faire();
    await calme();
    const lu = await boucle();
    verifier(typeof attendu === 'function' ? attendu(lu) : lu === attendu, `${nom} : ${lu} au lieu de ${attendu}`);
    await annuler();
    verifier(egal(await machine(0), avant), `${nom} : une annulation remet tout`);
  };
  const poserBoucle = (l) => page.eval(async (x) => {
    const k = window.fm1.ctx.karma;
    for (let i = 0; i < 16; i++) { const v = x[i] ?? '.'; await k.reglerPas(0, i, { notes: v === '.' || v === '~' ? [] : [Number(v)], temps: v === '.' ? 'silence' : v === '~' ? 'liaison' : 'note', velocite: 100 }); }
    await k.vider();
  }, l.split(' '));
  const tirerNote = (de, vers) => async () => page.glisser(await centre(cse(de)), await centre(cse(vers)));
  await mene('glisser de côté : déplacer', tirerNote(4, 6), '. . . . . . 48');
  await mene('déplacer vers la gauche', tirerNote(4, 0), '48');
  const copierNote = (de, vers) => async () => {      // Option tenue pendant le glisser
    const [a, b] = [await centre(cse(de)), await centre(cse(vers))];
    await page.souris('mouseMoved', a, { buttons: 0, button: 'none' });
    await page.souris('mousePressed', a);
    for (let k = 1; k <= 6; k++) await page.souris('mouseMoved', { x: a.x + ((b.x - a.x) * k) / 6, y: a.y }, { modifiers: 1 });
    await page.souris('mouseReleased', { x: b.x, y: a.y }, { modifiers: 1 });
    await calme();
  };
  await mene('Option en glissant : copier', copierNote(4, 6), '. . . . 48 . 48');
  await poserBoucle('48 ~ ~ . 50 ~ . 52');
  await mene('copier une note avec sa tenue, par-dessus une autre', copierNote(1, 5), '48 ~ ~ . 48 ~ ~ 52');
  await mene('copier sur le début d’une note tenue : ce qui en reste se tait', copierNote(7, 4), '48 ~ ~ . 52 . . 52');
  await page.eval((q) => document.querySelector(q).focus(), cse(4));
  await mene('⌘D : la note et sa tenue juste après', () => page.frapper('d', { modifiers: 4 }), '48 ~ ~ . 50 ~ 50 ~');
  await poserBoucle('. . . . 48');
  await calme();
  await mene('bord droit : allonger', async () => page.glisser(await bord(4), await centre(cse(6))), '. . . . 48 ~ ~');
  
  // les lignes de la gamme : une par note, la tonique marquée ; la souris vise une ligne
  const gammeDe = (root, scl) => page.eval(async ([a, b]) => { const k = window.fm1.ctx.karma; await k.regler(0, 25, a); await k.regler(0, 26, b); await k.vider(); }, [root, scl]).then(() => calme());
  const lignes = () => page.eval(() => {
    const g = document.querySelector('#seq .sq-grille');
    const roll = g.querySelector('.sq-roll').getBoundingClientRect();
    return { n: Number(g.style.getPropertyValue('--n')), pas: roll.height / Number(g.style.getPropertyValue('--n')), haut: roll.top, bas: roll.bottom, noms: [...g.querySelectorAll('.sq-noms span')].map((e) => e.textContent), toniques: [...g.querySelectorAll('.sq-noms .tonique')].map((e) => e.textContent), survol: g.querySelector('.sq-noms b').hidden ? '' : g.querySelector('.sq-noms b').textContent };
  });
  const barre = (i) => page.eval((q) => { const b = document.querySelector(q).getBoundingClientRect(); return b.top + b.height / 2; }, `${cse(i)} .sq-note`);
  const scene = '. . . . 48';
  await poserBoucle(scene);
  await gammeDe(0, 1);
  let l = await lignes();
  verifier(l.toniques.length >= 2 && l.toniques.every((x) => /^C\d$/.test(x)) && l.noms.every((x) => !x.includes('#')), `do majeur : les lignes sont ses notes, le do marqué (${l.n} lignes, ${l.noms.join(' ')})`);
  await gammeDe(9, 6);
  l = await lignes();
  verifier(l.toniques.every((x) => /^A\d$/.test(x)) && l.noms.every((x) => /^[ACDEG]\d$/.test(x)), `la pentatonique mineure : ${l.noms.join(' ')}`);
  for (const [root, scl, nom] of [[9, 6, 'la pentatonique mineure'], [0, 0, 'toutes les notes'], [5, 2, 'fa mineur']]) {
    await poserBoucle(scene);
    await gammeDe(root, scl);
    l = await lignes();
    const c = await centre(cse(8));
    const y = l.bas - l.pas * (Math.floor(l.n / 4) + 0.5);
    await page.souris('mouseMoved', { x: c.x, y }, { buttons: 0, button: 'none' });
    await calme(60);
    const dit = (await lignes()).survol;
    await page.souris('mousePressed', { x: c.x, y });
    await page.souris('mouseReleased', { x: c.x, y });
    await calme();
    const posee = (await unPas(0, 8)).notes[0];
    const nomPosee = await page.eval((s) => document.querySelector(s).textContent, `${cse(8)} .sq-nom`);
    verifier(Math.abs(await barre(8) - y) < 1.5 && nomPosee === dit, `${nom} : un clic pose la note de la ligne visée, là où il a cliqué (${dit}, ${posee})`);
    const vers = y - 3 * Math.max(l.pas, 6);
    await page.glisser({ x: c.x, y }, { x: c.x, y: vers });
    await calme();
    const montee = (await unPas(0, 8)).notes[0];
    verifier(montee > posee && (l.pas < 6 || Math.abs(await barre(8) - vers) < 1.5), `${nom} : glissée de trois lignes, la note est sous la souris (${posee} puis ${montee})`);
  }
  // la ligne visée se voit avant le clic, et chaque note d'un accord porte son nom
  await gammeDe(0, 1);
  l = await lignes();
  const libre = await centre(cse(10));
  await page.souris('mouseMoved', { x: libre.x, y: l.bas - l.pas * 1.5 }, { buttons: 0, button: 'none' });
  await calme(60);
  const apercu = await page.eval((s) => { const e = document.querySelector(s); return e && { nom: e.textContent, y: e.getBoundingClientRect().top + e.getBoundingClientRect().height / 2 }; }, `${cse(10)} .sq-fantome`);
  verifier(apercu && Math.abs(apercu.y - (l.bas - l.pas * 1.5)) < 1.5 && apercu.nom === (await lignes()).survol, `case vide survolée : la note qu'un clic poserait (${JSON.stringify(apercu)})`);
  await page.souris('mouseMoved', await centre(cse(4)), { buttons: 0, button: 'none' });
  await calme(60);
  verifier(!await page.eval(() => document.querySelector('.sq-fantome')), 'sur une note : pas d’aperçu');
  await page.eval(async () => { const k = window.fm1.ctx.karma; await k.reglerPas(0, 12, { notes: [48, 55, 60], temps: 'note', velocite: 100 }); await k.vider(); });
  await calme(150);
  const accord = await page.eval((s) => [...document.querySelectorAll(`${s} .sq-nom`)].map((e) => e.textContent).join(' '), cse(12));
  verifier(accord === 'C3 G3 C4', `accord : un nom par note (${accord})`);
  await page.eval(async () => { const k = window.fm1.ctx.karma; await k.reglerPas(0, 12, { notes: [], temps: 'silence' }); await k.vider(); });
  await gammeDe(5, 2);
  await page.eval((q) => document.querySelector(q).focus(), cse(8));
  await page.frapper('ArrowUp');
  await calme();
  const gammeFa = [5, 7, 8, 10, 0, 1, 3];
  verifier(gammeFa.includes((await unPas(0, 8)).notes[0] % 12), 'flèche haut : la note suivante de la gamme');
  const avantDemi = (await unPas(0, 8)).notes[0];
  await page.frapper('ArrowUp', { modifiers: 1 });
  await calme();
  verifier((await unPas(0, 8)).notes[0] === avantDemi + 1, 'Option et flèche haut : un demi-ton');
  await gammeDe(0, 0);
  await poserBoucle(scene);
  await calme();
  await mene('depuis une case vide : note longue', tirerNote(8, 10), (x) => /^\. \. \. \. 48 \. \. \. \d+ ~ ~$/.test(x));
  await poserBoucle('48 ~ ~ . 50 ~ . 52');
  await calme();
  await mene('déplacer avec sa tenue', tirerNote(1, 9), '. . . . 50 ~ . 52 48 ~ ~');
  await mene('raccourcir par le bord', async () => page.glisser(await bord(2), await centre(cse(0))), '48 . . . 50 ~ . 52');
  await mene('sur une autre note : les deux échangent', tirerNote(7, 0), '52 . . . 50 ~ . 48');
  await mene('sur une tenue : elle est coupée', tirerNote(7, 1), '48 52 . . 50 ~');
  await mene('d’un cran vers la droite', tirerNote(0, 1), '. 48 ~ ~ 50 ~ . 52');
  await mene('au bout de la boucle : elle s’arrête au bord', tirerNote(0, 15), '. . . . 50 ~ . 52 . . . . . 48 ~ ~');
  await mene('Option et flèche', async () => { await page.eval((s) => document.querySelector(s).focus(), cse(7)); await page.frapper('ArrowRight', { modifiers: 1 }); }, '48 ~ ~ . 50 ~ . . 52');
  await poserBoucle('48 ~ ~ ~ . 50');
  await calme();
  await mene('au milieu d’une note longue : son début reste, la fin se tait', tirerNote(5, 2), '48 ~ 50');

  /* les 24 verrous d'une piste tous pris : la note garde le sien en changeant de pas */
  await poserBoucle(scene);
  await page.eval(async () => {
    const k = window.fm1.ctx.karma;
    await k.reglerPas(0, 4, { verrous: { 1: 33 } });
    for (let n = 0; n < 23; n++) await k.reglerPas(0, 20 + n, { verrous: { 1: 10 } });
    await k.vider();
  });
  await calme(200);
  const verrous = () => page.eval(async () => { await window.fm1.ctx.karma.vider(); await window.fm1.ctx.karma.relire(); return [4, 6].map((i) => window.fm1.ctx.karma.etat.pistes[0].pas[i].verrous[1] ?? null); });
  verifier(egal(await verrous(), [33, null]), `24 verrous posés (${await verrous()})`);
  await page.glisser(await centre(cse(4)), await centre(cse(6)));
  await calme(300);
  verifier(egal(await verrous(), [null, 33]), `24 verrous : le déplacement emporte le sien (${await verrous()})`);
  await annuler();
  await calme(300);
  verifier(egal(await verrous(), [33, null]), `24 verrous : ⌘Z le ramène (${await verrous()})`);
  await page.eval(() => window.fm1.ctx.histoire.refaire());
  await calme(300);
  verifier(egal(await verrous(), [null, 33]), `24 verrous : ⇧⌘Z le redéplace (${await verrous()})`);
  await annuler();
  // vers la gauche : le pas d'arrivée passe avant le pas libéré
  await page.glisser(await centre(cse(4)), await centre(cse(2)));
  await calme(300);
  verifier(await page.eval(() => window.fm1.ctx.karma.etat.pistes[0].pas[2].verrous[1]) === 33, '24 verrous : déplacer vers la gauche');
  await annuler();
  await calme(300);
  verifier(egal(await verrous(), [33, null]), `24 verrous : ⌘Z après un déplacement à gauche (${await verrous()})`);
  // copie sur un pas dont le verrou, d'un autre réglage, doit d'abord laisser sa place
  await page.eval(async () => { const k = window.fm1.ctx.karma; await k.reglerPas(0, 20, { verrous: { 1: null } }); await k.reglerPas(0, 5, { verrous: { 2: 12 } }); await k.vider(); });
  await attendre(100);                                    // la file retient 30 ms une clé qui vient de partir
  await page.eval((s) => document.querySelector(s).focus(), cse(4));
  await page.frapper('d', { modifiers: 4 });
  await calme(300);
  const copies = () => page.eval(async () => { const k = window.fm1.ctx.karma; await k.vider(); await k.relire(); return [4, 5].map((i) => JSON.stringify(k.etat.pistes[0].pas[i].verrous)); });
  verifier(egal(await copies(), ['{"1":33}', '{"1":33}']), `24 verrous : la copie garde le sien (${await copies()})`);
  await annuler();
  await calme(300);
  verifier(egal(await copies(), ['{"1":33}', '{"2":12}']), `24 verrous : ⌘Z après la copie (${await copies()})`);
  await page.eval(async () => { await window.fm1.ctx.karma.reglerPas(0, 5, { verrous: { 2: null } }); });
  await page.eval(async () => {
    const k = window.fm1.ctx.karma;
    for (const i of [4, ...Array.from({ length: 23 }, (_, n) => 20 + n)]) await k.reglerPas(0, i, { verrous: { 1: null } });
    await k.vider();
  });

  /* le curseur du bord droit ne saute pas quand l’écran se redessine (lecture en cours) */
  await poserBoucle('. . . . 48');
  await calme();
  await page.souris('mouseMoved', await bord(4), { buttons: 0, button: 'none' });
  await page.eval(async () => { await window.fm1.ctx.karma.reglerPas(0, 9, { notes: [50], temps: 'note', velocite: 100 }); await window.fm1.ctx.karma.vider(); });
  await calme(150);
  verifier(await page.eval((q) => document.querySelector(q).classList.contains('bord'), cse(4)), 'le curseur de bord survit à un redessin');

  /* l’invitation d’une piste vide dit comment déplacer et allonger */
  await poserBoucle('.');
  await calme(150);
  verifier(await page.eval(() => /déplacer.*bord droit/.test(document.querySelector('#seq .sq-grille').dataset.vide ?? '')), 'invitation de la séquence vide : déplacer et allonger');

  /* un pas vide : les réglages de la note sont grisés, avec la raison */
  await page.clic(cse(2), { modifiers: 8 });
  await calme();
  const grises = () => page.eval(() => {
    const p = document.querySelector('#seq .sq-pas-choisi');
    const champ = (n) => [...p.querySelectorAll('label')].find((l) => l.firstElementChild.textContent === n);
    const bouton = (n) => [...p.querySelectorAll('button')].find((b) => b.textContent === n);
    return [...['Vélocité', 'Niveau', 'Répétitions'].map((n) => ({ n, grise: champ(n).lastElementChild.disabled, dit: champ(n).dataset.info ?? '' })),
      ...['Accent', 'Glissé'].map((n) => ({ n, grise: bouton(n).getAttribute('aria-disabled') === 'true' && !bouton(n).disabled, dit: bouton(n).dataset.info ?? '' }))];
  });
  const vides = await grises();
  verifier(vides.every((x) => x.grise && x.dit === 'Pose d’abord une note sur ce pas.'), `pas vide : grisés avec la raison ${JSON.stringify(vides)}`);
  const libelle = await page.eval(() => { const r = [...document.querySelectorAll('#seq .sq-pas-choisi label')][0].lastElementChild.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
  await page.souris('mouseMoved', libelle, { buttons: 0, button: 'none' });
  await attendre(900);
  verifier(await page.eval(() => { const b = document.getElementById('bulle'); return b.matches(':popover-open') && b.textContent.includes('Pose d’abord une note'); }), 'au survol d’un réglage grisé, la raison s’affiche');
  const avantAccent = await machine(0);
  await page.clic('#seq .sq-pas-choisi button[aria-pressed]');
  await calme();
  verifier(egal(await machine(0), avantAccent), 'un bouton grisé n’écrit rien');
  await page.eval(() => window.fm1.ctx.choix.choisirPas(null));
  await page.eval(async () => { await window.fm1.ctx.karma.reglerPas(0, 2, { notes: [48], temps: 'note', velocite: 100 }); await window.fm1.ctx.karma.vider(); });
  await page.clic(cse(2), { modifiers: 8 });
  await calme();
  const pleins = await grises();
  verifier(pleins.every((x) => !x.grise && !x.dit), `pas avec une note : rien de grisé ${JSON.stringify(pleins)}`);
  await page.eval(() => window.fm1.ctx.choix.choisirPas(null));

  /* 64 pas en 1440 : la zone du bord laisse la note courte se déplacer */
  await poserBoucle('. . . . 48');
  await page.eval(async () => { await window.fm1.ctx.karma.regler(0, 29, 64); await window.fm1.ctx.karma.vider(); window.fm1.ctx.sequenceur.ouvrir(); });
  await calme(300);
  const bande = (i) => `#sequenceur .sr-bande[data-piste="0"] [data-i="${i}"]`;
  const etroite = await page.eval((q) => { const r = document.querySelector(q).getBoundingClientRect(); return { x: r.right - 5, y: r.y + r.height / 2, l: r.width }; }, bande(4));
  verifier(etroite.l < 20, `case étroite (${etroite.l.toFixed(1)} px)`);
  await page.glisser(etroite, await centre(bande(8)));
  await calme();
  const deplacee = [(await unPas(0, 4)).temps, (await unPas(0, 8)).temps, (await unPas(0, 5)).temps];
  verifier(egal(deplacee, ['silence', 'note', 'silence']), `64 pas : tirée près du bord, la note courte se déplace ${deplacee}`);
  await annuler();
  await page.eval(async () => {
    const k = window.fm1.ctx.karma;
    for (let i = 0; i < 64; i++) await k.reglerPas(0, i, { notes: [], temps: 'silence' });
    await k.vider();
  });
  await calme(300);
  verifier(await page.eval(() => /bord droit/.test(document.querySelector('#sequenceur .sr-bande[data-piste="0"] .sq-grille').dataset.vide ?? '')), 'bande vide : l’invitation dit comment allonger');
  await page.eval(async () => { window.fm1.ctx.sequenceur.fermer(); await window.fm1.ctx.karma.regler(0, 29, 16); await window.fm1.ctx.karma.vider(); });
  await poserBoucle('. . . . 48');
  await calme(300);
  const clavier = (nom, i, k, attendu, opts) => geste(`clavier ${nom}`, 0, i, async () => {
    await page.eval((s) => document.querySelector(s).focus(), cse(i));
    await page.frapper(k, opts);
  }, attendu);
  await clavier('Entrée', 2, 'Enter', (p) => p.temps === 'note');
  await clavier('flèche haut', 4, 'ArrowUp', (p) => p.notes[0] === 49);
  await clavier('Maj flèche bas', 4, 'ArrowDown', (p) => p.notes[0] === 36, { modifiers: 8 });
  await clavier('liaison', 5, 'l', (p) => p.temps === 'liaison');
  await clavier('accent', 4, 'a', (p) => p.accent);
  await clavier('glissé', 4, 'g', (p) => p.glisse);
  await clavier('niveau', 4, 'v', (p) => p.niveau === 1);
  await clavier('répétitions', 4, 'r', (p) => p.rat === 1);
  await clavier('remplissage', 4, 'f', (p) => p.vu.condition === 1);
  await clavier('décalage', 4, '>', (p) => p.micro === 1);
  await clavier('suppression', 4, 'Delete', (p) => p.temps === 'silence');

  await page.clic(cse(4), { modifiers: 8 });
  await calme();
  verifier(await page.eval(() => window.fm1.ctx.choix.pas) === 4 && (await unPas(0, 4)).notes[0] === 48, 'Maj-clic choisit sans changer');
  const boite = (sel) => page.eval((q) => { const r = document.querySelector(q)?.getBoundingClientRect(); return r && { haut: r.y, bas: r.bottom, h: r.height, w: r.width }; }, sel);
  const ouverte = (sel) => page.eval((q) => document.querySelector(q)?.matches(':popover-open') ?? false, sel);
  const grilleChoisie = await boite('#seq .sq-grille');
  const bulle = await boite('#seq .sq-pas-choisi');
  verifier(await ouverte('#seq .sq-pas-choisi'), 'Maj-clic : réglages du pas en popover');
  verifier(bulle.bas <= grilleChoisie.haut, 'le popover ne couvre pas la grille');
  const titreEtReglages = Math.min((await boite('#seq .sq header h2')).haut, (await boite('#seq .sq-reglages')).haut);
  verifier(bulle.bas <= titreEtReglages, `le popover ne couvre ni le titre ni les réglages (${bulle.bas} <= ${titreEtReglages})`);
  await page.eval(() => window.fm1.ctx.choix.choisirPas(null));
  await calme();
  verifier(!(await ouverte('#seq .sq-pas-choisi')) && Math.abs((await boite('#seq .sq-grille')).h - grilleChoisie.h) < 0.5, 'la grille garde sa hauteur, popover ouvert ou fermé');
  await page.clic(cse(4));
  await calme();
  verifier(!(await ouverte('#seq .sq-pas-choisi')), 'un clic simple n’ouvre pas le popover');
  await annuler();
  await page.clic(cse(4), { button: 'right' });
  await calme();
  verifier(await ouverte('#seq .sq-pas-choisi'), 'clic droit : popover');
  await page.eval((q) => document.querySelector(q).focus(), cse(4));
  await page.frapper('Escape');
  await calme();
  verifier(!(await ouverte('#seq .sq-pas-choisi')), 'Échap le ferme');
  await page.clic(cse(4), { modifiers: 8 });
  await calme();
  const champ = (texte) => `[...document.querySelectorAll('#seq .sq-champs label')].find((l) => l.firstElementChild.textContent === '${texte}').lastElementChild`;
  const regler = (nom, v, type) => page.eval(`(() => { const c = ${champ(nom)}; c.value = '${v}'; c.dispatchEvent(new Event('${type}', { bubbles: true })); ${type === 'input' ? "c.dispatchEvent(new Event('change', { bubbles: true }));" : ''} })()`);
  await geste('pas choisi, vélocité', 0, 4, () => regler('Vélocité', 60, 'input'), (p) => p.velocite === 60);
  await geste('pas choisi, niveau', 0, 4, () => regler('Niveau', 3, 'change'), (p) => p.niveau === 3);
  await geste('pas choisi, répétitions', 0, 4, () => regler('Répétitions', 2, 'change'), (p) => p.rat === 2);
  await geste('pas choisi, décalage', 0, 4, () => regler('Décalage', -12, 'input'), (p) => p.micro === -12);
  await geste('pas choisi, condition', 0, 4, () => regler('Condition', 2, 'change'), (p) => p.vu.condition === 2);
  await geste('pas choisi, verrou', 0, 4, () => page.eval(() => {
    const s = document.querySelector('#seq select[aria-label="Ajouter un verrou de paramètre"]');
    s.value = '1';
    s.dispatchEvent(new Event('change'));
  }), (p) => p.vu.verrous[1] !== undefined);
  // Un pas choisi n'enregistre rien tant que « Écrire en jouant » est éteint.
  const avantJeu = await unPas(0, 4);
  await page.clic('#clavier .cl-touche[data-n="67"]');
  await page.eval(() => { for (const o of [[0x90, 62, 90], [0x80, 62, 0]]) for (const s of ['fm1', 'clavier']) window.fm1.ctx.pont.simuler.midi(s, o); });
  await calme(200);
  verifier(egal(await unPas(0, 4), avantJeu), 'pas choisi : jouer (écran, FM-1, clavier MIDI) n’écrit rien');
  await page.clic('#seq .sq-ecoute');
  verifier(await page.eval(() => document.querySelector('#seq .sq-ecoute').getAttribute('aria-pressed') === 'true'), '« Écrire en jouant » s’allume');
  await geste('pas choisi + touche à l’écran', 0, 4, () => page.clic('#clavier .cl-touche[data-n="67"]'), (p) => egal(p.notes, [67]));
  await geste('pas choisi + accord au clavier du Mac', 0, 4, async () => {
    await page.eval(() => document.activeElement.blur());
    for (const code of ['KeyZ', 'KeyC', 'KeyB']) await page.touche('keyDown', { key: code.at(-1).toLowerCase(), code });
    for (const code of ['KeyZ', 'KeyC', 'KeyB']) await page.touche('keyUp', { key: code.at(-1).toLowerCase(), code });
  }, (p) => egal(p.notes, [53, 57, 60]));
  await page.eval(() => window.fm1.ctx.choix.choisirPas(null));
  await attendre(60);
  verifier(await page.eval(() => document.querySelector('#seq .sq-ecoute').getAttribute('aria-pressed') === 'false'), 'pas refermé : « Écrire en jouant » s’éteint');
  // un clic simple ferme les réglages du pas, donc le bouton : il ne reste pas allumé hors de vue
  await page.eval(() => window.fm1.ctx.choix.choisirPiste(0));
  await page.clic('#seq .sq-case[data-i="4"]', { modifiers: 8 });
  await attendre(120);
  await page.clic('#seq .sq-ecoute');
  const allumee4 = await page.eval(() => document.querySelector('#seq .sq-ecoute').getAttribute('aria-pressed'));
  await page.clic('#seq .sq-case[data-i="6"]');
  await calme(200);
  const pas6 = await unPas(0, 6);
  await page.eval(() => { for (const o of [[0x90, 71, 90], [0x80, 71, 0]]) window.fm1.ctx.pont.simuler.midi('clavier', o); });
  await calme(200);
  verifier(allumee4 === 'true' && await page.eval(() => document.querySelector('#seq .sq-ecoute').getAttribute('aria-pressed') === 'false') && egal(await unPas(0, 6), pas6), 'clic simple sur un autre pas : « Écrire en jouant » s’éteint, jouer n’écrit plus rien');
  await page.clic('#seq .sq-case[data-i="6"]');
  await page.eval(() => window.fm1.ctx.choix.choisirPas(null));
  await calme(200);

  // Enregistré sur le FM-1 (PLAY, REC, des touches), puis corrigé dans l'appli : la note tombée au mauvais endroit bouge.
  await page.eval(async () => { const k = window.fm1.ctx.karma; for (let i = 0; i < 16; i++) await k.reglerPas(0, i, { notes: [], temps: 'silence', decalage: 0 }); await k.vider(); });
  const appuyer = (bit) => page.eval(async (b) => { const j = window.fm1.ctx.pont.jumeau; await j.boutons(1 << b); await new Promise((r) => setTimeout(r, 120)); await j.boutons(0); }, bit);
  const [PLAY, REC] = await page.eval(() => ['Lecture', 'Enregistrer'].map((n) => Number([...document.querySelectorAll('.mc-bouton')].find((b) => b.textContent.includes(n) || b.getAttribute('aria-label')?.includes(n))?.dataset.bit)));
  await appuyer(PLAY); await attendre(500); await appuyer(REC); await attendre(400);
  await page.eval(async () => { const j = window.fm1.ctx.pont.jumeau; for (const n of [55, 59]) { await j.midi([0x90, n, 100]); await new Promise((r) => setTimeout(r, 90)); await j.midi([0x80, n, 0]); await new Promise((r) => setTimeout(r, 420)); } });
  await appuyer(REC); await attendre(200); await appuyer(PLAY); await attendre(700); await calme(300);
  const pris = (await boucle()).split(' ');
  const [ou55, vide] = [pris.indexOf('55'), Array.from({ length: 16 }, (_, i) => i).findLast((i) => (pris[i] ?? '.') === '.')];
  verifier(ou55 >= 0 && pris.includes('59'), `enregistré sur la machine : ${pris.join(' ')}`);
  verifier(await page.eval((i) => window.fm1.ctx.karma.etat.pistes[0].pas[i]?.notes[0] === 55 && document.querySelector(`#seq [data-i="${i}"]`).classList.contains('pose'), ou55), 'la note prise s’affiche dans l’appli');
  await geste('note prise sur le FM-1 : elle se déplace', 0, vide, async () => page.glisser(await centre(cse(ou55)), await centre(cse(vide))), (p) => p.notes[0] === 55);
  await poserBoucle('. . . . 48');
  await calme();

  const avantEffacer = await machine(0);
  await page.clic('#seq .sq header button.sq-effacer:last-child');
  await confirmer();
  await calme(200);
  verifier((await unPas(0, 4)).temps === 'silence', 'effacer la séquence après confirmation');
  await annuler();
  await calme(200);
  verifier(egal(await machine(0), avantEffacer), 'effacement annulé');
  await page.eval(() => window.fm1.ctx.karma.regler(0, 29, 40));
  await calme(200);
  verifier(await page.eval(() => document.querySelectorAll('#seq .sq-rangee').length === 2 && document.querySelectorAll('#seq [data-i]').length === 40), '40 pas : deux sauvées');
  await page.eval(() => window.fm1.ctx.karma.regler(0, 29, 16));
  await calme();

  /* ---- la batterie ---- */
  titre('batterie');
  await page.eval(async () => {
    const { ctx } = window.fm1;
    ctx.choix.choisirPiste(3);
    await ctx.karma.vider();
    await ctx.karma.regler(3, 29, 16);
    for (let i = 0; i < 16; i++) for (let v = 0; v < 16; v++) if (ctx.karma.etat.pistes[3].pas[i].voies[v].actif) await ctx.karma.reglerPasBatterie(i, v, { actif: false });
  });
  await calme(300);
  const bte = (v, i) => `#seq .bt-case[data-v="${v}"][data-i="${i}"]`;
  verifier(await page.eval(() => document.querySelectorAll('#seq .bt-voie').length === 16 && document.querySelectorAll('#seq .bt-case').length === 256), '16 voies nommées, 16 pas');
  await geste('clic', 3, 2, () => page.clic(bte(2, 2)), (p) => p.on === 4 && p.vu.voies[2].actif);
  await geste('peindre en glissant', 3, 6, async () => page.glisser(await centre(bte(0, 2)), await centre(bte(0, 6)), 16), (p) => p.on === 1);
  await page.clic(bte(5, 1));
  await calme();
  await geste('glisser une frappe : elle se déplace', 3, 3, async () => page.glisser(await centre(bte(5, 1)), await centre(bte(6, 3)), 16), (p) => p.vu.voies[6].actif);
  await geste('glisser une frappe : l’ancienne case est vide', 3, 1, async () => page.glisser(await centre(bte(5, 1)), await centre(bte(5, 4)), 16), (p) => !p.vu.voies[5].actif);
  await geste('Option et flèche : la frappe se déplace', 3, 2, async () => { await page.eval((s) => document.querySelector(s).focus(), bte(5, 1)); await page.frapper('ArrowRight', { modifiers: 1 }); }, (p) => p.vu.voies[5].actif);
  /* Option en glissant : une copie ; ⌘D : la même au pas suivant ; Option sans glisser : les répétitions */
  {
    const poserFrappe = async (v, i, champs) => { await page.eval(async ([a, b, c]) => { await window.fm1.ctx.karma.reglerPasBatterie(b, a, c); await window.fm1.ctx.karma.vider(); }, [v, i, champs]); await calme(); };
    await poserFrappe(5, 1, { actif: true, niveau: 2, repetitions: 1 });
    await poserFrappe(5, 6, { actif: false, niveau: 0, repetitions: 0 });
    await poserFrappe(5, 2, { actif: false, niveau: 0, repetitions: 0 });
    const [a, b] = [await centre(bte(5, 1)), await centre(bte(5, 6))];
    await page.souris('mousePressed', a, { modifiers: 1 });
    for (let k = 1; k <= 6; k++) await page.souris('mouseMoved', { x: a.x + ((b.x - a.x) * k) / 6, y: a.y }, { modifiers: 1 });
    await page.souris('mouseReleased', { x: b.x, y: a.y }, { modifiers: 1 });
    await calme();
    const [g1, g6] = [(await unPas(3, 1)).vu.voies[5], (await unPas(3, 6)).vu.voies[5]];
    verifier(g1.actif && g1.niveau === 2 && g1.repetitions === 1 && g6.actif && g6.niveau === 2 && g6.repetitions === 1, `frappe, Option en glissant : copiée avec son niveau et ses répétitions ${JSON.stringify([g1, g6])}`);
    await page.eval((q) => document.querySelector(q).focus(), bte(5, 1));
    await page.frapper('d', { modifiers: 4 });
    await calme();
    verifier((await unPas(3, 2)).vu.voies[5].actif && (await unPas(3, 1)).vu.voies[5].actif, 'frappe, ⌘D : la même au pas suivant');
    await page.souris('mousePressed', a, { modifiers: 1 });
    await page.souris('mouseReleased', a, { modifiers: 1 });
    await calme();
    verifier((await unPas(3, 1)).vu.voies[5].repetitions === 2, 'frappe, Option et clic sans glisser : les répétitions');
    for (const i of [1, 2, 6]) await poserFrappe(5, i, { actif: i === 1, niveau: 0, repetitions: 0 });
  }
  /* une frappe lâchée sur une autre : elles échangent, rien ne se perd */
  await page.eval(async () => { const k = window.fm1.ctx.karma; await k.reglerPasBatterie(9, 5, { actif: true, niveau: 2, repetitions: 1 }); await k.vider(); });
  await calme(150);
  const avantEchange = await machine(3);
  await page.glisser(await centre(bte(5, 1)), await centre(bte(5, 9)), 16);
  await calme();
  const [f1, f9] = [(await unPas(3, 1)).vu.voies[5], (await unPas(3, 9)).vu.voies[5]];
  verifier(f1.actif && f1.niveau === 2 && f1.repetitions === 1 && f9.actif && f9.niveau === 0, `frappe sur frappe : elles échangent ${JSON.stringify([f1, f9])}`);
  await annuler();
  verifier(egal(await machine(3), avantEchange), 'frappe sur frappe : une annulation remet tout');
  await page.eval(async () => { const k = window.fm1.ctx.karma; await k.reglerPasBatterie(9, 5, { actif: false, niveau: 0, repetitions: 0 }); await k.vider(); });
  await calme(150);
  await geste('clic : la frappe est retirée', 3, 1, () => page.clic(bte(5, 1)), (p) => !p.vu.voies[5].actif);
  await page.clic(bte(5, 1));
  await calme();
  await geste('clic droit : niveau', 3, 3, () => page.clic(bte(1, 3), { button: 'right' }), (p) => p.on === 2);
  await geste('Option-clic : répétitions', 3, 3, () => page.clic(bte(1, 3), { modifiers: 1 }), (p) => p.vu.voies[1].repetitions === 1);
  const touche = (nom, k, attendu) => geste(`clavier ${nom}`, 3, 5, async () => { await page.eval((s) => document.querySelector(s).focus(), bte(4, 5)); await page.frapper(k); }, attendu);
  await touche('Espace', ' ', (p) => p.on === 16);
  await touche('niveau', 'v', (p) => p.vu.voies[4].actif);
  await touche('répétitions', 'r', (p) => p.vu.voies[4].repetitions === 1);
  await page.eval(() => window.fm1.ctx.choix.choisirPas(5));
  await calme();
  const bat = (nom, v, type) => page.eval(`(() => { const c = [...document.querySelectorAll('#seq .bt-bas label')].find((l) => l.firstElementChild.textContent === '${nom}').lastElementChild; c.value = '${v}'; c.dispatchEvent(new Event('${type}')); c.dispatchEvent(new Event('change')); })()`);
  verifier(await page.eval(() => !document.querySelector('#seq .bt-bas').matches(':popover-open')), 'un pas choisi sans demande n’ouvre rien');
  await page.clic(bte(4, 5), { modifiers: 8 });
  await calme();
  verifier(await page.eval(() => { const b = document.querySelector('#seq .bt-bas'); return b.matches(':popover-open') && b.getBoundingClientRect().bottom <= document.querySelector('#seq .bt-grille').getBoundingClientRect().y; }), 'Maj-clic : popover au-dessus de la grille de batterie');
  const basse = await page.eval(() => Math.min(...[...document.querySelectorAll('#seq .bt-case')].map((c) => c.getBoundingClientRect().height)));
  verifier(basse >= 17.5, `cases de batterie d’au moins 18 px à 1440 × 900 (${basse.toFixed(1)})`);
  await geste('pas choisi, décalage', 3, 5, () => bat('Décalage', 9, 'input'), (p) => p.micro === 9);
  await geste('pas choisi, condition', 3, 5, () => bat('Condition', 1, 'change'), (p) => p.vu.condition === 1);
  await page.eval(() => window.fm1.ctx.choix.choisirPas(null));
  await page.clic(bte(2, 4));
  await calme();
  const avantBatt = await machine(3);
  await page.clic('#seq .bt header button.sq-effacer');
  await confirmer();
  await calme(200);
  verifier((await unPas(3, 4)).on === 0, 'effacer la batterie');
  await annuler();
  await calme(200);
  verifier(egal(await machine(3), avantBatt), 'effacement annulé');
  await page.clic('#seq .bt-voie[data-voie="2"]');
  await attendre(60);
  verifier(await page.eval(() => window.fm1.ctx.choix.voie) === 2, 'clic sur un nom : voie choisie');

  }
  if (partie === 'selection') {
  /* ---- plusieurs notes à la fois : la séquence d'une piste ---- */
  const CMD = 4;
  const OPTION = 1;
  const MAJ = 8;
  const ctrl = (f, ...a) => page.eval(f, ...a);
  const cse = (i) => `#seq .sq-grille [data-i="${i}"]`;
  const bte = (v, i) => `#seq .bt-case[data-v="${v}"][data-i="${i}"]`;
  const boucle = async () => (await Promise.all(Array.from({ length: 16 }, (_, i) => unPas(0, i)))).map((p) => (p.temps === 'note' ? p.notes.join('+') : p.temps === 'liaison' ? '~' : '.')).join(' ').replace(/( \.)+$/, '');
  const poserBoucle = async (l) => {
    await ctrl(async (x) => {
      const k = window.fm1.ctx.karma;
      for (let i = 0; i < 16; i++) { const v = x[i] ?? '.'; await k.reglerPas(0, i, { notes: v === '.' || v === '~' ? [] : v.split('+').map(Number), temps: v === '.' ? 'silence' : v === '~' ? 'liaison' : 'note', velocite: 100, accent: false, glisse: false, niveaux: [0, 0, 0, 0], repetitions: [0, 0, 0, 0] }); }
      await k.vider();
    }, l.split(' '));
    await calme();
  };
  const vu = () => ctrl(() => {
    const h = document.querySelector('#seq header');
    return {
      choisies: [...document.querySelectorAll('#seq .elu')].map((e) => (e.dataset.v ? `${e.dataset.v}.${e.dataset.i}` : e.dataset.i)).join(' '),
      dit: h.querySelector('.sq-info').textContent, effacer: h.querySelector('.sq-effacer:last-child').textContent,
      allume: h.querySelector('.choix-plusieurs, [data-outil="plusieurs"]').getAttribute('aria-pressed') === 'true',
      dedans: Boolean(document.activeElement?.closest('.sq-grille, .bt-grille')),
      dernier: window.fm1.ctx.histoire.dernier, inspecteur: Boolean(document.querySelector('.sq-pas-choisi:popover-open, .bt-bas:popover-open')),
    };
  });
  const choisies = async () => { await attendre(60); return (await vu()).choisies; };
  // appui, déplacements, relâchement ; `modifiers` pendant tout le geste
  const tirer = async (de, vers, modifiers = 0) => {
    const [a, b] = [typeof de === 'string' ? await centre(de) : de, typeof vers === 'string' ? await centre(vers) : vers];
    await page.souris('mouseMoved', a, { buttons: 0, button: 'none' });
    await page.souris('mousePressed', a, { modifiers });
    for (let k = 1; k <= 10; k++) await page.souris('mouseMoved', { x: a.x + ((b.x - a.x) * k) / 10, y: a.y + ((b.y - a.y) * k) / 10 }, { modifiers });
    await page.souris('mouseReleased', b, { modifiers });
    await calme(60);
  };
  const cmdZ = async () => { await page.frapper('z', { modifiers: CMD }); await ctrl(() => window.fm1.ctx.histoire.suite); await calme(120); };
  // Un geste sur les notes choisies : ce que la machine a ensuite, puis UN ⌘Z (au clavier) qui la remet octet pour octet.
  const dUnCoup = async (nom, piste, lire, faire, attendu, apres) => {
    const avant = await machine(piste);
    await faire();
    await calme();
    const lu = await lire();
    verifier(lu === attendu, `${nom} : « ${lu} » au lieu de « ${attendu} »`);
    if (apres !== undefined) { const c = await choisies(); verifier(c === apres, `${nom} : choisies ensuite « ${c} » au lieu de « ${apres} »`); }
    await cmdZ();
    verifier(egal(await machine(piste), avant), `${nom} : un seul ⌘Z remet tout`);
    verifier(await choisies() === '', `${nom} : après ⌘Z, plus rien de choisi`);
  };
  const intact = async (nom, piste, faire) => {
    const [avant, dernier] = [await machine(piste), (await vu()).dernier];
    await faire();
    await calme();
    verifier(egal(await machine(piste), avant) && (await vu()).dernier === dernier, `${nom} : rien n’est écrit`);
  };

  titre('plusieurs notes');
  await ctrl(async () => { const k = window.fm1.ctx.karma; await k.regler(0, 29, 16); await k.regler(0, 25, 0); await k.regler(0, 26, 1); for (let i = 0; i < 16; i++) await k.reglerPas(0, i, { decalage: 0, condition: 0 }); await k.vider(); });
  const SCENE = '48 . 50 . 52 . . . 55 ~';
  await poserBoucle(SCENE);
  const prendre = (a = 0, b = 4) => tirer(cse(a), cse(b), CMD);

  // choisir : ⌘ en glissant, ⌘-clic, ⌘A, le bouton
  await intact('⌘ en glissant', 0, () => prendre());
  let e = await vu();
  verifier(e.choisies === '0 2 4' && e.dit === '3 notes : glisse-les. Option les copie. Suppr les efface.' && e.effacer === 'Effacer les 3 notes', `⌘ en glissant : trois notes choisies, et c’est dit ${JSON.stringify(e)}`);
  await intact('⌘-clic', 0, () => page.clic(cse(9), { modifiers: CMD }));
  verifier(await choisies() === '0 2 4 8 9', `⌘-clic sur une tenue : toute la note s’ajoute (${await choisies()})`);
  await page.clic(cse(2), { modifiers: CMD });
  verifier(await choisies() === '0 4 8 9', `⌘-clic sur une note choisie : elle seule est retirée (${await choisies()})`);
  await page.clic(cse(6), { modifiers: CMD });
  verifier(await choisies() === '0 4 8 9', '⌘-clic sur un pas vide : rien ne change');
  await tirer(cse(1), cse(2), CMD);
  verifier(await choisies() === '0 2 4 8 9', '⌘ en glissant encore : en plus de celles d’avant');
  await tirer(cse(2), { x: 4, y: (await centre(cse(0))).y }, CMD);
  await page.frapper('Escape');
  verifier(await choisies() === '', 'Échap : plus rien de choisi');
  await tirer(cse(3), { x: 4, y: (await centre(cse(0))).y }, CMD);
  verifier(await choisies() === '0 2', `glisser hors de la grille : jusqu’au bord (${await choisies()})`);
  await page.frapper('Escape');
  await ctrl(() => document.activeElement.blur());
  await intact('⌘A', 0, () => page.frapper('a', { modifiers: CMD }));
  e = await vu();
  verifier(e.choisies === '0 2 4 8 9' && e.dedans && await ctrl(() => getSelection().isCollapsed), `⌘A, sans avoir touché la grille : toutes les notes, pas le texte de la page ${JSON.stringify(e)}`);
  await page.frapper('Escape');
  await page.clic('#seq .choix-plusieurs');
  await attendre(60);
  e = await vu();
  verifier(e.allume && e.dit === 'Glisse sur les notes à sélectionner.', `« Sélectionner » s’allume et dit quoi faire ${JSON.stringify(e)}`);
  await intact('« Sélectionner », glisser depuis une note', 0, () => tirer(cse(2), cse(8)));
  verifier(await choisies() === '2 4 8 9', `« Sélectionner » : glisser choisit (${await choisies()})`);
  await intact('« Sélectionner », clic sur une autre note', 0, () => page.clic(cse(0)));
  verifier(await choisies() === '0', `« Sélectionner » : un clic ne garde que cette note (${await choisies()})`);
  verifier((await vu()).dit === '1 note : glisse-la. Option la copie. Suppr l’efface.', 'une seule note : au singulier');
  await dUnCoup('« Sélectionner », glisser les notes choisies', 0, boucle, async () => { await tirer(cse(1), cse(4)); await tirer(cse(2), cse(5)); }, '48 . . . . 50 . 52 55 ~', '5 7');
  await page.frapper('Escape');
  await attendre(60);
  verifier(!(await vu()).allume, 'Échap, rien de choisi : « Sélectionner » s’éteint');

  // un clic simple ne supprime rien
  await prendre();
  await intact('clic simple sur une note choisie', 0, () => page.clic(cse(2)));
  verifier(await choisies() === '', 'clic simple sur une note choisie : elles ne sont plus choisies');
  await prendre();
  await intact('clic simple sur une note qui ne l’est pas', 0, () => page.clic(cse(8)));
  await prendre();
  await intact('clic simple sur un pas vide', 0, () => page.clic(cse(12)));
  await prendre();
  await intact('Option-clic sur une note choisie', 0, () => page.clic(cse(2), { modifiers: OPTION }));
  await dUnCoup('le clic d’après retire de nouveau une note', 0, boucle, () => page.clic(cse(2)), '48 . . . 52 . . . 55 ~');

  // les bouger toutes
  await prendre();
  await dUnCoup('de côté', 0, boucle, () => tirer(cse(2), cse(4)), '. . 48 . 50 . 52 . 55 ~', '2 4 6');
  await prendre();
  const ligne = await ctrl((q) => { const c = document.querySelector(q); return Math.max(6, c.querySelector('.sq-roll').getBoundingClientRect().height / Number(getComputedStyle(c).getPropertyValue('--n'))); }, cse(2));
  const enHaut = async (i, n) => { const a = await centre(cse(i)); await tirer(a, { x: a.x, y: a.y - n * ligne }); };
  await dUnCoup('en hauteur, deux lignes de la gamme', 0, boucle, () => enHaut(2, 2), '52 . 53 . 55 . . . 55 ~', '0 2 4');
  await prendre();
  await dUnCoup('Option en glissant', 0, boucle, () => tirer(cse(0), cse(10), OPTION), '48 . 50 . 52 . . . 55 ~ 48 . 50 . 52', '10 12 14');
  await prendre();
  await dUnCoup('Suppr', 0, boucle, () => page.frapper('Delete'), '. . . . . . . . 55 ~', '');
  await prendre(2, 9);
  await dUnCoup('« Effacer les 3 notes », sans question', 0, boucle, () => page.clic('#seq .sq header button.sq-effacer:last-child'), '48', '');
  await prendre(0, 2);
  await dUnCoup('⌘D : juste après, un temps plus loin', 0, boucle, () => page.frapper('d', { modifiers: CMD }), '48 . 50 . 48 . 50 . 55 ~', '4 6');
  await prendre();
  await dUnCoup('⌘D : trois notes sur cinq pas, deux temps plus loin', 0, boucle, () => page.frapper('d', { modifiers: CMD }), '48 . 50 . 52 . . . 48 . 50 . 52', '8 10 12');
  await prendre();
  await dUnCoup('au bout de la boucle : elles s’arrêtent ensemble', 0, boucle, () => tirer(cse(0), cse(15)), '. . . . . . . . 55 ~ . 48 . 50 . 52', '11 13 15');
  await prendre(2, 9);
  await dUnCoup('au début de la boucle : pareil', 0, boucle, () => tirer(cse(9), cse(0)), '50 . 52 . 48 . 55 ~', '0 2 6 7');
  await prendre(0, 2);
  await dUnCoup('sur une note qui n’est pas choisie : elle prend la place libérée', 0, boucle, () => tirer(cse(0), cse(2)), '52 . 48 . 50 . . . 55 ~', '2 4');
  await poserBoucle('48 ~ ~ . 50 ~ . 52');
  await prendre(0, 1);
  await page.clic(cse(7), { modifiers: CMD });
  await dUnCoup('deux notes éloignées, avec leurs tenues, sur une tenue', 0, boucle, () => tirer(cse(7), cse(8)), '. 48 ~ ~ 50 ~ . . 52', '1 2 3 8');
  await poserBoucle('48 ~ ~ ~ 50 52');
  await prendre(4, 5);
  await dUnCoup('au milieu d’une note longue : la fin se tait', 0, boucle, () => tirer(cse(4), cse(1)), '48 50 52', '1 2');
  await poserBoucle(SCENE);

  // au clavier
  await ctrl((q) => document.querySelector(q).focus(), cse(2));
  await page.frapper('ArrowRight', { modifiers: MAJ });
  await page.frapper('ArrowRight', { modifiers: MAJ });
  verifier(await choisies() === '2 4', `Maj et flèches : deux notes (${await choisies()})`);
  await page.frapper('ArrowLeft', { modifiers: MAJ });
  verifier(await choisies() === '2', `Maj et flèche dans l’autre sens : une de moins (${await choisies()})`);
  await page.frapper('Escape');
  await tirer(cse(2), cse(4), CMD);
  await page.frapper('ArrowRight', { modifiers: MAJ });
  for (let n = 0; n < 3; n++) await page.frapper('ArrowRight', { modifiers: MAJ });
  verifier(await choisies() === '2 4 8 9', `après un glisser, Maj et flèches continuent du même départ (${await choisies()})`);
  await dUnCoup('Option et flèche droite', 0, boucle, () => page.frapper('ArrowRight', { modifiers: OPTION }), '48 . . 50 . 52 . . . 55 ~', '3 5 9 10');
  await prendre();
  await dUnCoup('flèche haut', 0, boucle, () => page.frapper('ArrowUp'), '50 . 52 . 53 . . . 55 ~', '0 2 4');
  await prendre();
  const niveaux = async () => (await Promise.all([0, 2, 4, 8].map((i) => unPas(0, i)))).map((p) => p.niveau).join('');
  await dUnCoup('V : le même niveau pour toutes', 0, niveaux, () => page.frapper('v'), '1110', '0 2 4');
  await prendre();
  await intact('une touche du Mac qui joue une note', 0, () => page.frapper('x', { code: 'KeyX' }));
  verifier(await choisies() === '0 2 4', 'jouer une note au clavier du Mac : elles restent choisies');
  await page.frapper('ArrowRight');
  verifier(await choisies() === '', 'une flèche seule : elles ne sont plus choisies');
  await ctrl(() => window.fm1.ctx.choix.choisirPas(null));

  // Espace garde les notes choisies
  await prendre();
  await intact('Espace', 0, async () => { await page.frapper(' ', { code: 'Space' }); await attendre(500); });
  verifier(await ctrl(() => window.fm1.ctx.karma.etat.transport.joue) && await choisies() === '0 2 4', 'Espace lance la lecture, les notes restent choisies');
  await dUnCoup('en lecture, de côté', 0, boucle, () => tirer(cse(2), cse(3)), '. 48 . 50 . 52 . . 55 ~');
  await page.frapper(' ', { code: 'Space' });
  await attendre(400);

  // les verrous suivent ; 24 au plus sur la piste, même après la fin de la boucle
  await ctrl(async () => { const k = window.fm1.ctx.karma; await k.reglerPas(0, 0, { verrous: { 1: 33 } }); await k.reglerPas(0, 4, { verrous: { 1: 44, 2: 12 } }); await k.vider(); });
  await calme(150);
  const verrous = () => ctrl(async () => { const k = window.fm1.ctx.karma; await k.vider(); await k.relire(); return k.etat.pistes[0].pas.slice(0, 16).map((p, i) => (Object.keys(p.verrous).length ? `${i}${JSON.stringify(p.verrous)}` : '')).filter(Boolean).join(' '); });
  const cmdZLong = async () => { await calme(200); await cmdZ(); await calme(200); };
  await prendre();
  await tirer(cse(0), cse(2));
  await calme(300);
  let lus = await verrous();
  verifier(lus === '2{"1":33} 6{"1":44,"2":12}', `les verrous suivent leurs notes (${lus})`);
  await cmdZLong();
  lus = await verrous();
  verifier(lus === '0{"1":33} 4{"1":44,"2":12}' && await boucle() === SCENE, `un seul ⌘Z remet les notes et leurs verrous (${lus}, ${await boucle()})`);
  await ctrl(() => window.fm1.ctx.histoire.refaire());
  await calme(300);
  lus = await verrous();
  verifier(lus === '2{"1":33} 6{"1":44,"2":12}', `⇧⌘Z les redéplace avec leurs verrous (${lus})`);
  await cmdZLong();
  await prendre();
  await tirer(cse(0), cse(10), OPTION);
  await calme(300);
  lus = await verrous();
  verifier(lus === '0{"1":33} 4{"1":44,"2":12} 10{"1":33} 14{"1":44,"2":12}', `copiées avec leurs verrous (${lus})`);
  await cmdZLong();
  lus = await verrous();
  verifier(lus === '0{"1":33} 4{"1":44,"2":12}', `un seul ⌘Z retire la copie et ses verrous (${lus})`);
  await ctrl(async () => { const k = window.fm1.ctx.karma; for (let n = 0; n < 19; n++) await k.reglerPas(0, 20 + n, { verrous: { 1: 10 } }); await k.vider(); });
  await calme(200);
  await ctrl(() => document.querySelectorAll('#messages p').forEach((p) => p.remove()));
  await prendre();
  const avantTrop = await machine(0);
  await tirer(cse(0), cse(10), OPTION);
  await calme(300);
  verifier(egal(await machine(0), avantTrop) && /24 verrous au plus.*25/.test(await ctrl(() => document.querySelector('#messages').textContent)), `25 verrous demandés : rien n’est écrit, c’est dit (« ${await ctrl(() => document.querySelector('#messages').textContent)} »)`);
  verifier(await choisies() === '0 2 4', 'copie refusée : les notes restent choisies');
  await tirer(cse(0), cse(2));
  await calme(300);
  verifier(await boucle() === '. . 48 . 50 . 52 . 55 ~', `les déplacer reste possible (${await boucle()})`);
  await cmdZLong();
  await ctrl(async () => { const k = window.fm1.ctx.karma; await k.reglerPas(0, 0, { verrous: { 1: null } }); await k.reglerPas(0, 4, { verrous: { 1: null, 2: null } }); for (let n = 0; n < 19; n++) await k.reglerPas(0, 20 + n, { verrous: { 1: null } }); await k.vider(); });
  await calme(200);

  // ce qui les fait oublier
  await prendre();
  await ctrl(async () => { window.fm1.ctx.choix.choisirPiste(1); await window.fm1.ctx.karma.vider(); });
  await calme(150);
  verifier(await choisies() === '' && !/note/.test((await vu()).dit), 'changer de piste : plus rien de choisi');
  await ctrl(async () => { window.fm1.ctx.choix.choisirPiste(0); await window.fm1.ctx.karma.vider(); });
  await calme(150);
  verifier(await choisies() === '', 'revenir sur la piste : toujours rien');
  await prendre();
  await ctrl(async () => { await window.fm1.ctx.karma.relire(); });
  await calme(150);
  verifier(await choisies() === '', 'tout relu : plus rien de choisi');
  await prendre();
  await ctrl(async () => { const k = window.fm1.ctx.karma; await k.regler(0, 29, 4); await k.vider(); });
  await calme(150);
  verifier(await choisies() === '0 2' && (await vu()).dit.startsWith('2 notes'), `boucle raccourcie : celles qui en sortent ne sont plus choisies (${await choisies()})`);
  await ctrl(async () => { const k = window.fm1.ctx.karma; await k.regler(0, 29, 16); await k.vider(); });
  await calme(150);
  await prendre();
  await page.clic(cse(4), { modifiers: MAJ });
  await calme();
  e = await vu();
  verifier(e.choisies === '' && e.inspecteur, 'Maj-clic : les réglages du pas, plus rien de choisi');
  await prendre();
  e = await vu();
  verifier(!e.inspecteur && e.choisies === '0 2 4', 'réglages du pas ouverts : ⌘ en glissant les referme');
  await ctrl(() => window.fm1.ctx.pont.simuler.brancher(false));
  await calme(250);
  verifier(await ctrl(() => window.fm1.ctx.choix.lot === null && !document.querySelector('#seq .elu')) && !/note/.test((await vu()).dit), `débranché : plus rien de choisi (${(await vu()).dit})`);
  await ctrl(() => window.fm1.ctx.pont.simuler.brancher(true));
  await page.jusqua(() => window.fm1.ctx.karma.etat.pret);
  await calme(400);

  // 40 pas, deux rangées : d'une rangée à l'autre, et la fin de la boucle
  await ctrl(async () => { const k = window.fm1.ctx.karma; await k.regler(0, 29, 40); for (const i of [30, 33, 39]) await k.reglerPas(0, i, { notes: [48], temps: 'note', velocite: 100 }); await k.vider(); });
  await calme(250);
  const droite = await ctrl(() => { const r = document.querySelector('#seq .sq-grille').getBoundingClientRect(); return r.right - 6; });
  await tirer(cse(30), { x: droite, y: (await centre(cse(39))).y }, CMD);
  verifier(await choisies() === '30 33 39', `deux rangées, jusqu’après le dernier pas (${await choisies()})`);
  await page.frapper('Escape');
  await ctrl(async () => { const k = window.fm1.ctx.karma; for (const i of [30, 33, 39]) await k.reglerPas(0, i, { notes: [], temps: 'silence' }); await k.regler(0, 29, 16); await k.vider(); });
  await calme(200);

  /* ---- plusieurs frappes à la fois : la batterie ---- */
  titre('plusieurs frappes');
  await prendre();
  await ctrl(async () => { const { ctx } = window.fm1; ctx.choix.choisirPiste(3); await ctx.karma.vider(); await ctx.karma.regler(3, 29, 16); await ctx.karma.vider(); });
  await calme(300);
  verifier(await ctrl(() => window.fm1.ctx.choix.lot === null) && !/note|frappe/.test((await vu()).dit), 'des notes choisies, puis la batterie : plus rien de choisi');
  // « son.pas » des frappes posées, dans l'ordre des lignes ; un niveau autre que Normal suit
  const frappes = () => ctrl(async () => {
    const k = window.fm1.ctx.karma;
    await k.vider();
    const lus = [];
    for (let i = 0; i < 16; i++) {
      const a = Array.from(await window.fm1.ctx.pont.jumeau.sysex(33, [i])).slice(1);
      const on = a[0] | (a[1] << 7) | (a[2] << 14);
      for (let v = 0; v < 16; v++) if (on & (1 << v)) lus.push([v, i, k.etat.pistes[3].pas[i].voies[v].niveau]);
    }
    return lus.sort((x, y) => x[0] - y[0] || x[1] - y[1]).map(([v, i, n]) => `${v}.${i}${n ? `/${n}` : ''}`).join(' ');
  });
  const poserFrappes = async (l) => {
    await ctrl(async (x) => {
      const k = window.fm1.ctx.karma;
      for (let i = 0; i < 16; i++) for (let v = 0; v < 16; v++) {
        const f = x.find(([a, b]) => a === v && b === i);
        const la = k.etat.pistes[3].pas[i].voies[v];
        if (la.actif !== Boolean(f) || la.niveau !== (f?.[2] ?? 0) || la.repetitions) await k.reglerPasBatterie(i, v, { actif: Boolean(f), niveau: f?.[2] ?? 0, repetitions: 0 });
      }
      await k.vider();
    }, l);
    await calme(150);
  };
  const DEPART = [[0, 0], [0, 4], [2, 4, 2], [3, 9], [5, 1]];
  const LUES = '0.0 0.4 2.4/2 3.9 5.1';
  await poserFrappes(DEPART);
  verifier(await frappes() === LUES, `départ : ${await frappes()}`);
  await ctrl(() => document.activeElement.blur());
  await page.frapper('a', { modifiers: CMD });
  verifier(await choisies() === '0.0 0.4 2.4 3.9 5.1', `⌘A en arrivant sur la batterie, sans l’avoir touchée : toutes (${await choisies()})`);
  await page.frapper('Escape');
  const prendreB = () => tirer(bte(0, 0), bte(2, 4), CMD);
  await intact('⌘ en glissant', 3, prendreB);
  e = await vu();
  verifier(e.choisies === '0.0 0.4 2.4' && e.dit === '3 frappes : glisse-les. Option les copie. Suppr les efface.' && e.effacer === 'Effacer les 3 frappes', `⌘ en glissant : le rectangle ${JSON.stringify(e)}`);
  await intact('⌘-clic', 3, () => page.clic(bte(3, 9), { modifiers: CMD }));
  verifier(await choisies() === '0.0 0.4 2.4 3.9', '⌘-clic : une de plus');
  await page.clic(bte(0, 4), { modifiers: CMD });
  verifier(await choisies() === '0.0 2.4 3.9', '⌘-clic : une de moins');
  await page.frapper('Escape');
  verifier(await choisies() === '', 'Échap : plus rien de choisi');
  await ctrl(() => document.activeElement.blur());
  await page.frapper('a', { modifiers: CMD });
  verifier(await choisies() === '0.0 0.4 2.4 3.9 5.1', `⌘A : toutes (${await choisies()})`);
  await intact('clic simple sur une frappe choisie', 3, () => page.clic(bte(2, 4)));
  verifier(await choisies() === '', 'clic simple : plus rien de choisi');
  for (const outil of ['niveau', 'rat']) {
    await page.clic(`#seq [data-outil="${outil}"]`);
    for (const [ou, ici] of [['choisie', bte(2, 4)], ['autre', bte(3, 9)], ['vide', bte(4, 12)]]) {
      await prendreB();
      await intact(`outil « ${outil} », clic sur une case ${ou}`, 3, () => page.clic(ici));
      verifier(await choisies() === '', `outil « ${outil} », clic sur une case ${ou} : plus rien de choisi`);
    }
  }
  await page.clic('#seq [data-outil="poser"]');
  for (const [ou, ici] of [['choisie', bte(2, 4)], ['autre', bte(3, 9)], ['vide', bte(4, 12)]]) {
    await prendreB();
    await intact(`Option-clic sur une case ${ou}`, 3, () => page.clic(ici, { modifiers: OPTION }));
    await prendreB();
    await intact(`clic sur une case ${ou}`, 3, () => page.clic(ici));
  }
  await page.clic('#seq [data-outil="plusieurs"]');
  await attendre(60);
  verifier((await vu()).allume && await ctrl(() => document.querySelectorAll('#seq [data-outil][aria-pressed="true"]').length) === 1, '« Sélectionner » s’allume seul');
  await intact('« Sélectionner », glisser depuis une frappe', 3, () => tirer(bte(0, 0), bte(2, 4)));
  await dUnCoup('« Sélectionner », puis glisser l’une d’elles', 3, frappes, () => tirer(bte(0, 4), bte(0, 6)), '0.2 0.6 2.6/2 3.9 5.1', '0.2 0.6 2.6');
  await page.clic('#seq [data-outil="poser"]');
  await attendre(60);
  verifier(!(await vu()).allume, '« Poser » éteint « Sélectionner »');
  await prendreB();
  await dUnCoup('de côté', 3, frappes, () => tirer(bte(0, 0), bte(0, 3)), '0.3 0.7 2.7/2 3.9 5.1', '0.3 0.7 2.7');
  await prendreB();
  await dUnCoup('en hauteur : d’autres sons', 3, frappes, () => tirer(bte(0, 4), bte(1, 4)), '1.0 1.4 3.4/2 3.9 5.1', '1.0 1.4 3.4');
  await prendreB();
  await dUnCoup('Option en glissant', 3, frappes, () => tirer(bte(0, 0), bte(0, 8), OPTION), '0.0 0.4 0.8 0.12 2.4/2 2.12/2 3.9 5.1', '0.8 0.12 2.12');
  await prendreB();
  await dUnCoup('Suppr', 3, frappes, () => page.frapper('Delete'), '3.9 5.1', '');
  await prendreB();
  await dUnCoup('« Effacer les 3 frappes », sans question', 3, frappes, () => page.clic('#seq .bt header button.sq-effacer'), '3.9 5.1', '');
  await prendreB();
  await dUnCoup('⌘D : juste après, deux temps plus loin', 3, frappes, () => page.frapper('d', { modifiers: CMD }), '0.0 0.4 0.8 0.12 2.4/2 2.12/2 3.9 5.1', '0.8 0.12 2.12');
  await prendreB();
  await dUnCoup('au coin de la grille : elles s’arrêtent ensemble', 3, frappes, () => tirer(bte(0, 0), bte(15, 15)), '3.9 5.1 13.11 13.15 15.15/2', '13.11 13.15 15.15');
  await prendreB();
  await dUnCoup('sur une frappe qui n’est pas choisie : elle prend la place libérée', 3, frappes, () => tirer(bte(2, 4), bte(3, 9)), '1.5 1.9 2.4 3.9/2 5.1', '1.5 1.9 3.9');
  await prendreB();
  await dUnCoup('V : le même niveau pour toutes', 3, frappes, () => page.frapper('v'), '0.0/1 0.4/1 2.4/1 3.9 5.1', '0.0 0.4 2.4');
  await prendreB();
  await dUnCoup('Option et flèche bas', 3, frappes, () => page.frapper('ArrowDown', { modifiers: OPTION }), '1.0 1.4 3.4/2 3.9 5.1', '1.0 1.4 3.4');
  await prendreB();
  await page.frapper('ArrowRight');
  verifier(await choisies() === '', 'une flèche seule : elles ne sont plus choisies');
  await ctrl((q) => document.querySelector(q).focus(), bte(0, 3));
  await page.frapper('ArrowRight', { modifiers: MAJ });
  await page.frapper('ArrowDown', { modifiers: MAJ });
  await page.frapper('ArrowDown', { modifiers: MAJ });
  verifier(await choisies() === '0.4 2.4', `Maj et flèches : le rectangle grandit (${await choisies()})`);
  await ctrl(async () => { window.fm1.ctx.choix.choisirPiste(0); await window.fm1.ctx.karma.vider(); });
  await calme(250);
  verifier(await ctrl(() => window.fm1.ctx.choix.lot === null && !document.querySelector('.elu')) && !/frappe/.test((await vu()).dit), 'des frappes choisies, puis une autre piste : plus rien de choisi');

  // la légende, plus longue, reste entière à l'écran ; l'en-tête garde sa hauteur, et son bouton sa place
  const enTete = () => ctrl(() => {
    const e = document.querySelector('#seq header');
    const info = e.querySelector('.sq-info').getBoundingClientRect();
    return {
      deborde: e.scrollWidth - e.clientWidth, haut: Math.round(e.getBoundingClientRect().height), bouton: Math.round(e.querySelector('.choix-plusieurs, [data-outil="plusieurs"]').getBoundingClientRect().left),
      coupes: [...e.querySelectorAll('button, h2')].filter((x) => x.getClientRects().length && (x.scrollWidth > x.clientWidth + 1 || x.getBoundingClientRect().height > 32)).map((x) => x.textContent),
      lu: [...e.querySelectorAll('.sq-info span')].filter((x) => { const r = x.getBoundingClientRect(); return r.right <= info.right + 0.5 && r.bottom <= info.bottom + 1; }).map((x) => x.textContent).join(' '),
    };
  });
  for (const [l, h] of [[1280, 800], [1440, 900], [2560, 1308]]) {
    await page.taille(l, h);
    const b = await ctrl(() => { const p = document.querySelector('#sq-legende'); p.showPopover(); const r = p.getBoundingClientRect(); const o = { haut: r.top, bas: r.bottom, droite: r.right, coupe: p.scrollHeight > p.clientHeight + 1, W: innerWidth, H: innerHeight }; p.hidePopover(); return o; });
    verifier(b.haut >= 0 && b.bas <= b.H && b.droite <= b.W && !b.coupe, `légende entière à ${l} × ${h} ${JSON.stringify(b)}`);
    const avant = await enTete();
    await prendre();
    await attendre(80);
    const t = await enTete();
    verifier(t.deborde <= 0 && !t.coupes.length && /^3 notes : glisse-les\./.test(t.lu) && t.haut === avant.haut && Math.abs(t.bouton - avant.bouton) <= 16, `en-tête de la séquence à ${l} × ${h} : entier, il ne bouge pas ${JSON.stringify([avant, t])}`);
    await page.frapper('Escape');
  }
  await page.taille(1440, 900);
  }
  if (partie === 'ecran') {
  /* ---- le Slicer ---- */
  titre('slicer');
  await page.eval(() => window.fm1.ctx.choix.choisirPiste(0));
  await calme(400);
  const param = (t, id) => page.eval(async (a, b) => { await window.fm1.ctx.karma.vider(); const r = await window.fm1.ctx.pont.jumeau.sysex(31, [a, b]); return (r[2] | (r[3] << 7)) - 8192; }, t, id);
  const motif = await param(0, 46);
  const voulu = motif === 7 ? 3 : 7;
  await page.clic(`#detail .sl-motif[data-motif="${voulu}"]`);
  await calme();
  verifier(await param(0, 46) === voulu, 'motif choisi parmi les 16');
  verifier(await page.eval((n) => [...document.querySelectorAll('#detail .sl-bande i')].map((i) => (i.classList.contains('on') ? 'x' : '.')).join('') === window.fm1.ctx.cat.MOTIFS_SLICER[n - 1], voulu), 'bande = motif');
  await annuler();
  verifier(await param(0, 46) === motif, 'motif annulé');

  await page.eval(() => window.fm1.ctx.karma.regler(0, 45, 0));
  await calme();
  verifier(await page.eval(() => { const c = document.querySelector('#detail .sl-coupe'); return !c.hidden && c.textContent === 'Coupé · un motif l’allume' && c.getBoundingClientRect().width > 0; }), '« Coupé » écrit');
  verifier(await page.eval(() => { const c = document.querySelector('#detail .sl-coupe').getBoundingClientRect(); const b = document.querySelector('#detail .sl-bande').getBoundingClientRect(); return Math.abs(c.width - b.width) < 2 && Math.abs(c.height - b.height) < 2; }), '« Coupé » : l’état de toute la bande, pas une bulle posée dessus');
  verifier(await page.eval(() => [...document.querySelectorAll('#detail .sl-bande i')].every((i) => { const [r, v, bl] = getComputedStyle(i).backgroundColor.match(/[\d.]+/g).map(Number); return Math.max(r, v, bl) - Math.min(r, v, bl) < 20 && Math.max(r, v, bl) < 90; })), 'bande éteinte quand le Slicer est coupé');
  const m0 = await param(0, 46);
  const autre = m0 === 9 ? 2 : 9;
  await page.clic(`#detail .sl-motif[data-motif="${autre}"]`);
  await calme();
  verifier(await param(0, 45) === 1 && await param(0, 46) === autre, 'choisir un motif passe le Slicer sur Gate');
  await annuler();
  verifier(await param(0, 45) === 0 && await param(0, 46) === m0, 'une seule annulation rend le motif et le mode coupé');

  /* ---- les notes, source par source ---- */
  titre('notes');
  await page.eval(() => {
    const { ctx } = window.fm1;
    window.__envoyees = [];
    const brut = ctx.pont.appeler.bind(ctx.pont);
    ctx.pont.appeler = (nom, a) => { if (nom === 'note') window.__envoyees.push([a.note, a.velocite]); return brut(nom, a); };
  });
  const allumee = (n, classe) => page.eval((a, b) => document.querySelector(`#clavier .cl-touche[data-n="${a}"]`)?.classList.contains(b) ?? false, n, classe);
  const jouees = () => page.eval(() => document.querySelectorAll('#clavier .cl-touche.jouee').length);
  const midi = (source, o) => page.eval((s, x) => window.fm1.ctx.pont.simuler.midi(s, x), source, o);
  for (const [source, note] of [['fm1', 60], ['clavier', 64]]) {
    await midi(source, [0x90, note, 100]);
    await attendre(60);
    verifier(await allumee(note, source), `${source} : note allumée dans sa couleur`);
    verifier(await page.eval(() => /Joué : [A-G]/.test(document.querySelector('.cl-joue').textContent)), `${source} : nom de la note`);
    await midi(source, [0x80, note, 0]);
    await attendre(60);
    verifier(!(await jouees()), `${source} : éteinte`);
  }
  const k67 = await centre('#clavier .cl-touche[data-n="67"]');
  await page.souris('mousePressed', k67);
  await attendre(80);
  verifier(await allumee(67, 'ecran'), 'écran : allumée');
  await page.souris('mouseReleased', k67);
  await attendre(80);
  verifier(!(await jouees()), 'écran : éteinte');
  await page.touche('keyDown', { key: 'z', code: 'KeyZ' });
  await attendre(60);
  verifier(await allumee(53, 'ecran'), 'clavier du Mac : F3 allumée');
  await page.touche('keyUp', { key: 'z', code: 'KeyZ' });
  await attendre(60);
  verifier(!(await jouees()), 'clavier du Mac : éteinte');
  await page.eval(() => window.fm1.ctx.pont.appeler('tempo.lecture', { joue: true }));
  await page.eval(async () => { const k = window.fm1.ctx.karma; for (let i = 0; i < 16; i += 1) await k.reglerPas(0, i, { notes: [62], temps: 'note', velocite: 100 }); });
  verifier(await page.jusqua(() => document.querySelector('#clavier .cl-touche.par-seq') !== null, 6000).catch(() => false), 'séquence : note marquée dans la couleur de la piste');
  verifier(await page.jusqua(() => document.querySelector('#seq .sq-case.tete') !== null, 6000).catch(() => false), 'tête de lecture');
  await page.eval(() => window.fm1.ctx.pont.appeler('tempo.lecture', { joue: false }));
  verifier(await page.jusqua(() => !document.querySelector('#clavier .cl-touche.par-seq') && !document.querySelector('#seq .sq-case.tete'), 6000).catch(() => false), 'arrêt : tout s’éteint');

  titre('touches du FM-1 et accords');
  const marquees = (classe) => page.eval((c) => [...document.querySelectorAll(`.mc-touche.${c}`)].map((t) => Number(t.dataset.k)), classe);
  const dessinees = () => marquees('jouee');
  const etat = async () => ({ jouee: await marquees('jouee'), doute: await marquees('doute'), sonne: await marquees('sonne') });
  const voit = async (attendu, texte) => {
    const lu = await etat();
    const voulu = { jouee: [], doute: [], sonne: [], ...attendu };
    verifier(egal(lu, voulu), `${texte} ${JSON.stringify(lu)}`);
  };
  const dit = () => page.eval(() => document.querySelector('.cl-joue').textContent);
  const reglerPiste = (valeurs) => page.eval(async (v) => { for (const [id, x] of v) await window.fm1.ctx.karma.regler(window.fm1.ctx.choix.piste, id, x); }, valeurs);
  const defaut = await page.eval(() => [25, 26, 27, 28, 49, 52].map((id) => [id, window.fm1.ctx.karma.etat.pistes[window.fm1.ctx.choix.piste].params[id]]));
  await reglerPiste([[25, 0], [26, 0], [27, 0], [28, 0], [49, 0], [52, 0]]);
  for (const source of ['fm1', 'clavier']) {
    const faux = [];
    for (let k = 0; k < 27; k++) {
      await midi(source, [0x90, 53 + k, 100]);
      await attendre(20);
      const vue = await page.eval((q) => { const t = document.querySelector(`.mc-touche[data-k="${q}"]`); return [t.classList.contains('noire'), getComputedStyle(t, '::before').backgroundColor, getComputedStyle(t, '::after').borderTopWidth]; }, k);
      const lu = await etat();
      const juste = source === 'fm1' ? egal(lu, { jouee: [k], doute: [], sonne: [] }) && !['rgb(11, 11, 12)', 'rgb(201, 201, 206)'].includes(vue[1])
        : egal(lu, { jouee: [], doute: [], sonne: [k] }) && parseFloat(vue[2]) > 1;
      if (!juste) faux.push([k, ...vue, lu]);
      await midi(source, [0x80, 53 + k, 0]);
    }
    verifier(!faux.length, `${source} : les 27 touches, noires comprises, ${source === 'fm1' ? 'pleines' : 'cerclées'} ${JSON.stringify(faux)}`);
  }
  // la séquence d'une autre piste (canal 2) n'est pas une touche, et l'octave retenue ne bouge pas
  await midi('fm1', [0x91, 36, 100]);
  await attendre(40);
  verifier(!(await dessinees()).length, 'note d’une autre piste : aucune touche allumée');
  await midi('fm1', [0x81, 36, 0]);
  await midi('fm1', [0x90, 53, 100]);
  await attendre(40);
  verifier(egal(await dessinees(), [0]), 'puis la première touche : c’est bien elle qui s’allume');
  await midi('fm1', [0x80, 53, 0]);
  await midi('clavier', [0x90, 90, 100]);
  await attendre(40);
  await voit({ sonne: [25] }, 'clavier MIDI plus haut que le FM-1 : la même noire, cerclée seulement');
  verifier(!/touche/.test(await dit()), `clavier MIDI : aucune touche nommée (${await dit()})`);
  await midi('clavier', [0x80, 90, 0]);
  await reglerPiste([[28, 12]]);
  await midi('fm1', [0x90, 78, 100]);
  await attendre(40);
  await voit({ jouee: [13], sonne: [25] }, 'transposé d’une octave : la touche enfoncée pleine, la note cerclée');
  verifier(/F#5 \(FM-1, touche F#4\)/.test(await dit()), `transposé : la touche est nommée (${await dit()})`);
  await midi('fm1', [0x80, 78, 0]);
  verifier(await page.eval(() => document.querySelector('.cl-accord').hidden), 'accords coupés : rien à côté du clavier');
  await reglerPiste([[28, 0], [26, 2], [49, 1]]);
  for (const n of [60, 63, 67]) await midi('fm1', [0x90, n, 100]);
  await attendre(40);
  await voit({ jouee: [7], sonne: [10, 14] }, 'accord : la touche du doigt pleine, les autres notes cerclées');
  verifier(/C4 \(FM-1\) · D#4 G4 \(FM-1, touche C4\)/.test(await dit()), `accord : la touche nommée (${await dit()})`);
  for (const n of [60, 63, 67]) await midi('fm1', [0x80, n, 0]);
  verifier(await page.eval(() => !document.querySelector('.cl-accord').hidden && /accord de 3 notes/.test(document.querySelector('.cl-accord').textContent)), 'accords allumés : dits à côté du clavier');
  await page.clic('.cl-accord button');
  await attendre(250);
  verifier(await page.eval(() => window.fm1.ctx.karma.etat.pistes[window.fm1.ctx.choix.piste].params[49] === 0 && document.querySelector('.cl-accord').hidden && window.fm1.ctx.histoire.dernier === 'Couper les accords'), '« Couper les accords » les coupe, et s’annule');
  // l'arpège et le calage : dits, coupés en un clic, une annulation, et le clavier ne bouge pas
  const params3 = () => page.eval(() => { const p = window.fm1.ctx.karma.etat.pistes[window.fm1.ctx.choix.piste].params; return [p[17], p[27], p[49]]; });
  const etatsDits = () => page.eval(() => [...document.querySelectorAll('.cl-etat')].filter((e) => !e.hidden).map((e) => e.firstElementChild.textContent));
  const haut = () => page.eval(() => Math.round(document.querySelector('.cl-touches').getBoundingClientRect().top * 10));
  await reglerPiste([[26, 2], [17, 0], [27, 0], [49, 0]]);
  await calme(250);
  const y0 = await haut();
  verifier(!(await etatsDits()).length, 'rien d’allumé : rien à côté du clavier');
  await reglerPiste([[17, 1], [27, 1], [49, 1]]);
  await calme(250);
  verifier(egal(await etatsDits(), ['FM-1 : accord de 3 notes', 'Arpège : montant']), `avec les accords, le calage ne change rien : ${await etatsDits()}`);
  await reglerPiste([[49, 0]]);
  await calme(250);
  verifier(egal(await etatsDits(), ['Arpège : montant', 'FM-1 : calé sur la gamme']), `arpège et calage dits : ${await etatsDits()}`);
  verifier(await haut() === y0, 'le clavier ne bouge pas quand les états s’affichent');
  verifier(await page.eval(() => { const h = document.querySelector('.cl header'); return h.scrollWidth <= h.clientWidth + 1; }), 'tout tient sur la ligne à 1440');
  for (const [cle, k, texte] of [['cl-arp', 0, 'Couper l’arpège'], ['cl-calage', 1, 'Couper le calage']]) {
    const avant = await params3();
    await page.clic(`.${cle} button`);
    await calme(250);
    verifier((await params3())[k] === 0 && await page.eval(() => window.fm1.ctx.histoire.dernier) === texte, `« ${texte} » le coupe, d’un clic`);
    verifier(await page.eval((c) => document.querySelector(`.${c}`).hidden, cle), `${cle} : invisible une fois coupé`);
    await annuler();
    verifier(egal(await params3(), avant), `${texte} : un seul ⌘Z le rallume`);
  }
  await reglerPiste([[17, 0], [27, 2], [26, 0]]);
  await calme(250);
  verifier(egal(await etatsDits(), ['FM-1 : gamme sur les blanches']), `touches blanches : ${await etatsDits()}`);
  await reglerPiste([[27, 1]]);
  await calme(250);
  verifier(!(await etatsDits()).length, 'arrondi sans gamme : ne change rien, donc rien de dit');
  await reglerPiste([[27, 0]]);
  // fa mineur, « À la gamme » : F et F# donnent F, la machine ne dit pas laquelle
  await reglerPiste([[25, 5], [26, 2], [27, 1], [49, 0]]);
  await midi('fm1', [0x90, 53, 100]);
  await attendre(60);
  await voit({ doute: [0, 1], sonne: [0] }, 'à la gamme, fa mineur : F et F# hachurées, F cerclée');
  verifier(await page.eval(() => getComputedStyle(document.querySelector('.mc-touche[data-k="1"]'), '::before').backgroundImage.startsWith('repeating-linear-gradient')), 'hachures dessinées');
  verifier(/F3 \(FM-1, touche F3 ou F#3\)/.test(await dit()), `incertaine : les deux touches nommées (${await dit()})`);
  // en lecture avec MIDI Out = séquence comprise, on ne peut pas savoir : des contours
  const sortie = await page.eval(() => window.fm1.ctx.karma.etat.globaux[12]);
  // figé : la relecture régulière de l'état (STAT) remettrait « arrêté » entre deux lignes de l'essai
  await page.eval(() => { const e = window.fm1.ctx.karma.etat; e.globaux[12] = 1; Object.defineProperty(e, 'transport', { get: () => ({ joue: true, bpm: 120 }), set() {}, configurable: true }); });
  await midi('fm1', [0x90, 60, 100]);
  await attendre(60);
  await voit({ sonne: [0, 7] }, 'en lecture, MIDI Out avec la séquence : contours seulement');
  verifier(!/touche/.test(await dit()), `en lecture : aucune touche nommée (${await dit()})`);
  await page.eval((v) => { const e = window.fm1.ctx.karma.etat; e.globaux[12] = v; Object.defineProperty(e, 'transport', { value: { joue: false, bpm: 120 }, writable: true, configurable: true, enumerable: true }); }, sortie);
  for (const n of [53, 60]) await midi('fm1', [0x80, n, 0]);
  await reglerPiste(defaut);
  const k3 = await centre('.mc-touche[data-k="3"]');
  await page.souris('mousePressed', k3);
  await attendre(80);
  await voit({ jouee: [3] }, 'touche du dessin tenue à la souris : pleine');
  await page.souris('mouseReleased', k3);
  await attendre(80);
  await voit({}, 'relâchée : plus rien');

  titre('notes bloquées');
  const solde = () => page.eval(() => {
    const t = new Map();
    for (const [n, v] of window.__envoyees) t.set(n, v > 0);
    return [...t.values()].filter(Boolean).length;
  });
  const tenir = async () => {
    await page.souris('mousePressed', k67);
    await page.touche('keyDown', { key: 'x', code: 'KeyX' });
    await midi('clavier', [0x90, 72, 90]);
    await attendre(80);
  };
  const lacherApres = async () => { await page.souris('mouseReleased', k67); await page.touche('keyUp', { key: 'x', code: 'KeyX' }); };
  await page.eval(() => { window.__envoyees.length = 0; });
  await tenir();
  verifier(await jouees() === 3 && await solde() === 2, 'deux notes envoyées et trois affichées');
  await page.eval(() => window.dispatchEvent(new Event('blur')));
  await attendre(80);
  verifier(await solde() === 0, 'perte du focus : toutes les notes envoyées sont relâchées');
  verifier(await jouees() === 1, 'perte du focus : la note du clavier MIDI reste affichée tant qu’elle est tenue');
  await midi('clavier', [0x80, 72, 0]);
  await lacherApres();
  await attendre(60);
  await tenir();
  await page.eval(() => window.fm1.ctx.pont.simuler.brancher(false));
  await attendre(150);
  verifier(!(await jouees()) && await page.eval(() => document.querySelectorAll('.mc-touche:is(.jouee, .doute, .sonne)').length === 0), 'débranchement : aucune touche allumée');
  await lacherApres();
  await page.eval(() => window.fm1.ctx.pont.simuler.brancher(true));
  await page.jusqua(() => window.fm1.ctx.karma.etat.pret, 20000);
  await calme(500);
  verifier(!(await jouees()), 'rebranché : rien de bloqué');


  titre('⌘ tenu, pistes et canaux');
  const touche = (type, o) => page.eval((t, x) => { document.body.dispatchEvent(new KeyboardEvent(t, { bubbles: true, cancelable: true, ...x })); }, type, o);
  await page.eval(() => document.activeElement?.blur?.());
  await page.eval(() => { window.__envoyees.length = 0; });
  await touche('keydown', { code: 'KeyX', key: 'x' });
  await attendre(60);
  await touche('keyup', { key: 'Meta', code: 'MetaLeft' });        // X relâchée sous ⌘ : macOS n’envoie pas son keyup
  await attendre(60);
  verifier(await solde() === 0, `au relâchement de ⌘, la note tenue au clavier du Mac est lâchée (${await solde()})`);
  await touche('keydown', { code: 'KeyX', key: 'x' });
  await attendre(60);
  verifier(await solde() === 1, `et la touche rejoue (${await solde()})`);
  await touche('keyup', { code: 'KeyX', key: 'x' });

  await page.eval(() => document.querySelector('.mc-touche[data-k="7"]').focus());
  await page.eval(() => document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, cancelable: true, key: 'Enter', code: 'Enter' })));
  await attendre(60);
  verifier(await solde() === 1, `une touche du dessin joue (${await solde()})`);
  await touche('keyup', { key: 'Meta', code: 'MetaLeft' });
  await attendre(60);
  verifier(await solde() === 0, `et se relâche avec ⌘ (${await solde()})`);
  await page.eval(() => document.activeElement?.blur?.());

  // Ce qui part vers la machine : [canal, note, vélocité]
  await page.eval(() => {
    window.__ecran = [];
    window.__fin = window.fm1.ctx.pont.sur('midi', ({ source, octets: [s, n, v] }) => { if (source === 'ecran') window.__ecran.push([s & 15, n, (s & 240) === 0x90 ? v : 0]); });
  });
  const partis = async () => { await attendre(80); return page.eval(() => window.__ecran.splice(0)); };
  const notes = (f) => page.eval(async (code) => { const n = (await import('./composants/jeu-commun.js')).notesDe(window.fm1.ctx); new Function('n', code)(n); }, f);
  await notes('n.jouer(36, 100, 0); n.jouer(36, 110, 3)');
  verifier(egal(await partis(), [[0, 36, 100], [9, 36, 110]]), 'une note tenue sur la piste 1 ne rend pas muet le même numéro à la batterie');
  await notes('n.lacher(36, 3)');
  verifier(egal(await partis(), [[9, 36, 0]]), 'relâcher la batterie ne coupe pas la note de la piste 1');
  await notes('n.lacher(36, 0)');
  verifier(egal(await partis(), [[0, 36, 0]]), 'puis la piste 1 relâche la sienne');
  await page.eval(() => window.fm1.ctx.choix.choisirPiste(0));
  await notes('n.jouer(38, 100, 3)');
  const allumes = await page.eval(() => [0, 3].map((i) => document.querySelector(`.pistes [data-piste="${i}"] .temoin`).classList.contains('on')));
  verifier(egal(allumes, [false, true]), `un pad allume le voyant de la batterie, pas celui de la piste choisie (${allumes})`);
  await notes('n.lacher(38, 3)');
  await partis();
  await notes('n.jouer(60, 100, 0)');
  await page.eval(async () => { await window.fm1.ctx.karma.reglerGlobal(33, 5); await window.fm1.ctx.karma.vider(); });
  await partis();
  await notes('n.lacher(60, 0)');
  verifier(egal(await partis(), [[0, 60, 0]]), 'canal de la piste changé entre-temps : relâchée sur le canal de l’appui');
  await page.eval(async () => { await window.fm1.ctx.karma.reglerGlobal(33, 1); await window.fm1.ctx.karma.vider(); });
  // l’écran : touche tenue, piste changée avant le relâchement
  await page.eval(() => window.fm1.ctx.choix.choisirPiste(0));
  await calme(300);
  await partis();
  await page.souris('mousePressed', await centre('#clavier .cl-touche[data-n="67"]'));
  await attendre(60);
  await page.eval(() => window.fm1.ctx.choix.choisirPiste(1));
  await calme(300);
  await page.souris('mouseReleased', await centre('#clavier .cl-touche[data-n="67"]'));
  const p = (await partis()).filter((x) => x[1] === 67);
  verifier(p.length === 2 && p[0][0] === 0 && p[1][0] === 0 && p[1][2] === 0, `piste changée pendant l’appui : relâchée sur la piste de l’appui (${JSON.stringify(p)})`);
  await page.eval(() => window.__fin());

  // le voyant de notes de chaque carte
  const voyants = () => page.eval(() => [...document.querySelectorAll('.temoin')].map((t) => t.classList.contains('on')));
  await page.eval(() => window.fm1.ctx.choix.choisirPiste(0));
  await calme(300);
  await midi('clavier', [0x90, 62, 100]);
  await attendre(80);
  verifier(egal(await voyants(), [true, false, false, false]), `voyant : la piste choisie (${await voyants()})`);
  await page.eval(() => window.fm1.ctx.choix.choisirPiste(1));
  await calme(200);
  await midi('clavier', [0x80, 62, 0]);
  await attendre(80);
  verifier(egal(await voyants(), [false, false, false, false]), `voyant : relâché sur la piste de l’appui (${await voyants()})`);
  await midi('clavier', [0x90, 62, 100]);
  await attendre(80);
  await page.eval(() => window.fm1.ctx.pont.simuler.brancher(false));
  await attendre(150);
  await page.eval(() => window.fm1.ctx.pont.simuler.brancher(true));
  await page.jusqua(() => window.fm1.ctx.karma.etat.pret, 20000);
  await calme(500);
  verifier(egal(await voyants(), [false, false, false, false]), `voyant : éteint par le débranchement (${await voyants()})`);
  await page.eval(() => window.fm1.ctx.choix.choisirPiste(0));
  }
  if (partie === 'facade') {
  /* ---- Branchements : deux câbles ---- */
  titre('deux câbles');
  await page.eval(() => window.fm1.ctx.pont.sur('etat', (e) => { window.etatVu = structuredClone(e); }));
  const cables = () => page.eval(() => {
    const l = document.querySelector('.deux-cables')?.closest('label');
    return { cache: l.hidden, coche: l.querySelector('input').checked, pont: window.etatVu?.clavier.direct ?? false };
  });
  await page.eval(() => document.querySelector('.menu-branchements').showPopover());
  verifier(JSON.stringify(await cables()) === '{"cache":false,"coche":false,"pont":false}', `éteint d'origine (${JSON.stringify(await cables())})`);
  await page.clic('.deux-cables input');
  verifier((await cables()).coche && (await cables()).pont, `un clic l'allume dans l'appli (${JSON.stringify(await cables())})`);
  await page.eval(() => window.fm1.ctx.pont.appeler('clavier.choisir', { nom: '-' }));
  verifier(await page.jusqua(() => document.querySelector('.deux-cables').closest('label').hidden, 2000).then(() => true, () => false), 'aucun clavier : caché');
  await page.eval(() => window.fm1.ctx.pont.appeler('clavier.choisir', { nom: '' }));
  await page.jusqua(() => !document.querySelector('.deux-cables').closest('label').hidden, 2000);
  await page.clic('.deux-cables input');
  verifier(!(await cables()).coche && !(await cables()).pont && !(await cables()).cache, 'un second clic l’éteint');
  await page.eval(() => document.querySelector('.menu-branchements').hidePopover());
  await page.eval(() => window.fm1.ctx.pont.appeler('tempo.lecture', { joue: false }));
  /* ---- la machine dessinée ---- */
  titre('machine');
  const image = () => page.eval(() => {
    const c = document.querySelector('.mc canvas');
    const d = c.getContext('2d').getImageData(0, 0, 240, 240).data;
    let allumes = 0;
    let somme = 0;
    for (let i = 0; i < d.length; i += 4) { const v = d[i] + d[i + 1] + d[i + 2]; if (v) allumes++; somme = (Math.imul(somme, 31) + v) | 0; }
    return { allumes, somme };
  });
  await attendre(1500);
  const i1 = await image();
  verifier(i1.allumes > 2000, `écran non vide (${i1.allumes} pixels)`);
  const globaux = () => page.eval(async () => { await window.fm1.ctx.karma.vider(); const r = await window.fm1.ctx.pont.jumeau.sysex(4, []); const { pCount, gCount } = window.fm1.ctx.karma.etat.machine; return Array.from({ length: gCount }, (_, i) => (r[2 + 2 * (pCount + i)] | (r[3 + 2 * (pCount + i)] << 7)) - 8192); });
  const [g0, p0] = [await globaux(), await params()];
  await page.eval(() => document.querySelector('.mc-potard[data-role="3"]').focus());
  for (let k = 0; k < 5; k++) await page.frapper('ArrowUp');
  await attendre(1500);
  await calme(200);
  const i2 = await image();
  verifier(i2.somme !== i1.somme, 'l’écran change quand on tourne un réglage');
  const [g1, p1] = [await globaux(), await params()];
  verifier(!egal(g0, g1) || !egal(p0, p1), 'le réglage tourné sur le dessin part à la machine');
  await annuler();
  await calme(300);
  verifier(egal(await globaux(), g0) && egal(await params(), p0), 'et il s’annule');
  await page.clic('.mc-bouton[data-bit="0"]');
  await attendre(800);
  verifier((await image()).somme !== i2.somme, 'un bouton change de page');
  await page.clic('.mc-bouton[data-bit="6"]');
  await page.clic('.mc-bouton[data-bit="9"]', { modifiers: 8 });
  verifier(await page.eval(() => document.querySelector('.mc-bouton[data-bit="9"]').classList.contains('verrou')), 'Maj-clic : bouton gardé enfoncé');
  await page.clic('.mc-bouton[data-bit="9"]');
  verifier(await page.eval(() => !document.querySelector('.mc-bouton[data-bit="9"]').classList.contains('tenu')), 'puis relâché');
  verifier(await page.eval(() => document.querySelector('.mc-bouton.allume, .mc-bouton.faible, .mc-touche.allume, .mc-touche.faible') !== null), 'des LED allumées');


  titre('façade');
  for (const [l, h] of [[1440, 900], [2560, 1370], [2560, 1440]]) {
    await page.taille(l, h);
    await attendre(600);
    const f = await page.eval(() => {
      const toile = document.querySelector('.mc canvas').getBoundingClientRect();
      const boite = document.querySelector('.mc').getBoundingClientRect();
      const textes = [...document.querySelectorAll('.mc .mc-nom, .mc .mc-marque, .mc-etiquette, .mc-commun')].filter((e) => e.getClientRects().length).map((e) => {
        const r = document.createRange();
        r.selectNodeContents(e);
        return { t: e.textContent, r: r.getBoundingClientRect(), hote: (e.closest('button') ?? e).getBoundingClientRect() };
      });
      const croise = (a, b) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 0.5 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 0.5;
      const superposes = textes.flatMap((a, i) => textes.slice(i + 1).filter((b) => croise(a.r, b.r)).map((b) => `${a.t}/${b.t}`));
      const coupes = textes.filter((x) => x.r.left < Math.max(x.hote.left, boite.left) - 1 || x.r.right > Math.min(x.hote.right, boite.right) + 1 || x.r.bottom > boite.bottom + 1 || x.r.top < boite.top - 1).map((x) => x.t);
      const rangees = new Map();
      for (const b of document.querySelectorAll('.mc-boutons .mc-bouton')) {
        const y = Math.round(b.getBoundingClientRect().y);
        rangees.set(y, [...(rangees.get(y) ?? []), Number(b.dataset.bit)]);
      }
      const x = (s) => document.querySelector(s).getBoundingClientRect().x;
      return {
        cote: toile.width * devicePixelRatio, dedans: toile.bottom <= boite.bottom + 0.5 && toile.top >= boite.top - 0.5, superposes, coupes,
        potards: document.querySelectorAll('.mc-potard').length, ordre: [...rangees.values()].flat().join(), parRangee: [...rangees.values()].map((r) => r.length).join(),
        places: x('.mc-gauche') < x('.mc-ecran') && x('.mc-ecran') < x('.mc-droite'),
      };
    });
    verifier(f.cote >= (l > 2000 ? 480 : 240) && Math.abs(f.cote % 240) < 0.01 && f.dedans, `${l} × ${h} : écran à un multiple entier de 240 px (${f.cote})`);
    verifier(await page.eval(() => { const b = document.querySelector('.mc').getBoundingClientRect(); return [...document.querySelectorAll('.mc button')].every((x) => { const r = x.getBoundingClientRect(); return r.top >= b.top - 1 && r.bottom <= b.bottom + 1 && r.left >= b.left - 1 && r.right <= b.right + 1; }); }), `${l} × ${h} : toutes les commandes de la façade dans la zone`);
    verifier(!f.superposes.length, `${l} : noms superposés ${f.superposes}`);
    verifier(await page.eval(() => {
      const touches = [...document.querySelectorAll('.mc-touche')];
      const r = (t) => t.getBoundingClientRect();
      const clair = (t) => Number(getComputedStyle(t, '::before').backgroundColor.match(/\d+/)[0]) > 150;
      const blanches = touches.filter((t) => !t.classList.contains('noire'));
      const noires = touches.filter((t) => t.classList.contains('noire'));
      return blanches.length === 16 && noires.length === 11
        && blanches.every((t) => clair(t) && r(t).height / r(t).width <= 4)
        && noires.every((t) => { const c = r(t).x + r(t).width / 2; return !clair(t) && r(t).bottom <= r(blanches[0]).top + 1 && blanches.some((b) => Math.abs(r(b).right - c) < 1.5); });
    }), `${l} × ${h} : 27 touches lues comme un clavier (noires en quinconce au-dessus des blanches)`);
    verifier(!f.coupes.length, `${l} : noms rognés ${f.coupes}`);
    verifier(f.potards === 8 && f.places && f.ordre === '0,1,2,3,4,5,6,7,8,9,10,11' && ['3,3,3,3', '6,6'].includes(f.parRangee), `${l} : disposition de la façade (${f.potards} potards, sauvées ${f.parRangee})`);
    const e = await page.eval(() => {
      const zone = document.querySelector('.cl-touches').getBoundingClientRect();
      const t = document.querySelector('.cl-plage b').getBoundingClientRect();
      const touche = Math.min(...[...document.querySelectorAll('.cl-touche')].map((k) => k.getBoundingClientRect().top));
      const trait = document.querySelector('.cl-plage').getBoundingClientRect().top + parseFloat(getComputedStyle(document.querySelector('.cl-plage')).borderTopWidth);
      return { sous: t.top >= trait - 0.5, dessus: t.bottom <= touche + 0.5, dedans: t.top >= zone.top - 0.5 };
    });
    verifier(e.sous && e.dessus && e.dedans, `${l} : étiquette « FM-1 : F3 à G5 » entière (${JSON.stringify(e)})`);
  }
  await page.taille(1440, 900);
  await page.eval(() => window.fm1.ctx.choix.choisirPiste(0));
  await calme(400);
  await page.clic('#seq [data-i="1"]', { modifiers: 8 });
  await calme();
  const allumes = () => page.eval(() => { const d = document.querySelector('.mc canvas').getContext('2d').getImageData(0, 0, 240, 240).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] + d[i + 1] + d[i + 2]) n++; return n; });
  await page.eval(() => window.fm1.ctx.pont.simuler.brancher(false));
  await attendre(400);
  verifier(await allumes() === 0 && await page.eval(() => { const v = document.querySelector('.mc-voile'); return !v.hidden && v.textContent === 'Débranché'; }), 'débranché : écran éteint et « Débranché »');
  verifier(await page.eval(() => !document.querySelector('#seq .sq-pas-choisi').matches(':popover-open') && window.fm1.ctx.choix.pas === null && !document.querySelector('#seq .sq-case.choisi')), 'débranché : pas choisi fermé');
  verifier(await page.eval(() => document.querySelector('#seq .sq-grille').inert), 'débranché : grille inerte');
  await page.eval(() => window.fm1.ctx.pont.simuler.brancher(true));
  await page.jusqua(() => window.fm1.ctx.karma.etat.pret, 20000);
  await attendre(900);
  verifier(await allumes() > 2000 && await page.eval(() => !document.querySelector('#seq .sq-grille').inert && document.querySelector('.mc-voile').hidden), 'rebranché : écran et grille reviennent');

  }
  if (partie === 'dessin') {
  /* ---- débranché au lancement ; popover seulement sur demande ---- */
  titre('lancement et popover');
  await page.aller('?jumeau&scenario=deconnecte');
  await attendre(1200);
  verifier(!page.erreurs.some((e) => /before initialization/.test(e)) && await page.eval(() => document.querySelector('.mc-voile')?.textContent === 'Débranché'), 'lancé débranché : machine dessinée montée, « Débranché »');
  await page.aller('?jumeau&sauvegarde=/reference.json');
  await page.jusqua(() => window.fm1.ctx.karma.etat.pret);
  await calme(800);
  const vu = (s) => page.eval((q) => (document.querySelector(q)?.getClientRects().length ?? 0) > 0, s);
  await page.eval(() => window.fm1.ctx.choix.choisirPiste(3));
  await calme(400);
  await page.eval(() => window.fm1.ctx.choix.choisirPas(3));
  await calme();
  verifier(!(await vu('#seq .bt-bas')), 'batterie : rien ne s’ouvre sans demande');
  for (const v of [0, 15]) {
    await page.eval(() => window.fm1.ctx.choix.choisirPas(null));
    await page.clic(`#seq .bt-case[data-v="${v}"][data-i="6"]`, { modifiers: 8 });
    await calme();
    verifier(await page.eval((q) => { const b = document.querySelector('#seq .bt-bas').getBoundingClientRect(); const c = document.querySelector(q).getBoundingClientRect(); const g = document.querySelector('#seq .bt-grille').getBoundingClientRect(); return b.height > 0 && (b.bottom <= g.top || b.top >= g.bottom) && (b.bottom <= c.top || b.top >= c.bottom); }, `#seq .bt-case[data-v="${v}"][data-i="6"]`), `popover hors de la grille et de la ligne éditée (voie ${v})`);
  }
  await page.eval(() => window.fm1.ctx.choix.choisirPiste(0));
  await calme(400);
  verifier(!(await vu('#seq .sq-pas-choisi')), 'synthé : rien ne s’ouvre sans demande');

  /* ---- la machine dessinée agit sur la machine ---- */
  titre('machine dessinée');
  await page.eval(() => {
    window.__dire = [];
    new MutationObserver(() => window.__dire.push(document.getElementById('messages')?.textContent)).observe(document.body, { subtree: true, childList: true });
    window.__masques = [];
    const j = window.fm1.ctx.jumeau;
    const brut = j.boutons;
    j.boutons = (x) => { window.__masques.push(x); return brut(x); };
  });
  const etat = () => page.eval(() => { const k = window.fm1.ctx.karma.etat; return { piste: k.selection, preset: k.pistes[0].preset, joue: k.transport.joue }; });
  const suivi = (f) => page.jusqua(f, 8000).then(() => true, () => false);
  const tourner = async (role, k = 'ArrowUp') => { await page.eval((r) => document.querySelector(`.mc-potard[data-role="${r}"]`).focus(), role); await page.frapper(k); };
  const annulerDessin = async () => { await attendre(1300); await page.eval(() => window.fm1.ctx.histoire.annuler()); await calme(600); };
  await page.clic('.mc-bouton[data-bit="6"]');           // Accueil, d'un clic instantané : rien ne doit rester enfoncé
  await attendre(1300);
  const pas0 = await machine(0);
  await page.clic('.mc-bouton[data-bit="9"]', { modifiers: 8 });
  await attendre(800);                                       // comme un doigt : le bouton d'abord
  const k4 = await centre('.mc-touche[data-k="4"]');
  await page.souris('mousePressed', k4);                        // un clic de doigt, pas instantané
  await attendre(150);
  await page.souris('mouseReleased', k4);
  await attendre(1500);
  await page.clic('.mc-bouton[data-bit="9"]');
  await calme(1500);
  verifier(!egal(await machine(0), pas0), 'Séquence + touche : le pas est écrit sur la machine');
  await annulerDessin();
  verifier(egal(await machine(0), pas0), 'et s’annule');
  await page.clic('.mc-bouton[data-bit="10"]');
  verifier(await suivi(() => window.fm1.ctx.karma.etat.transport.joue), 'Lecture du dessin : la machine joue');
  await page.clic('.mc-bouton[data-bit="10"]');
  verifier(await suivi(() => !window.fm1.ctx.karma.etat.transport.joue), 'puis s’arrête');
  for (const [bit, nom] of [[11, 'Enregistrer'], [7, 'Sauvegarde']]) {
    await page.clic(`.mc-bouton[data-bit="${bit}"]`);
    await attendre(150);
    verifier(await page.eval((b) => document.querySelector(`.mc-bouton[data-bit="${b}"]`).getAttribute('aria-disabled') === 'true' && window.__dire.some((t) => /Inerte sur le dessin/.test(t)) && !window.__masques.some((x) => x & (1 << b)), bit), `${nom} : inerte, avec la raison`);
  }
  const e0 = await etat();
  await tourner(2);
  verifier(await page.jusqua((p) => window.fm1.ctx.karma.etat.pistes[0].preset !== p, 8000, e0.preset).then(() => true, () => false), 'Presets du dessin : le son change sur la machine');
  await annulerDessin();
  verifier((await etat()).preset === e0.preset, `et s’annule (${(await etat()).preset} / ${e0.preset})`);
  await tourner(1);
  verifier(await suivi(() => window.fm1.ctx.karma.etat.selection === 1), 'Algorithme du dessin : la machine change de piste');
  await attendre(1300);
  await tourner(1, 'ArrowDown');
  await suivi(() => window.fm1.ctx.karma.etat.selection === 0);
  await attendre(1300);
  await tourner(3);
  await page.eval(() => window.fm1.ctx.jumeau.sysex(3, [1, 13, 1, 64]));
  verifier(await suivi(() => window.__dire.some((t) => /branchement/.test(t ?? ''))), 'recalage annoncé');

  /* ---- un son chargé d'un fichier ---- */
  titre('son chargé');
  await calme(1500);
  const p1 = await page.eval(async () => {
    const { pont, karma } = window.fm1.ctx;
    const son = karma.exporterSon(0);
    const avant = son.params[1];
    son.params[1] = (avant + 20) % 100;
    const date = new Date().toISOString();
    await pont.appeler('fichiers.ecrire', { nom: 'bon.fm1son.json', contenu: { ...son, date, fm1: { nom: 'Bon' } } });
    const mauvais = { ...son, params: son.params.map((v, i) => (i === 2 ? null : v)) };
    await pont.appeler('fichiers.ecrire', { nom: 'mauvais.fm1son.json', contenu: { ...mauvais, date, fm1: { nom: 'Mauvais' } } });
    return { avant, voulu: son.params[1] };
  });
  await page.clic('.sv-voir');
  const charger = async (n) => { await page.jusqua((q) => document.querySelector(q) !== null, 20000, `.sv-liste li[data-nom="${n}"] .sv-charger`); await page.clic(`.sv-liste li[data-nom="${n}"] .sv-charger`); await confirmer(); };
  const reglage = () => page.eval(() => window.fm1.ctx.karma.etat.pistes[0].params.slice(1, 3).join());
  const avantMauvais = await reglage();
  await charger('mauvais.fm1son.json');
  verifier(await suivi(() => /Fichier de son abîmé/.test(document.querySelector('.sv-etat').textContent)) && await reglage() === avantMauvais, 'fichier de son abîmé : refus clair, rien changé');
  await charger('bon.fm1son.json');
  await page.jusqua((v) => window.fm1.ctx.karma.etat.pistes[0].params[1] === v, 8000, p1.voulu);
  await calme(400);
  await page.eval(async () => { await window.fm1.ctx.karma.reglerPas(1, 5, { notes: [61], temps: 'note', velocite: 90 }); document.querySelector('.sv-boite').close(); });
  await calme(300);
  await page.eval(() => window.fm1.ctx.histoire.annuler());
  await calme(600);
  verifier(await page.eval((a) => { const k = window.fm1.ctx.karma.etat; return k.pistes[0].params[1] === a && k.pistes[1].pas[5].notes[0] === 61; }, p1.avant), 'annuler rend le son, sans défaire ce qui a été fait depuis');
  }
  if (partie === 'sauvegardes') {
  /* ---- sauvegardes ---- */
  titre('sauvegardes');
  // Page neuve : la machine repart de la sauvegarde de référence (un verrou retiré laisse des octets morts
  // dans le projet, que le chargement remet à zéro : les CRC ne se comparent qu'à partir d'un état propre).
  await page.aller('?jumeau&sauvegarde=/reference.json');
  await page.jusqua(() => window.fm1.ctx.karma.etat.pret);
  await calme(800);
  await page.eval(() => window.fm1.ctx.choix.choisirPiste(0));
  await calme(500);
  verifier((await fichiers()).some((f) => f.auto && /^Automatique \d{4}-\d\d-\d\d \d\dh\.json$/.test(f.nom)), 'copie automatique à la connexion, nommée à l’heure');
  const direct = () => page.eval(() => { const e = document.querySelector('.sv-direct'); return { texte: e.textContent, largeur: Math.round(e.getBoundingClientRect().width), barre: Math.round(document.querySelector('.sv').getBoundingClientRect().width) }; });
  const d0 = await direct();
  verifier(/^Gardé à \d\d:\d\d$/.test(d0.texte), `état de la copie : ${d0.texte}`);
  verifier(await page.eval(() => document.querySelector('.sv-voir').textContent === 'Sauvegardes (0)' && document.querySelector('.sv-sauver').textContent === 'Garder une version'), 'compteur : aucune version gardée à la main');
  verifier(await page.eval(() => /revenir en arrière.*prends Chanson/.test(document.querySelector('.sv-role')?.textContent ?? '') && !/sloop|éditeur web/.test(document.querySelector('.sv-boite').textContent)), 'Sauvegardes : à quoi il sert et quand prendre Chanson, sans jargon');
  verifier(await page.eval(() => document.querySelector('.ch-aide').getAttribute('popovertarget') === 'aide-fm1' && document.querySelector('.ch-aide').dataset.fiche === 'songs'), 'Chanson : le bouton Aide ouvre la fiche des chansons');
  // Un réglage, puis une minute passe : la copie part seule, les marques « modifié » restent.
  const lireAuto = () => page.eval(async () => { const { pont } = window.fm1.ctx; const f = (await pont.appeler('fichiers.lister')).find((x) => x.auto); return (await pont.appeler('fichiers.lire', { nom: f.nom })).date; });
  const avantAuto = await lireAuto();
  await page.eval(async () => { const k = window.fm1.ctx.karma; const v = k.etat.pistes[0].params[1]; await k.regler(0, 1, v > 50 ? v - 3 : v + 3); });
  await calme(300);
  verifier(await page.eval(() => !document.querySelector('.modifie').hidden), 'réglage tourné : « modifié »');
  await page.eval(() => { const vrai = Date.now; window.__heure = vrai; Date.now = () => vrai() + 60000; });
  await page.jusqua(async (d) => { const { pont } = window.fm1.ctx; const f = (await pont.appeler('fichiers.lister')).find((x) => x.auto); return (await pont.appeler('fichiers.lire', { nom: f.nom })).date !== d; }, 8000, avantAuto);
  await attendre(300);
  verifier(await page.eval(() => !document.querySelector('.modifie').hidden), 'copie automatique : la marque « modifié » reste');
  await page.eval(() => { Date.now = window.__heure; });
  const d1 = await direct();
  verifier(d1.largeur === d0.largeur && d1.barre === d0.barre, `la zone ne change pas de largeur (${d0.barre} / ${d1.barre})`);
  // Une copie ratée se voit, dit pourquoi, et repart toute seule.
  await page.eval(() => {
    const { pont } = window.fm1.ctx;
    const vrai = pont.appeler;
    pont.appeler = async (nom, a) => { if (nom === 'fichiers.ecrire') { pont.appeler = vrai; throw new Error('disque plein'); } return vrai(nom, a); };
    Date.now = () => window.__heure() + 120000;
  });
  await page.eval(async () => { const k = window.fm1.ctx.karma; const v = k.etat.pistes[0].params[1]; await k.regler(0, 1, v > 50 ? v - 5 : v + 5); });
  await page.eval(() => { setTimeout(() => { Date.now = () => window.__heure() + 180000; }, 200); });
  await page.jusqua(() => document.querySelector('.sv-direct.ratee') !== null, 8000).catch(() => {});
  verifier(await page.eval(() => { const e = document.querySelector('.sv-direct'); return e.textContent === 'Copie ratée' && /disque plein/.test(e.dataset.info) && document.querySelector('.sv-annonce').textContent === 'Copie sur le Mac ratée' && !document.querySelector('dialog[open]'); }), 'copie ratée : en jaune, raison dans la bulle, annoncée, sans fenêtre');
  await page.eval(async () => { const k = window.fm1.ctx.karma; const v = k.etat.pistes[0].params[1]; await k.regler(0, 1, v > 50 ? v - 2 : v + 2); Date.now = () => window.__heure() + 300000; });
  verifier(await page.jusqua(() => /^Gardé à/.test(document.querySelector('.sv-direct').textContent) && document.querySelector('.sv-annonce').textContent === 'Copie sur le Mac reprise', 8000).catch(() => false), 'reprise au changement suivant');
  await page.eval(() => { Date.now = window.__heure; });
  await page.eval(async () => { await window.fm1.ctx.histoire.annuler(); });
  await page.aller('?jumeau&sauvegarde=/reference.json');
  await page.jusqua(() => window.fm1.ctx.karma.etat.pret);
  await calme(800);
  await page.eval(() => window.fm1.ctx.choix.choisirPiste(0));
  await calme(500);
  const lire = () => page.eval(async () => (await window.fm1.ctx.karma.lireObjets()).map((o) => `${o.id}:${o.len}:${o.crc}`));
  const annexes = () => page.eval(async () => { const j = window.fm1.ctx.pont.jumeau; const o = []; for (let t = 0; t < 4; t++) for (const c of [37, 39, 41]) o.push(`${c}.${t}=${Array.from(await j.sysex(c, [t])).join(',')}`); for (let t = 0; t < 4; t++) for (let i = 0; i < 64; i++) o.push(`s${t}.${i}=${Array.from(await j.sysex(t === 3 ? 33 : 30, t === 3 ? [i] : [t, i])).join(',')}`); o.push('dump=' + Array.from(await j.sysex(4, [])).join(',')); for (let t = 0; t < 4; t++) o.push(`d${t}=${Array.from(await j.sysex(29, [t])).join(',')}`); return o; });
  const an0 = await annexes();
  const avant = await lire();
  await page.clic('.sv-sauver');
  await page.jusqua(() => document.querySelector('.sv-bulle:popover-open .sv-bulle-renommer') !== null, 20000);
  verifier(await page.eval(() => !document.querySelector('.sv-boite').open && !document.querySelector('dialog[open]')), 'un clic écrit sans ouvrir de fenêtre');
  verifier(await page.eval(() => document.querySelector('.sv-bulle').textContent === 'Version gardée · Renommer'), 'message court « Version gardée · Renommer »');
  const propose = (await fichiers()).find((f) => !f.auto)?.titre ?? '';
  verifier(/^\d{4}-\d\d-\d\d \d\dh\d\d · .+, .+, .+, .+/.test(propose), `nom clair : date et sons (${propose})`);
  await page.clic('.sv-bulle-renommer');
  await page.jusqua(() => document.querySelector('.sv-nom-champ') !== null, 20000);
  await page.eval(() => { const c = document.querySelector('.sv-nom-champ'); c.value = 'Essai du soir'; });
  await page.eval(() => document.querySelector('.sv-nom-champ').focus());
  await page.frapper('Enter');
  await attendre(500);
  const nom = (await fichiers()).find((f) => f.titre === 'Essai du soir')?.nom;
  verifier(Boolean(nom), 'un clic puis un nom');
  const li = `.sv-liste li[data-nom="${nom}"]`;
  verifier(await page.jusqua((s) => document.querySelector(`${s} .sv-diff.pareil`)?.textContent === 'Identique à la machine', 8000, li).catch(() => false), 'dite « Identique à la machine »');
  await page.eval(() => document.querySelector('.sv-boite').close());
  await page.eval(async () => {
    const k = window.fm1.ctx.karma;
    await k.regler(0, 1, (k.etat.pistes[0].params[1] + 13) % 128);
    await k.reglerPas(0, 3, { notes: [70], temps: 'note', velocite: 90 });
    await k.reglerPas(1, 2, { notes: [50, 55], temps: 'note', velocite: 90 });
    await k.reglerPasBatterie(1, 9, { actif: true });
  });
  await calme(200);
  verifier(!egal(await lire(), avant), 'état modifié');
  await page.clic('.sv-voir');
  await page.jusqua((s) => document.querySelector(`${s} .sv-diff`)?.textContent.startsWith('Diffère'), 20000, li).catch(() => {});
  verifier(await page.eval((s) => /Diffère de la machine : .*Ta boucle/.test(document.querySelector(`${s} .sv-diff`).textContent), li), 'ce qui diffère est dit');
  await page.clic(`${li} .sv-restaurer`);
  verifier(await page.eval((s) => document.querySelectorAll(`${s} input[name="sv-partie"]`).length >= 7, li), 'choix des parties');
  await page.clic(`${li} .sv-go`);
  await page.jusqua(() => document.querySelector('dialog.confirmation[open]') !== null);
  const dit = await page.eval(() => document.querySelector('dialog.confirmation').textContent);
  verifier(await page.eval(() => { const d = document.querySelector('dialog.confirmation'); const b = d.getBoundingClientRect(); return b.bottom <= innerHeight && [...d.querySelectorAll('p')].every((p) => { const r = p.getBoundingClientRect(); return r.width > b.width * 0.8 && r.left >= b.left && r.right <= b.right && r.top >= b.top; }); }), 'confirmation lisible : phrases sur toute la largeur, dans la fenêtre');
  verifier(/Sera remplacé.*Ta boucle.*Boucle A/.test(dit), 'dit ce qui sera remplacé');
  verifier(/Ne sera pas remplacé : les échantillons.*réglages de branchement \(synchro,.*potards/.test(dit) && /Avant restauration/.test(dit), `dit ce qui ne le sera pas`);
  verifier(await page.eval(() => !document.querySelector('.sv-branchement').checked), 'case « reprendre les réglages de branchement », décochée');
  // Pendant l'écriture : fenêtre non fermable, appli « occupée », synchro reposée ensuite.
  await page.eval(() => {
    const { pont, karma, histoire } = window.fm1.ctx;
    histoire.ajouter({ libelle: 'vieille', annuler() { window.__vieille = true; }, refaire() {} });
    window.__appels = [];
    const appeler = pont.appeler.bind(pont);
    pont.appeler = (nom, args) => { if (nom === 'occupe' || nom.startsWith('tempo.')) window.__appels.push(`${nom}${args?.oui === undefined ? '' : `:${args.oui}:${args.ok ?? ''}`}`); return appeler(nom, args); };
    const brut = karma.restaurer.bind(karma);
    karma.restaurer = (s, o, p) => {
      karma.restaurer = brut;
      window.__options = { branchement: o.branchement };
      return brut(s, { ...o, avant: async (a) => {
        await o.avant(a);
        const d = document.querySelector('.sv-boite');
        window.__pendant = { closedby: d.getAttribute('closedby'), bouton: d.querySelector('.sv-fermer').disabled };
        d.querySelector('.sv-fermer').click();
        window.__pendant.ouverte = d.open;
        // ⌘Z, le focus retombé sur la page (bouton désactivé)
        const touche = (o) => { const e = new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...o }); document.body.dispatchEvent(e); return e.defaultPrevented; };
        window.__clavier = { z: touche({ key: 'z', code: 'KeyZ', metaKey: true }), tab: touche({ key: 'Tab', code: 'Tab' }) };
        await new Promise((r) => setTimeout(r, 50));
        window.__clavier.rejoue = Boolean(window.__vieille);
      } }, p);
    };
  });
  await confirmer();
  await page.jusqua(() => /Restauration terminée/.test(document.querySelector('.sv-etat').textContent), 60000);
  await calme(600);
  const apresR = await lire();
  verifier(egal(apresR, avant), `état identique après restauration (CRC de ${avant.length} objets) : ${apresR.filter((x, k) => x !== avant[k])} au lieu de ${avant.filter((x, k) => x !== apresR[k])}`);
  verifier(egal(await annexes(), an0), 'pas, verrous, réglages des quatre pistes et globaux identiques');
  verifier((await fichiers()).some((f) => f.titre.startsWith('Avant restauration') && !f.auto), '« Avant restauration » écrite, hors des automatiques');
  verifier(await page.eval(() => [...document.querySelectorAll('.sv-section h3')].map((e) => e.textContent).join() === 'Versions,Automatiques' && document.querySelector('.sv-voir').textContent === 'Sauvegardes (1)'), 'liste sauvée en « Versions » et « Automatiques », une seule version comptée');
  verifier(await page.eval(() => window.__options.branchement === false), 'branchement non repris sans la case');
  verifier(egal(await page.eval(() => window.__pendant), { closedby: 'none', bouton: true, ouverte: true }), 'pendant la restauration, fenêtre non fermable');
  verifier(egal(await page.eval(() => window.__clavier), { z: true, tab: false, rejoue: false }), `pendant la restauration, ⌘Z ne passe pas, Tab oui : ${await page.eval(() => JSON.stringify(window.__clavier))}`);
  verifier(await page.eval(() => { const e = new KeyboardEvent('keydown', { bubbles: true, cancelable: true, key: 'x', code: 'KeyQ' }); window.__lu = false; const f = () => { window.__lu = true; }; addEventListener('keydown', f); document.body.dispatchEvent(e); removeEventListener('keydown', f); return window.__lu; }), 'après la restauration, le clavier revient');
  verifier(egal(await page.eval(() => window.__appels), ['occupe:true:', 'tempo.reposer', 'occupe:false:true']), `occupe puis tempo.reposer : ${await page.eval(() => window.__appels.join(' '))}`);
  verifier(await page.eval(() => !document.querySelector('.sv-fermer').disabled && document.querySelector('.sv-boite').getAttribute('closedby') === 'any'), 'fenêtre de nouveau fermable');
  await page.eval(() => window.fm1.ctx.histoire.annuler());
  verifier(egal(await lire(), avant), 'historique vidé par la restauration');
  await page.clic(`${li} .sv-exporter`);
  await attendre(200);
  verifier(await page.eval(() => /Exporté/.test(document.querySelector('.sv-etat').textContent)), 'export');

  // Un fichier abîmé est refusé sans rien écrire.
  await page.eval(async (n) => {
    const { pont } = window.fm1.ctx;
    const s = await pont.appeler('fichiers.lire', { nom: n });
    const o = s.objects.find((x) => x.id === 0);
    o.data = (o.data.startsWith('AAAA') ? 'BBBB' : 'AAAA') + o.data.slice(4);
    await pont.appeler('fichiers.ecrire', { nom: 'abime.json', contenu: { ...s, date: new Date(Date.now() + 1000).toISOString(), fm1: { nom: 'Abîmé', automatique: false } } });
    window.__bkput = 0;
    const j = window.fm1.ctx.pont.jumeau;
    const brut = j.sysex;
    j.sysex = (c, a) => { if (c === 36) window.__bkput++; return brut(c, a); };
  }, nom);
  await page.eval(() => document.querySelector('.sv-boite').close());
  await page.clic('.sv-voir');
  await page.jusqua(() => document.querySelector('.sv-liste li[data-nom="abime.json"] .sv-diff.erreur') !== null, 20000);
  verifier(true, 'fichier abîmé signalé');
  await page.clic('.sv-liste li[data-nom="abime.json"] .sv-restaurer');
  verifier(await page.eval(() => document.querySelector('.sv-liste li[data-nom="abime.json"] .sv-go').disabled), 'restauration impossible');
  verifier(await page.eval(() => window.__bkput) === 0, 'rien n’a été écrit');

  // La machine ne reprend pas SYNC : la restauration est dite faite, puis l'erreur reste affichée.
  await page.eval(() => {
    const { pont } = window.fm1.ctx;
    const avant = pont.appeler;
    pont.appeler = (nom, args) => { if (nom !== 'tempo.reposer') return avant(nom, args); pont.appeler = avant; return Promise.reject(new Error('SYNC pas reposé')); };
    window.__dits = [];
    const { ctx } = window.fm1;
    window.__direAvant = ctx.dire;
    ctx.dire = (...x) => { window.__dits.push(x[0]); return window.__direAvant.apply(ctx, x); };
  });
  await page.clic(`${li} .sv-restaurer`);
  await page.clic(`${li} .sv-go`);
  await confirmer();
  verifier(await page.jusqua(() => /SYNC pas reposé/.test(document.querySelector('.sv-etat').textContent), 60000).catch(() => false), 'SYNC pas reposé : l’erreur reste affichée');
  verifier(await page.eval(() => window.__dits.some((x) => x.startsWith('Restauré')) && !document.querySelector('.sv-fermer').disabled), `et la restauration est dite faite (${await page.eval(() => window.__dits.join(' | '))})`);
  await page.eval(() => { window.fm1.ctx.dire = window.__direAvant; });

  // Séquence en marche, puis débranchement pendant l'écriture : des messages utiles.
  await page.eval(() => window.fm1.ctx.pont.appeler('tempo.lecture', { joue: true }));
  await attendre(600);
  await page.clic(`${li} .sv-restaurer`);
  await page.clic(`${li} .sv-go`);
  await confirmer();
  verifier(await page.jusqua(() => /Arrête-la/.test(document.querySelector('.sv-etat').textContent), 8000).catch(() => false), 'séquence en marche : message');
  await page.eval(() => window.fm1.ctx.pont.appeler('tempo.lecture', { joue: false }));
  await attendre(800);
  await page.eval(async () => { const k = window.fm1.ctx.karma; await k.reglerPas(0, 7, { notes: [65], temps: 'note', velocite: 90 }); });
  await page.clic(`${li} .sv-go`);
  await page.jusqua(() => document.querySelector('dialog.confirmation[open]') !== null);
  await page.eval(() => {
    const k = window.fm1.ctx.karma;
    const brut = k.restaurer.bind(k);
    // Coupe au milieu de l'écriture (après la sauvegarde d'avant).
    k.restaurer = (s, o, p) => { k.restaurer = brut; return brut(s, { ...o, avant: async (a) => { await o.avant(a); window.fm1.ctx.pont.simuler.couperDans(12); } }, p); };
  });
  await page.eval(() => { window.__appels.length = 0; window.fm1.ctx.histoire.ajouter({ libelle: 'vieille', annuler() { window.__rejoue = true; }, refaire() {} }); });
  await confirmer();
  verifier(await page.jusqua(() => /débranchée/.test(document.querySelector('.sv-etat').textContent), 20000).catch(() => false), 'débranchée pendant l’écriture : message');
  await page.eval(() => window.fm1.ctx.histoire.annuler());
  verifier(await page.eval(() => !window.__rejoue && window.__appels.join(' ') === 'occupe:true: occupe:false:false'), 'échec : historique vidé, témoin laissé');
  await page.eval(() => window.fm1.ctx.pont.simuler.brancher(true));
  await page.jusqua(() => window.fm1.ctx.karma.etat.pret, 20000);
  await calme(800);

  // Au lancement suivant : la restauration interrompue est dite, et se reprend.
  verifier(await page.jusqua(() => /interrompue/.test(document.querySelector('.sv-conf h2')?.textContent ?? ''), 8000).catch(() => false), 'restauration interrompue annoncée');
  verifier(egal(await page.eval(() => [...document.querySelectorAll('.sv-conf button')].map((b) => b.value)), ['ecarter', 'avant', 'reprendre', 'plus-tard']), 'reprendre ou revenir à l’état d’avant');
  await page.clic('.sv-conf button[value="reprendre"]');
  await page.jusqua(() => /Restaurer « Essai du soir/.test(document.querySelector('.sv-conf h2')?.textContent ?? ''), 20000);
  await confirmer();
  await page.jusqua(() => /Restauration terminée/.test(document.querySelector('.sv-etat').textContent), 60000);
  await calme(600);
  verifier(egal(await lire(), avant), 'reprise : état de la sauvegarde sur la machine');

  // Le fichier porte la synchro d'origine ; un fichier incomplet n'est ni gardé, ni annoncé, ni restauré.
  await page.eval(() => window.fm1.ctx.pont.simuler.sync(2));
  await page.eval(() => document.querySelector('.sv-boite').close());
  await page.clic('.sv-sauver');
  await page.jusqua(() => document.querySelector('.sv-bulle:popover-open') !== null, 20000);
  verifier(await page.eval(async () => { const { pont } = window.fm1.ctx; const f = (await pont.appeler('fichiers.lister')).find((x) => !x.auto && !x.titre.startsWith('Avant') && x.titre.includes(' · ')); return (await pont.appeler('fichiers.lire', { nom: f.nom })).fm1.syncOrigine === 2; }), 'syncOrigine dans le fichier');
  await page.eval(() => document.querySelector('.sv-bulle').hidePopover());
  const nAvant = (await fichiers()).length;
  await page.eval(() => {
    const k = window.fm1.ctx.karma;
    const brut = k.sauvegardeComplete.bind(k);
    k.sauvegardeComplete = async (p, f) => { k.sauvegardeComplete = brut; const s = await brut(p, f); return { ...s, objects: s.objects.slice(0, 3) }; };
  });
  await page.clic('.sv-sauver');
  await page.jusqua(() => /incomplète/.test(document.querySelector('.sv-etat').textContent), 20000).catch(() => {});
  verifier((await fichiers()).length === nAvant && await page.eval(() => !document.querySelector('.sv-bulle').matches(':popover-open') && /incomplète/.test(document.querySelector('.sv-etat').textContent)), 'sauvegarde incomplète : ni fichier ni « Sauvegardé »');
  await page.eval(async (n) => {
    const { pont } = window.fm1.ctx;
    const s = await pont.appeler('fichiers.lire', { nom: n });
    await pont.appeler('fichiers.ecrire', { nom: 'tronque.json', contenu: { ...s, objects: s.objects.filter((o) => o.id < 3), date: new Date().toISOString(), fm1: { nom: 'Tronqué' } } });
  }, nom);
  await page.clic('.sv-voir');
  await page.jusqua(() => document.querySelector('.sv-liste li[data-nom="tronque.json"] .sv-diff.erreur') !== null, 20000);
  await page.clic('.sv-liste li[data-nom="tronque.json"] .sv-restaurer');
  verifier(await page.eval(() => document.querySelector('.sv-liste li[data-nom="tronque.json"] .sv-go').disabled), 'fichier incomplet : non restaurable');

  // Réglages de branchement repris d'un fichier fait synchro tenue : l'origine revient, pas USB.
  const sync = () => page.eval(() => window.fm1.ctx.karma.etat.globaux[13]);
  // La machine range SYNC avec ses réglages au tour de boucle suivant : lui en laisser le temps avant de sauvegarder.
  const reglerSync = async (v) => { await page.eval(async (x) => { await window.fm1.ctx.karma.reglerGlobal(13, x); await window.fm1.ctx.karma.vider(); }, v); await attendre(300); };
  const faire = async (titre) => {
    await page.eval(() => document.querySelector('.sv-boite').close());
    const avantN = (await fichiers()).length;
    await page.clic('.sv-sauver');
    await page.jusqua((n) => window.fm1.ctx.pont.appeler('fichiers.lister').then((l) => l.length > n), 20000, avantN);
    await attendre(300);
    await page.eval(async (t) => { const { pont } = window.fm1.ctx; const f = (await pont.appeler('fichiers.lister')).find((x) => !x.auto && x.titre.includes(' · ')); await pont.appeler('fichiers.renommer', { nom: f.nom, nouveau: `${t}.json` }); }, titre);
  };
  const restaurerAvecBranchement = async (titre) => {
    await page.eval(() => { document.querySelector('.sv-bulle').matches(':popover-open') && document.querySelector('.sv-bulle').hidePopover(); document.querySelector('.sv-boite').close(); });
    await page.clic('.sv-voir');
    const ligne = `.sv-liste li[data-nom="${titre}.json"]`;
    await page.jusqua((s) => document.querySelector(`${s} .sv-restaurer`) !== null && !/Lecture…/.test(document.querySelector('.sv-etat').textContent), 20000, ligne);
    await page.clic(`${ligne} .sv-restaurer`);
    await page.clic(`${ligne} .sv-go`);
    await page.jusqua(() => document.querySelector('dialog.confirmation[open] .sv-branchement') !== null);
    await page.clic('.sv-branchement');
    await confirmer();
    await page.jusqua(() => /Restauration terminée/.test(document.querySelector('.sv-etat').textContent), 60000);
    await calme(600);
  };
  await reglerSync(1);
  await page.eval(() => window.fm1.ctx.pont.simuler.sync(2));
  await faire('tenue');
  await page.eval(() => window.fm1.ctx.pont.simuler.sync(null));
  await reglerSync(0);
  await restaurerAvecBranchement('tenue');
  verifier(await sync() === 2, `Synchro décochée : SYNC d’origine reposé, pas USB (${await sync()})`);
  await page.eval(() => window.fm1.ctx.pont.appeler('tempo.synchro', { synchro: true }));
  await reglerSync(0);
  await faire('libre');
  await restaurerAvecBranchement('libre');
  verifier(await sync() === 1 && await page.eval(() => new Promise((ok) => { const fin = window.fm1.ctx.pont.sur('etat', (e) => { queueMicrotask(() => fin()); ok(e.tempo.syncOrigine); }); })) === 0, 'Synchro cochée : tempo.reposer remet la machine sur USB et note l’origine');
  await page.eval(() => window.fm1.ctx.pont.appeler('tempo.synchro', { synchro: false }));

  // Un fichier déjà lu n'est pas relu.
  await page.eval(() => document.querySelector('.sv-boite').close());
  await page.eval(() => { const { pont } = window.fm1.ctx; window.__lus = 0; const brut = pont.appeler.bind(pont); window.__brut = brut; pont.appeler = (n, a) => { if (n === 'fichiers.lire') window.__lus++; return brut(n, a); }; });
  await page.clic('.sv-voir');
  await page.jusqua(() => !/Lecture…/.test(document.querySelector('.sv-etat').textContent), 20000);
  await attendre(300);
  verifier(await page.eval(() => window.__lus) === 0, `réouverture : aucun fichier relu (${await page.eval(() => window.__lus)})`);
  await page.eval(() => { window.fm1.ctx.pont.appeler = window.__brut; });

  // Dix automatiques au plus.
  await page.eval(() => document.querySelector('.sv-boite').close());
  await page.eval(async () => {
    const { pont } = window.fm1.ctx;
    for (let i = 0; i < 30; i++) await pont.appeler('fichiers.ecrire', { nom: `Automatique 2020-01-${String(i + 1).padStart(2, '0')} 00h11.json`, contenu: { format: 'sloop-backup', version: 1, date: new Date(2020, 0, i + 1).toISOString(), objects: [], fm1: { nom: 'vieux', automatique: true } } });
    await pont.appeler('fichiers.ecrire', { nom: 'Gardée de 2020.json', contenu: { format: 'sloop-backup', version: 1, date: new Date(2020, 0, 1).toISOString(), objects: [], fm1: { nom: 'Gardée de 2020', automatique: false } } });
  });
  await page.eval(() => window.fm1.ctx.karma.regler(0, 2, 33));
  await calme();
  await page.eval(async () => {
    const { pont } = window.fm1.ctx;
    // l'état a changé : une automatique de plus, et le ménage.
    pont.simuler.brancher(false);
    await new Promise((r) => setTimeout(r, 100));
    pont.simuler.brancher(true);
  });
  await page.jusqua(() => window.fm1.ctx.karma.etat.pret, 20000);
  await attendre(1500);
  const heuresGardees = new Set((await fichiers()).filter((f) => f.auto).map((f) => f.nom.slice(12, 25))).size;
  verifier(heuresGardees === 24, `anciens « Automatique … 00h11 » élagués : 24 heures travaillées (${heuresGardees})`);
  verifier((await fichiers()).some((f) => f.nom === 'Gardée de 2020.json'), 'une version gardée à la main reste');
  verifier((await fichiers()).some((f) => f.titre.startsWith('Avant restauration')), '« Avant restauration » jamais élaguée');

  await page.clic('.sv-voir');
  await attendre(800);
  await page.eval((s) => document.querySelector(s).scrollIntoView({ block: 'center' }), `${li} .sv-jeter`);
  await page.clic(`${li} .sv-jeter`);
  await attendre(500);
  verifier(!(await fichiers()).some((f) => f.nom === nom), 'mise à la Corbeille');
  await page.eval(() => document.querySelector('.sv-boite').close());

  }
  if (partie === 'parties') {
  /* ---- les parties A à D : annuler et rétablir un chargement, un rangement ---- */
  titre('tutoiement');
  const { readdirSync, readFileSync } = await import('node:fs');
  const ihm = fileURLToPath(new URL('../ihm/', import.meta.url));
  const vouvoie = [];
  for (const f of readdirSync(ihm, { recursive: true }).filter((x) => /\.(js|html)$/.test(x))) {
    for (const ligne of readFileSync(`${ihm}/${f}`, 'utf8').split('\n')) {
      if (/^\s*(\/\/|\*|\/\*)/.test(ligne)) continue;
      const m = [...ligne.matchAll(/(?<![\p{L}])(\p{L}+ez|[Vv]ous|[Vv]otre|[Vv]os)(?![\p{L}])/gu)].map((x) => x[1]).filter((x) => !/^(chez|assez|nez|rez)$/i.test(x));
      if (m.length && !/\/Arrêtez\?/.test(ligne)) vouvoie.push(`${f} : ${m}`);
    }
  }
  verifier(!vouvoie.length, `aucun vouvoiement dans les messages (${vouvoie})`);

  titre('parties');
  const crc = (n) => page.eval(async (k) => (await window.fm1.ctx.karma.lireObjets({ objets: [k] }))[0].crc, n);
  const changer = (d) => page.eval(async (x) => { const k = window.fm1.ctx.karma; await k.regler(0, 1, (k.etat.pistes[0].params[1] + x) % 100); await k.reglerPas(0, 2 + (x % 7), { notes: [40 + x], temps: 'note', velocite: 90 }); await k.vider(); }, d);
  await page.eval(async () => { await window.fm1.ctx.karma.enregistrerProjet(1); });
  await changer(11);
  await page.eval(async () => { await window.fm1.ctx.karma.enregistrerProjet(2); });
  await changer(23);
  await page.eval(async () => {
    window.__appels = [];
    const { pont } = await import('/pont.js');
    const brut = pont.appeler.bind(pont);
    pont.appeler = (n, a) => { if (n === 'occupe') window.__appels.push(`${a.oui}:${a.ok ?? ''}`); return brut(n, a); };
  });
  const bouton = async (texte) => page.eval((t) => [...document.querySelectorAll('button')].find((b) => b.textContent === t && b.getClientRects().length).click(), texte);
  const defaire = async (touche = false) => { await page.eval((r) => window.fm1.ctx.histoire[r ? 'refaire' : 'annuler'](), touche); await calme(400); };
  const attendreMessage = (re) => page.jusqua((r) => new RegExp(r).test(document.getElementById('messages')?.textContent ?? ''), 20000, re);
  const branchement = () => page.eval(() => [13, 33].map((i) => window.fm1.ctx.karma.etat.globaux[i]).join());

  // Charger la boucle A
  const travail = await crc(0);
  await bouton('A');
  await confirmer();
  await attendreMessage('Boucle A chargée');
  await calme(600);
  const chargee = await crc(0);
  verifier(chargee !== travail, 'boucle A chargée');
  // Le projet note aussi l'un de ces réglages : on les change, on vérifie qu'ils restent, puis on les repose avant
  // de comparer les CRC.
  const [sync0, canal0] = (await branchement()).split(',').map(Number);
  const poser = (s, c) => page.eval(async (x, y) => { const k = window.fm1.ctx.karma; await k.reglerGlobal(13, x); await k.reglerGlobal(33, y); await k.vider(); }, s, c);
  await poser(2, 7);
  const reglages = await branchement();
  await defaire();
  const gardes = await branchement();
  await poser(sync0, canal0);
  verifier(await crc(0) === travail, '⌘Z après « Charger la boucle A » : ta boucle revient (CRC)');
  verifier(gardes === reglages, `réglages de branchement gardés (${gardes} / ${reglages})`);
  verifier(egal(await page.eval(() => window.__appels), ['true:', 'false:true']), `l’appli est dite occupée pendant l’écriture (${await page.eval(() => window.__appels.join(' '))})`);
  await defaire(true);
  verifier(await crc(0) === chargee, '⇧⌘Z : la boucle A revient');

  // Lecture en cours : refus clair, rien de perdu
  await page.eval(() => window.fm1.ctx.pont.appeler('tempo.lecture', { joue: true }));
  await attendre(600);
  await defaire();
  verifier(await attendreMessage('Arrête la séquence').then(() => true, () => false) && await crc(0) === chargee, 'en lecture : refus clair, rien de changé');
  await page.eval(() => window.fm1.ctx.pont.appeler('tempo.lecture', { joue: false }));
  await attendre(800);
  await defaire();
  verifier(await crc(0) === travail, 'à l’arrêt, la même annulation passe encore');

  // Ranger dans la boucle B
  const partieB = await crc(3);
  await page.clic('.mx-bouton');
  await page.jusqua(() => document.querySelector('.mx-menu:popover-open') !== null);
  await page.jusqua(() => document.querySelector('.mx-ranger-en[data-partie="2"]') !== null);
  await page.clic('.mx-ranger-en[data-partie="2"]');
  await confirmer();
  await attendreMessage('Sauvée dans B');
  await calme(600);
  const rangee = await crc(3);
  verifier(rangee !== partieB, 'sauvé dans la boucle B');
  await defaire();
  verifier(await crc(3) === partieB, '⌘Z après « Sauver dans la boucle B » : son ancien contenu revient (CRC)');
  await defaire(true);
  verifier(await crc(3) === rangee, '⇧⌘Z : le rangement revient');
  verifier(await crc(0) === travail, 'le travail en cours n’a pas bougé');
  }
  if (partie === 'retouches') {
  /* ---- les neuf retouches de la relecture ---- */
  const joue = () => page.eval(() => window.fm1.ctx.karma.etat.transport.joue);
  const espace = async () => { await page.frapper(' ', { code: 'Space', texte: ' ' }); await attendre(900); return joue(); };
  const arret = async () => { await page.eval(() => window.fm1.ctx.pont.appeler('tempo.lecture', { joue: false })); await attendre(800); };
  const saisir = async (t) => { for (const c of t) await page.frapper(c, { texte: c }); };

  titre('valeurs au retour du séquenceur');
  await page.taille(2560, 1308);
  const coupes = () => page.eval(() => [...document.querySelectorAll('.r')].filter((e) => e.getClientRects().length && !e.closest('#sequenceur')).filter((e) => {
    const v = e.querySelector('.v');
    if (!v) return false;
    const r = document.createRange();
    r.selectNodeContents(v);
    return r.getBoundingClientRect().right > e.getBoundingClientRect().right + 1 || v.scrollWidth > v.clientWidth + 1;
  }).map((e) => `${e.querySelector('.n')?.textContent} « ${e.querySelector('.v').textContent} »`));
  await page.clic('#bouton-sequenceur');
  await attendre(800);
  await espace();
  await espace();
  await page.eval(() => window.fm1.ctx.choix.choisirPiste(0));
  await page.eval(() => window.fm1.ctx.tableau.toutMaj());       // un redessin pendant que le panneau est masqué
  await attendre(500);
  await page.frapper('Escape');
  await attendre(900);
  const c = await coupes();
  verifier(!c.length, `aucune valeur coupée après Séquenceur, Espace, Espace, Échap : ${c.length} ${c.slice(0, 5)}`);
  await page.taille(1440, 900);

  titre('Espace après une valeur tapée');
  await arret();
  await page.clic('.barre .bpm');
  await page.eval(() => document.querySelector('.barre .bpm').select());
  await saisir('100');
  await page.frapper('Enter', { texte: '\r' });
  await attendre(300);
  verifier(await page.eval(() => window.fm1.ctx.karma.etat.globaux[0] === 100 && !document.activeElement.matches('.bpm')), 'Entrée valide le tempo et rend le clavier');
  verifier(await espace(), 'puis Espace lance la lecture');
  await arret();
  await page.clic('.barre .bpm');
  await page.eval(() => document.querySelector('.barre .bpm').select());
  await saisir('150');
  await page.frapper('Escape');
  await attendre(300);
  verifier(await page.eval(() => window.fm1.ctx.karma.etat.globaux[0] === 100 && document.querySelector('.barre .bpm').value === '100' && !document.activeElement.matches('.bpm')), 'Échap remet le tempo d’avant et rend le clavier');
  verifier(await espace(), 'puis Espace lance la lecture');
  await arret();
  await page.eval(() => document.querySelector('.pistes .r[role="slider"]').focus());
  await page.frapper('Enter', { texte: '\r' });
  await attendre(200);
  await saisir('10');
  await page.frapper('Enter', { texte: '\r' });
  await attendre(300);
  verifier(await espace(), 'réglage tapé puis Espace : lecture');
  await arret();
  await page.clic('.mx-bouton');
  await page.jusqua(() => document.querySelector('.mx-menu:popover-open') !== null);
  await page.eval(() => { const c = document.querySelector('.mx-champ'); c.focus(); c.value = 'Retouche'; });
  await page.frapper('Enter', { texte: '\r' });
  await page.jusqua(() => document.activeElement?.matches('.mx-charger'));
  verifier(await espace(), 'chanson nommée puis Espace : lecture');
  await arret();
  await page.clic('.mx-liste li .pt-bouton');
  await page.clic('.mx-renommer');
  await page.jusqua(() => document.activeElement?.matches('.mx-champ-renommer'));
  await page.frapper('Enter', { texte: '\r' });
  await attendre(300);
  verifier(await espace() && !await page.eval(() => document.querySelector('.mx-champ-renommer')), 'chanson renommée puis Espace : lecture, le champ ne revient pas');
  await arret();
  await page.eval(() => document.querySelector('.mx-menu').hidePopover());

  titre('réglages à deux noms');
  const deux = await page.eval(() => Object.fromEntries(['MIDI Out', 'Ordre', 'Quand', 'Mode de Glide', 'Attribution de voix', 'LFO Trigger', 'LFO Polarité', 'Autres canaux MIDI', 'Mute', 'Arpège Hold'].map((nom) => {
    const e = [...document.querySelectorAll('.r')].find((x) => x.widget && window.fm1.ctx.tableau.entreeDe(x.widget.spec)?.nom === nom) ?? [...document.querySelectorAll('.r')].find((x) => x.querySelector('.n')?.textContent === nom);
    return [nom, e ? [e.dataset.type, e.querySelectorAll('select option').length] : null];
  })));
  for (const [nom, vu] of Object.entries(deux)) {
    if (['Mute', 'Arpège Hold'].includes(nom)) verifier(!vu || vu[0] === 'bascule', `${nom} : Coupé / Actif reste un clic (${vu})`);
    else verifier(vu?.[0] === 'liste' && vu[1] === 2, `${nom} : un menu de deux choix (${vu})`);
  }

  titre('saturation');
  for (const [q, mot, faire] of [['', '', ''], ['&sature', 'Saturé', 'baisse Écoute'], ['&sature=fm1', 'FM-1 à fond', 'MASTER']]) {
    await page.aller(`?jumeau${q}`);
    await page.jusqua(() => window.fm1.ctx.karma.etat.pret);
    await attendre(400);
    const s = await page.eval(() => { const v = document.querySelector('.vu'); return [v.classList.contains('sature'), v.textContent, getComputedStyle(v).backgroundColor, v.dataset.info ?? '', v.closest('.bloc').querySelector('label:has(input[type="range"])').dataset.info ?? '']; });
    verifier(s[0] === Boolean(mot) && s[1] === mot && (!mot || (s[2] === 'rgb(255, 44, 52)' && s[3].includes(faire) && s[4].includes(faire))), `?${q.slice(1) || 'sans saturation'} : ${s}`);
  }
  const lire = (f) => readFile(new URL(`../${f}`, import.meta.url), 'utf8');
  const swift = await lire('main.swift');
  verifier(/"sature": sature/.test(swift) && /haut = max\(haut, max\(abs\(a\), abs\(b\)\)\).*\n\s*gauche\.p\[i \* gauche\.pas\] = max\(-1, min\(1, a\)\)/.test(swift), 'main.swift mesure avant l’écrêtage et publie « sature »');

  titre('textes du Mac');
  verifier(!swift.includes('Autorise FM-1') && /Autorise \\\(Bundle\.main[^)]*CFBundleDisplayName/.test(swift), 'le message micro prend le nom du paquet');
  const lisezMoi = await lire('README.fr.md');
  verifier(!/après chaque recompilation/.test(lisezMoi) && /le retient d’une version à l’autre/.test(lisezMoi), 'README : le micro ne se redemande plus');
  const machine_ = await lire('ihm/composants/machine.js');
  verifier(/« Garder » et « Sauvegardes », en haut/.test(machine_) && !/« Sauvegarder », en haut/.test(machine_), 'le bouton dessiné nomme les vrais boutons de la barre');

  titre('« Joué : »');
  await page.taille(2560, 1308);
  await page.aller('?jumeau');
  await page.jusqua(() => window.fm1.ctx.karma.etat.pret);
  await page.eval(() => window.fm1.ctx.karma.regler(0, 49, 1));       // un accord : sa pastille prend de la place
  await attendre(300);
  const jouer = (l) => page.eval((n) => { for (const [s, x] of n) window.fm1.ctx.pont.simuler.midi(s, [0x90, x, 100]); }, l);
  await jouer([['fm1', 61], ['fm1', 66], ['fm1', 68], ['clavier', 70], ['clavier', 73], ['clavier', 75]]);
  await attendre(500);
  const ligne = () => page.eval(() => { const e = document.querySelector('.cl-joue'); return { t: e.textContent, coupe: e.scrollWidth > e.clientWidth, bulle: e.dataset.bulle ?? '', x: document.querySelector('.cl-outils').getBoundingClientRect().x }; });
  const six = await ligne();
  verifier(!six.coupe && !/\+\d/.test(six.t) && !/100/.test(six.t) && /C#4.*D#5/.test(six.t) && /force 100/.test(six.bulle), `six notes en entier, sans vélocité : ${six.t}`);
  await page.eval(() => { document.querySelector('.cl-joue').style.marginInlineEnd = '26rem'; });
  await attendre(400);
  const court_ = await ligne();
  verifier(!court_.coupe && /\+\d$/.test(court_.t), `trop long : abrégée par « +N » : ${court_.t}`);
  verifier(court_.x === six.x, `rien ne se décale (${six.x} puis ${court_.x})`);
  }
  if (partie === 'morceaux') await (await import('./morceaux.mjs')).essayer({ page, titre, verifier, attendre, egal, calme, fichiers });
  if (partie === 'lecture') {
  /* ---- Lecture et Arrêt : le bouton dit ce que la machine fait, un clic fait ce qui est écrit ---- */
  titre('Lecture et Arrêt');
  const la = () => page.eval(async () => {
    const a = await window.fm1.ctx.pont.jumeau.sysex(90, []);
    return { machine: a[40] + a[41] * 128 !== 0, bouton: document.querySelector('.btn.lecture').textContent, messages: document.querySelector('#messages')?.textContent ?? '' };
  });
  const dit = async (joue, quoi) => { const e = await la(); verifier(e.machine === joue && e.bouton === (joue ? '■ Arrêt' : '▶ Lecture'), `${quoi} (${JSON.stringify(e)})`); };
  const clic = () => page.clic('.btn.lecture');
  await page.eval(() => window.fm1.ctx.pont.appeler('tempo.synchro', { synchro: true }));
  await attendre(900);
  await clic();
  verifier((await la()).bouton === '■ Arrêt', 'Lecture : le bouton répond au clic');
  await attendre(1000);
  await dit(true, 'Lecture');
  await clic();
  await attendre(1000);
  await dit(false, 'Arrêt');
  for (const ecart of [40, 120, 260, 500]) {
    await clic();
    await attendre(ecart);
    await clic();
    await attendre(1200);
    await dit(false, `Lecture puis Arrêt ${ecart} ms après`);
  }
  await clic();
  await attendre(1200);
  await page.eval(() => window.fm1.ctx.pont.jumeau.lecture(false));
  await attendre(700);
  await dit(false, 'arrêté sur le FM-1 : le bouton repasse à Lecture');
  await clic();
  await attendre(1000);
  await dit(true, 'puis Lecture relance');
  await clic();
  await attendre(1000);
  await page.eval(() => window.fm1.ctx.pont.jumeau.lecture(true));
  await attendre(700);
  await dit(true, 'lancé sur le FM-1 : le bouton passe à Arrêt');
  await clic();
  await attendre(1000);
  await dit(false, 'lancé sur le FM-1, arrêté depuis l’appli');
  await clic();
  await attendre(1000);
  await page.eval(() => window.fm1.ctx.pont.simuler.perdreArrets(2));
  await clic();
  await attendre(2600);
  await dit(false, 'deux STOP perdus : renvoyé jusqu’à l’arrêt');
  await clic();
  await attendre(1000);
  await page.eval(() => window.fm1.ctx.pont.simuler.perdreArrets(9));
  await clic();
  await attendre(3000);
  const sourde = await la();
  verifier(sourde.machine && sourde.bouton === '■ Arrêt' && /joue encore/.test(sourde.messages), `le FM-1 n’obéit pas : c’est dit (${JSON.stringify(sourde)})`);
  await page.eval(() => window.fm1.ctx.pont.simuler.perdreArrets(0));
  await clic();
  await attendre(1000);
  await dit(false, 'puis l’arrêt prend');
  // la touche Lecture de la machine dessinée
  await page.eval(() => window.fm1.ctx.pont.jumeau.lecture(true));
  await attendre(700);
  await page.eval(() => [...document.querySelectorAll('#machine button, .mc button')].find((b) => /^Lecture/.test(b.getAttribute('aria-label') ?? b.textContent))?.click());
  await attendre(1000);
  await dit(false, 'la touche Lecture dessinée arrête aussi');

  // Synchro éteinte, comme l'appli : elle refuse l'ordre, et le FM-1 n'écoute que réglé sur USB
  await page.eval(async () => {
    const { pont } = window.fm1.ctx;
    await pont.appeler('tempo.synchro', { synchro: false });
    const brut = pont.appeler;
    window.__synchro = false;
    window.__rendrePont = () => { pont.appeler = brut; };
    pont.appeler = async (nom, a) => {
      if (nom === 'tempo.synchro') window.__synchro = a.synchro;
      if (nom === 'tempo.lecture' && !window.__synchro) throw new Error('Lecture : coche Synchro, FM-1 branché');
      if (nom === 'tempo.lecture') { const r = await pont.jumeau.sysex(2, [1, 13]); if (r[2] + r[3] * 128 - 8192 !== 1) return {}; }
      return brut(nom, a);
    };
  });
  const sync = () => page.eval(async () => { const r = await window.fm1.ctx.pont.jumeau.sysex(2, [1, 13]); return [window.__synchro, r[2] + r[3] * 128 - 8192]; });
  const sync0 = await sync();
  await page.eval(() => window.fm1.ctx.pont.jumeau.lecture(true));
  await attendre(700);
  await clic();
  await attendre(1800);
  await dit(false, 'Synchro éteinte, lancé sur le FM-1 : Arrêt arrête');
  verifier(egal(await sync(), sync0), `Synchro et SYNC rendus (${JSON.stringify([sync0, await sync()])})`);
  await clic();
  await attendre(1800);
  await dit(true, 'Synchro éteinte : Lecture lance');
  await clic();
  await attendre(1800);
  await dit(false, 'puis Arrêt');
  verifier(egal(await sync(), sync0), `Synchro et SYNC rendus après l’arrêt (${JSON.stringify(await sync())})`);
  await page.eval(() => window.fm1.ctx.pont.jumeau.lecture(true));
  await attendre(700);
  verifier(await page.eval(() => window.fm1.ctx.lecture.arreter()) && egal(await sync(), sync0), 'arrêter avant de charger : arrêté, et SYNC déjà rendu');
  await page.eval(() => window.__rendrePont());

  // câble retiré pendant la question : c'est dit, rien n'est rejeté en silence
  await page.eval(() => { window.__rejets = []; addEventListener('unhandledrejection', (e) => window.__rejets.push(String(e.reason))); });
  await page.eval(() => document.querySelector('.parties .btn:not(.vide)').click());
  await attendre(200);
  await page.eval(() => { document.getElementById('messages')?.replaceChildren(); window.fm1.ctx.pont.simuler.brancher(false); });
  await attendre(200);
  await page.eval(() => document.querySelector('dialog.confirmation[open] [value="oui"]').click());
  await attendre(500);
  const coupe = await page.eval(() => ({ messages: document.querySelector('#messages')?.textContent ?? '', rejets: window.__rejets }));
  verifier(/Branche le FM-1/.test(coupe.messages) && !coupe.rejets.length, `débranché pendant la question : dit (${JSON.stringify(coupe)})`);
  await page.eval(() => window.fm1.ctx.pont.simuler.brancher(true));
  await page.jusqua(() => window.fm1.ctx.karma.etat.pret, 15000);
  await calme(400);
  }

  if (partie === 'sons') {
  /* ---- sons ---- */
  titre('sons');
  await page.eval(() => window.fm1.ctx.choix.choisirPiste(0));
  await calme(300);
  const sonAvant = await params();
  await page.eval(() => window.fm1.ctx.ouvrirSons(0, null));
  await attendre(400);
  verifier(await page.eval(() => document.querySelectorAll('.so-son').length > 10 && document.querySelectorAll('.so-moteurs button').length === window.fm1.ctx.karma.etat.pistes[0].moteursPermis.length
    && window.fm1.ctx.karma.etat.pistes[0].moteursPermis.length >= 2), 'sons d’usine et un bouton par moteur permis');
  await page.clic('.so-choisir[data-cle="f3"]');
  await calme(400);
  verifier((await params())[0] !== sonAvant[0], 'choisir un son au clic');
  await page.frapper('ArrowDown');
  await calme(400);
  verifier(await page.eval(() => window.fm1.ctx.karma.etat.pistes[0].preset) !== 3, 'flèche : son suivant');
  await annuler();
  await annuler();
  await calme(400);
  verifier((await params())[0] === sonAvant[0], 'annulé : son d’origine');
  await page.eval(() => { const c = document.querySelector('.so-cherche'); c.value = 'zzz'; c.dispatchEvent(new Event('input')); });
  verifier(await page.eval(() => document.querySelector('.so-rien') !== null), 'recherche');
  await page.eval(() => { const c = document.querySelector('.so-cherche'); c.value = ''; c.dispatchEvent(new Event('input')); });

  const avantCopie = await params();
  await page.clic('.so-copier');
  await confirmer();
  await calme(500);
  const copie = await page.eval(() => [1, 2, 3, 4].map((id) => [0, 1].map((t) => window.fm1.ctx.karma.etat.pistes[t].params[id])));
  verifier(copie.every(([a, b]) => a === b) && (await params())[1] !== avantCopie[1], 'copie des réglages vers la piste 2');
  await annuler();
  await calme(500);
  verifier((await params())[1] === avantCopie[1], 'copie annulée');

  const emplacements = () => page.eval(async () => (await window.fm1.ctx.karma.listerUtilisateur()).filter((s) => s.utilise).map((s) => `${s.emplacement}:${s.nom}`));
  const u0 = await emplacements();
  await page.eval(() => { const s = document.querySelector('.so-emplacement'); s.value = '31'; const n = document.querySelector('.so-nom'); n.value = 'ESSAI'; n.dispatchEvent(new Event('input')); });
  await page.clic('.so-ranger');
  await confirmer();
  await calme(600);
  verifier((await emplacements()).includes('31:ESSAI'), 'son rangé dans la machine après confirmation');
  verifier(await page.jusqua(() => document.querySelector('.so-choisir[data-cle="u31"]') !== null, 4000).catch(() => false), 'il apparaît dans la liste');
  await page.clic('.so-choisir[data-cle="u31"]');
  await calme(600);
  verifier(await page.eval(() => window.fm1.ctx.karma.etat.connecte), 'chargé depuis la machine');
  await annuler();
  await annuler();
  await calme(600);
  verifier(egal(await emplacements(), u0), 'rangement annulé : emplacement remis');
  await page.eval(() => document.querySelector('.so-boite').close());

  // Le son d'une piste seul, en fichier.
  await page.clic('.sv-voir');
  await attendre(900);
  const avantSon = (await params())[0];
  await page.eval(() => [...document.querySelectorAll('.sv-actions button')].find((b) => b.textContent.startsWith('Garder le son')).click());
  await page.jusqua(() => document.querySelector('.sv-nom-champ') !== null);
  await page.eval(() => document.querySelector('.sv-nom-champ').focus());
  await page.frapper('Enter');
  const son = (await fichiers()).find((f) => f.type === 'son')?.nom;
  verifier(Boolean(son), 'son d’une piste enregistré');
  await page.eval(() => window.fm1.ctx.karma.regler(0, 1, 77));
  await calme();
  await page.clic(`.sv-liste li[data-nom="${son}"] .sv-charger`);
  await confirmer();
  await calme(900);
  verifier((await params())[0] === avantSon, 'son rechargé sur la piste, à l’identique');
  await page.eval(() => document.querySelector('.sv-boite').close());

  /* ---- les 96 sons DX7 de la piste 3 (la table et le firmware : essais/sons-dx.mjs) ---- */
  titre('sons DX7');
  await page.eval(() => window.fm1.ctx.choix.choisirPiste(2));
  await page.eval(() => window.fm1.ctx.karma.choisirSon(2, window.fm1.ctx.karma.etat.pistes[2].moteur, 0));
  await calme(300);
  const vuDx = () => page.eval(() => {
    const p = window.fm1.ctx.karma.etat.pistes[2];
    return {
      son: [p.preset, p.params[63], p.params[64]], carte: document.querySelector('.p3 .son b').textContent, panneau: document.querySelector('#detail h2').textContent,
      ligne: [...document.querySelectorAll('.so-son[aria-selected="true"]')].map((x) => [...x.querySelectorAll('b, small')].map((y) => y.textContent).join(' | ')).join(),
      enVue: (() => { const [l, r] = [document.querySelector('.so-liste'), document.querySelector('.so-son[aria-selected="true"]')].map((x) => x?.getBoundingClientRect()); return Boolean(l?.height && r && r.top >= l.top - 1 && r.bottom <= l.bottom + 1); })(),
    };
  });
  const estDx = async (son, nom, ligne, quoi) => { const v = await vuDx(); verifier(egal(v.son, son) && v.carte === nom && v.panneau === `Piste 3 · ${nom}` && (ligne === null || (v.ligne === ligne && v.enVue === Boolean(ligne))), `${quoi} : ${JSON.stringify(v)}`); };
  const chercher = (q) => page.eval((t) => { const c = document.querySelector('.so-cherche'); c.value = t; c.dispatchEvent(new Event('input')); return [...document.querySelectorAll('.so-son')].map((x) => [...x.querySelectorAll('b, small')].map((y) => y.textContent).join(' | ')); }, q);
  await page.clic('.p3 .son');
  await attendre(400);
  const tousDx = await chercher('');
  verifier(tousDx.length === 151 && !tousDx.some((x) => x.startsWith('Dx Bank')) && tousDx[33] === 'Fm Bass | Basse' && tousDx[34].startsWith('Formant Vox') && !tousDx[54].includes('DX7') && tousDx[55] === 'SOLID BASS | DX7 A' && tousDx[56] === 'Mooger Low | DX7 A', `96 sons à la place des trois banques, après les autres (${tousDx.length}, ${tousDx.slice(54, 57)})`);
  const parType = () => page.eval(() => [...document.querySelectorAll('.so-type')].map((g) => `${g.querySelector('h3').textContent} ${g.querySelectorAll('.so-son').length}`).join(', '));
  const groupes = await parType();
  verifier(groupes === 'Basse 11, Clavier 13, Orgue 8, Pincé 6, Cloche 5, Percussion 13, Cordes 6, Cuivres 3, Nappe 16, Synthé 15', `les sons DX7 par type, un titre chacun (${groupes})`);
  verifier((await chercher('dx7')).length === 96 && egal(await chercher('steinw'), ['STEINWAY | DX7 B']), 'trouvés par « dx7 » et par leur nom');
  const bouton = () => page.eval(() => { const b = document.querySelector('.so-dx'); return [b.checkVisibility(), b.ariaPressed, document.querySelectorAll('.so-son').length]; });
  await chercher('');
  await page.clic('.so-dx');
  const allume = await bouton();
  const deux = [(await chercher('orgue')).length, (await chercher('fold')).length];
  await chercher('cordes');
  const cordes = await parType();
  await chercher('');
  await page.clic('.so-dx');
  verifier(egal(allume, [true, 'true', 96]) && egal(deux, [8, 0]) && cordes === 'Cordes 6' && egal(await bouton(), [true, 'false', 151]), `le bouton DX7 : seulement ces 96 sons, avec la recherche aussi, puis tout (${allume} ; ${deux})`);
  await page.clic('.so-dx');
  await page.eval(() => document.querySelector('.so-boite').close());
  await page.eval(() => window.fm1.ctx.ouvrirSons(0));
  const ailleurs = await bouton();
  await page.eval(() => document.querySelector('.so-boite').close());
  await page.clic('.p3 .son');
  await attendre(400);
  verifier(ailleurs[0] === false && ailleurs[2] > 0 && egal(await bouton(), [true, 'false', 151]), `le bouton DX7 : absent ailleurs que sur la piste 3, éteint à chaque ouverture (${ailleurs})`);
  await chercher('steinw');
  const avantDx = (await params())[2];
  await page.clic('.so-choisir[data-cle="f35.10"]');
  await calme(400);
  await estDx([35, 10, 41], 'STEINWAY', 'STEINWAY | DX7 B', 'choisi au clic depuis la recherche');
  await chercher('');
  await page.eval(() => window.fm1.ctx.karma.regler(2, 64, 48, { origine: 'machine' }));
  await calme(200);
  await estDx([35, 10, 48], 'SITAR', 'SITAR | DX7 B', 'HARM tourné, la fenêtre ouverte : la ligne suit');
  await page.eval(() => window.fm1.ctx.karma.regler(2, 63, 12, { origine: 'machine' }));
  await calme(200);
  await estDx([35, 12, 48], 'Dx Bank B', '', 'un modèle qui n’est plus DX7 : le nom d’avant, aucune ligne');
  await annuler();
  verifier((await params())[2].split(' ').slice(0, 3).join() === avantDx.split(' ').slice(0, 3).join() && (await vuDx()).carte === 'Fold Lead', `un seul ⌘Z : le son d’avant (${(await vuDx()).carte})`);
  // « Son d'usine » : le même son DX7, ses autres réglages remis
  await chercher('steinw');
  await page.clic('.so-choisir[data-cle="f35.10"]');
  await calme(400);
  await page.eval(async () => { const k = window.fm1.ctx.karma; await k.regler(2, 65, 99); await k.regler(2, 64, 42); });
  await page.eval(() => document.querySelector('#detail .usine').click());
  await calme(400);
  await estDx([35, 10, 41], 'STEINWAY', 'STEINWAY | DX7 B', '« Son d’usine » garde le son DX7');
  const timbre = () => page.eval(() => window.fm1.ctx.karma.etat.pistes[2].params[65]);
  const remis = await timbre();
  await annuler();
  verifier(remis !== 99 && await timbre() === 99, `« Son d’usine » remet les autres réglages (${remis}), ⌘Z les rend`);
  await annuler();
  await page.eval(() => document.querySelector('.so-boite').close());

  // les flèches de la carte : la même liste
  const fleche = async (sens) => { await page.clic(`.p3 .fleche[aria-label^="Son ${sens}"]`); await calme(400); };
  await page.eval(() => window.fm1.ctx.karma.choisirSon(2, window.fm1.ctx.karma.etat.pistes[2].moteur, 57));
  await calme(300);
  const dernier = (await vuDx()).carte;
  await fleche('suivant');
  await estDx([34, 9, 2], 'SOLID BASS', null, `flèche › après ${dernier}`);
  await fleche('suivant');
  await estDx([34, 9, 6], 'Mooger Low', null, 'flèche › dans le même type');
  await fleche('précédent');
  await fleche('précédent');
  verifier((await vuDx()).carte === dernier, `flèche ‹ : retour à ${dernier}`);
  await page.eval(() => window.fm1.ctx.karma.choisirSon(2, window.fm1.ctx.karma.etat.pistes[2].moteur, 0));
  await calme(300);
  await fleche('précédent');
  await estDx([34, 9, 124], 'Bounce 4', null, 'flèche ‹ avant le premier : le dernier son');
  await page.eval(() => window.fm1.ctx.karma.choisirSon(2, window.fm1.ctx.karma.etat.pistes[2].moteur, 36));
  await calme(300);
  await page.eval(() => window.fm1.ctx.karma.regler(2, 63, 12));
  await calme(200);
  await fleche('suivant');
  await estDx([36, 11, 2], 'CLICK 124', null, 'modèle changé, flèche › : le premier son de sa banque');

  // les noms proposés à la sauvegarde, et la fenêtre Chanson
  await page.clic('.sv-sauver');
  await page.jusqua(() => document.querySelector('.sv-bulle:popover-open .sv-bulle-renommer') !== null, 20000);
  verifier((await fichiers()).some((f) => / · .+, .+, CLICK 124, /.test(f.titre)), 'la sauvegarde complète nomme le son');
  await page.clic('.sv-voir');
  await attendre(900);
  await page.eval(() => [...document.querySelectorAll('.sv-actions button')].find((x) => x.textContent.startsWith('Garder le son')).click());
  await page.jusqua(() => document.querySelector('.sv-nom-champ') !== null);
  verifier(/^Son CLICK 124 \(piste 3\)/.test(await page.eval(() => document.querySelector('.sv-nom-champ').value)), 'le son seul aussi');
  await page.eval(() => document.querySelector('.sv-boite').close());
  await page.eval(() => window.fm1.ctx.morceaux.ouvrir());
  verifier(await page.jusqua(() => document.querySelector('.ch-carte .ch-sons li:nth-child(3)')?.textContent === 'CLICK 124', 15000).catch(() => false), 'la fenêtre Chanson aussi');

  }
  if (partie === 'carte') {
  /* ---- la carte de grooves et l'annulation ---- */
  titre('carte, préparation');
  const enPage = (f, ...a) => page.eval(f, ...a);
  await enPage(() => { window.fm1.ctx.choix.choisirPiste(3); });
  await calme(300);
  // Tout ce que la machine joue, pas par pas, niveaux compris : les quatre pistes, leurs réglages, les globaux.
  const G = [91, 92, 93, 94, 95, 96, 97, 98];
  const globaux = (ids = G) => enPage(async (l) => { const r = await window.fm1.ctx.pont.jumeau.sysex(4, []); return l.map((id) => (r[2 + 142 + 2 * id] | (r[3 + 142 + 2 * id] << 7)) - 8192); }, ids);
  const relever = async () => ({ batterie: await machine(3), g: await globaux(), params: await params() });
  const lignes = (r) => ['K', 'S', 'H'].map((n, k) => `${n} ${r.batterie.slice(0, 16).map((x) => { const o = x.split(' ').map(Number); return (o[1] >> (2 * k)) & 1 ? 'x' : '.'; }).join('')}`).join(' ');
  const memeRythme = (a, b, quoi) => verifier(egal(a.batterie, b.batterie), `${quoi} : ${lignes(a)} au lieu de ${lignes(b)}`);
  const pareil = (a, b, quoi) => { memeRythme(a, b, quoi); verifier(egal(a.g, b.g) && egal(a.params, b.params), `${quoi} : réglages ${a.g} au lieu de ${b.g}`); };
  // Ce que l'écran montre est ce que la machine joue.
  const accord = async (quoi) => verifier(await enPage(async () => {
    const { ctx } = window.fm1;
    const { decoderBatterie } = await import('./karma.js');
    for (let i = 0; i < 64; i++) if (JSON.stringify(decoderBatterie(Array.from(await ctx.pont.jumeau.sysex(33, [i])).slice(1)).voies) !== JSON.stringify(ctx.karma.etat.pistes[3].pas[i].voies)) return false;
    return true;
  }), `${quoi} : l’écran et la machine d’accord`);
  const pile = () => enPage(() => window.fm1.ctx.histoire.dernier);
  const toutAnnuler = async () => { let n = 0; while (await enPage(() => window.fm1.ctx.histoire.peutAnnuler) && n < 12) { await enPage(() => window.fm1.ctx.histoire.annuler()); n++; } await calme(120); return n; };
  const cmdZ = (maj = false) => page.frapper('z', { code: 'KeyZ', modifiers: maj ? 12 : 4 });
  const fini = async () => { await enPage(async () => { const { ctx } = window.fm1; while (ctx.histoire.suite) await ctx.histoire.suite; await ctx.karma.vider(); }); await attendre(120); };
  const poser = (libelle, ecrits, piste) => enPage((l, e) => { const t = window.fm1.ctx.tableau.transaction(l); for (const [id, v] of e) t.poser({ portee: 'global', id }, v); t.fin(); }, libelle, ecrits, piste);
  const messages = () => enPage(() => document.getElementById('messages')?.textContent ?? '');
  const lent = (ms) => enPage((n) => { const j = window.fm1.ctx.pont.jumeau; j.vrai ??= j.sysex; j.sysex = n ? async (c, a) => { await new Promise((r) => setTimeout(r, n)); return j.vrai.call(j, c, a); } : j.vrai; }, ms);
  const cadre = () => enPage(() => { const r = document.querySelector('.pave-carte').getBoundingClientRect(); return { x: r.x, y: r.y, l: r.width, h: r.height }; });
  // un vrai glisser sur la carte, en parts de sa largeur et de sa hauteur
  const tirer = async (...points) => {
    const r = await cadre();
    const en = ([x, y]) => ({ x: r.x + r.l * x, y: r.y + r.h * (1 - y) });
    await page.souris('mouseMoved', en(points[0]), { buttons: 0, button: 'none' });
    await page.souris('mousePressed', en(points[0]));
    for (const p of points.slice(1)) await page.souris('mouseMoved', en(p));
    await page.souris('mouseReleased', en(points.at(-1)));
  };
  // les questions « ce réglage réécrit… » : répondues une fois pour toutes
  await enPage(() => { const sel = document.querySelector('.detail .r[data-id="91"] select'); sel.value = 1; sel.dispatchEvent(new Event('change', { bubbles: true })); });
  await confirmer();
  await fini();
  await toutAnnuler();
  const depart = await relever();
  verifier(depart.batterie.slice(0, 16).some((x) => Number(x.split(' ')[1]) & 21), 'un rythme de départ');

  /* les quatre cas constatés à l'usage */
  const promenade = async (ecart) => {
    await poser('Mode', [[91, 1]]);
    await attendre(ecart);
    for (const [x, y] of [[83, 57], [20, 110], [100, 30]]) {
      await enPage(async (a, b) => {
        const t = window.fm1.ctx.tableau.transaction('Carte de grooves');
        for (let k = 1; k <= 5; k++) { t.poser({ portee: 'global', id: 92 }, Math.round(64 + ((a - 64) * k) / 5)); t.poser({ portee: 'global', id: 93 }, Math.round(64 + ((b - 64) * k) / 5)); await new Promise((r) => setTimeout(r, 30)); }
        t.fin();
      }, x, y);
      await attendre(ecart);
    }
  };
  for (const joue of [false, true]) {
    if (joue) { await enPage(() => window.fm1.ctx.pont.appeler('tempo.synchro', { synchro: true })); await enPage(() => window.fm1.ctx.lecture.basculer()); await attendre(800); }
    for (const [ecart, nom] of [[2500, 'gestes espacés'], [150, 'gestes rapprochés']]) {
      titre(`carte, ${nom}${joue ? ', en lecture' : ''}`);
      await promenade(ecart);
      await fini();
      verifier(!egal((await relever()).batterie, depart.batterie), 'le rythme a changé');
      const n = await toutAnnuler();
      verifier(ecart < 1000 ? n === 1 : n === 4, `annulations : ${n}`);
      pareil(await relever(), depart, 'tout annulé');
      verifier(!/laissé/.test(await messages()), `rien de laissé de côté (${await messages()})`);
    }
  }

  titre('carte, Chaos en lecture');
  await poser('Chaos', [[94, 76], [91, 1]]);
  await fini();
  await attendre(1500);
  for (const p of [[[0.5, 0.5], [0.8, 0.3]], [[0.8, 0.3], [0.2, 0.9]]]) { await tirer(...p); await attendre(1700); }
  await tirer([0.2, 0.9], [0.4, 0.4]);
  await attendre(100);
  await tirer([0.4, 0.4], [0.9, 0.1]);
  await toutAnnuler();
  verifier((await globaux([91]))[0] === 0, 'mode revenu à Coupé');
  pareil(await relever(), depart, 'Chaos à 60 %, tout annulé');
  // le bouton pendant que le hasard réécrit : ce qui est gardé ne bouge plus, et tout se remonte
  await poser('Chaos', [[94, 76], [91, 1]]);
  await fini();
  await attendre(1200);
  await page.clic('.garder');
  await fini();
  const garde = await relever();
  await attendre(1200);
  memeRythme(await relever(), garde, 'gardé en lecture, il ne bouge plus');
  await accord('gardé en lecture');
  await toutAnnuler();
  pareil(await relever(), depart, 'gardé avec Chaos, puis tout annulé');
  // coupé sur le FM-1 lui-même : ce que le hasard a changé entre-temps n'est pas « changé à la main »
  await poser('Chaos', [[94, 76], [91, 1]]);
  await fini();
  await attendre(3000);
  await enPage(() => window.fm1.ctx.pont.jumeau.sysex(3, [1, 91, 8192 & 127, 8192 >> 7]));
  await attendre(900);
  await toutAnnuler();
  memeRythme(await relever(), depart, 'générateur coupé sur la machine, puis annulé');
  verifier(!/laissé/.test(await messages()), 'rien de laissé de côté avec Chaos');
  await enPage(() => window.fm1.ctx.lecture.basculer());
  await attendre(900);
  await enPage(() => window.fm1.ctx.pont.appeler('tempo.synchro', { synchro: false }));
  await calme(300);

  titre('carte, souris');
  await poser('Mode', [[91, 1]]);
  await fini();
  const marche = await relever();
  await tirer([0.5, 0.5], [0.7, 0.6], [0.85, 0.2]);
  await cmdZ();                                       // tout de suite : ce geste-là, pas le précédent
  await fini();
  pareil(await relever(), marche, '⌘Z tout de suite après le geste');
  verifier(await pile() === 'Mode', `le geste d’avant est resté (${await pile()})`);
  const cinq = [[0.5, 0.5], [0.9, 0.9], [0.1, 0.8], [0.2, 0.1], [0.6, 0.3], [0.95, 0.5]];
  for (let k = 0; k < 5; k++) { await tirer(cinq[k], cinq[k + 1]); await attendre(120); }
  await fini();
  const promene = await relever();
  verifier(!egal(promene.batterie, marche.batterie) && await pile() === 'Carte de grooves', 'cinq gestes');
  await accord('cinq gestes');
  await cmdZ();
  await fini();
  pareil(await relever(), marche, 'cinq gestes, une annulation');
  await cmdZ(true);
  await fini();
  pareil(await relever(), promene, 'rétabli');
  await cmdZ();
  await cmdZ(true);
  await cmdZ();
  await fini();
  pareil(await relever(), marche, 'annulé, rétabli, annulé, sans attendre');
  verifier(await pile() === 'Mode' && await enPage(() => window.fm1.ctx.histoire.peutRefaire), 'la pile est juste');

  // un volume tourné au milieu : à part, et la carte n'y touche ni en annulant ni en rétablissant
  await enPage(() => window.fm1.ctx.histoire.vider());
  const volume = async (d) => { await enPage((s) => document.querySelector(s).focus(), '.pistes [data-piste="1"] .r[data-id="0"]'); for (let k = 0; k < Math.abs(d); k++) await page.frapper(d > 0 ? 'ArrowUp' : 'ArrowDown'); await enPage(() => document.activeElement.blur()); };
  const vol = async () => (await params())[1].split(' ').slice(3, 5).join(' ');
  const v0 = await vol();
  await tirer([0.5, 0.5], [0.2, 0.2]);
  await volume(-3);
  await tirer([0.2, 0.2], [0.8, 0.8]);
  await attendre(700);                                // la rafale de flèches finit
  await fini();
  const v1 = await vol();
  const apresVolume = await relever();
  verifier(v1 !== v0 && await enPage(() => window.fm1.ctx.histoire.dernier) !== 'Carte de grooves', `le volume a sa propre entrée (${await pile()})`);
  await cmdZ();
  await fini();
  verifier(await vol() === v0, 'première annulation : le volume');
  memeRythme(await relever(), apresVolume, 'le rythme n’a pas bougé');
  await cmdZ();
  await fini();
  pareil(await relever(), marche, 'seconde annulation : la carte');
  await cmdZ(true);
  await fini();
  verifier(await vol() === v0, 'la carte rétablie ne touche pas au volume');
  memeRythme(await relever(), apresVolume, 'la carte rétablie');
  await cmdZ();
  await fini();

  // un geste qui revient où il était ne laisse rien
  await enPage(() => window.fm1.ctx.histoire.vider());
  await poser('Carte de grooves', [[92, 90]]);
  await poser('Carte de grooves', [[92, 64]]);
  verifier(await pile() === 'Carte de grooves', 'l’entrée est là tout de suite');
  await fini();
  verifier(!await enPage(() => window.fm1.ctx.histoire.peutAnnuler), 'aucun changement : l’entrée se retire');

  titre('carte, frappes à la main');
  const cse = (v, i) => `.bt-case[data-v="${v}"][data-i="${i}"]`;
  const trois = (r, i) => Number(r.batterie[i].split(' ')[1]) & 21;
  await tirer([0.5, 0.5], [0.05, 0.95]);
  await attendre(130);
  await page.clic(cse(3, 0));                         // Clap, juste après
  await fini();
  const clap = await relever();
  await cmdZ();
  await fini();
  const sansClap = await relever();
  verifier(trois(clap, 0) === trois(sansClap, 0) && !egal(clap.batterie, sansClap.batterie), 'une frappe posée aussitôt n’efface pas ce que le générateur vient d’écrire');
  await enPage(() => window.fm1.ctx.histoire.vider());
  await poser('Carte de grooves', [[92, 64], [93, 64]]);
  await fini();
  await enPage(() => window.fm1.ctx.histoire.vider());
  memeRythme(await relever(), marche, 'revenu au milieu de la carte');
  await tirer([0.5, 0.5], [0.05, 0.95]);
  await attendre(130);
  const r3 = await centre(cse(4, 2));                 // une ligne du générateur, bouton tenu pendant que la relecture arrive
  await page.souris('mouseMoved', r3, { buttons: 0, button: 'none' });
  await page.souris('mousePressed', r3);
  await attendre(900);
  await page.souris('mouseReleased', r3);
  await tirer([0.05, 0.95], [0.9, 0.5]);
  await fini();
  verifier(await toutAnnuler() === 4, 'carte, générateur coupé, frappe, carte : quatre entrées');
  pareil(await relever(), marche, 'carte, frappe, carte : tout annulé');
  await accord('carte, frappe, carte');

  titre('carte, garder ce rythme');
  const visible = (s) => enPage((q) => Boolean(document.querySelector(q)?.getClientRects().length), s);
  const marquees = () => enPage(() => [...document.querySelectorAll('.bt-voie.generee')].filter((b) => b.getClientRects().length).map((b) => Number(b.dataset.voie)).toSorted((a, b) => a - b).join());
  verifier(await visible('.garder') && await marquees() === '0,2,4', `bouton visible, trois lignes marquées (${await marquees()})`);
  await enPage(() => document.querySelectorAll('#messages p').forEach((p) => p.remove()));
  await page.clic(cse(3, 9));
  await fini();
  verifier(!/générateur/.test(await messages()), 'frappe sur une autre ligne : aucun message');
  await page.clic(cse(0, 9));
  await fini();
  verifier(/Générateur de la batterie coupé/.test(await messages()) && await visible('#messages button'), 'frappe sur le Kick : le message, avec le bouton');
  verifier((await globaux([91]))[0] === 0 && await marquees() === '', 'frappe sur le Kick : générateur coupé');
  await page.clic(cse(0, 11));
  await fini();
  verifier(await enPage(() => document.querySelectorAll('#messages p').length) === 1, 'un seul message pour deux frappes');
  const mienne = await relever();
  await enPage(() => window.fm1.ctx.lecture.basculer());
  await attendre(2600);                               // plus d'un tour de boucle : c'est là que les frappes partaient
  memeRythme(await relever(), mienne, 'les frappes posées à la main restent après un tour de lecture');
  await enPage(() => window.fm1.ctx.lecture.basculer());
  await attendre(900);
  await cmdZ(); await cmdZ();
  await fini();
  verifier((await globaux([91]))[0] === 0 && await pile() === 'Couper le générateur', 'les frappes s’annulent sans rallumer le générateur');
  await cmdZ(); await cmdZ();                         // le générateur, puis la frappe sur le Clap
  await fini();
  pareil(await relever(), marche, 'puis tout est remis, générateur en marche');
  await tirer([0.5, 0.5], [0.95, 0.05]);
  await page.clic('.garder');                         // tout de suite : une entrée à part, quand même
  await attendre(60);
  await page.clic(cse(0, 6));                         // et on corrige aussitôt
  await fini();
  const corrige = await relever();
  verifier(corrige.g[0] === 0 && !await visible('.garder') && await marquees() === '', 'générateur coupé, bouton et marques partis');
  verifier(/Rythme gardé/.test(await messages()), 'le message le confirme');
  await cmdZ();
  await fini();
  const gardeSeul = await relever();
  verifier(gardeSeul.g[0] === 0 && await pile() === 'Garder ce rythme', 'la correction s’annule seule');
  await cmdZ();
  await fini();
  const remis = await relever();
  memeRythme(remis, gardeSeul, '⌘Z remet le générateur, le rythme reste');
  verifier(remis.g[0] === 1 && remis.g[1] > 110 && await visible('.garder'), `générateur en marche, au même endroit de la carte (${remis.g})`);
  await cmdZ();
  await fini();
  pareil(await relever(), marche, 'puis la carte');
  await enPage(() => window.fm1.ctx.sequenceur.ouvrir());
  await attendre(300);
  verifier(await marquees() === '0,2,4', 'marquées aussi dans le séquenceur');
  await page.clic(`.sr-vue ${cse(2, 3)}`);
  await fini();
  verifier((await globaux([91]))[0] === 0 && await marquees() === '' && await visible('#messages button'), 'coupé aussi par une frappe du séquenceur');
  await enPage(() => [...document.querySelectorAll('#messages button')].at(-1).click());
  await fini();
  verifier((await globaux([91]))[0] === 1 && await marquees() === '0,2,4', 'le bouton du message le rallume');
  await enPage(() => window.fm1.ctx.sequenceur.fermer());
  await toutAnnuler();
  pareil(await relever(), marche, 'tout annulé après le séquenceur');

  titre('carte, clavier et écran');
  const dit = () => enPage(() => { const p = document.querySelector('.pave'); return `${p.getAttribute('aria-label')}, ${p.getAttribute('aria-valuetext')}`; });
  verifier(await dit() === 'Carte de grooves, rythme 13', await dit());
  await enPage(() => document.querySelector('.pave').focus());
  await page.frapper('ArrowRight', { modifiers: 8 });
  await page.frapper('ArrowRight');
  verifier(await dit() === 'Carte de grooves, entre le rythme 13 et le rythme 14', await dit());
  await page.frapper('ArrowUp', { modifiers: 8 });
  verifier(await dit() === 'Carte de grooves, entre les rythmes 8, 9, 13 et 14', await dit());
  await attendre(700);
  await fini();
  verifier(egal((await globaux([92, 93])), [75, 74]), `flèches : ${await globaux([92, 93])}`);
  await cmdZ();
  await fini();
  pareil(await relever(), marche, 'une rafale de flèches, une annulation');
  await enPage(() => document.querySelector('.garder').focus());
  await page.touche('keyDown', { key: 'Enter', texte: '\r' });
  await page.touche('keyUp', { key: 'Enter' });
  await fini();
  verifier((await globaux([91]))[0] === 0, 'Entrée sur « Garder ce rythme »');
  await cmdZ();
  await fini();
  const points = await enPage(() => [...document.querySelectorAll('.pave-rythme')].map((e) => [Number(e.style.getPropertyValue('--x')) * 127, Number(e.style.getPropertyValue('--y')) * 127, Number(e.style.getPropertyValue('--pres'))]));
  verifier(points.length === 25 && points.every(([x, y]) => [0, 32, 64, 96, 127].includes(Math.round(x)) && [0, 32, 64, 96, 127].includes(Math.round(y))), '25 rythmes à leur place');
  verifier(points.filter((p) => p[2] > 0.5).length === 1 && Math.round(points.find((p) => p[2] > 0.5)[0]) === 64, 'celui qu’on entend est le plus clair');
  verifier(await enPage(() => getComputedStyle(document.querySelector('.pave-phrase')).opacity) === '0', 'la phrase s’est effacée au premier geste');
  verifier(!await enPage(() => /carte [xy]\b/i.test(document.body.innerText) || [...document.querySelectorAll('[aria-label], [aria-valuetext], [title]')].some((e) => /carte [xy]\b/i.test(`${e.ariaLabel} ${e.ariaValueText} ${e.title}`))), 'ni « Carte X » ni « Carte Y » à l’écran');
  await enPage(async () => { await window.fm1.ctx.pont.jumeau.sysex(3, [1, 92, 8202 & 127, 8202 >> 7]); await window.fm1.ctx.karma.relire({ pas: false }); });
  await attendre(200);
  verifier(await enPage(() => document.querySelector('.pave').getAttribute('aria-valuenow')) === '11', 'la carte suit la machine');
  await poser('Carte de grooves', [[92, 64]]);
  await poser('Mode', [[91, 2]]);
  await fini();
  verifier(/Euclidien/.test(await enPage(() => document.querySelector('.pave-phrase').innerText)) && !await visible('.pave-rythme'), 'mode Euclidien : le pavé le dit');
  const euclide = await relever();
  await enPage(() => { const p = document.querySelector('.pave').getBoundingClientRect(); window.milieu = { x: p.x + p.width / 2, y: p.y + p.height / 2 }; });
  await page.clic('.pave');
  await fini();
  pareil(await relever(), euclide, 'mode Euclidien : un clic ne fait rien');
  await enPage(() => window.fm1.ctx.histoire.vider());
  await poser('Mode', [[91, 0]]);
  await enPage(async (d) => { const { karma } = window.fm1.ctx; const { decoderBatterie } = await import('./karma.js'); await karma.vider(); for (let i = 0; i < 64; i++) { const v = decoderBatterie(d[i].split(' ').map(Number).slice(1)).voies; for (const k of [0, 2, 4]) if (JSON.stringify(v[k]) !== JSON.stringify(karma.etat.pistes[3].pas[i].voies[k])) await karma.reglerPasBatterie(i, k, v[k]); } await karma.vider(); }, depart.batterie);
  await enPage(() => window.fm1.ctx.histoire.vider());
  pareil(await relever(), depart, 'remis au départ');

  // La vraie machine met une à deux secondes à se relire : le geste suivant tombe au milieu.
  titre('carte, machine lente');
  await lent(4);
  await promenade(1000);
  await toutAnnuler();
  pareil(await relever(), depart, 'gestes pendant la relecture, tout annulé');
  await poser('Mode', [[91, 1]]);
  await fini();
  const marcheLente = await relever();
  await tirer([0.5, 0.5], [0.1, 0.1]);
  await fini();
  await cmdZ();
  await attendre(150);
  await volume(-2);                                   // pendant que l'annulation se rejoue
  await tirer([0.1, 0.1], [0.9, 0.9]);
  const suit = await enPage(() => ({ x: Number(document.querySelector('.pave').style.getPropertyValue('--x')), g: window.fm1.ctx.karma.etat.globaux[92], file: Boolean(window.fm1.ctx.histoire.suite) }));
  verifier(suit.file && suit.x > 0.85 && suit.g < 100, `le curseur suit la main pendant l’annulation, l’écriture attend (${JSON.stringify(suit)})`);
  await attendre(700);
  await fini();
  verifier((await globaux([92]))[0] > 110, 'le geste est écrit une fois l’annulation finie');
  const v2 = await vol();
  verifier(v2 !== v0, 'le volume tourné pendant l’annulation est resté');
  let tours = 0;
  while (await enPage(() => window.fm1.ctx.histoire.peutAnnuler) && await pile() !== 'Mode' && tours++ < 5) { await cmdZ(); await fini(); }
  verifier(tours === 2, `deux entrées : la carte et le volume (${tours})`);
  pareil(await relever(), marcheLente, 'geste pendant une annulation, puis annulé');
  await toutAnnuler();
  pareil(await relever(), depart, 'machine lente, tout annulé');

  /* le même chemin pour le générateur des synthés, et une autre piste choisie avant la fin */
  titre('générateur de synthé');
  await enPage(() => window.fm1.ctx.choix.choisirPiste(1));
  await calme(300);
  // notes comptées seulement : une case vide garde dans la machine une hauteur qui ne se joue pas
  const jouees = (l) => l.map((x, i) => { const o = x.split(' '); return i < 64 ? [...o.slice(0, 3 + Number(o[2])), ...o.slice(7)].join(' ') : x; });
  const synthes = async () => [jouees(await machine(0)), jouees(await machine(1)), jouees(await machine(2)), await params()];
  const s0 = await synthes();
  for (const vers of [1, 0]) {
    await poser('Générateur', [[83, 1]]);
    await attendre(120);
    await poser('Densité', [[85, 110]]);
    await attendre(60);
    if (vers !== 1) await enPage(() => window.fm1.ctx.choix.choisirPiste(0));
    await fini();
    verifier(!egal((await synthes())[1], s0[1]), 'la ligne est réécrite');
    const n = await toutAnnuler();
    verifier(n === 1 && egal(await synthes(), s0), `${vers === 1 ? 'même piste' : 'autre piste choisie aussitôt'} : une annulation rend tout (${n})`);
    await enPage(() => window.fm1.ctx.choix.choisirPiste(1));
    await calme(300);
    verifier(await enPage(() => window.fm1.ctx.karma.etat.globaux[83]) === 0, 'son générateur est coupé');
  }
  // Une autre piste choisie : la machine ne signale pas les pas réécrits, seule la relecture les donne. Le second
  // geste tombe juste avant la fin de celle du premier : la suivante compte aussi (karma.js, #differer).
  await poser('Générateur', [[83, 1]]);
  await fini();
  await enPage(() => window.fm1.ctx.choix.choisirPiste(0));
  await calme(400);
  const s2 = await synthes();
  const progression = (await globaux([106]))[0];
  await poser('Progression', [[106, progression ? 0 : 1]]);
  await enPage(async (v) => {
    const j = window.fm1.ctx.pont.jumeau;
    const f = j.sysex;
    const { CMD } = await import('./karma.js');
    let lus = 0;
    const { promise, resolve } = Promise.withResolvers();
    // les pas se lisent dans le projet, en 15 morceaux : le geste tombe pendant l'avant-dernier
    j.sysex = (c, x) => { if (c === CMD.BK_GET && x[0] === 0 && ++lus === 14) resolve(); return f(c, x); };
    await promise;
    j.sysex = f;
    const g = window.fm1.ctx.tableau.transaction('Progression');
    g.poser({ portee: 'global', id: 106 }, v);
    g.fin();
  }, progression + 2);
  await fini();
  await attendre(2500);
  verifier(!egal((await synthes())[1], s2[1]), 'la progression réécrit la piste 2');
  await enPage(() => window.fm1.ctx.histoire.annuler());
  await fini();
  verifier(egal(await synthes(), s2), `geste à la fin d’une relecture, annulé (${(await messages()).slice(-90)})`);
  await enPage(() => window.fm1.ctx.choix.choisirPiste(1));
  await calme(400);
  await toutAnnuler();
  verifier(egal(await synthes(), s0), 'puis tout annulé');
  // un son changé juste après un générateur : deux entrées, dans l'ordre
  await poser('Générateur', [[83, 1]]);
  await enPage(() => window.fm1.ctx.changerSon(1, window.fm1.ctx.karma.etat.pistes[1].moteur, 2));
  await fini();
  verifier(await toutAnnuler() === 2 && egal(await synthes(), s0), 'générateur puis son : deux annulations rendent tout');
  // la tonalité, sur une piste que le générateur écrit ; un volume tourné pendant que tout se réécrit
  await poser('Générateur', [[83, 1]]);
  await fini();
  const s1 = await synthes();
  const tonique = (await globaux([104]))[0];
  await poser('Tonique', [[104, (tonique + 5) % 12]]);
  await fini();
  verifier(!egal((await synthes())[1], s1[1]), 'la tonalité réécrit la ligne');
  await enPage(() => window.fm1.ctx.histoire.annuler());
  await fini();
  verifier(egal(await synthes(), s1), 'tonalité annulée : la ligne d’avant');
  const v3 = await vol();
  await lent(30);                              // la tonalité doit finir après le volume
  await enPage(() => { window.enRoute = window.fm1.ctx.transaction('Tonalité', () => window.fm1.ctx.karma.reglerGlobal(104, (window.fm1.ctx.karma.etat.globaux[104] + 5) % 12)); });
  await attendre(120);
  await volume(-4);
  await attendre(700);
  await enPage(() => window.enRoute);
  await fini();
  const v4 = await vol();
  await enPage(() => { const { histoire } = window.fm1.ctx; return histoire.annuler(); });
  await fini();
  verifier(v4 !== v3 && await vol() === v4, `tonalité annulée : le volume tourné pendant ce temps reste (${v3}, ${v4}, ${await vol()})`);
  await lent(4);
  await toutAnnuler();
  verifier(egal(await synthes(), s0), 'tout annulé');
  await lent(0);

  /* le même réglage, tourné sur la machine dessinée */
  titre('carte, machine dessinée');
  await enPage(() => window.fm1.ctx.choix.choisirPiste(3));
  await calme(900);
  const potard = async (r, n, k = 'ArrowUp') => { await enPage((x) => document.querySelector(`.mc-potard[data-role="${x}"]`).focus(), r); for (let i = 0; i < n; i++) await page.frapper(k); };
  const modeDessin = () => enPage(async () => { const g = await window.fm1.ctx.jumeau.sysex(4, []); return (g[2 + 142 + 182] | (g[3 + 142 + 182] << 7)) - 8192; });
  let page91 = false;                                 // Séquence, jusqu'à la page dont le bouton 1 est le mode du générateur
  for (let n = 0; n < 12 && !page91; n++) {
    await page.clic('.mc-bouton[data-bit="9"]');
    await attendre(400);
    const m = await modeDessin();
    await potard(3, 1);
    await attendre(400);
    page91 = await modeDessin() !== m;
    if (page91) break;
    await potard(3, 1, 'ArrowDown');
    await attendre(1500);
  }
  await attendre(1700);
  await fini();
  const dessinMarche = await relever();
  verifier(page91 && dessinMarche.g[0] === 1, 'générateur mis en marche sur le dessin');
  await potard(4, 6);
  await attendre(2000);
  await fini();
  verifier((await globaux([92]))[0] > 64, 'la carte bougée sur le dessin');
  await enPage(() => window.fm1.ctx.histoire.annuler());
  await fini();
  pareil(await relever(), dessinMarche, 'le geste sur le dessin annulé');
  await toutAnnuler();
  memeRythme(await relever(), depart, 'tout annulé depuis le dessin');
  }
  titre('console');
  const graves = page.erreurs.filter((e) => !/débranché|non branché|déconnecté/i.test(e));
  verifier(!graves.length, graves.slice(0, 5).join(' | '));
} catch (erreur) {
  titre('déroulé');
  verifier(false, `${erreur.stack ?? erreur.message} ${page.erreurs.slice(0, 5).join(' | ')}`);
} finally {
  await page.fermer();
}

console.log(JSON.stringify({ comptes: [...comptes], rates }));
process.exit(0);
