// SPDX-License-Identifier: GPL-3.0-only
// Un geste fait pendant que l'écran relit la machine, ou juste avant de changer de piste, contre le jumeau (jamais la
// vraie machine) : node essais/gestes.mjs
import { readFile } from 'node:fs/promises';
import { WASM } from './wasm.mjs';
import { Karma, CMD, lireV14 } from '../ihm/karma.js';
import { creerPont } from '../ihm/pont-jumeau.js';

let ok = 0;
let ko = 0;
const verifier = (vrai, quoi) => { if (vrai) ok++; else { ko++; console.log(`✗   ${quoi}`); } };
const egal = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const attendre = (ms) => new Promise((r) => setTimeout(r, ms));

// `des` : appelé juste après chaque commande envoyée, avant sa réponse ; c'est là que tombe le geste.
async function monter() {
  const pont = await creerPont({ wasm: await readFile(WASM) });
  const x = { pont, journal: [], des: null, pousser: null };
  const brut = pont.sysex.bind(pont);
  x.lire = async (piste, id) => lireV14(await brut(CMD.TRACK_PARAM, [piste, id]), 2);
  pont.sysex = (cmd, args, o) => {
    const e = { cmd, args: Array.from(args ?? []), t: performance.now() };
    x.journal.push(e);
    const r = brut(cmd, args, o);
    x.des?.(e);
    return r;
  };
  const sur = pont.sur.bind(pont);
  pont.sur = (type, f) => { if (type === 'push') x.pousser = f; return sur(type, f); };
  x.karma = new Karma(pont, { suivreTransport: 1000 });
  x.brut = brut;
  await x.karma.connecter();
  await x.karma.vider();
  x.fermer = () => { x.karma.fermer(); pont.simuler.arreter(); };
  return x;
}
// Une seule fois, à la première commande qui convient.
const quand = (x, convient, geste) => { x.des = (e) => { if (convient(e)) { x.des = null; geste(); } }; };

async function pas() {
  const x = await monter();
  const { karma } = x;
  let ecran = null;
  karma.sur('change', (d) => { if (d.portee === 'pas' && d.piste === 0 && d.id === 10) ecran = [...karma.etat.pistes[0].pas[10].notes]; });
  // à l'arrêt, les pas se lisent d'un coup dans le projet : le geste tombe pendant cette lecture
  const lectureDuProjet = (e) => e.cmd === CMD.BK_GET && e.args[0] === 0;
  await karma.regler(0, 1, karma.etat.pistes[0].params[1] === 40 ? 41 : 40);     // un projet jamais lu
  await karma.vider();
  quand(x, lectureDuProjet, () => karma.reglerPas(0, 10, { notes: [61] }));
  await karma.relire();
  await karma.vider();
  verifier(egal(ecran, [61]) && egal(karma.etat.pistes[0].pas[10].notes, [61]), `pas posé pendant sa relecture : montré (${ecran})`);

  quand(x, lectureDuProjet, () => karma.reglerPas(0, 12, { decalage: 9 }));
  await karma.relire();
  await karma.vider();
  const micro = await x.brut(CMD.MICRO_GET, [0]);
  verifier(micro[13] - 64 === 9 && karma.etat.pistes[0].pas[12].decalage === 9, `décalage réglé pendant sa relecture : gardé (${karma.etat.pistes[0].pas[12].decalage})`);
  x.fermer();
}

async function mixage() {
  const x = await monter();
  const { karma } = x;
  let ecran = null;
  karma.sur('change', () => { ecran = karma.etat.pistes[1].niveau; });
  const muet = !karma.etat.pistes[1].muet;
  quand(x, (e) => e.cmd === CMD.TRACK && !e.args.length, () => karma.mixer(1, { niveau: 33, muet }));
  const vus = [];
  const fin = karma.sur('change', () => vus.push([karma.etat.pistes[1].niveau, karma.etat.pistes[1].muet]));
  await karma.relire({ pas: false });
  await karma.vider();
  fin();
  verifier(vus.every((v) => egal(v, [33, muet])) && ecran === 33, `niveau et Mute changés pendant la relecture : jamais l’ancienne valeur (${JSON.stringify(vus)})`);
  x.fermer();
}

