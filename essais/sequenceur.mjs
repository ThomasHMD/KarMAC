// Le séquenceur en direct, dans l'écran assemblé et un Chromium sans tête, contre le jumeau (jamais la vraie
// machine) : node essais/sequenceur.mjs. Sans argument, les parties tournent en parallèle.
import { readFile } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { WASM } from './wasm.mjs';
import { ouvrir } from './navigateur.mjs';
import { BOUTONS, creerCoeur } from '../ihm/jumeau/coeur.js';
import * as T from '../ihm/composants/sequenceur-temps.js';
import * as P from '../ihm/composants/sequenceur-prise.js';
import { decoderPas } from '../ihm/karma.js';

const PARTIES = ['position', 'prise-firmware', 'prise', 'gestes', 'enregistrement', 'arrets', 'copie', 'clavier', 'selection', 'tailles'];
const partie = process.argv[2];
if (!partie) {
  const debut = Date.now();
  const sorties = await Promise.all(PARTIES.map((p) => new Promise((resoudre) => {
    const fils = spawn(process.execPath, [fileURLToPath(import.meta.url), p], { stdio: ['ignore', 'pipe', 'inherit'] });
    let texte = '';
    fils.stdout.on('data', (d) => { texte += d; });
    fils.on('close', () => {
      try { resoudre(JSON.parse(texte.trim().split('\n').at(-1))); } catch { resoudre({ comptes: [[p, { ok: 0, ko: 1 }]], rates: [`${p} : partie interrompue`], notes: [] }); }
    });
  })));
  let ok = 0;
  let ko = 0;
  for (const [nom, c] of sorties.flatMap((x) => x.comptes)) {
    console.log(`${c.ko ? 'KO' : 'ok'}  ${nom.padEnd(26)} ${c.ok} / ${c.ok + c.ko}`);
    ok += c.ok;
    ko += c.ko;
  }
  for (const n of sorties.flatMap((x) => x.notes)) console.log(`·   ${n}`);
  for (const r of sorties.flatMap((x) => x.rates)) console.log(`✗   ${r}`);
  console.log(`\n${ok} réussis, ${ko} ratés (${Math.round((Date.now() - debut) / 1000)} s)`);
  process.exit(ko ? 1 : 0);
}

const comptes = new Map();
const rates = [];
const notes = [];
let groupe = '';
const titre = (t) => { groupe = t; comptes.set(t, { ok: 0, ko: 0 }); };
function verifier(condition, quoi) {
  if (condition) comptes.get(groupe).ok++;
  else { comptes.get(groupe).ko++; rates.push(`${groupe} : ${quoi}`); }
}
const attendre = (ms) => new Promise((r) => setTimeout(r, ms));
const egal = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const finir = () => console.log(JSON.stringify({ comptes: [...comptes], rates, notes }));

/* ---------------------------------------------------------------- la position calculée, comparée au firmware */

if (partie === 'position') {
  titre('position : jumeau pas à pas');
  const wasm = await readFile(WASM);
  const v14 = (v) => [(v + 8192) & 127, (v + 8192) >> 7];
  const CAS = [
    { len: 16, div: 2, bpm: 120 }, { len: 16, div: 2, bpm: 94, sw: 60 }, { len: 24, div: 2, bpm: 140, sw: 40, gsw: 30 },
    { len: 32, div: 3, bpm: 120, sw: 80 }, { len: 64, div: 2, bpm: 200 }, { len: 64, div: 3, bpm: 160, sw: 50 },
    { len: 16, div: 1, bpm: 94, sw: 100 }, { len: 16, div: 0, bpm: 140, sw: 50 }, { len: 24, div: 4, bpm: 120, sw: 70, gsw: 40 },
    { len: 32, div: 5, bpm: 100 }, { len: 16, div: 6, bpm: 200, sw: 50 }, { len: 16, div: 2, bpm: 60, sw: 30, micro: [[1, 31], [4, -32], [5, 20], [9, -10]] },
    { len: 16, div: 2, bpm: 120, enj: 3 }, { len: 32, div: 2, bpm: 120, enj: 2, sw: 25 },
  ];
  let images = 0;
  let bords = 0;
  for (const o of CAS) {
    const c = await creerCoeur(wasm);
    c.avancer(200, true);
    const s = (cmd, a) => c.sysex(cmd, a).reponse;
    s(3, [1, 13, ...v14(1)]);                      // SYNC = USB
    s(3, [1, 1, ...v14(o.gsw ?? 0)]);
    s(3, [1, 0, ...v14(o.bpm)]);
    s(27, [3]);
    c.avancer(4, true);
    s(31, [3, 29, ...v14(o.len)]);
    s(31, [3, 30, ...v14(o.div)]);
    s(31, [3, 31, ...v14(o.sw ?? 0)]);
    if (o.enj) { s(3, [1, 102, ...v14(o.enj)]); c.avancer(4, true); }
    const decalages = [];
    for (const [i, d] of o.micro ?? []) { decalages[i] = d; s(40, [3, i, d + 64]); }
    const g = T.grille({ longueur: o.len, division: o.div, swing: o.sw ?? 0, swingGeneral: o.gsw ?? 0, enjambee: o.enj ?? 1, decalages });
    const calcule = (p) => { const k = T.pasEnCours(g, p); return k < 0 ? 0 : T.caseDuPas(g, k); };
    // START puis les impulsions, à l'heure du jumeau (16 ms par image)
    c.midi([0xFA]);
    const iv = 2500 / o.bpm;
    const fin = Math.min(14000, g.u * o.len * 2.3 * iv);
    let n = 0;
    let faux = 0;
    for (let t = 0; t < fin; t += 16) {
      while (n * iv <= t) { c.midi([0xF8]); n++; }
      c.avancer(1, true);
      const lu = c.pas()[3];
      const p = t / iv;
      images++;
      if (lu === calcule(p)) continue;
      const tol = 36 / iv;                         // une image du jumeau et demie, au bord d'un pas seulement
      let pres = false;
      for (let q = p - tol; q <= p + tol; q += tol / 12) if (calcule(q) === lu) pres = true;
      if (pres) bords++; else faux++;
    }
    verifier(faux === 0, `${JSON.stringify(o)} : ${faux} images hors d’un bord de pas`);
  }
  notes.push(`position : ${images} images comparées, ${bords} écarts à moins de 36 ms d’un bord de pas, ${CAS.length} réglages`);
  finir();
  process.exit(0);
}

/* ---------------------------------------------------------------- la prise au clavier, jugée par le REC du firmware */

if (partie === 'prise-firmware') {
  titre('prise : comme le REC du FM-1');
  const wasm = await readFile(WASM);
  const v14 = (v) => [(v + 8192) & 127, (v + 8192) >> 7];
  const accord = (pas, n) => [0, 1, 2, 3, 4].slice(0, n).map((k) => [pas, k * 0.02, 1.2, 60 + 3 * k, 90 + 5 * k]);
  // [pas, écart (fraction de pas), durée (en pas), note, vélocité] ; pédale : [pas, enfoncée]
  const CAS = [
    { nom: 'note courte', notes: [[1, 0.1, 0.3, 60, 100]] },
    { nom: 'notes longues 3,3 et 3,7 pas', notes: [[2, 0.05, 3.3, 62, 100], [8, 0.05, 3.7, 65, 60]] },
    { nom: 'accords de 3 et 5 notes, poly', notes: [...accord(3, 3), ...accord(9, 5)] },
    { nom: 'accord en Mono', voix: 1, notes: accord(4, 3) },
    { nom: 'deux notes liées qui se chevauchent', notes: [[1, 0, 6.2, 60, 100], [4, 0.1, 3.2, 67, 80]] },
    { nom: 'note tenue vers un pas rempli', rempli: { 6: [50] }, notes: [[3, 0, 6.2, 60, 100]] },
    { nom: 'pas déjà rempli, poly', rempli: { 5: [48, 52], 9: [40, 43, 47, 50] }, notes: [[5, 0.1, 0.5, 55, 40], [9, -0.1, 2.2, 55, 127]] },
    { nom: 'pas déjà rempli, Mono', voix: 1, rempli: { 5: [48, 52] }, notes: [[5, 0.1, 0.5, 55, 40]] },
    { nom: 'note qui passe la fin de boucle', notes: [[14, 0.1, 4.1, 60, 100]] },
    { nom: 'tenue plus longue que la boucle', notes: [[3, 0, 22.2, 60, 100]] },
    { nom: 'notes en avance de 0,3 pas', notes: [[3, -0.3, 0.1, 60, 100], [6, -0.3, 1.6, 62, 100], [10, -0.3, 2.4, 64, 100]] },
    { nom: 'relâchement juste avant et juste après le milieu', notes: [[2, 0, 1.3, 60, 100], [7, 0, 1.7, 62, 100]] },
    { nom: 'pédale', notes: [[2, 0, 0.5, 60, 100], [3, 0.1, 0.4, 64, 100], [9, 0, 0.3, 67, 100], [10, 0.2, 0.3, 67, 100]], pedale: [[1.6, true], [6.2, false], [8.6, true], [12.8, false]] },
    { nom: 'swing 40', sw: 40, notes: [[1, 0.1, 2.2, 60, 100], [5, -0.25, 1.9, 62, 100], [9, 0.25, 3.7, 64, 100]] },
    { nom: 'triolets', div: 4, notes: [[1, 0.1, 2.2, 60, 100], [5, -0.25, 1.9, 62, 100], [9, 0.25, 3.7, 64, 100]] },
    { nom: 'boucle de 64 pas', len: 64, notes: [[1, 0, 12.2, 60, 100], [30, 0.2, 2.6, 62, 100], [60, 0, 7.2, 64, 100]] },
  ];
  for (const cas of CAS) {
    const { len = 16, div = 2, sw = 0, voix = 0, rempli = {}, notes: jouees, pedale = [] } = cas;
    const piste = 0;
    const c = await creerCoeur(wasm);
    c.avancer(200, true);
    const s = (cmd, a) => c.sysex(cmd, a).reponse;
    s(3, [1, 13, ...v14(1)]);                      // SYNC = USB
    s(3, [1, 14, ...v14(2)]);                      // IN = canal 1
    s(3, [1, 0, ...v14(60)]);
    s(27, [piste]);
    c.avancer(4, true);
    for (const [id, v] of [[29, len], [30, div], [31, sw], [37, voix]]) s(31, [piste, id, ...v14(v)]);
    for (let i = 0; i < 64; i++) {
      const n = rempli[i] ?? [];
      s(30, [piste, i, n.length, n[0] ?? 0, n[1] ?? 0, n[2] ?? 0, n[3] ?? 0, n.length ? 0 : 2, 0, n.length ? 100 : 0, 0, 0, 0]);
    }
    const lireMachine = (i) => P.corps(decoderPas(s(30, [piste, i]).slice(2)));
    const pas = Array.from({ length: len }, (_, i) => lireMachine(i));
    const avant = JSON.stringify(pas);
    const g = T.grille({ longueur: len, division: div, swing: sw });
    // une position « pas + fraction », comptée depuis le deuxième tour (le premier laisse le temps d'appuyer sur REC)
    const impulsions = (x) => { const k = len + Math.floor(x); return T.instant(g, k) + (x - Math.floor(x)) * (T.instant(g, k + 1) - T.instant(g, k)); };
    const gestes = [
      ...jouees.flatMap(([p, ecart, duree, note, vel]) => [
        { p: impulsions(p + ecart), midi: [0x90, note, vel], appui: true, note, vel },
        { p: impulsions(p + ecart + duree), midi: [0x80, note, 0], appui: false, note },
      ]),
      ...pedale.map(([x, enfoncee]) => ({ p: impulsions(x), midi: [0xB0, 64, enfoncee ? 127 : 0], pedale: enfoncee })),
    ].sort((a, b) => a.p - b.p);

    // le module pur, avec les mêmes gestes
    const prise = P.creerPrise({ grille: () => g, poly: () => voix === 0 });
    const ecrire = (p) => { for (let w = prise.suivante(p, (_, i) => pas[i]); w; w = prise.suivante(p, (_, i) => pas[i])) pas[w.i] = w.corps; };
    for (const x of gestes) {
      ecrire(x.p);
      if (x.pedale !== undefined) prise.pedale(piste, x.pedale, x.p);
      else if (x.appui) prise.appuyer(piste, x.note, x.vel, x.p);
      else prise.relacher(piste, x.note, x.p);
    }
    const fin = gestes.at(-1).p + 2 * g.u;
    ecrire(fin);

    // le firmware : START, REC, puis les mêmes gestes à l'heure dite (une image = 16 ms)
    c.midi([0xFA]);
    const iv = 2500 / 60;
    let n = 0;
    let suivant = 0;
    for (let t = 0; t < fin * iv; t += 16) {
      while (n * iv <= t) { c.midi([0xF8]); n++; }
      if (t === 192) c.boutons(1 << BOUTONS.indexOf('REC'));
      if (t === 288) c.boutons(0);
      while (suivant < gestes.length && gestes[suivant].p * iv <= t) c.midi(gestes[suivant++].midi);
      c.avancer(1, true);
    }
    const faux = [];
    for (let i = 0; i < len; i++) {
      const [machine, module] = [lireMachine(i), pas[i]];
      if (!egal(machine, module)) faux.push(`pas ${i + 1} : FM-1 ${JSON.stringify(machine)} / module ${JSON.stringify(module)}`);
    }
    verifier(faux.length === 0 && JSON.stringify(pas) !== avant, `${cas.nom} : ${faux.slice(0, 3).join(' ; ') || 'rien d’écrit'}`);
  }
  notes.push(`prise-firmware : ${CAS.length} listes de notes, pas identiques à ceux du REC du firmware`);
  finir();
  process.exit(0);
}

