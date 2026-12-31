// La chanson (ihm/chanson.js) sur le jumeau, sans dépendance et sans machine : node essais/chanson.mjs
// FM1_SAUVEGARDE=<fichier.json> : la sauvegarde dont les boucles sont relues pas à pas (sinon la plus récente de
// ~/Music/FM-1/Sauvegardes, lue seulement, rien n'en est recopié).
import { readFile, readdir, stat } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { Karma, CMD, crc32, lireU35, lireV14, v14, decoderPas, decoderBatterie, GLOBAUX_BRANCHEMENT } from '../ihm/karma.js';
import { creerPont } from '../ihm/pont-jumeau.js';
import * as C from '../ihm/chanson.js';
import { memeTravail, pageBlanche } from '../ihm/morceaux.js';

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
const attendre = (ms) => new Promise((r) => setTimeout(r, ms));
async function refuse(promesse) { try { await promesse(); return null; } catch (e) { return e; } }

async function monter() {
  const pont = await creerPont({});
  const journal = [];
  const brut = pont.sysex.bind(pont);
  pont.sysex = (cmd, args, o) => { journal.push({ cmd, args: Array.from(args ?? []) }); return brut(cmd, args, o); };
  const karma = new Karma(pont, { suivreTransport: 50 });
  await karma.connecter();
  return { pont, karma, journal, brut, j: pont.jumeau };
}
const fermer = (m) => { m.karma.fermer(); m.pont.simuler.arreter(); };
const octets = (o) => Buffer.from(o.data, 'base64');
const objets = async (m, ids) => new Map((await m.karma.lireObjets({ objets: ids })).map((o) => [o.id, o]));
const globaux = async (m) => {
  const r = await m.brut(CMD.DUMP, []);
  const { pCount, gCount } = m.karma.etat.machine;
  return Array.from({ length: gCount }, (_, i) => lireV14(r, 2 + 2 * (pCount + i)));
};
const synchro = async (m, v) => { await m.karma.reglerGlobal(13, v); await m.karma.vider(); await attendre(250); };
const bit = (n) => 1 << ['FX', 'SEL', 'ENV', 'LFO', 'EDIT', 'GLO', 'HOME', 'SAVE', 'ARP', 'SEQ', 'PLAY', 'REC', 'OCT-', 'OCT+'].indexOf(n);
const appui = async (m, n) => { await m.j.boutons(bit(n)); await attendre(70); await m.j.boutons(0); await attendre(70); };
// SAVE tenu + la 2e touche blanche, sur la machine : la boucle B est « rappelée », et elle prend les retouches.
const rappelerB = async (m) => {
  await m.j.boutons(bit('SAVE')); await attendre(120); await m.j.touches(1 << 2); await attendre(120);
  await m.j.touches(0); await m.j.boutons(0); await attendre(150); await m.j.boutons(bit('HOME')); await attendre(80); await m.j.boutons(0); await attendre(150);
};
const joue = async (m) => lireU35(await m.brut(CMD.STAT, []), 40) !== 0;
// La première note du premier pas de la piste 1 : ce qui dit quelle boucle le FM-1 joue.
const repere = async (m) => (await m.brut(CMD.TRACK_STEP, [0, 0]))[3];
const poser = (m, piste, i, ns, temps = 0) => m.j.sysex(CMD.TRACK_STEP, [piste, i, ns.length, ns[0] ?? 0, ns[1] ?? 0, ns[2] ?? 0, ns[3] ?? 0, temps, 0, 100, 0, 0, 0]);

