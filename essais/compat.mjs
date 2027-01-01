// SPDX-License-Identifier: GPL-3.0-only
// L'appli sur KARMA 3.1.6 et sur 3.2, contre les deux jumeaux (jamais la vraie machine) : node essais/compat.mjs
// KARMA_316 / KARMA_32 = <fichier.wasm> : d'autres constructions que celles de ihm/jumeau/.
import { fileURLToPath } from 'node:url';

const jumeauDe = (nom, fichier) => process.env[nom] || fileURLToPath(new URL(`../ihm/jumeau/${fichier}`, import.meta.url));
const WASM = { '3.1.6': jumeauDe('KARMA_316', 'karma.wasm'), '3.2': jumeauDe('KARMA_32', 'karma-3.2.wasm') };
// L'écran part du jumeau 3.1.6 ; la machine simulée du navigateur est en 3.2 (lu au chargement de essais/wasm.mjs).
process.env.KARMA_WASM = WASM['3.2'];
const { ouvrir } = await import('./navigateur.mjs');
delete process.env.KARMA_WASM;

const { readFile } = await import('node:fs/promises');
const { Karma, CMD, lireSauvegarde, lireV14 } = await import('../ihm/karma.js');
const { creerPont } = await import('../ihm/pont-jumeau.js');
const { creer } = await import('../ihm/jumeau/jumeau.js');
const { Miroir } = await import('../ihm/jumeau/miroir.js');
const { photographier, remplacerTravail, pageBlanche, pareils } = await import('../ihm/morceaux.js');

const comptes = new Map();
const rates = [];
let groupe = '';
const titre = (t) => { groupe = t; comptes.set(t, { ok: 0, ko: 0 }); };
function verifier(condition, quoi) {
  if (condition) comptes.get(groupe).ok++;
  else { comptes.get(groupe).ko++; rates.push(`${groupe} : ${quoi}`); }
}
const egal = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const attendre = (ms) => new Promise((r) => setTimeout(r, ms));
async function essayer(quoi, faire) {
  try { return await faire(); } catch (e) { verifier(false, `${quoi} : ${e.message}`); return null; }
}

async function monter(version) {
  const pont = await creerPont({ wasm: await readFile(WASM[version]) });
  const karma = new Karma(pont, { suivreTransport: 100 });
  const erreurs = [];
  karma.sur('erreur', (e) => erreurs.push(e.erreur.message));
  await karma.connecter();
  return { pont, karma, erreurs, jumeau: pont.jumeau, fermer: () => { karma.fermer(); pont.simuler.arreter(); } };
}
const pas = (karma) => karma.etat.pistes.map((p) => JSON.stringify(p.pas));
const sons = (karma) => karma.etat.pistes.map((p) => [p.moteur, p.preset, [...p.params]]);