/* ---------------------------------------------------------------- dans l'écran */

const page = await ouvrir({ largeur: 1440, hauteur: 900 });
const calme = async (ms = 90) => { await attendre(ms); await page.eval(() => window.fm1.ctx.karma.vider()); await attendre(ms); };
// La piste 4 telle que la machine la dit : pour chaque pas, masque des sons et niveaux.
const machine = () => page.eval(async () => {
  const j = window.fm1.ctx.pont.jumeau;
  const out = [];
  for (let i = 0; i < 64; i++) out.push(Array.from(await j.sysex(33, [i])).join(' '));
  return out;
});
const voies = (i) => page.eval(async (k) => {
  await window.fm1.ctx.karma.vider();
  const r = Array.from(await window.fm1.ctx.pont.jumeau.sysex(33, [k])).slice(1);
  const on = r[0] | (r[1] << 7) | (r[2] << 14);
  const lire = (a) => [0, 1, 2, 3, 4].reduce((s, x) => s + r[a + x] * 2 ** (7 * x), 0);
  const lvl = lire(3);
  return Array.from({ length: 16 }, (_, v) => (on & (1 << v) ? Math.floor(lvl / 4 ** v) % 4 : null));
}, i);
const note = (t, i) => page.eval(async (p, k) => {
  await window.fm1.ctx.karma.vider();
  const r = Array.from(await window.fm1.ctx.pont.jumeau.sysex(30, [p, k])).slice(2);
  return { notes: r.slice(1, 1 + r[0]), temps: ['note', 'liaison', 'silence'][r[5]] };
}, t, i);
const annuler = async () => { await page.eval(() => window.fm1.ctx.histoire.annuler()); await calme(150); };
const ouvrirVue = async () => {
  await page.clic('#bouton-sequenceur');
  await page.jusqua(() => document.body.dataset.vue === 'sequenceur' && document.querySelector('#sequenceur .bt-case') !== null);
  await calme(150);
};
// Longueur de la boucle de chaque piste, et batterie vidée.
const preparer = (longueur = 16) => page.eval(async (n) => {
  const { ctx } = window.fm1;
  const k = ctx.karma;
  for (let t = 0; t < 4; t++) await k.regler(t, 29, n);
  for (let i = 0; i < 64; i++) for (let v = 0; v < 16; v++) if (k.etat.pistes[3].pas[i].voies[v].actif) await k.reglerPasBatterie(i, v, { actif: false, niveau: 0, repetitions: 0 });
  await k.vider();
}, longueur);
const lancer = async () => {
  await page.eval(async () => {
    const { pont } = window.fm1.ctx;
    await pont.appeler('tempo.synchro', { synchro: true });
    await pont.appeler('tempo.lecture', { joue: true });
  });
  await page.jusqua(() => window.fm1.ctx.karma.etat.transport.joue === true);
};
const bt = (v, i) => `#sequenceur .bt-case[data-v="${v}"][data-i="${i}"]`;
const centre = async (s) => { const p = await page.centre(s); if (!p) throw new Error(`introuvable : ${s}`); return p; };
async function glisser(de, vers, modifiers = 0, pas = 8) {
  await page.souris('mouseMoved', de, { buttons: 0, button: 'none' });
  await page.souris('mousePressed', de, { modifiers });
  for (let i = 1; i <= pas; i++) await page.souris('mouseMoved', { x: de.x + ((vers.x - de.x) * i) / pas, y: de.y + ((vers.y - de.y) * i) / pas }, { modifiers });
  await page.souris('mouseReleased', vers, { modifiers });
  await attendre(60);
}
// Un geste, ce qu'il doit donner sur la machine, puis l'annulation qui remet la batterie à l'identique.
async function geste(nom, faire, attendu) {
  const avant = await machine();
  await faire();
  await calme(150);
  verifier(await attendu(), nom);
  await annuler();
  verifier(egal(await machine(), avant), `${nom} : annulé`);
}
// Frapper à une heure précise, écrite dans la page : `decalage` en ms autour de l'instant du pas absolu visé.
const programmer = (frappes) => page.eval(async (liste) => {
  const T = await import('./composants/sequenceur-temps.js');
  const { ctx } = window.fm1;
  let h;
  ctx.pont.sur('horloge', (e) => { h = e; })();
  const p = ctx.karma.etat.pistes[3];
  const g = T.grille({ longueur: p.params[29], division: p.params[30], swing: p.params[31], swingGeneral: ctx.karma.etat.globaux[1] });
  const depart = T.pasEnCours(g, T.impulsionA(h, Date.now())) + 3;
  return Promise.all(liste.map(([code, pas, decalage]) => new Promise((fini) => {
    let k = pas;
    while (k < depart) k += g.longueur;
    const quand = T.heureDe(h, T.instant(g, k)) + decalage;
    setTimeout(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { code, key: code.at(-1).toLowerCase() }));
      window.dispatchEvent(new KeyboardEvent('keyup', { code, key: code.at(-1).toLowerCase() }));
      fini({ code, k, i: k % g.longueur, decalage, instant: quand - decalage });
    }, quand - Date.now());
  })));
}, frappes);
const armer = async () => {
  await page.clic('.sr-enr[data-piste="3"]');
  await page.jusqua(() => document.querySelector('.sr-enr[data-piste="3"]').getAttribute('aria-pressed') === 'true');
};
const bouton = (t) => `.sr-enr[data-piste="${t}"]`;
const armee = () => page.eval(() => {
  const b = document.querySelector('.sr-enr[aria-pressed="true"]');
  return b ? Number(b.dataset.piste) : null;
});
const armerPiste = async (t) => {
  await page.clic(bouton(t));
  await page.jusqua((n) => document.querySelector(`.sr-enr[data-piste="${n}"]`).getAttribute('aria-pressed') === 'true', 4000, t);
};
const etatDit = () => page.eval(() => document.querySelector('.sr-etat').textContent);
// Les trois pistes de synthé vides, et polyphoniques (la démo en a en Legato).
const viderSyntheses = () => page.eval(async () => {
  const k = window.fm1.ctx.karma;
  for (let t = 0; t < 3; t++) await k.regler(t, 37, 0);
  for (let t = 0; t < 3; t++) for (let i = 0; i < 16; i++) await k.reglerPas(t, i, { notes: [], temps: 'silence', accent: false, glisse: false, velocite: 0 });
  await k.vider();
});
// La piste telle que la machine la dit, en une chaîne par pas : « 60.64 », « - » (liaison), « » (silence).
const motif = (t) => page.eval(async (p) => {
  const k = window.fm1.ctx.karma;
  await k.vider();
  const j = window.fm1.ctx.pont.jumeau;
  const out = [];
  for (let i = 0; i < 16; i++) {
    const r = Array.from(await j.sysex(30, [p, i])).slice(2);
    out.push(r[5] === 1 ? '-' : r[5] === 0 ? r.slice(1, 1 + r[0]).join('.') : '');
  }
  return out;
}, t);
const attendu = (poses) => Array.from({ length: 16 }, (_, i) => poses[i] ?? '');
// Un clavier MIDI simulé : {pas, ecart, duree, note, canal}. `pas` compté depuis un début de boucle à venir
// (16 et plus : les tours suivants) ; l'heure de chaque message est exacte, comme celle que Swift donne.
const jouerClavier = (piste, liste) => page.eval(async (t, l) => {
  const T = await import('./composants/sequenceur-temps.js');
  const { ctx } = window.fm1;
  let h;
  ctx.pont.sur('horloge', (e) => { h = e; })();
  const p = ctx.karma.etat.pistes[t];
  const g = T.grille({ longueur: p.params[29], division: p.params[30], swing: p.params[31], swingGeneral: ctx.karma.etat.globaux[1] });
  const depart = T.pasEnCours(g, T.impulsionA(h, Date.now())) + 3;
  const base = Math.ceil(depart / g.longueur) * g.longueur;
  const quand = (x) => T.heureDe(h, T.instant(g, base + Math.floor(x)) + (x - Math.floor(x)) * g.u);
  const vides = [];
  const ecrits = {};                                          // case -> heure de la première écriture
  const fin = ctx.karma.sur('change', (c) => { if (c.portee === 'pas' && c.piste === t && ctx.karma.etat.pistes[t].pas[c.id]?.notes?.length) ecrits[c.id] ??= Date.now(); });
  const envoyer = (ms, octets, apres) => new Promise((fini) => setTimeout(() => {
    ctx.pont.simuler.midi('clavier', octets, ms);
    apres?.();
    fini();
  }, ms - Date.now()));
  await Promise.all(l.flatMap(({ pas, ecart = 0, duree = 0.3, note = 60, canal = 0, velocite = 100 }) => {
    const i = (base + pas) % g.longueur;
    const debut = quand(pas + ecart);
    return [
      envoyer(debut, [0x90 | canal, note, velocite], () => { if (ecart < 0) vides.push({ i, avant: !ctx.karma.etat.pistes[t].pas?.[i]?.notes?.length, tot: Date.now() < quand(pas) }); }),
      envoyer(quand(pas + ecart + duree), [0x80 | canal, note, 0]),
    ];
  }));
  // le temps que les derniers pas soient écrits
  await new Promise((r) => setTimeout(r, (g.u * 60000) / (h.bpm * 24) + 250));
  fin();
  return { base, vides, instants: Object.fromEntries(l.map(({ pas }) => [(base + pas) % g.longueur, quand(pas)])), ecrits };
}, piste, liste);