/* ---- le résumé d'une boucle, comparé à ce que la machine dit pas à pas ---- */
async function relevé(m) {
  const t = await m.brut(CMD.TRACK, []);
  const pistes = [];
  for (let i = 0; i < 4; i++) {
    const longueur = lireV14(await m.brut(CMD.TRACK_PARAM, [i, 29]), 2);
    const unPas = [24, 12, 6, 3, 8, 4, 48, 96, 192][lireV14(await m.brut(CMD.TRACK_PARAM, [i, 30]), 2)];      // en 24es de temps (core.h, div_units)
    const pas = [];
    for (let k = 0; k < longueur; k++) {
      if (i === 3) {
        const v = decoderBatterie((await m.brut(CMD.DRUM_STEP, [k])).slice(1)).voies.flatMap((x, n) => (x.actif ? [n] : []));
        pas.push(v.length ? v : null);
      } else {
        const p = decoderPas((await m.brut(CMD.TRACK_STEP, [i, k])).slice(2));
        pas.push(p.temps === 'liaison' ? { notes: p.notes, liaison: true }
          : p.temps === 'note' && p.notes.length ? { notes: p.notes, liaison: false } : null);
      }
    }
    const params = {};
    for (let id = 63; id < 71; id++) params[id] = lireV14(await m.brut(CMD.TRACK_PARAM, [i, id]), 2);          // les réglages du moteur
    pistes.push({ moteur: t[2 + i * 6], preset: t[3 + i * 6], params, muet: t[2 + i * 6 + 4] === 1, longueur, pas, impulsions: longueur * unPas });
  }
  return pistes;
}
async function comparerResume(m, objet, nom) {
  const r = C.resumer(objet);
  const vu = await relevé(m);
  const sans = (p) => p.map(({ kit, ...x }, i) => (i === 3 ? { ...x, moteur: 0, preset: 0 } : x));
  for (let i = 0; i < 4; i++) verifier(egal(sans(r.pistes)[i], sans(vu)[i]), `${nom}, piste ${i + 1} : résumé = lecture pas à pas`);
  verifier(r.bpm === lireV14(await m.brut(CMD.GET, [1, 0]), 2), `${nom} : tempo`);
  const n = r.pistes.map((p) => p.pas.filter(Boolean).length);
  notes.push(`${nom} : ${n.join('/')} pas pleins, longueurs ${r.pistes.map((p) => p.longueur).join('/')}, ${r.tours} mesure(s) par tour`);
  return r;
}

async function derniereSauvegarde() {
  if (process.env.FM1_SAUVEGARDE) return process.env.FM1_SAUVEGARDE;
  const dossier = join(homedir(), 'Music/FM-1/Sauvegardes');
  const liste = await Promise.all((await readdir(dossier).catch(() => [])).filter((f) => f.endsWith('.json') && !/\.fm1/.test(f))
    .map(async (f) => ({ f: join(dossier, f), t: (await stat(join(dossier, f))).mtimeMs })));
  return liste.toSorted((a, b) => b.t - a.t)[0]?.f;
}

