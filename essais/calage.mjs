// SPDX-License-Identifier: GPL-3.0-only
// Le dessin suit-il l'horloge ? Le vrai pilote du jumeau, un temps simulé (60 s de musique en une seconde ou deux) :
// retard de chaque pas sur l'instant où il doit sonner, avec des minuteurs irréguliers et un blocage de 900 ms.
//   node essais/calage.mjs
import { readFile } from 'node:fs/promises';
import { WASM } from './wasm.mjs';
import { creerPilote } from '../ihm/jumeau/pilote.js';

let t = 1e12;
let minuteurs = [];
globalThis.setTimeout = (f, ms = 0) => { const m = { f, a: t + Math.max(1, ms) }; minuteurs.push(m); return m; };
globalThis.clearTimeout = (m) => { minuteurs = minuteurs.filter((x) => x !== m); };
Date.now = () => t;
performance.now = () => t - 1e12;

const vus = [];
let vu = null;
const pilote = await creerPilote(await readFile(WASM), (e) => {
  if (e.type === 'etat' && e.joue && e.pas[0] !== vu) { vu = e.pas[0]; vus.push(t); }
});
let graine = 7;
const hasard = () => (graine = (graine * 16807) % 2147483647) / 2147483647;
const tourner = (jusqua) => {
  while (minuteurs.length) {
    minuteurs.sort((a, b) => a.a - b.a);
    if (minuteurs[0].a > jusqua) break;
    const m = minuteurs.shift();
    t = Math.max(t, m.a) + hasard() * 9;          // un Worker chargé : chaque tour a jusqu'à 9 ms de retard
    m.f();
  }
  t = Math.max(t, jusqua);
};
const v14 = (v) => [(v + 8192) & 127, (v + 8192) >> 7];
let rates = 0;
for (const bpm of [95, 140]) {
  pilote.executer('sysex', { cmd: 3, args: [1, 0, ...v14(bpm)] });
  tourner(t + 500);
  vus.length = 0; vu = null;
  const depart = t + 30;
  pilote.executer('suivre', { noires: 0, quand: depart, bpm, depart: true });
  tourner(depart + 20000);
  t += 900;                                       // le Mac bloqué
  tourner(depart + 60000);
  const pas = 15000 / bpm;
  const retards = vus.map((x) => { const r = (x - depart) % pas; return r > pas / 2 ? r - pas : r; });
  const [debut, fin] = [retards.slice(1, 60), retards.slice(-60)].map((l) => l.reduce((s, x) => s + x, 0) / l.length);
  const ok = Math.abs(debut) < 15 && Math.abs(fin - debut) < 6 && vus.length > (60000 / pas) * 0.95;
  if (!ok) rates++;
  console.log(`${ok ? 'ok ' : 'KO '} ${bpm} BPM : pas joués ${debut.toFixed(1)} ms après l'heure au début, ${fin.toFixed(1)} ms à la fin (négatif : en avance), ${vus.length} pas sur ${Math.round(60000 / pas)}`);
  pilote.executer('lecture', { joue: false });
  tourner(t + 500);
}
process.exit(rates ? 1 : 0);
