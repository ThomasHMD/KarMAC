// L'appli entière pendant que le FM-1 joue une chanson (mode SONG), dans un Chromium sans tête, contre le jumeau (jamais
// la vraie machine) : node essais/chanson-appli.mjs. Ta boucle commence par la note 49, A par 40, B par 41.
import { ouvrir } from './navigateur.mjs';

const page = await ouvrir({ largeur: 1440, hauteur: 900 });
const rates = [];
const notes = [];
let ok = 0;
const verifier = (condition, quoi) => { if (condition) ok++; else rates.push(quoi); };
const attendre = (ms) => new Promise((r) => setTimeout(r, ms));

try {
  await page.aller('?jumeau');
  await page.jusqua(() => window.fm1.ctx.karma.etat.pret);
  await attendre(800);
  await page.eval(async () => {
    const { ctx } = window.fm1;
    const k = ctx.karma;
    const j = ctx.pont.jumeau;
    const C = await import('./chanson.js');
    const pause = (ms) => new Promise((r) => { setTimeout(r, ms); });
    for (const [n, note] of [[1, 40], [2, 41]]) {
      await k.reglerPas(0, 0, { notes: [note], temps: 'note', velocite: 100 });
      await k.reglerPas(1, n, { notes: [60 + n], temps: 'note', velocite: 100 });
      await k.vider();
      await k.enregistrerProjet(n);
    }
    await k.reglerPas(0, 0, { notes: [49], temps: 'note', velocite: 100 });
    await k.vider();
    window.__ordre = (m) => C.ecrireOrdre(k, { recommencer: true, blocs: [{ partie: 1, mesures: m }, { partie: 2, mesures: m }] });
    await window.__ordre(1);
    const bit = (n) => 1 << ['FX', 'SEL', 'ENV', 'LFO', 'EDIT', 'GLO', 'HOME', 'SAVE', 'ARP', 'SEQ', 'PLAY', 'REC', 'OCT-', 'OCT+'].indexOf(n);
    window.__appui = async (n) => { await j.boutons(bit(n)); await pause(80); await j.boutons(0); await pause(80); };
    // chaque trame envoyée au FM-1, et ce qui écrit
    const trames = (window.__trames = []);
    const brut = j.sysex;
    j.sysex = (c, a = []) => { trames.push([c, a.length, a[0]]); return brut(c, a); };
    // la première note de chaque sauvegarde complète écrite sur le Mac
    window.__fichiers = async () => {
      const liste = await ctx.pont.appeler('fichiers.lister');
      const sortie = [];
      for (const f of liste.filter((x) => x.type === 'sauvegarde')) {
        const c = await ctx.pont.appeler('fichiers.lire', { nom: f.nom });
        const d = Uint8Array.from(atob(c.objects.find((o) => o.id === 0).data), (x) => x.charCodeAt(0));
        sortie.push({ nom: f.nom, note: d[76 + 134], auto: f.auto, date: f.date });
      }
      return sortie;
    };
  });
  const etat = () => page.eval(() => {
    const { karma, histoire, modifie } = window.fm1.ctx;
    return { note: karma.etat.pistes[0].pas[0]?.notes[0], joue: karma.etat.transport.joue, annuler: histoire.peutAnnuler ? histoire.dernier : '', point: !document.querySelector('.modifie').hidden, modifie: modifie.valeur() };
  });
  // [trames, écritures] pendant `s` secondes de lecture. 36 BK_PUT, 3 SET, 9 PROJECT 1, 31 TRACK_PARAM, 30 et 33 pas.
  const compter = async (s) => {
    await page.eval(() => { window.__trames.length = 0; });
    await attendre(s * 1000);
    return page.eval(() => [window.__trames.length, window.__trames.filter(([c, n, a]) => c === 36 || c === 3 || (c === 9 && a === 1) || (c === 31 && n > 2) || (c === 30 && n > 2) || (c === 33 && n > 1) || c === 28 && n > 1).length]);
  };
  const lire = (joue) => page.eval((v) => window.fm1.ctx.pont.jumeau.lecture(v), joue);

  /* ---- une simple boucle ---- */
  await attendre(1500);
  await lire(true);
  await attendre(1000);
  const boucle = await compter(16);
  // en pleine boucle : un son changé, une autre piste choisie sur la machine, ne sont pas un enchaînement
  await page.eval(async () => {
    const { karma: k, pont } = window.fm1.ctx;
    await k.choisirSon(0, k.etat.pistes[0].moteur, k.etat.pistes[0].preset + 1);
    await new Promise((r) => { setTimeout(r, 500); });
    for (const t of [2, 0]) { await pont.jumeau.sysex(27, [t]); await new Promise((r) => { setTimeout(r, 700); }); }
  });
  const simple = await page.eval(() => [window.fm1.ctx.karma.etat.enchaine, window.fm1.ctx.karma.etat.enchainements, window.fm1.ctx.histoire.peutAnnuler]);
  verifier(simple[0] === false && simple[1] === 0, `une simple boucle n’est pas prise pour une chanson (${simple})`);
  await lire(false);
  await attendre(1500);

  /* ---- la chanson ---- */
  await page.eval(async () => { for (const n of ['HOME', 'SAVE', 'OCT-']) await window.__appui(n); });
  await lire(true);
  await attendre(1000);
  const courte = await compter(16);
  await lire(false);
  await attendre(1500);
  // des blocs de 3 mesures (8 s) : la copie automatique trouve ses 5 s de calme au milieu de la chanson
  await page.eval(() => window.__ordre(3));
  // on repart des seules copies faites à partir d'ici
  await page.eval(async () => {
    const { ctx } = window.fm1;
    await ctx.sauvegardes.directe.enCours;
    for (const f of await ctx.pont.appeler('fichiers.lister')) await ctx.pont.appeler('fichiers.corbeille', { nom: f.nom });
    ctx.sauvegardes.directe.oublier();
  });
  // une copie juste avant de lancer
  await page.eval(async () => { const d = window.fm1.ctx.sauvegardes.directe; d.connexion(); await d.enCours; });
  const bonnes = await page.eval(() => window.__fichiers());
  verifier(bonnes.length >= 1 && bonnes.every((f) => f.note === 49), `avant la chanson, la copie garde ta boucle (${JSON.stringify(bonnes.map((f) => f.note))})`);
  await page.eval(() => { window.fm1.ctx.histoire.vider(); window.fm1.ctx.modifie.reprendre(); });
  await lire(true);
  await attendre(1000);
  const chanson = await compter(16);
  const parMinute = ([n]) => Math.round(n * 60 / 16);
  notes.push(`trames par minute : boucle ${parMinute(boucle)}, chanson A 1 / B 1 mesure ${parMinute(courte)}, A 3 / B 3 mesures ${parMinute(chanson)}`);
  verifier(boucle[1] === 0 && courte[1] === 0 && chanson[1] === 0, `aucune écriture vers le FM-1 (boucle ${boucle[1]}, chansons ${courte[1]} et ${chanson[1]})`);
  // le point « modifié » et l'historique, une fois dans A et une fois dans B
  const vu = [];
  for (const n of [40, 41]) {
    await page.jusqua((x) => window.fm1.ctx.karma.etat.pistes[0].pas[0]?.notes[0] === x, 20000, n);
    await attendre(600);
    vu.push(await etat());
  }
  verifier(vu.every((v) => !v.point && !v.modifie), `aucun faux « modifié » pendant la chanson (${vu.map((v) => v.point)})`);
  verifier(vu.every((v) => !v.annuler), `l’enchaînement n’ajoute rien à ⌘Z (${vu.map((v) => v.annuler)})`);
  // 25 s de chanson de plus : la copie automatique a eu deux fois le temps de passer (calme 5 s, écart 20 s)
  await attendre(25000);
  const pendant = await page.eval(() => window.__fichiers());
  verifier(pendant.every((f) => f.note === 49), `pendant la chanson, aucune copie d’une autre boucle (notes gardées : ${pendant.map((f) => f.note)})`);
  // Garder une version
  await page.jusqua(() => window.fm1.ctx.karma.etat.pistes[0].pas[0]?.notes[0] === 41, 20000);
  await page.eval(async () => { await window.fm1.ctx.sauvegardes.sauvegarder().catch(() => {}); });
  const gardees = await page.eval(() => window.__fichiers());
  verifier(gardees.every((f) => f.note === 49), `« Garder une version » ne garde pas la boucle B comme ta boucle (${gardees.map((f) => f.note)})`);
  notes.push(`message : ${await page.eval(() => document.getElementById('messages')?.lastElementChild?.textContent ?? '')}`);
  // un réglage tourné pendant B, arrêt, ⌘Z
  const reglage = (p) => page.eval((q) => Array.from(window.fm1.ctx.karma.etat.pistes[q].params).slice(5, 6)[0], p);
  await page.jusqua(() => window.fm1.ctx.karma.etat.pistes[0].pas[0]?.notes[0] === 40, 20000);
  await page.jusqua(() => window.fm1.ctx.karma.etat.pistes[0].pas[0]?.notes[0] === 41, 20000);
  const enB = await reglage(0);
  await page.eval(async (v) => {
    const t = window.fm1.ctx.tableau.transaction('Coupure');
    t.poser({ portee: 'piste', piste: 0, id: 5 }, v);
    await window.fm1.ctx.karma.vider();
    t.fin();
  }, enB === 30 ? 31 : 30);
  await attendre(200);
  const pile = (await etat()).annuler;
  await lire(false);
  await attendre(1500);
  const arret = await etat();
  verifier(!arret.joue && arret.note === 49, 'à l’arrêt ta boucle est revenue à l’écran');
  const avantZ = await reglage(0);
  const tout = () => page.eval(async () => (await window.fm1.ctx.karma.lireObjets({ objets: [0, 2, 3] })).map((o) => o.crc).join());
  const memoireAvant = await tout();
  await page.eval(async () => { await window.fm1.ctx.histoire.annuler(); await window.fm1.ctx.karma.vider(); });
  await attendre(600);
  verifier(await reglage(0) === avantZ && await tout() === memoireAvant && !pile, `⌘Z après l’arrêt n’écrit rien d’une boucle dans une autre (entrée « ${pile} »)`);
  // une copie juste suit d'elle-même après l'arrêt
  await page.jusqua(async () => { const d = window.fm1.ctx.sauvegardes.directe; return !d.enAttente && !d.enCours; }, 40000);
  const apres = await page.eval(() => window.__fichiers());
  verifier(apres.every((f) => f.note === 49), `après l’arrêt, les copies gardent ta boucle (${apres.map((f) => f.note)})`);

  /* ---- un changement fait à l'arrêt avant la chanson, ⌘Z pendant ---- */
  await page.eval(async () => {
    const t = window.fm1.ctx.tableau.transaction('Coupure');
    t.poser({ portee: 'piste', piste: 0, id: 5 }, 20);
    await window.fm1.ctx.karma.vider();
    t.fin();
  });
  await lire(true);
  await page.jusqua(() => window.fm1.ctx.karma.etat.pistes[0].pas[0]?.notes[0] === 40, 20000);
  await attendre(400);
  await page.eval(() => { window.__trames.length = 0; });
  await page.eval(async () => { await window.fm1.ctx.histoire.annuler(); });
  await attendre(600);
  verifier(await page.eval(() => window.__trames.filter(([c, n]) => c === 3 || (c === 31 && n > 2)).length) === 0, '⌘Z pendant la chanson n’écrit rien');
  await lire(false);
  await attendre(1500);
  await page.eval(async () => { await window.fm1.ctx.histoire.annuler(); await window.fm1.ctx.karma.vider(); });
  await attendre(400);
  verifier(await reglage(0) !== 20, `et à l’arrêt le même ⌘Z remet la valeur d’avant (${await reglage(0)})`);

  /* ---- WAV piste par piste en mode SONG ---- */
  // une texture faite de sons USR1 : le Mac ne peut pas la calculer, c'est le FM-1 qui joue
  await page.eval(async () => { const { karma } = window.fm1.ctx; karma.reglerGlobal(37, 7); karma.reglerGlobal(38, 40); await karma.vider(); });
  await attendre(400);
  await page.eval(() => { window.fm1.ctx.pont.simuler.essaiWav.passes.length = 0; window.fm1.ctx.pisteParPiste(); });
  await page.jusqua(() => document.querySelector('.wav-attente') === null && !window.fm1.ctx.wavEnSerie, 90000);
  await attendre(500);
  const wav = await page.eval(() => ({ passes: window.fm1.ctx.pont.simuler.essaiWav.passes.length, dit: document.getElementById('messages')?.lastElementChild?.textContent ?? '', muets: window.fm1.ctx.karma.etat.pistes.map((p) => p.muet) }));
  verifier(/SONG/.test(wav.dit) && wav.muets.every((m) => !m), `WAV piste par piste refusé en SONG, Mute rendus (${wav.passes} passage(s), « ${wav.dit} », ${wav.muets})`);
} catch (e) {
  rates.push(`exception : ${e.message}`);
} finally {
  const erreurs = page.erreurs.filter((e) => !/localStorage/.test(e));
  if (erreurs.length) notes.push(`console : ${erreurs.slice(0, 4).join(' | ')}`);
  await page.fermer();
}
for (const n of notes) console.log(`  · ${n}`);
for (const r of rates) console.log(`  ✗ ${r}`);
console.log(`${ok} réussis, ${rates.length} ratés`);
process.exit(rates.length ? 1 : 0);