async function version(v) {
  const m = await monter(v);
  const { karma } = m;
  const { machine } = karma.etat;

  titre(`${v} : ouverture et réglages`);
  verifier((machine.version === `FELUCCA KARMA ${v}` || (v === '3.2' && /^FELUCCA KARMA 3\.2\.\d+$/.test(machine.version))) && machine.compatible, `version ${machine.version}, connue ${machine.compatible}`);
  verifier(karma.etat.pret && karma.etat.pistes.length === 4, 'quatre pistes, tous les pas lus');
  verifier(karma.etat.globaux.length === machine.gCount && karma.etat.desc.globaux.length === machine.gCount, `${machine.gCount} globaux lus et décrits`);
  verifier(karma.etat.pistes.every((p) => p.params.length === machine.pCount && p.params.every((x, id) => karma.desc(p.index, id) && Number.isInteger(x))), 'chaque paramètre de piste lu et décrit');
  const permis = karma.etat.pistes.map((p) => p.moteursPermis.map((k) => machine.moteurs[k]).join('+'));
  const attendus = v === '3.2' ? ['SAMPLE+ACID+JUNO', 'SAMPLE+ELEMENTS', 'SAMPLE+PLAITS', ''] : ['ACID+JUNO', 'ELEMENTS', 'PLAITS', ''];
  verifier(egal(permis, attendus), `moteurs permis ${permis.join(' | ')}`);

  titre(`${v} : pistes et notes`);
  for (let t = 0; t < 4; t++) {
    await essayer(`piste ${t + 1}`, async () => {
      await karma.choisirPiste(t);
      await karma.vider();
      verifier((await m.pont.sysex(CMD.TRACK, []))[0] === t && karma.nomSon(t), `piste ${t + 1} choisie, « ${karma.nomSon(t)} »`);
    });
  }
  await karma.choisirPiste(0);
  await essayer('note', async () => {
    await karma.reglerPas(0, 4, { notes: [60] });
    await karma.reglerPas(0, 4, { notes: [], temps: 'silence' });
    await karma.reglerPas(0, 9, { notes: [62] });
    await karma.vider();
    await karma.relire();
    verifier(!karma.etat.pistes[0].pas[4].notes.length && egal(karma.etat.pistes[0].pas[9].notes, [62]), 'note posée au pas 5 puis déplacée au pas 10');
  });

  titre(`${v} : sauvegarde et remise`);
  const sauvegarde = await essayer('sauvegarde', () => karma.sauvegardeComplete());
  const avant = { pas: pas(karma), sons: sons(karma) };
  if (sauvegarde) {
    verifier(lireSauvegarde(sauvegarde).has(0), `${sauvegarde.objects.length} objets, contrôlés`);
    await essayer('remise', async () => {
      await karma.reglerPas(0, 9, { notes: [65] });
      await karma.regler(2, 1, 77);
      const bilan = await karma.restaurer(sauvegarde);
      await karma.vider();
      verifier(egal(pas(karma), avant.pas) && egal(sons(karma), avant.sons), 'séquences et sons revenus');
      verifier(!bilan.ignores.length, `rien de refusé (${bilan.ignores})`);
    });
  }

  titre(`${v} : page blanche`);
  await essayer('page blanche', async () => {
    const la = await photographier(karma);
    verifier(await remplacerTravail(karma, pageBlanche(), la), 'la machine a tout pris');
    verifier(karma.etat.pistes.slice(0, 3).every((p) => p.pas.every((x) => !x.notes.length)), 'plus une note');
    verifier(await remplacerTravail(karma, la, await photographier(karma)) && pareils(await photographier(karma), la), 'et le travail d’avant revient');
  });

  titre(`${v} : moteur SAMPLE`);
  const smp = machine.moteurs.indexOf('SAMPLE');
  if (v === '3.2') {
    await essayer('SAMPLE', async () => {
      for (const t of [0, 1, 2]) {
        await karma.choisirSon(t, smp, 0);
        const p = karma.etat.pistes[t];
        const noms = Array.from({ length: 8 }, (_, k) => karma.desc(t, machine.pE0 + k)?.label);
        verifier(p.nomMoteur === 'SAMPLE' && karma.nomSon(t) === 'TAKE' && egal(noms, ['START', 'LENGTH', 'TUNE', 'DIR', 'SLICE', 'MODE', 'SENS', 'REC']), `piste ${t + 1} : ${p.nomMoteur} « ${karma.nomSon(t)} » ${noms}`);
      }
      await karma.regler(1, machine.pE0 + 4, 3);
      await karma.reglerPas(1, 0, { notes: [60] });
      await karma.vider();
      const s = await karma.sauvegardeComplete();
      const voulu = sons(karma);
      await karma.choisirSon(1, machine.moteurs.indexOf('ELEMENTS'), 0);
      await karma.restaurer(s);
      verifier(egal(sons(karma), voulu), 'SAMPLE sauvegardé puis remis');
      const son = karma.exporterSon(1);
      await karma.choisirSon(1, machine.moteurs.indexOf('ELEMENTS'), 0);
      await karma.importerSon(1, son);
      await karma.vider();
      verifier(egal(karma.etat.pistes[1].params, son.params), 'son SAMPLE exporté puis réimporté');
    });
  } else verifier(smp < 0, 'pas de SAMPLE en 3.1.6');
  verifier(!m.erreurs.length, `erreurs : ${m.erreurs.join(' / ')}`);
  m.fermer();
  return { sauvegarde, avant };
}

const de316 = await version('3.1.6');
const de32 = await version('3.2');