const arme = () => page.eval(() => document.querySelector('.sr-enr[data-piste="3"]')?.getAttribute('aria-pressed') === 'true');
const messages = () => page.eval(() => document.querySelector('#messages')?.textContent ?? '');

try {
  await page.aller('?jumeau');
  await preparer();

  if (partie === 'prise') {
    titre('prise au clavier');
    await ouvrirVue();
    await lancer();
    await preparer();
    for (const bpm of [60, 94, 140, 200]) {
      await viderSyntheses();
      await page.eval((b) => window.fm1.ctx.pont.appeler('tempo.bpm', { bpm: b }), bpm);
      await calme(Math.ceil(60000 / bpm) + 200);
      await armerPiste(0);
      const r = await jouerClavier(0, [
        { pas: 2, ecart: -0.3, note: 60 },
        { pas: 5, ecart: 0.3, duree: 2.4, note: 64 },
        { pas: 10, ecart: 0, duree: 1.8, note: 67 }, { pas: 10, ecart: 0.05, duree: 1.8, note: 71 },
      ]);
      const vu = await motif(0);
      verifier(egal(vu, attendu({ 2: '60', 5: '64', 6: '-', 7: '-', 10: '67.71', 11: '-' })), `${bpm} BPM : bons pas et liaisons (${vu.join(',')})`);
      verifier(r.vides.length === 1 && (!r.vides[0].tot || r.vides[0].avant), `${bpm} BPM : une note en avance n’est pas écrite à l’appui`);
      verifier(Object.entries(r.ecrits).every(([i, t]) => t >= r.instants[i] - 2), `${bpm} BPM : rien n’est écrit avant l’instant du pas (${Object.entries(r.ecrits).map(([i, t]) => Math.round(t - r.instants[i])).join(' ')} ms)`);
      await page.clic(bouton(0));
      verifier(await armee() === null, `${bpm} BPM : recliquer arrête`);
    }
    await page.eval(() => window.fm1.ctx.pont.appeler('tempo.bpm', { bpm: 120 }));
    await calme(700);

    titre('prise : un tour, une annulation');
    await viderSyntheses();
    await armerPiste(0);
    // tour 0 : une note, et une tenue qui passe la fin de boucle ; tour 1 : une autre note
    await jouerClavier(0, [{ pas: 4, note: 60 }, { pas: 15, duree: 2.8, note: 62 }, { pas: 16 + 8, note: 65 }]);
    const tout = attendu({ 0: '-', 1: '-', 4: '60', 8: '65', 15: '62' });
    verifier(egal(await motif(0), tout), `deux tours écrits (${(await motif(0)).join(',')})`);
    await annuler();
    verifier(egal(await motif(0), attendu({ 0: '-', 1: '-', 4: '60', 15: '62' })), `⌘Z : le dernier tour seul, la tenue reste à son tour (${(await motif(0)).join(',')})`);
    await annuler();
    verifier(egal(await motif(0), attendu({})), `⌘Z : le tour d’avant, liaisons comprises (${(await motif(0)).join(',')})`);
    await page.eval(() => window.fm1.ctx.histoire.refaire());
    await page.eval(() => window.fm1.ctx.histoire.refaire());
    await calme(250);
    verifier(egal(await motif(0), tout), `deux ⇧⌘Z (${(await motif(0)).join(',')})`);
    // une correction à la souris au milieu : trois gestes, trois annulations
    await viderSyntheses();
    const sy = (i) => `#sequenceur .sr-bande[data-piste="0"] [data-i="${i}"]`;
    await jouerClavier(0, [{ pas: 2, note: 60 }]);
    await page.clic(sy(9));
    await calme(150);
    await jouerClavier(0, [{ pas: 5, note: 62 }]);
    const pleins = async () => (await motif(0)).map((x, i) => (x ? i : null)).filter((x) => x !== null).join(' ');
    verifier(await pleins() === '2 5 9', `note, correction, note (${await pleins()})`);
    await annuler();
    verifier(await pleins() === '2 9', `⌘Z : la dernière note (${await pleins()})`);
    await annuler();
    verifier(await pleins() === '2', `⌘Z : la correction (${await pleins()})`);
    await annuler();
    verifier(await pleins() === '', `⌘Z : la première note (${await pleins()})`);
    // un pas changé depuis reste tel quel
    await jouerClavier(0, [{ pas: 3, note: 60 }, { pas: 7, note: 62 }]);
    await page.eval(async () => { const k = window.fm1.ctx.karma; await k.reglerPas(0, 3, { notes: [72] }); await k.vider(); });
    await annuler();
    verifier(egal(await motif(0), attendu({ 3: '72' })), `un pas changé depuis reste tel quel (${(await motif(0)).join(',')})`);
    // ⌘Z pendant qu'une note est tenue : plus aucune liaison
    await viderSyntheses();
    const tenue = jouerClavier(0, [{ pas: 1, duree: 9.2, note: 60 }]);
    await page.jusqua(() => window.fm1.ctx.karma.etat.pistes[0].pas.some((x) => x.temps === 'liaison'), 8000);
    await annuler();
    await tenue;
    verifier(egal(await motif(0), attendu({})), `⌘Z pendant une tenue : rien ne revient (${(await motif(0)).join(',')})`);

    titre('prise : la bonne piste');
    await viderSyntheses();
    await preparer();
    await armerPiste(1);
    await jouerClavier(1, [{ pas: 2, canal: 2 }]);
    verifier(egal(await motif(1), attendu({})) && egal(await motif(2), attendu({})), 'une note d’une autre piste ne s’écrit pas');
    verifier((await etatDit()).includes('joue la piste 3 (canal 3), pas la piste 2'), `et c’est dit (${await etatDit()})`);
    await jouerClavier(1, [{ pas: 2, canal: 0 }]);
    verifier((await motif(1))[2] === '60' && (await etatDit()).startsWith('Piste 2 : joue sur le MPK mini 3, ça s’écrit dans la boucle de 16 pas'), `IN = canal 1 : la piste choisie (${await etatDit()})`);
    await page.eval(async () => { const k = window.fm1.ctx.karma; await k.reglerGlobal(14, 0); await k.vider(); });
    await jouerClavier(1, [{ pas: 6, canal: 0 }]);
    verifier((await motif(1))[6] === '' && (await etatDit()).includes('joue la piste 1 (canal 1), pas la piste 2'), `IN = notes : le canal 1 est la piste 1 (${await etatDit()})`);
    await page.eval(async () => { const k = window.fm1.ctx.karma; await k.reglerGlobal(14, 2); await k.vider(); });
    // le clavier à l'écran et les touches du Mac n'écrivent pas un synthé
    const avantSynthe = await motif(1);
    const avantBatterie = await machine();
    await page.eval(async () => {
      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyZ', key: 'w' }));
      window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyZ', key: 'w' }));
      const { pont } = window.fm1.ctx;
      await pont.appeler('note', { canal: 0, note: 70, velocite: 100 });
      await pont.appeler('note', { canal: 0, note: 70, velocite: 0 });
    });
    await calme(700);
    verifier(egal(await motif(1), avantSynthe) && egal(await machine(), avantBatterie), 'écran et touches du Mac : rien d’écrit sur un synthé');
    // d'une piste à l'autre sans arrêter la lecture, tenue en cours
    await viderSyntheses();
    await armerPiste(0);
    const longue = jouerClavier(0, [{ pas: 1, duree: 12.2, note: 60 }]);
    await page.jusqua(() => window.fm1.ctx.karma.etat.pistes[0].pas.some((x) => x.temps === 'liaison'), 8000);
    await armerPiste(2);
    const figes = await motif(0);
    await longue;
    verifier(egal(await motif(0), figes), `changer de piste finit la tenue (${(await motif(0)).join(',')})`);
    verifier(await armee() === 2 && await page.eval(() => window.fm1.ctx.karma.etat.transport.joue), 'piste 3 armée, la lecture ne s’est pas arrêtée');
    await jouerClavier(2, [{ pas: 4, note: 55, canal: 0 }]);
    verifier((await motif(2))[4] === '55' && egal(await motif(0), figes), 'la note suivante va à la piste 3');
    // changement de tonalité pendant la prise
    await armerPiste(1);
    await page.eval(async () => { const k = window.fm1.ctx.karma; await k.reglerGlobal(104, 5); await k.vider(); });
    await calme(1200);
    verifier(await armee() === 1, `tonalité changée : la prise continue (${await armee()})`);
    await jouerClavier(1, [{ pas: 11, note: 65 }]);
    verifier((await motif(1))[11] === '65', `et écrit sur la bonne piste (${(await motif(1)).join(',')})`);
    // la batterie au clavier, canal 10 et canal 1
    await preparer();
    await armerPiste(3);
    await jouerClavier(3, [{ pas: 2, note: 36, canal: 9 }, { pas: 6, note: 38, canal: 0 }]);
    const v2 = await voies(2);
    const v6 = await voies(6);
    verifier(v2[0] === 0 && v6[2] === 0, `batterie par les canaux 10 et 1 (${v2[0]}, ${v6[2]})`);
    await page.clic(bouton(3));

    titre('prise : refus et arrêts');
    const cas = [
      ['clavier débranché', 'Aucun clavier MIDI', 'Clavier MIDI débranché',
        () => page.eval(() => window.fm1.ctx.pont.appeler('clavier.choisir', { nom: '-' })),
        () => page.eval(() => window.fm1.ctx.pont.appeler('clavier.choisir', { nom: '' }))],
      ['arpège', 'L’arpège de la piste 1', 'L’arpège de la piste 1',
        () => page.eval(async () => { const k = window.fm1.ctx.karma; await k.regler(0, 17, 1); await k.vider(); }),
        () => page.eval(async () => { const k = window.fm1.ctx.karma; await k.regler(0, 17, 0); await k.vider(); })],
      ['générateur', 'Le générateur de la piste 1', 'Le générateur de la piste 1',
        () => page.eval(async () => { const k = window.fm1.ctx.karma; await k.reglerGlobal(83, 1); await k.vider(); }),
        () => page.eval(async () => { const k = window.fm1.ctx.karma; await k.reglerGlobal(83, 0); await k.vider(); })],
      ['sens de lecture', 'ne joue pas « À l’endroit »', 'ne joue pas « À l’endroit »',
        () => page.eval(async () => { const k = window.fm1.ctx.karma; await k.reglerGlobal(99, 1); await k.vider(); }),
        () => page.eval(async () => { const k = window.fm1.ctx.karma; await k.reglerGlobal(99, 0); await k.vider(); })],
    ];
    const taire = () => page.eval(() => document.querySelectorAll('#messages > *').forEach((x) => x.remove()));
    const choisir = () => page.eval(async () => { const { ctx } = window.fm1; ctx.choix.choisirPiste(0); await ctx.karma.vider(); });
    for (const [nom, refus, arret, poser, oter] of cas) {
      await choisir();
      await calme(200);
      await poser();
      await calme(200);
      await taire();
      await page.clic(bouton(0));
      await calme(400);
      verifier(await armee() === null && (await messages()).includes(refus), `${nom} : refus dit (${await messages()})`);
      await oter();
      await calme(300);
      await armerPiste(0);
      await taire();
      await poser();
      await calme(300);
      verifier(await armee() === null && (await messages()).includes(arret), `${nom} en route : arrêt dit (${await messages()})`);
      await oter();
      await calme(300);
    }
    for (const [nom, faire] of [
      ['autre piste à l’écran', () => page.eval(() => window.fm1.ctx.choix.choisirPiste(2))],
      ['autre piste sur la machine', () => page.eval(() => window.fm1.ctx.karma.choisirPiste(2))],
    ]) {
      await choisir();
      await calme(200);
      await armerPiste(0);
      await taire();
      await faire();
      await calme(300);
      verifier(await armee() === null && (await messages()).includes('Piste 3 choisie'), `${nom} : arrêt dit (${await messages()})`);
    }
    // arrêt de la lecture, puis fermeture de la vue, pendant une tenue : plus de liaison
    for (const [nom, faire] of [
      ['lecture arrêtée', () => page.eval(() => window.fm1.ctx.pont.appeler('tempo.lecture', { joue: false }))],
      ['vue fermée', () => page.eval(() => window.fm1.ctx.sequenceur.fermer())],
    ]) {
      await viderSyntheses();
      await choisir();
      await armerPiste(0);
      const enCours = jouerClavier(0, [{ pas: 1, duree: 9.2, note: 60 }]);
      await page.jusqua(() => window.fm1.ctx.karma.etat.pistes[0].pas.some((x) => x.temps === 'liaison'), 8000);
      await faire();
      await calme(250);
      const figee = await motif(0);
      await enCours;
      verifier(egal(await motif(0), figee) && await page.eval(() => !window.fm1.ctx.enregistrement), `${nom} : la tenue s’arrête, la copie en direct reprend`);
      if (nom === 'vue fermée') await ouvrirVue(); else await lancer();
    }
    await armerPiste(0);
    await taire();
    await page.eval(() => window.fm1.ctx.pont.simuler.brancher(false));
    await page.jusqua(() => document.querySelector('.sr-enr[aria-pressed="true"]') === null);
    verifier(/débranché|Lecture arrêtée/.test(await messages()) && await page.eval(() => !window.fm1.ctx.enregistrement && document.querySelector('.sr-enr').disabled), 'FM-1 débranché : arrêt dit');
  }

  if (partie === 'gestes') {
    titre('gestes de batterie');
    await ouvrirVue();
    await lancer();           // tout se fait pendant la lecture
    verifier(await page.eval(() => document.querySelectorAll('#sequenceur .bt-voie').length) === 16, '16 sons');
    verifier(egal(await page.eval(() => [...document.querySelectorAll('#sequenceur .bt-voie')].map((b) => b.textContent).slice(0, 9)),
      ['Kick', 'Kick 2', 'Snare', 'Snare 2', 'Clap', 'Rimshot', 'Hi-hat fermé', 'Hi-hat ouvert', 'Hi-hat au pied']), 'ordre du batteur');
    await geste('poser', () => page.clic(bt(0, 2)), async () => (await voies(2))[0] === 0);
    await page.clic(bt(2, 4));
    await calme();
    await geste('retirer', () => page.clic(bt(2, 4)), async () => (await voies(4))[2] === null);
    await geste('glisser pour en poser plusieurs', async () => glisser(await centre(bt(4, 2)), await centre(bt(4, 7)), 0, 20),
      async () => (await Promise.all([2, 3, 4, 5, 6, 7].map(voies))).every((x) => x[4] === 0));
    await geste('clic droit : force', () => page.clic(bt(2, 4), { button: 'right' }), async () => (await voies(4))[2] === 1);
    await geste('glisser une frappe : déplacer', async () => glisser(await centre(bt(2, 4)), await centre(bt(1, 9))),
      async () => (await voies(4))[2] === null && (await voies(9))[1] === 0);
    const outil = async (v, texte) => {
      await page.souris('mouseMoved', await centre(`#sequenceur .bt-voie[data-voie="${v}"]`), { buttons: 0, button: 'none' });
      await attendre(60);
      const p = await page.eval((w, t) => {
        const b = [...document.querySelector(`#sequenceur .bt-voie[data-voie="${w}"]`).parentElement.querySelectorAll('.bt-outil')].find((x) => x.textContent === t);
        const r = b.getBoundingClientRect();
        return getComputedStyle(b).visibility === 'visible' ? { x: r.x + r.width / 2, y: r.y + r.height / 2 } : null;
      }, v, texte);
      verifier(Boolean(p), `outil « ${texte} » visible au survol`);
      await page.souris('mousePressed', p);
      await page.souris('mouseReleased', p);
    };
    for (const n of [4, 2, 1]) {
      await geste(`remplir tous les ${n}`, () => outil(5, String(n)), async () => {
        const tous = await Promise.all(Array.from({ length: 16 }, (_, i) => voies(i)));
        return tous.every((x, i) => (x[5] !== null) === (i % n === 0));
      });
    }
    await geste('vider pendant la lecture', () => outil(2, 'Vider'), async () => (await Promise.all(Array.from({ length: 16 }, (_, i) => voies(i)))).every((x) => x[2] === null));
    verifier(await page.eval(() => window.fm1.ctx.karma.etat.transport.joue), 'la lecture ne s’est pas arrêtée');

    titre('gestes des pistes de synthé');
    const sy = (t, i) => `#sequenceur .sr-bande[data-piste="${t}"] [data-i="${i}"]`;
    await page.eval(async () => {
      const k = window.fm1.ctx.karma;
      for (let t = 0; t < 3; t++) for (let i = 0; i < 16; i++) await k.reglerPas(t, i, { notes: [], temps: 'silence' });
      await k.vider();
    });
    await calme(150);
    for (const t of [0, 1, 2]) {
      await page.clic(sy(t, 3));
      await calme();
      verifier((await note(t, 3)).temps === 'note', `piste ${t + 1} : poser`);
      await annuler();
      verifier((await note(t, 3)).temps === 'silence', `piste ${t + 1} : poser annulé`);
    }
    await page.clic(sy(0, 3));
    await calme();
    const [h0] = (await note(0, 3)).notes;
    await glisser(await centre(sy(0, 3)), await centre(sy(0, 3)).then((p) => ({ x: p.x, y: p.y - 40 })));
    await calme(150);
    const h1 = (await note(0, 3)).notes[0];
    verifier(h1 > h0, `hauteur : ${h0} puis ${h1}`);
    await annuler();
    verifier((await note(0, 3)).notes[0] === h0, 'hauteur annulée');
    await glisser(await centre(sy(0, 3)), await centre(sy(0, 9)));
    await calme(200);
    verifier((await note(0, 3)).temps === 'silence' && (await note(0, 9)).notes[0] === h0, 'déplacer de côté');
    await annuler();
    verifier((await note(0, 9)).temps === 'silence' && (await note(0, 3)).notes[0] === h0, 'déplacement annulé');
    await page.clic(sy(0, 3));
    await calme();
    verifier((await note(0, 3)).temps === 'silence', 'retirer');

    titre('générateur d’une autre piste');
    // GEN ne se lit que la piste choisie : poser une note dans la bande d'une autre coupe quand même son générateur, et
    // la piste choisie reste la même.
    const regler = (t, gen, derive) => page.eval(async ([t, gen, derive]) => {
      const { karma: k, choix } = window.fm1.ctx;
      choix.choisirPiste(t); await k.vider(); await new Promise((r) => setTimeout(r, 300));
      await k.reglerGlobal(84, derive); await k.reglerGlobal(83, gen); await k.vider(); await new Promise((r) => setTimeout(r, 900)); await k.vider();
    }, [t, gen, derive]);
    const gen = (t) => page.eval(async (t) => {
      const { karma: k, choix } = window.fm1.ctx;
      choix.choisirPiste(t); await k.vider(); await new Promise((r) => setTimeout(r, 200)); await k.vider();
      return k.etat.globaux[83];
    }, t);
    const messagesVus = () => page.eval(() => document.querySelector('#messages').textContent);
    await regler(1, 1, 127);
    verifier(await gen(0) === 0 && await gen(1) === 1, 'départ : le générateur de la piste 2 tourne, pas celui de la piste 1');
    await gen(0);
    const ou = await page.eval(() => window.fm1.ctx.karma.etat.pistes[1].pas.slice(0, 16).findIndex((p) => p.temps === 'silence'));
    await page.eval(() => document.querySelectorAll('#messages p').forEach((p) => p.remove()));
    await page.clic(sy(1, ou));
    await calme(700);
    const posee = await note(1, ou);
    verifier(posee.temps === 'note', `la note est posée sur la piste 2 (pas ${ou + 1})`);
    await calme(900);
    const choisie = await page.eval(() => [window.fm1.ctx.choix.piste, window.fm1.ctx.karma.etat.selection].join());
    verifier(choisie === '0,0' && /Générateur de la piste 2 coupé/.test(await messagesVus()), `son générateur est coupé, c’est dit, et la piste 1 reste choisie (${choisie}, « ${await messagesVus()} »)`);
    await annuler();
    verifier((await note(1, ou)).temps === 'silence' && await gen(1) === 0, '⌘Z retire la note, le générateur reste coupé');
    await gen(0);
    await page.clic(sy(1, ou));
    await calme(400);
    const boucle2 = async () => JSON.stringify(await Promise.all(Array.from({ length: 16 }, (_, i) => note(1, i))));
    const mienne = await boucle2();
    await attendre(5000);                              // deux tours : la lecture est en route
    verifier(await page.eval(() => window.fm1.ctx.karma.etat.transport.joue) && await boucle2() === mienne, 'deux tours plus tard, la boucle est la même');
    await regler(1, 1, 0);
    await gen(1);
    await page.clic(sy(1, ou));
    await calme(700);
    verifier(await gen(1) === 1, 'Dérive à zéro : il ne réécrit rien, il reste allumé');
    await gen(0);
    await page.eval(() => { window.__g83 = 0; window.__fin83 = window.fm1.ctx.karma.sur('change', (c) => { if (c.portee === 'global' && c.id === 83) window.__g83++; }); });
    await page.clic(sy(1, ou));
    await calme(1200);
    const vus83 = await page.eval(() => { window.__fin83(); return window.__g83; });
    verifier(await page.eval(() => window.fm1.ctx.choix.piste) === 0 && vus83 === 0 && await gen(1) === 1, `pareil depuis une autre piste choisie, sans la faire voir (${vus83})`);
    // une piste choisie pendant que la machine coupe l'autre : l'écran, l'appli et la machine restent d'accord
    for (const [vers, delai] of [[1, 100], [2, 60], [2, 200], [1, 350]]) {
      await regler(1, 1, 127);
      await gen(0);
      await page.clic(sy(1, ou));
      await attendre(delai);
      await page.eval((t) => window.fm1.ctx.choix.choisirPiste(t), vers);
      await calme(1200);
      const ouEnSontIls = await page.eval(async () => [window.fm1.ctx.choix.piste, window.fm1.ctx.karma.etat.selection, (await window.fm1.ctx.pont.jumeau.sysex(27, []))[0]].join());
      verifier(ouEnSontIls === `${vers},${vers},${vers}` && await gen(1) === 0, `piste ${vers + 1} choisie ${delai} ms après la note : écran, appli, machine ${ouEnSontIls}`);
    }
    await regler(1, 0, 32);
    await gen(0);
    await page.eval(async () => { const k = window.fm1.ctx.karma; for (let i = 0; i < 16; i++) await k.reglerPas(1, i, { notes: [], temps: 'silence' }); await k.vider(); });
    await calme(300);

    titre('têtes et fermeture');
    const vus = new Set();
    for (let n = 0; n < 12; n++) {
      vus.add(await page.eval(() => document.querySelector('#sequenceur .bt-case.tete')?.dataset.i));
      await attendre(120);
    }
    verifier(vus.size > 4, `la tête de la batterie avance (${vus.size} cases vues)`);
    verifier(await page.eval(() => [0, 1, 2].every((t) => document.querySelector(`#sequenceur .sr-bande[data-piste="${t}"] .tete`))), 'une tête par piste de synthé');
    verifier(await page.eval(() => document.querySelector('.sr-etat').textContent.includes('position exacte')), 'position exacte annoncée');
    await page.frapper('Escape');
    verifier(await page.eval(() => !document.body.dataset.vue && document.querySelector('#sequenceur').hidden && !document.querySelector('.travail').matches('[hidden]')), 'Échap referme');
    await page.clic('#seq .sq-agrandir');
    verifier(await page.eval(() => document.body.dataset.vue === 'sequenceur'), '« Agrandir » ouvre la vue');
    await page.clic('#bouton-sequenceur');
    verifier(await page.eval(() => !document.body.dataset.vue), 'le même bouton referme');
  }

  if (partie === 'enregistrement') {
    titre('enregistrement');
    await ouvrirVue();
    await lancer();
    for (const bpm of [60, 94, 140, 200]) {
      await preparer();
      await page.eval((b) => window.fm1.ctx.pont.appeler('tempo.bpm', { bpm: b }), bpm);
      await calme(Math.ceil(60000 / bpm) + 200);
      await armer();
      const pas = 15000 / bpm;
      const avance = -Math.round(pas * 0.33);
      const retard = Math.round(pas * 0.33);
      // en avance : la tête n'a pas passé le pas, rien ne doit être écrit avant
      const promesse = programmer([['KeyZ', 2, avance]]);
      const [f] = await promesse;
      const tot = await voies(f.i);
      const lu = Date.now();
      if (lu < f.instant) verifier(tot[0] === null, `${bpm} BPM : une frappe en avance n’est pas écrite avant le pas`);
      else verifier(true, 'lecture trop tardive pour juger');
      const [g] = await programmer([['KeyC', 7, retard]]);
      await calme(Math.round(pas) + 250);
      verifier((await voies(f.i))[0] === 0, `${bpm} BPM : frappe en avance sur le pas ${f.i + 1}`);
      verifier((await voies(g.i))[2] === 0, `${bpm} BPM : frappe en retard sur le pas ${g.i + 1}`);
      const total = (await Promise.all(Array.from({ length: 16 }, (_, i) => voies(i)))).flat().filter((x) => x !== null).length;
      verifier(total === 2, `${bpm} BPM : deux frappes posées, pas d’autre (${total})`);
      await page.clic('.sr-enr[data-piste="3"]');
    }
    await preparer();
    await armer();
    // rafale sur le même pas : quatre sons à quelques ms
    const r = await programmer([['KeyZ', 5, -12], ['KeyX', 5, -8], ['KeyC', 5, -4], ['KeyA', 5, 0], ['KeyS', 5, 6]]);
    await calme(500);
    const son = await voies(r[0].i);
    verifier([0, 1, 2, 3, 7].every((v) => son[v] === 0), `rafale sur un pas : les cinq sons (${JSON.stringify(son)})`);
    await page.clic('.sr-enr[data-piste="3"]');
    await preparer();
    titre('un tour, une annulation');
    await armer();
    const [a] = await programmer([['KeyZ', 3, -10]]);
    const g16 = 16;
    const [b] = await programmer([['KeyX', a.k + g16 + 6, 10]]);
    await calme(600);
    verifier((await voies(a.i))[0] === 0 && (await voies(b.i))[1] === 0, 'deux tours écrits');
    await annuler();
    verifier((await voies(a.i))[0] === 0 && (await voies(b.i))[1] === null, '⌘Z retire le dernier tour seul');
    await annuler();
    verifier((await voies(a.i))[0] === null, '⌘Z retire le tour d’avant');
    await page.eval(() => window.fm1.ctx.histoire.refaire());
    await calme(200);
    verifier((await voies(a.i))[0] === 0, 'rétablir');
    // une correction à la souris entre deux frappes : trois gestes, trois annulations, dans l'ordre
    await preparer();
    const [x1] = await programmer([['KeyX', 2, 0]]);
    await calme(300);
    const j = (x1.i + 9) % 16;
    await page.clic(bt(4, j));
    await calme(100);
    const [z1] = await programmer([['KeyZ', j, 0]]);
    await calme(500);
    const la = async () => [(await voies(x1.i))[1], (await voies(j))[4], (await voies(j))[0]].map((n) => (n === null ? 0 : 1)).join('');
    verifier(z1.i === j && await la() === '111', `frappe, correction, frappe sur le même pas (${await la()})`);
    await annuler();
    verifier(await la() === '110', `⌘Z : la dernière frappe seule (${await la()})`);
    await annuler();
    verifier(await la() === '100', `⌘Z : la correction seule (${await la()})`);
    await annuler();
    verifier(await la() === '000', `⌘Z : la première frappe (${await la()})`);
    for (let n = 0; n < 3; n++) { await page.eval(() => window.fm1.ctx.histoire.refaire()); await calme(150); }
    verifier(await la() === '111', `trois ⇧⌘Z : tout revient (${await la()})`);
    // un son posé depuis sur la machine, même pas : l'annulation de la correction n'y touche pas
    await preparer();
    await page.clic(bt(4, 6));
    await calme(100);
    await page.eval(async () => { const k = window.fm1.ctx.karma; await k.reglerPasBatterie(6, 0, { actif: true, niveau: 0, repetitions: 0 }); await k.vider(); });
    await annuler();
    verifier((await voies(6))[4] === null && (await voies(6))[0] === 0, 'annuler une correction laisse les autres sons du pas');
    // la force suit le bas ou le haut du pad
    await preparer();
    const fort = await page.eval(() => { const r2 = document.querySelector('.sr-pad[data-voie="0"]').getBoundingClientRect(); return { x: r2.x + r2.width / 2, bas: r2.bottom - 3, haut: r2.y + 3 }; });
    await page.souris('mousePressed', { x: fort.x, y: fort.bas });
    await page.souris('mouseReleased', { x: fort.x, y: fort.bas });
    await calme(800);
    const n3 = (await Promise.all(Array.from({ length: 16 }, (_, i) => voies(i)))).map((x) => x[0]).filter((x) => x !== null);
    verifier(egal(n3, [3]), `bas du pad : fort (${n3})`);
    await preparer();
    await page.souris('mousePressed', { x: fort.x, y: fort.haut });
    await page.souris('mouseReleased', { x: fort.x, y: fort.haut });
    await calme(800);
    const n1 = (await Promise.all(Array.from({ length: 16 }, (_, i) => voies(i)))).map((x) => x[0]).filter((x) => x !== null);
    verifier(egal(n1, [1]), `haut du pad : ghost (${n1})`);
    // le clavier MIDI, canal batterie (10) : note 42, hi-hat fermé ; un autre canal ne s'écrit pas
    await preparer();
    await page.eval(() => { const s = window.fm1.ctx.pont.simuler; s.midi('clavier', [0x99, 42, 100]); s.midi('clavier', [0x91, 36, 100]); s.midi('fm1', [0x99, 38, 100]); });
    await calme(800);
    const tous = (await Promise.all(Array.from({ length: 16 }, (_, i) => voies(i)))).flatMap((x) => x.map((n, v) => (n === null ? null : v)).filter((v) => v !== null));
    verifier(egal(tous, [4]), `clavier MIDI, canal batterie seul (${tous})`);
  }

  if (partie === 'arrets') {
    titre('arrêts et position inconnue');
    await ouvrirVue();
    await lancer();
    await armer();
    await page.eval(() => window.fm1.ctx.pont.simuler.perdreHorloge());
    await page.jusqua(() => document.querySelector('.sr-enr[data-piste="3"]').getAttribute('aria-pressed') === 'false', 6000);
    verifier((await messages()).includes('Horloge perdue'), 'horloge perdue : arrêt, et dit');
    await lancer();
    await armer();
    await page.eval(() => window.fm1.ctx.pont.appeler('tempo.lecture', { joue: false }));
    await calme(100);
    verifier(!(await arme()), 'STOP arrête l’enregistrement');
    // lecture lancée sur le FM-1 : position inconnue, l'appli propose de relancer
    await page.eval(() => window.fm1.ctx.pont.jumeau.lecture(true));
    await page.jusqua(() => window.fm1.ctx.karma.etat.transport.joue === true);
    await calme(200);
    verifier(await page.eval(() => document.querySelector('.sr-etat').textContent.includes('approximative (lecture lancée sur le FM-1)')), 'position inconnue dite');
    await page.clic('.sr-enr[data-piste="3"]');
    await page.jusqua(() => document.querySelector('dialog.confirmation[open]') !== null);
    verifier(await page.eval(() => document.querySelector('dialog.confirmation').textContent.includes('Relancer')), 'propose de relancer');
    await page.clic('dialog.confirmation[open] button[value="oui"]');
    await page.jusqua(() => document.querySelector('.sr-enr[data-piste="3"]').getAttribute('aria-pressed') === 'true');
    verifier(await page.eval(() => document.querySelector('.sr-etat').textContent.startsWith('Piste 4 : joue les pads')), 'relancé et armé');
    await page.clic('.sr-enr[data-piste="3"]');
    // la machine s'arrête puis repart de son côté : la position n'est plus dite exacte
    await page.jusqua(() => window.fm1.ctx.karma.etat.transport.joue === true);
    await attendre(1700);
    await page.eval(() => window.fm1.ctx.pont.jumeau.lecture(false));
    await page.jusqua(() => window.fm1.ctx.karma.etat.transport.joue === false);
    await page.eval(() => window.fm1.ctx.pont.jumeau.lecture(true));
    await page.jusqua(() => window.fm1.ctx.karma.etat.transport.joue === true);
    await calme(200);
    verifier(!(await page.eval(() => document.querySelector('.sr-etat').textContent)).includes('exacte'), 'arrêtée puis relancée sur la machine : position plus dite exacte');
    // fermer pendant qu'on arme : rien ne s'arme après coup, la copie en direct n'est pas bloquée
    for (const delai of [0, 30, 200]) {
      await page.eval((d) => new Promise((r) => { document.querySelector('.sr-enr[data-piste="3"]').click(); setTimeout(() => { window.fm1.ctx.sequenceur.fermer(); r(); }, d); }), delai);
      await attendre(900);
      verifier(await page.eval(() => !window.fm1.ctx.enregistrement), `fermé ${delai} ms après le clic : rien d’armé`);
      await page.eval(() => document.querySelector('dialog.confirmation[open] button[value="non"]')?.click());
      await ouvrirVue();
    }
    await page.eval(() => window.fm1.ctx.pont.appeler('tempo.synchro', { synchro: false }));
    await calme(200);
    await page.clic('.sr-enr[data-piste="3"]');
    await page.jusqua(() => document.querySelector('dialog.confirmation[open]') !== null);
    verifier(await page.eval(() => document.querySelector('dialog.confirmation').textContent.includes('Synchro')), 'Synchro décochée : le dit');
    await page.clic('dialog.confirmation[open] button[value="non"]');
    verifier(!(await arme()), 'annuler la fenêtre : rien d’armé');
    await page.eval(async () => { const k = window.fm1.ctx.karma; await k.choisirPiste(3); await k.vider(); await k.reglerGlobal(99, 1); await k.vider(); });
    await page.clic('.sr-enr[data-piste="3"]');
    await calme(300);
    verifier(!(await arme()) && (await messages()).includes('À l’endroit'), 'sens de lecture : refus expliqué');
  }

  if (partie === 'copie') {
    titre('copie en direct suspendue');
    await ouvrirVue();
    await lancer();
    const fichiers = () => page.eval(async () => (await window.fm1.ctx.pont.appeler('fichiers.lister')).map((f) => `${f.nom} ${f.date}`).join(' | '));
    await armer();
    await attendre(1000);
    const avant = await fichiers();
    await programmer([['KeyZ', 1, 0]]);
    await attendre(7500);
    verifier((await fichiers()) === avant, 'aucune copie tant que l’enregistrement est armé');
    await page.clic('.sr-enr[data-piste="3"]');
    await page.jusqua(() => window.fm1.ctx.enregistrement === false, 4000);
    let apres = avant;
    for (let n = 0; n < 40 && apres === avant; n++) { await attendre(500); apres = await fichiers(); }
    verifier(apres !== avant, 'la copie part à la fin');
  }

  if (partie === 'clavier') {
    titre('touches du Mac et Espace');
    await page.eval(() => { window.__notes = []; window.fm1.ctx.pont.sur('midi', ({ source, octets }) => { if (source === 'ecran' && (octets[0] & 0xF0) === 0x90 && octets[2]) window.__notes.push(octets[1]); }); });
    const joue = async (code, key, modifiers = 0) => {
      await page.eval(() => { window.__notes = []; });
      await page.frapper(key, { code, modifiers });
      await attendre(200);
      return page.eval(() => window.__notes);
    };
    await ouvrirVue();
    await page.eval(() => document.activeElement.blur());
    verifier(egal(await joue('KeyZ', 'w'), [36]), 'Z (rangée du bas) joue le Kick');
    verifier(egal(await joue('Digit4', '4'), [56]), '4 (rangée du haut) joue la Cowbell');
    verifier(egal(await joue('KeyN', 'n'), []), 'une touche sans pad ne joue plus de note');
    verifier(egal(await joue('KeyZ', 'w', 4), []), 'avec ⌘ : rien');
    verifier(egal(await joue('KeyZ', 'w', 2), []), 'avec ⌃ : rien');
    verifier(egal(await joue('KeyZ', 'w', 1), []), 'avec ⌥ : rien');
    await page.eval(() => { window.__notes = []; const f = (type, o) => document.body.dispatchEvent(new KeyboardEvent(type, { bubbles: true, cancelable: true, code: 'KeyZ', key: 'w', ...o })); f('keydown'); f('keyup', { metaKey: true }); f('keydown'); f('keyup'); });
    await attendre(200);
    verifier(egal(await page.eval(() => window.__notes), [36, 36]), `relâchée avec ⌘ : le pad rejoue ensuite (${await page.eval(() => window.__notes)})`);
    await page.eval(() => { window.__notes = []; const f = (type, o) => document.body.dispatchEvent(new KeyboardEvent(type, { bubbles: true, cancelable: true, code: 'KeyZ', key: 'w', ...o })); f('keydown'); f('keyup', { key: 'Meta', code: 'MetaLeft' }); f('keydown'); f('keyup'); });
    await attendre(200);
    verifier(egal(await page.eval(() => window.__notes), [36, 36]), `relâchée sous ⌘ (aucun keyup) : le pad rejoue après ⌘ (${await page.eval(() => window.__notes)})`);
    verifier(await page.eval(() => document.querySelector('.sr-pad[data-code="KeyZ"] kbd').textContent) === 'W', 'lettre apprise du clavier : W');
    await page.eval(() => window.fm1.ctx.pont.appeler('tempo.synchro', { synchro: true }));
    await calme();
    const espace = async () => { await page.frapper(' ', { code: 'Space' }); await attendre(500); return page.eval(() => window.fm1.ctx.karma.etat.transport.joue); };
    verifier(await espace() === true, 'Espace lance');
    verifier(await espace() === false, 'Espace arrête');
    await page.eval(() => document.querySelector('.barre .bpm').focus());
    verifier(egal(await joue('KeyZ', 'w'), []), 'saisie dans un champ : pas de pad');
    verifier(await espace() === false, 'saisie dans un champ : Espace ne lance pas');
    await page.eval(() => document.activeElement.blur());
    // Espace avec le focus sur une case ou un bouton : la lecture seule
    await page.clic(bt(0, 0));
    await calme();
    await page.eval((s) => document.querySelector(s).focus(), bt(0, 1));
    const avant = await machine();
    verifier(await espace() === true && egal(await machine(), avant), 'Espace sur une case : lecture, pas de frappe');
    await espace();
    await page.eval(() => document.querySelector('.sr-fermer').focus());
    verifier(await espace() === true && await page.eval(() => document.body.dataset.vue === 'sequenceur'), 'Espace sur un bouton : ne l’actionne pas');
    await espace();
    await page.clic('#bouton-sequenceur');
    await page.eval(() => document.activeElement.blur());
    verifier(egal(await joue('KeyZ', 'w'), [53]), 'fermé : Z rejoue la note du clavier');
    // vue normale : la même touche, où que soit le focus, sauf dans une saisie
    verifier(await espace() === true && await espace() === false, 'vue normale : Espace lance puis arrête');
    for (const [nom, sel] of [['un bouton', '.pistes button[aria-pressed]'], ['un pas', '#seq [data-i="3"]'], ['une touche du piano', '#clavier .cl-touche'], ['un réglage', '.r[role="slider"]']]) {
      const [la, etat] = await page.eval((s) => { const e = document.querySelector(s); e?.focus(); return [Boolean(e), e?.getAttribute('aria-pressed')]; }, sel);
      const note = await machine();
      const lance = await espace();
      const apres = [egal(await machine(), note), await page.eval((s) => document.querySelector(s)?.getAttribute('aria-pressed') ?? null, sel) === (etat ?? null)];
      const arrete = await espace();
      verifier(la && lance === true && apres.every(Boolean) && arrete === false, `vue normale, focus sur ${nom} : la lecture, rien d’autre ${JSON.stringify([la, lance, ...apres, arrete])}`);
    }
    await page.eval(() => document.querySelector('.barre .bpm').focus());
    verifier(await espace() === false, 'vue normale, saisie du tempo : Espace ne lance pas');
    await page.eval(() => document.activeElement.blur());
  }

  if (partie === 'selection') {
    const CMD = 4;
    const OPTION = 1;
    const sy = (t, i) => `#sequenceur .sr-bande[data-piste="${t}"] [data-i="${i}"]`;
    const choisies = async () => {
      await attendre(80);
      return page.eval(() => [...document.querySelectorAll('.elu')].map((e) => (e.dataset.v ? `B${e.dataset.v}.${e.dataset.i}` : `${e.closest('.sr-bande') ? Number(e.closest('.sr-bande').dataset.piste) + 1 : 'dessous '}.${e.dataset.i}`)).join(' '));
    };
    const tirer = async (de, vers, modifiers = 0) => {
      const [a, b] = [await centre(de), await centre(vers)];
      await page.souris('mouseMoved', a, { buttons: 0, button: 'none' });
      await page.souris('mousePressed', a, { modifiers });
      for (let k = 1; k <= 10; k++) await page.souris('mouseMoved', { x: a.x + ((b.x - a.x) * k) / 10, y: a.y + ((b.y - a.y) * k) / 10 }, { modifiers });
      await page.souris('mouseReleased', b, { modifiers });
      await calme();
    };
    const ouverte = () => page.eval(() => document.body.dataset.vue === 'sequenceur');
    const allume = () => page.eval(() => document.querySelector('.sr-plusieurs')?.getAttribute('aria-pressed') === 'true');
    const cmdZ = async () => { await page.frapper('z', { modifiers: CMD }); await page.eval(() => window.fm1.ctx.histoire.suite); await calme(150); };
    const frappes = async () => (await Promise.all(Array.from({ length: 16 }, (_, i) => voies(i)))).flatMap((x, i) => x.map((n, v) => (n === null ? '' : `${v}.${i}`))).filter(Boolean).join(' ');
    const lire = async (t) => (await motif(t)).map((x) => x || '.').join(' ').replace(/( \.)+$/, '');
    // Un geste sur les notes choisies, puis UN ⌘Z qui remet la piste.
    const dUnCoup = async (nom, relire, faire, attendu, apres) => {
      const avant = await relire();
      await faire();
      await calme();
      const lu = await relire();
      verifier(lu === attendu, `${nom} : « ${lu} » au lieu de « ${attendu} »`);
      if (apres !== undefined) { const c = await choisies(); verifier(c === apres, `${nom} : choisies ensuite « ${c} » au lieu de « ${apres} »`); }
      await cmdZ();
      verifier(await relire() === avant && await choisies() === '', `${nom} : un seul ⌘Z remet tout (« ${await relire()} »)`);
    };

    titre('plusieurs notes');
    await page.eval(async () => { const { karma: k, choix } = window.fm1.ctx; choix.choisirPiste(0); for (let t = 0; t < 4; t++) await k.regler(t, 29, 16); await k.vider(); });
    await viderSyntheses();
    await page.eval(async () => {
      const k = window.fm1.ctx.karma;
      for (const [t, i, n] of [[0, 0, 48], [0, 4, 52], [1, 2, 50], [1, 4, 53], [1, 9, 57], [2, 1, 60], [2, 6, 62]]) await k.reglerPas(t, i, { notes: [n], temps: 'note', velocite: 100 });
      for (let i = 0; i < 16; i++) for (let v = 0; v < 16; v++) { const f = [[0, 0], [0, 4], [2, 4], [8, 7]].some(([a, b]) => a === v && b === i); if (k.etat.pistes[3].pas[i].voies[v].actif !== f) await k.reglerPasBatterie(i, v, { actif: f, niveau: 0, repetitions: 0 }); }
      await k.vider();
    });
    await calme(200);
    // des notes choisies dessous : la vue s'ouvre sans
    await tirer('#seq [data-i="0"]', '#seq [data-i="4"]', CMD);
    verifier(await page.eval(() => window.fm1.ctx.choix.lot?.mots) === '2 notes', 'vue normale : deux notes choisies');
    await ouvrirVue();
    verifier(await choisies() === '' && await page.eval(() => window.fm1.ctx.choix.lot === null) && !/note/.test(await etatDit()), `le séquenceur s’ouvre sans rien de choisi (${await etatDit()})`);

    // ⌘A sans avoir touché une grille : la piste choisie ; puis celle qu'on vient de toucher
    await page.eval(() => document.activeElement.blur());
    await page.frapper('a', { modifiers: CMD });
    verifier(await choisies() === '1.0 1.4', `⌘A, rien de touché : la piste choisie (${await choisies()})`);
    await tirer(sy(1, 2), sy(1, 4), CMD);
    verifier(await choisies() === '2.2 2.4', `choisir dans une autre bande vide la première (${await choisies()})`);
    verifier(await etatDit() === '2 notes : glisse-les. Option les copie. Suppr les efface.', `l’en-tête le dit (« ${await etatDit()} »)`);
    verifier(await page.eval(() => window.fm1.ctx.choix.piste) === 0, 'la piste choisie ne change pas');
    await page.eval(() => document.activeElement.blur());
    await page.frapper('a', { modifiers: CMD });
    verifier(await choisies() === '2.2 2.4 2.9', `⌘A : la bande qu’on vient de toucher (${await choisies()})`);

    // Échap : d'abord les notes choisies, puis « Sélectionner », puis la vue
    await page.frapper('Escape');
    verifier(await choisies() === '' && await ouverte(), 'Échap : plus rien de choisi, la vue reste ouverte');
    verifier(/^Batterie : boucle de 16 pas/.test(await etatDit()), `l’en-tête revient (« ${await etatDit()} »)`);
    await page.clic('.sr-plusieurs');
    await attendre(80);
    verifier(await allume() && await etatDit() === 'Glisse sur les notes à sélectionner.', `« Sélectionner » s’allume et dit quoi faire (« ${await etatDit()} »)`);
    await tirer(sy(2, 0), sy(2, 8));
    verifier(await choisies() === '3.1 3.6' && await lire(2) === '. 60 . . . . 62', `« Sélectionner » : glisser choisit, n’écrit rien (${await choisies()})`);
    await page.frapper('Escape');
    verifier(await choisies() === '' && await allume() && await ouverte(), 'Échap une fois : plus rien de choisi');
    await page.frapper('Escape');
    verifier(!await allume() && await ouverte(), 'Échap deux fois : « Sélectionner » s’éteint');
    await page.frapper('Escape');
    await attendre(100);
    verifier(!await ouverte(), 'Échap trois fois : la vue se ferme');
    await ouvrirVue();

    // les gestes, sur une piste qui n'est pas la piste choisie
    const prendre = () => tirer(sy(1, 2), sy(1, 4), CMD);
    const DEUX = '. . 50 . 53 . . . . 57';
    verifier(await lire(1) === DEUX, `départ : ${await lire(1)}`);
    await prendre();
    await page.clic(sy(1, 4));
    await calme();
    verifier(await lire(1) === DEUX && await choisies() === '', `clic simple sur une note choisie : rien de supprimé (${await lire(1)})`);
    await prendre();
    await dUnCoup('de côté', () => lire(1), () => tirer(sy(1, 2), sy(1, 5)), '. . . . . 50 . 53 . 57', '2.5 2.7');
    await prendre();
    const monter = async () => { const a = await centre(sy(1, 2)); await glisser(a, { x: a.x, y: a.y - 40 }); };
    const hauteurs = async () => { const [a, b, c] = [await note(1, 2), await note(1, 4), await note(1, 9)].map((x) => x.notes[0]); return `${a > 50} ${b > 53} ${c}`; };
    await dUnCoup('en hauteur', hauteurs, monter, 'true true 57', '2.2 2.4');
    await prendre();
    await dUnCoup('Option en glissant', () => lire(1), () => tirer(sy(1, 2), sy(1, 10), OPTION), '. . 50 . 53 . . . . 57 50 . 53', '2.10 2.12');
    await prendre();
    await dUnCoup('Suppr', () => lire(1), () => page.frapper('Delete'), '. . . . . . . . . 57', '');
    await prendre();
    await dUnCoup('⌘D', () => lire(1), () => page.frapper('d', { modifiers: CMD }), '. . 50 . 53 . 50 . 53 57', '2.6 2.8');

    // la batterie, et les lettres qui jouent les pads
    titre('plusieurs frappes');
    const LUES = '0.0 0.4 2.4 8.7';
    verifier(await frappes() === LUES, `départ : ${await frappes()}`);
    await prendre();
    await tirer(bt(0, 0), bt(2, 4), CMD);
    verifier(await choisies() === 'B0.0 B0.4 B2.4' && /^3 frappes : /.test(await etatDit()), `⌘ en glissant : le rectangle, et la bande n’a plus rien (${await choisies()})`);
    await page.clic(bt(2, 4));
    await calme();
    verifier(await frappes() === LUES && await choisies() === '', 'clic simple sur une frappe choisie : rien de supprimé');
    await tirer(bt(0, 0), bt(2, 4), CMD);
    await page.clic(bt(0, 4), { modifiers: 8 });
    await calme();
    verifier(await frappes() === LUES, `Maj-clic sur une frappe choisie : rien de supprimé (${await frappes()})`);
    const prendreB = () => tirer(bt(0, 0), bt(2, 4), CMD);
    await prendreB();
    await dUnCoup('de côté', frappes, () => tirer(bt(0, 0), bt(0, 2)), '0.2 0.6 2.6 8.7', 'B0.2 B0.6 B2.6');
    await prendreB();
    // dans l'ordre de cette vue : Kick, Kick 2, Snare, Snare 2 (voies 0, 1, 2, 8)
    await dUnCoup('en hauteur : dans l’ordre des lignes affichées', frappes, () => tirer(bt(0, 0), bt(1, 0)), '1.0 1.4 8.4 8.7', 'B1.0 B1.4 B8.4');
    await prendreB();
    await dUnCoup('Option en glissant', frappes, () => tirer(bt(0, 0), bt(0, 8), OPTION), '0.0 0.4 2.4 8.7 0.8 0.12 2.12', 'B0.8 B0.12 B2.12');
    await prendreB();
    await dUnCoup('Suppr', frappes, () => page.frapper('Delete'), '8.7', '');
    await prendreB();
    await dUnCoup('⌘D', frappes, () => page.frapper('d', { modifiers: CMD }), '0.0 0.4 2.4 8.7 0.8 0.12 2.12', 'B0.8 B0.12 B2.12');
    await prendreB();
    await page.frapper('f', { code: 'KeyF' });
    verifier(await choisies() === 'B0.0 B0.4 B2.4' && await frappes() === LUES, 'une lettre joue son pad, les frappes restent choisies');
    await page.frapper(' ', { code: 'Space' });
    await page.jusqua(() => window.fm1.ctx.karma.etat.transport.joue);
    await attendre(600);
    verifier(await choisies() === 'B0.0 B0.4 B2.4' && /^3 frappes : /.test(await etatDit()), `en lecture, elles restent choisies (« ${await etatDit()} »)`);
    await dUnCoup('en lecture, de côté', frappes, () => tirer(bt(0, 0), bt(0, 2)), '0.2 0.6 2.6 8.7', 'B0.2 B0.6 B2.6');

    // enregistrer passe devant la consigne, qui revient ensuite
    await prendreB();
    await armer();
    verifier(/^Piste 4 : joue les pads/.test(await etatDit()), `pendant l’enregistrement, l’en-tête dit l’enregistrement (« ${await etatDit()} »)`);
    await page.clic('.sr-enr[data-piste="3"]');
    await attendre(200);
    await page.eval(() => window.fm1.ctx.sequenceur.fermer());
    await attendre(100);
    verifier(await page.eval(() => window.fm1.ctx.choix.lot === null && !document.querySelector('.elu')), 'vue fermée : plus rien de choisi dessous');
  }

  if (partie === 'tailles') {
    titre('tailles d’écran');
    await page.eval(async () => { const k = window.fm1.ctx.karma; for (let i = 0; i < 64; i++) for (const v of [0, 4]) await k.reglerPasBatterie(i, v, { actif: true }); await k.vider(); });
    await ouvrirVue();
    await lancer();
    for (const [l, h] of [[2560, 1280], [1920, 1080], [1440, 900], [1280, 800]]) {
      await page.taille(l, h);
      for (const n of [16, 32, 64]) {
        await page.eval(async (k) => { for (let t = 0; t < 4; t++) await window.fm1.ctx.karma.regler(t, 29, k); await window.fm1.ctx.karma.vider(); }, n);
        await calme(150);
        const d = await page.eval(() => {
          const doc = document.documentElement;
          const dans = (e, cadre) => { const a = e.getBoundingClientRect(); const b = cadre.getBoundingClientRect(); return a.width > 0 && a.height > 0 && a.right <= b.right + 1 && a.bottom <= b.bottom + 1 && a.left >= b.left - 1 && a.top >= b.top - 1; };
          const vue = document.querySelector('#sequenceur');
          const coupes = [...document.querySelectorAll('.sr-vue :is(h2, button, .sr-etat, .sr-conseil, .sr-pad-nom, kbd), .barre .btn, .barre .connexion')]
            .filter((e) => e.getClientRects().length && getComputedStyle(e).visibility === 'visible' && !e.matches('.sr-pad, .sr-only, .led.on + .connexion'))
            .filter((e) => e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 1 && e.clientHeight > 0)
            .map((e) => `${e.className || e.tagName} « ${e.textContent.slice(0, 30)} » ${e.scrollWidth}x${e.scrollHeight} > ${e.clientWidth}x${e.clientHeight}`);
          const barre = document.querySelector('.barre');
          return {
            page: doc.scrollWidth <= innerWidth && doc.scrollHeight <= innerHeight && document.body.scrollHeight <= innerHeight,
            barre: [...barre.children].every((e) => !e.getClientRects().length || e.getBoundingClientRect().right <= innerWidth + 1) && barre.scrollWidth <= barre.clientWidth + 1,
            cases: document.querySelectorAll('#sequenceur .bt-case').length,
            dehors: [...document.querySelectorAll('#sequenceur :is(.bt-case, .sr-bande [data-i], .sr-pad)')].filter((e) => !dans(e, vue)).length,
            plusPetite: Math.min(...[...document.querySelectorAll('#sequenceur .bt-case')].map((e) => e.getBoundingClientRect().height)),
            coupes,
          };
        });
        const t = `${l}x${h}, ${n} pas`;
        verifier(d.page, `${t} : rien ne défile`);
        verifier(d.barre, `${t} : la barre tient`);
        verifier(d.cases === 16 * n && d.dehors === 0, `${t} : toute la boucle visible (${d.cases} cases, ${d.dehors} dehors)`);
        verifier(d.plusPetite >= 9, `${t} : cases de ${d.plusPetite} px de haut`);
        verifier(d.coupes.length === 0, `${t} : texte coupé : ${d.coupes.join(' ; ')}`);
        const e = await page.eval(() => {
          const tete = document.querySelector('.sr-entete').getBoundingClientRect();
          const b = [...document.querySelectorAll('.sr-enr')];
          return { n: b.length, ligne: b.every((x) => { const r = x.getBoundingClientRect(); return r.width > 0 && r.top >= tete.top - 1 && r.bottom <= tete.bottom + 1 && r.right <= innerWidth; }), haut: tete.height, noms: b.map((x) => x.textContent).join(' | ') };
        });
        verifier(e.n === 4 && e.ligne && e.haut < 40, `${t} : quatre boutons sur une ligne (${e.haut} px, ${e.noms})`);
        if (n !== 64) continue;
        // des frappes choisies, avec et sans « Relancer depuis l’appli » : la consigne entière, « Fermer » au bord
        await page.eval(() => document.querySelector('#sequenceur .bt-case').focus());
        await page.frapper('a', { modifiers: 4 });
        await attendre(80);
        for (const relancer of [false, true]) {
          const c = await page.eval((oui) => {
            const tete = document.querySelector('.sr-entete');
            const etat = tete.querySelector('.sr-etat');
            const cache = tete.querySelector('.sr-relancer').hidden;
            tete.querySelector('.sr-relancer').hidden = !oui;
            const r = { dit: etat.textContent, coupe: etat.scrollWidth - etat.clientWidth, deborde: tete.scrollWidth - tete.clientWidth, fermer: Math.round(tete.getBoundingClientRect().right - tete.querySelector('.sr-fermer').getBoundingClientRect().right), haut: tete.getBoundingClientRect().height };
            tete.querySelector('.sr-relancer').hidden = cache;
            return r;
          }, relancer);
          verifier(/^\d+ frappes : glisse-les\./.test(c.dit) && c.coupe <= 1 && c.deborde <= 0 && c.fermer >= 0 && c.haut < 40, `${t}, frappes choisies${relancer ? ', « Relancer » montré' : ''} : en-tête entier ${JSON.stringify(c)}`);
        }
        await page.frapper('Escape');
      }
    }
  }
  titre(`console (${partie})`);
  verifier(page.erreurs.length === 0, page.erreurs.join(' | '));
} catch (erreur) {
  titre(`déroulé (${partie})`);
  verifier(false, String(erreur.stack ?? erreur).split('\n').slice(0, 3).join(' '));
} finally {
  await page.fermer();
}
finir();