async function pistes() {
  const x = await monter();
  const { karma } = x;
  await karma.choisirPiste(0);
  await karma.vider();
  let de = x.journal.length;
  const occupee = karma.regler(0, 1, 40);              // la file est prise : le générateur attend
  const gen = karma.reglerGlobal(83, 1, { piste: 0 });
  await karma.choisirPiste(1);
  await Promise.all([occupee, gen]);
  await karma.vider();
  const suite = x.journal.slice(de).filter((e) => (e.cmd === CMD.SET && e.args[1] === 83) || (e.cmd === CMD.TRACK && e.args.length));
  verifier(suite.length === 2 && suite[0].cmd === CMD.SET && egal(suite[1].args, [1]), `générateur puis piste 2 : dans cet ordre (${JSON.stringify(suite.map((e) => [e.cmd, e.args]))})`);
  verifier(suite.length === 2 && suite[1].t - suite[0].t >= 240, `la machine a le temps de prendre le générateur (${Math.round(suite[1]?.t - suite[0]?.t)} ms)`);
  de = x.journal.length;
  await karma.choisirPiste(2);
  await karma.vider();
  const [seule] = x.journal.slice(de);
  verifier(seule.cmd === CMD.TRACK && seule.args[0] === 2, 'sans réglage récent, la piste change tout de suite');

  // la machine a changé de piste d'elle-même : l'écriture qui attendait ne part pas à côté
  de = x.journal.length;
  const tenue = karma.regler(0, 1, 41);
  const perdue = karma.reglerGlobal(83, 1, { piste: 2 }).then(() => 'écrite', (e) => e.message);
  x.pousser({ cmd: CMD.RELOAD, octets: [0, 0, 0] });
  verifier(/piste a changé/.test(await perdue), 'piste changée sur la machine : le réglage de l’ancienne est refusé');
  await tenue;
  verifier(!x.journal.slice(de).some((e) => e.cmd === CMD.SET && e.args[1] === 83), 'et rien n’est envoyé');
  await karma.vider();
  x.fermer();
}

async function flux() {
  const x = await monter();
  const { karma } = x;
  const de = x.journal.length;
  const flot = setInterval(() => x.pousser({ cmd: CMD.STEP_CHANGED, octets: [Math.floor(performance.now() / 40) % 16, 0] }), 25);
  await attendre(150);
  const t = performance.now();
  const fini = await Promise.race([karma.vider().then(() => true), attendre(2000).then(() => false)]);
  const duree = Math.round(performance.now() - t);
  await attendre(1000);
  clearInterval(flot);
  const relus = x.journal.slice(de).filter((e) => e.cmd === CMD.LOCK_GET).length;
  verifier(fini && duree < 700, `la machine réécrit ses pas sans arrêt : vider() finit (${fini ? duree : 'jamais'} ms)`);
  verifier(relus >= 3, `et les verrous sont quand même relus (${relus} fois)`);
  await karma.vider();
  x.fermer();
}

async function son() {
  const x = await monter();
  const { karma } = x;
  const { pE0 } = karma.etat.machine;
  const trim = await x.lire(2, 8);
  const rel = await x.lire(2, 4);
  // chaque commande de l'envoi est suivie d'une relecture : toutes les places sont essayées
  let rates = 0;
  for (let k = 0; k < 8; k++) {
    let n = 0;
    x.des = (e) => { if (e.cmd === CMD.TRACK_PARAM && e.args.length === 4 && n++ === k) karma.relire({ pas: false }); };
    await karma.reglerSon(2, [[pE0 + 1, 20 + k], [pE0 + 2, 30 + k], [pE0 + 3, 40 + k], [1, 50 + k]]);
    await karma.vider();
    x.des = null;
    if ((await x.lire(2, 8)) !== trim || (await x.lire(2, 4)) !== rel || karma.etat.pistes[2].params[8] !== trim) rates++;
    await karma.reglerSon(2, [[8, trim], [4, rel]]);
    await karma.vider();
  }
  verifier(!rates, `relecture pendant l’envoi d’un son : Trim et Release restent les bons (${rates} ratés sur 8)`);
  x.fermer();
}

await Promise.all([pas(), mixage(), pistes(), flux(), son()]);
console.log(`gestes : ${ok} / ${ok + ko}`);
process.exit(ko ? 1 : 0);