async function resumes() {
  titre('résumer : une boucle écrite exprès');
  const m = await monter();
  verifier(C.resumer(null) === null && C.resumer({ len: 0, data: '' }) === null, 'vide -> null');
  await poser(m, 0, 0, [36]); await poser(m, 0, 1, [], 1); await poser(m, 0, 2, [], 2); await poser(m, 0, 63, [47]);
  await poser(m, 1, 3, [60, 64, 67, 71]); await poser(m, 2, 17, [84]);
  await m.j.sysex(CMD.DRUM_STEP, [0, 1, 1, 2, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);   // voies 0, 7 et 15
  await m.j.sysex(CMD.DRUM_STEP, [5, 4, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
  await m.karma.regler(0, 29, 64); await m.karma.regler(1, 29, 12); await m.karma.regler(2, 29, 24); await m.karma.regler(3, 29, 48);
  await m.karma.regler(1, 40, 1); await m.karma.reglerGlobal(0, 133); await m.karma.vider(); await attendre(100);
  const [o] = await m.karma.lireObjets({ objets: [0] });
  const r = await comparerResume(m, o, 'écrite');
  verifier(r.pistes[1].muet && r.tours === 4 && r.pistes[3].pas[0].join() === '0,7,15', 'muet, 4 mesures, voies 0, 7 et 15');
  fermer(m);

  titre('résumer : la dernière sauvegarde');
  const chemin = await derniereSauvegarde();
  if (!chemin) { notes.push('aucune sauvegarde sur ce Mac : NON VÉRIFIÉ'); return; }
  const s = JSON.parse(await readFile(chemin, 'utf8'));
  const pleins = s.objects.filter((x) => [0, 2, 3, 4, 5].includes(x.id) && x.len);
  for (const src of pleins.slice(0, 3)) {
    const y = await monter();
    await y.karma.restaurer({ ...s, objects: [{ ...src, id: 0 }, s.objects.find((x) => x.id === 1)] }, { objets: [0] });
    await attendre(300);
    const [ecrit] = await y.karma.lireObjets({ objets: [0] });
    await comparerResume(y, ecrit, `sauvegarde, objet ${src.id}`);
    verifier(egal(C.resumer(ecrit).pistes, C.resumer(src).pistes), `objet ${src.id} : le résumé du fichier est celui de la machine`);
    fermer(y);
  }
  notes.push(`sauvegarde lue : ${pleins.length} boucle(s) non vide(s), firmware ${s.firmware}`);
}

/* ---- l'ordre seul ---- */
async function ordre() {
  titre('écrire l’ordre');
  const m = await monter();
  await m.j.sysex(CMD.PROJECT, [1, 0]); await m.j.sysex(CMD.PROJECT, [1, 2]); await attendre(200);
  for (const [i, v] of [0, 1, 2].entries()) {
    await synchro(m, v);
    const nom = ['INT', 'USB', 'TRS'][v];
    const avant = await objets(m, [0, 1, 2, 3, 4, 5]);
    const g = await globaux(m);
    const voulu = { recommencer: i !== 1, blocs: Array.from({ length: [16, 1, 3][i] }, (_, k) => ({ partie: 1 + (k % 4), mesures: k % 3 === 0 ? 0 : 64 - k })) };
    const n = m.journal.length;
    const t0 = performance.now();
    verifier(await C.ecrireOrdre(m.karma, voulu) === true, `${nom} : relu identique`);
    const ms = performance.now() - t0;
    const envois = m.journal.slice(n);
    await attendre(400);
    const apres = await objets(m, [0, 1, 2, 3, 4, 5]);
    const [a, b] = [octets(avant.get(1)), octets(apres.get(1))];
    const changes = [...a.keys()].filter((k) => a[k] !== b[k]);
    verifier(a.length === b.length && changes.length && changes.every((k) => k >= 48 && k < 84), `${nom} : seuls des octets de 48 à 83 changent (${changes.join()})`);
    verifier(egal(C.lireOrdre(apres.get(1)), voulu), `${nom} : ordre relu`);
    verifier(egal(await globaux(m), g), `${nom} : aucun global ne bouge`);
    verifier((await globaux(m))[13] === v, `${nom} : SYNC reste ${nom}`);
    verifier([0, 2, 3, 4, 5].every((id) => apres.get(id).crc === avant.get(id).crc && apres.get(id).len === avant.get(id).len), `${nom} : ta boucle et A à D intactes`);
    const puts = envois.filter((e) => e.cmd === CMD.BK_PUT);
    verifier(puts.length && puts.every((e) => e.args[1] === 1), `${nom} : seul l’objet 1 est écrit`);
    notes.push(`ecrireOrdre ${nom} : ${Math.round(ms)} ms sur le jumeau, ${envois.length} trames dont ${puts.length} BK_PUT`);
  }
  const n = m.journal.length;
  const courant = (await C.lireChanson(m.karma)).ordre;
  await C.ecrireOrdre(m.karma, courant);
  verifier(!m.journal.slice(n).some((e) => e.cmd === CMD.BK_PUT), 'ordre inchangé : rien n’est écrit');
  await m.j.lecture(true); await attendre(150);
  const e = await refuse(() => C.ecrireOrdre(m.karma, { recommencer: false, blocs: [{ partie: 2, mesures: 1 }] }));
  verifier(e?.code === 'lecture-en-cours' && !e.entame, 'en lecture : refusé, rien d’entamé');
  fermer(m);
}

/* ---- la chanson entière ---- */
async function composer(m, base) {
  for (let p = 0; p < 4; p++) {
    await m.karma.reglerPas(0, 0, { notes: [base + p], temps: 'note', velocite: 100 });
    await m.karma.reglerPasBatterie(p, p, { actif: true });
    await m.karma.vider();
    await m.karma.enregistrerProjet(p + 1); await attendre(80);
  }
  await m.karma.reglerPas(0, 0, { notes: [base + 9], temps: 'note', velocite: 100 });
  await m.karma.vider(); await attendre(200);
  return C.photographierChanson(m.karma);
}

async function chanson() {
  titre('remplacer la chanson');
  const m = await monter();
  const x = await composer(m, 40);
  x.ordre = { recommencer: true, blocs: [{ partie: 4, mesures: 2 }, { partie: 1, mesures: 0 }] };
  await C.ecrireOrdre(m.karma, x.ordre);
  const y = await composer(m, 60);
  verifier(!C.pareilles(x, y) && C.pareilles(y, await C.photographierChanson(m.karma)), 'pareilles distingue deux chansons et reconnaît la même');
  for (const v of [0, 1]) {
    await synchro(m, v);
    const la = await C.photographierChanson(m.karma);
    const cible = v ? y : x;
    const n = m.journal.length;
    const t0 = performance.now();
    verifier(await C.remplacerChanson(m.karma, cible, la) === true, `SYNC ${v} : relue identique`);
    const ms = performance.now() - t0;
    const envois = m.journal.slice(n);
    verifier(C.pareilles(cible, await C.photographierChanson(m.karma)), `SYNC ${v} : la photo d’après est la cible`);
    verifier((await globaux(m))[13] === v, `SYNC ${v} : SYNC gardée`);
    notes.push(`remplacerChanson (ta boucle, A à D, ordre) : ${Math.round(ms)} ms sur le jumeau, ${envois.length} trames dont ${envois.filter((e) => e.cmd === CMD.BK_PUT).length} BK_PUT`);
  }
  let n = m.journal.length;
  await C.remplacerChanson(m.karma, y, await C.photographierChanson(m.karma));
  verifier(!m.journal.slice(n).some((e) => e.cmd === CMD.BK_PUT), 'la même chanson : aucun BK_PUT');
  const neuve = C.nouvelleChanson();
  verifier(await C.remplacerChanson(m.karma, neuve, await C.photographierChanson(m.karma)), 'nouvelle chanson écrite');
  const vu = await objets(m, [0, 2, 3, 4, 5]);
  verifier([2, 3, 4, 5].every((id) => vu.get(id).len === 0) && memeTravail(vu.get(0), pageBlanche().objet), 'A à D de longueur 0, ta boucle vierge');
  verifier(egal((await C.lireChanson(m.karma)).parties, [null, null, null, null]), 'lireChanson : quatre boucles vides');
  n = m.journal.length;
  await C.remplacerChanson(m.karma, x, await C.photographierChanson(m.karma));
  verifier(C.pareilles(x, await C.photographierChanson(m.karma)), 'et la chanson revient');
  fermer(m);

  titre('coupure au milieu');
  // `casser` part à la k-ième validation d’un BK_PUT : avant elle, le FM-1 a déjà k - 1 objets écrits.
  for (const [nom, casser, remettre] of [
    ['débranché', (z) => z.pont.simuler.brancher(false), async (z) => { z.pont.simuler.brancher(); await z.karma.connecter(); }],
    ['PLAY', (z) => z.j.lecture(true), async (z) => { await z.j.lecture(false); await attendre(200); }],
  ]) {
    for (const [k, quand] of [[2, 'après 1 objet'], [3, 'après 2 objets']]) {
      const z = await monter();
      const a = await composer(z, 40);
      const b = structuredClone(a);
      [b.parties[0], b.parties[1]] = [b.parties[1], b.parties[0]];
      b.boucle.objet = a.parties[2]; b.ordre = { recommencer: true, blocs: [{ partie: 3, mesures: 3 }] };
      const vrai = z.pont.sysex;
      let i = 0;
      z.pont.sysex = async (cmd, args, o) => {
        if (cmd === CMD.BK_PUT && args[0] === 2 && ++i === k) await casser(z);
        return vrai(cmd, args, o);
      };
      const e = await refuse(() => C.remplacerChanson(z.karma, b, a));
      verifier(e?.entame === true, `${nom} ${quand} : lève avec entame (${e?.code ?? e?.message})`);
      z.pont.sysex = vrai;
      await remettre(z);
      const la = await C.photographierChanson(z.karma);
      verifier(!C.pareilles(la, a), `${nom} ${quand} : le FM-1 est bien à moitié écrit`);
      verifier(await C.remplacerChanson(z.karma, a, la) && C.pareilles(a, await C.photographierChanson(z.karma)), `${nom} ${quand} : l’état d’avant se remet`);
      notes.push(`${nom} ${quand} : ${e?.code ?? e?.message}`);
      fermer(z);
    }
  }
}

/* ---- aucune boucle ne reste accrochée (edits stick) ---- */
async function accroche() {
  titre('edits stick');
  const geste = async (m) => {
    await m.j.lecture(true); await attendre(900);
    for (let i = 0; i < 4; i++) { await m.j.encodeur(1 + i, 7); await attendre(120); }
    await attendre(2500);
    await m.j.lecture(false); await attendre(500);
  };
  const parties = async (m) => [...(await objets(m, [2, 3, 4, 5])).values()].map((o) => o.crc).join();
  const t = await monter();
  await composer(t, 40);
  await rappelerB(t);
  let avant = await parties(t);
  await geste(t);
  verifier(await parties(t) !== avant, 'témoin : rappelée par la machine, la boucle B prend les retouches (le geste mord)');
  // La même machine accrochée à B : charger une chanson doit l'en décrocher.
  await rappelerB(t);
  const cible = await composer(t, 60);
  await rappelerB(t);
  await C.remplacerChanson(t.karma, cible, await C.photographierChanson(t.karma));
  avant = await parties(t);
  await geste(t);
  verifier(await parties(t) === avant, 'après remplacerChanson : A à D ne bougent pas');
  await rappelerB(t);
  const la = await C.photographierChanson(t.karma);
  const seule = structuredClone(la);
  seule.parties[3] = null;
  await C.remplacerChanson(t.karma, seule, la);
  avant = await parties(t);
  await geste(t);
  verifier(await parties(t) === avant, 'après une seule boucle vidée : A à D ne bougent pas');
  fermer(t);
}

/* ---- le mode SONG ---- */
async function mode() {
  titre('mode SONG');
  const m = await monter();
  const x = await composer(m, 40);
  // B passe à 32 pas (2 mesures) ; ta boucle garde 16 pas et sa note 49.
  await m.karma.regler(0, 29, 32); await m.karma.reglerPas(0, 0, { notes: [41] }); await m.karma.vider();
  await m.karma.enregistrerProjet(2); await attendre(150);
  await m.karma.regler(0, 29, 16); await m.karma.reglerPas(0, 0, { notes: [49] }); await m.karma.vider();
  const ordreVoulu = { recommencer: false, blocs: [{ partie: 1, mesures: 1 }, { partie: 2, mesures: 0 }] };
  await C.ecrireOrdre(m.karma, ordreVoulu);
  const ch = await C.lireChanson(m.karma);
  const res = ch.parties.map(C.resumer);
  const bpm = C.resumer(x.boucle.objet).bpm;
  const attendu = C.duree(ch.ordre, res, bpm);
  verifier(res[1].tours === 2 && Math.abs(attendu - 720 / bpm) < 1e-9, `B dure 2 mesures, la chanson 3 (${attendu.toFixed(2)} s à ${bpm})`);
  verifier(egal(C.vides({ blocs: [{ partie: 3 }, { partie: 1 }, { partie: 3 }] }, [res[0], null, null, null]), [3]), 'vides : sans doublon');
  for (const n of ['HOME', 'SAVE', 'OCT-']) await appui(m, n);

  const suivre = async (secondes) => {
    const t0 = performance.now();
    const vu = [];
    while (performance.now() - t0 < secondes * 1000) {
      const v = { r: await repere(m), j: await joue(m), t: (performance.now() - t0) / 1000 };
      if (!vu.length || vu.at(-1).r !== v.r || vu.at(-1).j !== v.j) vu.push(v);
      await attendre(40);
    }
    return vu;
  };
  const ECRIT = [CMD.SET, CMD.BK_PUT, CMD.PROJECT, CMD.TRACK_MIX];
  const ecritures = (l) => l.filter((e) => ECRIT.includes(e.cmd) && !(e.cmd === CMD.PROJECT && e.args[0] === 2)
    || (e.cmd === CMD.TRACK_STEP && e.args.length > 2) || (e.cmd === CMD.DRUM_STEP && e.args.length > 1) || (e.cmd === CMD.TRACK_PARAM && e.args.length > 2));
  const parties = async () => [...(await objets(m, [2, 3, 4, 5])).values()].map((o) => `${o.len}:${o.crc}`);

  // Horloge du FM-1 (PLAY sur la machine, Synchro jamais cochée).
  let avant = await parties();
  let n = m.journal.length;
  await m.j.lecture(true);
  let vu = await suivre(attendu + 1.5);
  const fin = vu.find((v, i) => i && !v.j && vu[i - 1].j);
  verifier(egal(vu.filter((v) => v.j && v.r !== 49).map((v) => v.r), [40, 41]), `horloge du FM-1 : A puis B (${vu.map((v) => v.r).join()})`);
  verifier(fin && Math.abs(fin.t - attendu) < 0.6, `elle finit seule au bout de ${fin?.t.toFixed(1)} s (attendu ${attendu.toFixed(1)})`);
  verifier(!await joue(m) && await repere(m) === 49, 'à la fin, à l’arrêt, ta boucle est revenue');
  await attendre(600); await m.karma.vider();
  verifier(m.karma.etat.transport.joue === false, 'le bouton Lecture de l’appli repasse à l’arrêt');
  verifier(m.karma.etat.pistes[0].pas[0].notes.join() === '49', 'l’écran de l’appli montre de nouveau ta boucle');
  verifier(ecritures(m.journal.slice(n)).length === 0, `l’appli n’écrit rien pendant l’enchaînement ni à la fin (${JSON.stringify(ecritures(m.journal.slice(n)).slice(0, 3))})`);
  const apresInt = await parties();
  notes.push(`après une chanson jouée en entier sans rien toucher : boucles A à D modifiées par le FM-1 = ${['A', 'B', 'C', 'D'].filter((_, i) => apresInt[i] !== avant[i]).join() || 'aucune'}`);

  // Comme l'appli : Synchro (SYNC sur USB), horloge MIDI du Mac, START.
  await synchro(m, 1);
  let bat = true;
  const horloge = (async () => {
    const pas = 60000 / (bpm * 24);
    for (let t = performance.now(); bat;) { await m.j.midi([0xF8]); t += pas; await attendre(Math.max(0, t - performance.now())); }
  })();
  await attendre(400);
  n = m.journal.length;
  await m.j.midi([0xFA]);
  vu = await suivre(attendu * 2 + 0.5);
  const suite = vu.filter((v) => v.j && v.r !== 49).map((v) => v.r);
  verifier(egal(suite.slice(0, 4), [40, 41, 40, 41]) && vu.at(-1).j, `horloge du Mac, « recommencer » décoché : la chanson repart quand même (${suite.join()})`);
  verifier(ecritures(m.journal.slice(n)).length === 0, 'l’appli n’écrit rien pendant qu’elle tourne');
  await m.j.midi([0xFC]); await attendre(500);
  verifier(!await joue(m) && await repere(m) === 49, 'Arrêt : ta boucle revient');
  // PLAY interne (machine) alors que l'horloge du Mac bat encore.
  await m.j.lecture(true);
  vu = await suivre(attendu + 1.5);
  verifier(vu.at(-1).j, 'Synchro cochée, lancée sur la machine : elle ne finit pas seule non plus');
  await m.j.lecture(false); bat = false; await horloge;
  fermer(m);
}

/* ---- le fichier ---- */
async function fichier() {
  titre('contrôler un fichier');
  const m = await monter();
  const c = await composer(m, 40);
  const f = { format: C.FORMAT, version: 1, firmware: '3.2', nom: '  Essai\u0007  ', date: '2000-01-02T03:04:05Z', ...c, intrus: 1 };
  f.parties[2] = null;
  const n = C.controlerChanson(structuredClone(f));
  verifier(n.nom === 'Essai' && !('intrus' in n) && n.parties[2] === null && C.pareilles(n, f), 'propre, rien que les champs connus');
  verifier(C.controlerChanson(JSON.parse(JSON.stringify(n))).parties[0].crc === c.parties[0].crc, 'aller-retour JSON');
  const ap = (nom, args) => m.pont.appeler(nom, args);
  await ap('fichiers.ecrire', { nom: 'Nuit.fm1chanson.json', contenu: n });
  const { nom } = await ap('fichiers.renommer', { nom: 'Nuit.fm1chanson.json', nouveau: 'Matin.fm1chanson.json' });
  const [fiche] = await ap('fichiers.lister');
  verifier(fiche.type === 'chanson' && fiche.titre === 'Matin' && (await ap('fichiers.lire', { nom })).nom === 'Matin', `faux pont : listée « chanson », renommée dedans aussi (${fiche.type}, ${fiche.titre})`);
  const n0 = C.nouvelleChanson();
  verifier(C.controlerChanson({ format: C.FORMAT, version: 1, ...n0 }).boucle.objet.crc === n0.boucle.objet.crc, 'nouvelleChanson est une chanson valable');
  const abimer = [
    ['format', (x) => { x.format = 'fm1-morceau'; }, 'format'], ['version', (x) => { x.version = 2; }, 'version'],
    ['boucle', (x) => { x.boucle.objet.crc ^= 1; }, 'abime'], ['partie', (x) => { x.parties[0].data = 'AAAA'; }, 'abime'],
    ['trois parties', (x) => { x.parties.pop(); }, 'abime'], ['partie énorme', (x) => { x.parties[1].len = 1e9; }, 'abime'],
    ['ordre vide', (x) => { x.ordre.blocs = []; }, 'abime'], ['17 blocs', (x) => { x.ordre.blocs = Array(17).fill({ partie: 1, mesures: 1 }); }, 'abime'],
    ['partie 5', (x) => { x.ordre.blocs[0].partie = 5; }, 'abime'], ['65 mesures', (x) => { x.ordre.blocs[0].mesures = 65; }, 'abime'],
  ];
  for (const [nom, casser, code] of abimer) {
    const x = JSON.parse(JSON.stringify(n));
    casser(x);
    let e;
    try { C.controlerChanson(x); } catch (erreur) { e = erreur; }
    verifier(e?.name === 'ErreurSauvegarde' && e.code === code, `${nom} : refusé (${e?.code})`);
  }
  fermer(m);
}

/* ---- ce que la relecture a trouvé ---- */
async function relecture() {
  titre('une retouche sur la machine n’est pas un enchaînement');
  const m = await monter();
  await m.karma.reglerPas(0, 0, { notes: [48], temps: 'note', velocite: 100 }); await m.karma.vider();
  await m.j.lecture(true); await attendre(800);
  const pas = () => JSON.stringify(m.karma.etat.pistes[0].pas);
  let avant = pas();
  await m.j.boutons(bit('SEQ')); await attendre(150);
  await m.j.touches(1 << 4); await attendre(120); await m.j.touches(0); await attendre(120);
  await m.j.boutons(0); await attendre(1200);
  verifier(pas() !== avant && !m.karma.etat.enchaine, `SEQ + touche : pas posé, enchaine reste faux (${m.karma.etat.enchaine})`);
  await m.j.boutons(bit('EDIT') | bit('OCT-')); await attendre(100); await m.j.boutons(0); await attendre(1200);
  verifier(!m.karma.etat.enchaine, 'EDIT + OCT− (annuler sur la machine) : pas un enchaînement');
  await m.j.lecture(false); await attendre(400);
  fermer(m);

  titre('écrire l’ordre : un branchement qui bouge en route');
  for (const [id, quand] of [[13, 0], [12, 0], [103, 0], [12, -1]]) {
    const z = await monter();
    const g0 = await globaux(z);
    const autre = g0[id] === 0 ? 1 : 0;
    const vrai = z.pont.sysex;
    let fait = false;
    if (quand < 0) await z.karma.sysex(CMD.SET, [1, id, ...v14(autre)]);
    else {
      z.pont.sysex = async (cmd, args, o) => {
        if (!fait && cmd === CMD.BK_PUT && args[0] === 0) { fait = true; await vrai(CMD.SET, [1, id, ...v14(autre)]); }
        return vrai(cmd, args, o);
      };
    }
    await C.ecrireOrdre(z.karma, { recommencer: true, blocs: [{ partie: 2, mesures: 7 }] });
    z.pont.sysex = vrai;
    await attendre(300);
    const ici = (await globaux(z))[id];
    verifier(ici === autre, `global ${id} changé ${quand < 0 ? 'avant' : 'juste avant BK_PUT'} : gardé (${ici}, attendu ${autre})`);
    fermer(z);
  }

  titre('remettre avec la photo d’origine après une coupure');
  for (const [nom, casser, remettre] of [
    ['débranché', (z) => z.pont.simuler.brancher(false), async (z) => { z.pont.simuler.brancher(); await z.karma.connecter(); }],
    ['PLAY', (z) => z.j.lecture(true), async (z) => { await z.j.lecture(false); await attendre(250); }],
  ]) {
    for (const k of [2, 4, 6]) {
      const z = await monter();
      const a = await composer(z, 40);
      const b = structuredClone(a);
      [b.parties[0], b.parties[1]] = [b.parties[1], b.parties[0]];
      b.parties[3] = null;
      b.boucle.objet = a.parties[2]; b.ordre = { recommencer: true, blocs: [{ partie: 3, mesures: 3 }] };
      const vrai = z.pont.sysex;
      let i = 0;
      z.pont.sysex = async (cmd, args, o) => {
        if (cmd === CMD.BK_PUT && args[0] === 2 && ++i === k) await casser(z);
        return vrai(cmd, args, o);
      };
      await refuse(() => C.remplacerChanson(z.karma, b, a));
      z.pont.sysex = vrai;
      await remettre(z);
      const rendu = await C.remplacerChanson(z.karma, a, a);
      verifier(rendu === true && C.pareilles(a, await C.photographierChanson(z.karma)), `${nom} à la ${k}e validation : remis avec la photo d’origine (${rendu})`);
      fermer(z);
    }
  }

  titre('appli ouverte en pleine lecture');
  const pont = await creerPont({});
  await pont.jumeau.lecture(true); await attendre(200);
  const k = new Karma(pont, { suivreTransport: 50 });
  let fins = 0;
  k.sur('enchaine', (oui) => { if (!oui) fins++; });
  await k.connecter();
  const refusee = await refuse(() => k.sauvegardeComplete());
  verifier(refusee?.code === 'lecture-en-cours', `rien n’est gardé comme ta boucle avant un arrêt (${refusee?.code ?? 'gardé'})`);
  await pont.jumeau.lecture(false); await attendre(600);
  verifier(!await refuse(() => k.sauvegardeComplete()) && fins === 1, `à l’arrêt, tout reprend et c’est signalé (${fins})`);
  k.fermer(); pont.simuler.arreter();

  titre('une boucle de longueur 0 dans un fichier');
  const n = C.nouvelleChanson();
  const f = { format: C.FORMAT, version: 1, ...n, parties: [{ id: 2, len: 0, crc: 0, data: '' }, { len: 0 }, null, null] };
  let lu = null;
  try { lu = C.controlerChanson(f); } catch (e) { lu = e; }
  verifier(egal(lu.parties, [null, null, null, null]), `vide, pas « abîmé » (${lu.message ?? 'ok'})`);
}

const seul = process.argv[2];
for (const [nom, f] of Object.entries({ resumes, ordre, chanson, accroche, mode, fichier, relecture })) {
  if (seul && seul !== nom) continue;
  try { await f(); } catch (e) { verifier(false, `exception : ${e.stack}`); }
}
for (const [t, c] of comptes) console.log(`${c.ko ? 'RATÉ' : 'ok  '} ${t} : ${c.ok} réussis${c.ko ? `, ${c.ko} ratés` : ''}`);
for (const n of notes) console.log(`  · ${n}`);
for (const r of rates) console.log(`  ✗ ${r}`);
process.exit(rates.length ? 1 : 0);