for (const [de, vers, source] of [['3.1.6', '3.2', de316], ['3.2', '3.1.6', de32]]) {
  titre(`sauvegarde ${de} remise sur ${vers}`);
  const m = await monter(vers);
  await essayer('remise croisée', async () => {
    const bilan = await m.karma.restaurer(source.sauvegarde);
    await m.karma.vider();
    verifier(!bilan.ignores.length, `rien de refusé (${bilan.ignores})`);
    verifier(egal(pas(m.karma), source.avant.pas) && egal(sons(m.karma), source.avant.sons), 'séquences et sons de la sauvegarde');
  });
  verifier(!m.erreurs.length, `erreurs : ${m.erreurs.join(' / ')}`);
  m.fermer();
}

// Le miroir : l'écran part en 3.1.6 et prend le firmware de la machine branchée.
for (const v of ['3.2', '3.1.6']) {
  titre(`écran simulé, machine ${v}`);
  const m = await monter(v);
  if (v === '3.2') await m.karma.choisirSon(1, m.karma.etat.machine.moteurs.indexOf('SAMPLE'), 1);
  const ecran = await creer();
  const miroir = new Miroir(m.karma, ecran);
  const plaintes = [];
  const avertir = console.warn;
  console.warn = (...a) => plaintes.push(a.join(' '));
  await essayer('miroir', async () => {
    await miroir.demarrer();
    await miroir.accorder();
    await attendre(100);
    const info = await ecran.sysex(CMD.INFO, []);
    verifier(String.fromCharCode(...info).startsWith(`FELUCCA KARMA ${v}\0`), 'même version que la machine');
    const piste = await ecran.sysex(CMD.TRACK_DUMP, [1]);
    verifier(piste[1] === m.karma.etat.pistes[1].moteur && piste[2] === m.karma.etat.pistes[1].preset
      && lireV14(piste, 3) === m.karma.etat.pistes[1].params[0], 'même moteur et même son que la machine');
  });
  console.warn = avertir;
  verifier(!plaintes.length, `miroir sans plainte : ${plaintes.join(' / ')}`);
  miroir.arreter();
  ecran.fermer();
  m.fermer();
}

titre('écran en 3.2, moteur SAMPLE');
const page = await ouvrir({ largeur: 1440, hauteur: 900 });
await essayer('écran', async () => {
  await page.aller('?jumeau');
  await page.jusqua(() => window.fm1.ctx.karma.etat.pret);
  await page.eval(async () => { const { ctx } = window.fm1; await ctx.changerSon(0, ctx.karma.etat.machine.moteurs.indexOf('SAMPLE'), 0); await ctx.karma.vider(); });
  await attendre(600);
  const vu = await page.eval(() => {
    const carte = [...document.querySelectorAll('.arcs')][0].closest('.choisie') ?? [...document.querySelectorAll('.arcs')][0].parentElement;
    return {
      arcs: [...carte.querySelectorAll('.arcs .r:not([hidden]) .n')].map((e) => e.textContent),
      moteur: carte.querySelector('select.moteur')?.selectedOptions[0]?.textContent,
      texte: carte.textContent,
      barre: document.body.textContent.includes('KARMA 3.2'),
    };
  });
  verifier(egal(vu.arcs, ['Start', 'Length', 'Tune', 'Dir', 'Slice', 'Mode', 'Sens', 'Rec']), `les huit réglages du moteur : ${vu.arcs}`);
  verifier(vu.moteur === 'Sample' && /Sample/.test(vu.texte), `moteur affiché : ${vu.moteur}`);
  verifier(vu.barre, 'version affichée en tête');
  if (process.env.FM1_CAPTURE) await page.capture(process.env.FM1_CAPTURE);
});
verifier(!page.erreurs.length, `console : ${page.erreurs.join(' / ')}`);
await page.fermer();

let ok = 0;
let ko = 0;
for (const [nom, c] of comptes) {
  console.log(`${c.ko ? 'KO' : 'ok'}  ${nom.padEnd(34)} ${c.ok} / ${c.ok + c.ko}`);
  ok += c.ok;
  ko += c.ko;
}
for (const r of rates) console.log(`✗   ${r}`);
console.log(`\n${ok} réussis, ${ko} ratés`);
process.exit(ko ? 1 : 0);
