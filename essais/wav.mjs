// « Enregistrer le son » : le bouton, le menu, « Ce que je joue », « Piste par piste » (Mute posés puis remis, boucles,
// annulation, arrêt en route, débranchement), les tailles. Contre le jumeau, jamais la vraie machine ; les fichiers
// eux-mêmes sont essayés par essais/wav-fichiers.swift.
//   node essais/wav.mjs [dossier de captures]
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { ouvrir } from './navigateur.mjs';

let ok = 0;
let ko = 0;
const verifier = (quoi, vrai, detail = '') => {
  if (vrai) ok++;
  else { ko++; console.log(`✗   ${quoi} ${detail}`); }
};
const attendre = (ms) => new Promise((r) => setTimeout(r, ms));
const captures = process.argv[2];
if (captures) await mkdir(captures, { recursive: true });
const base = '?jumeau&sauvegarde=/reference.json';
const page = await ouvrir({ largeur: 1440, hauteur: 900 });

const pret = () => page.jusqua(() => window.fm1.ctx.karma.etat.pret);
const aller = async (requete = '') => { await page.aller(base + requete); await pret(); await attendre(600); };
const vitesse = (v) => page.eval((x) => { window.fm1.ctx.pont.simuler.essaiWav.vitesse = x; }, v);
const passes = () => page.eval(() => window.fm1.ctx.pont.simuler.essaiWav.passes);
const messages = () => page.eval(() => document.querySelector('#messages')?.innerText ?? '');
const vider = () => page.eval(() => document.querySelectorAll('#messages .message').forEach((m) => m.remove()));
const bouton = () => page.eval(() => { const b = document.querySelector('.wav-bouton'); return { texte: b.textContent.trim(), actif: b.classList.contains('actif'), couleur: getComputedStyle(b).color }; });
const ouvrirMenu = async () => { await page.clic('.wav-bouton'); await attendre(300); };
const menu = () => page.eval(() => {
  const d = document.querySelector('.menu-wav');
  const q = d.getBoundingClientRect();
  return { ouvert: d.matches(':popover-open'), texte: d.innerText, deborde: d.scrollHeight - d.clientHeight, gauche: q.left, droite: q.right, bas: q.bottom, l: innerWidth, h: innerHeight,
    direct: document.querySelector('.wav-direct').getAttribute('aria-disabled'), serie: document.querySelector('.wav-serie').getAttribute('aria-disabled') };
});
const muets = () => page.eval(() => window.fm1.ctx.karma.etat.pistes.map((p) => p.muet));
const muetsMachine = () => page.eval(async () => { const r = await window.fm1.ctx.pont.jumeau.sysex(27, []); return [0, 1, 2, 3].map((t) => r[2 + t * 6 + 4] === 1); });
const historique = () => page.eval(() => window.fm1.ctx.histoire.peutAnnuler);
const boite = () => page.eval(() => document.querySelector('.wav-attente[open] h2')?.textContent ?? null);
const finSerie = () => page.jusqua(() => !document.querySelector('.wav-attente') && !window.fm1.ctx.wavEnSerie, 30000);
const boucles = (n) => page.eval((v) => document.querySelector(`.wav-boucles input[value="${v}"]`).click(), n);
const egal = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const jargon = /stems|ioproc|wav\.|sysex|buffer/i;

try {
  await aller('');
  verifier('le bouton « WAV » est dans la barre, après « Page blanche »', await page.eval(() => document.querySelector('.wav-ici').previousElementSibling?.classList.contains('morceaux-ici')) && (await bouton()).texte === 'WAV');
  await ouvrirMenu();
  let mu = await menu();
  for (const t of ['Enregistrer le son (WAV)', 'Ce que je joue', 'jusqu’à ce que tu arrêtes', 'Piste par piste', 'plus le mix', 'Boucles', 'environ', 'Dernières prises', '2027-01-03 18h05.wav', '1:14', 'Montrer dans le Finder']) verifier(`menu : ${t}`, mu.texte.toLowerCase().includes(t.toLowerCase()));
  verifier('le seul mot technique est le nom du réglage du FM-1', !jargon.test(mu.texte.replace('sur STEMS', '').replace(/\.wav\b/g, '')), mu.texte);
  verifier('les deux façons sont actives', mu.direct === null && mu.serie === null);
  if (captures) {
    for (const [l, h] of [[2560, 1308], [1440, 900], [1280, 800]]) {
      await page.taille(l, h);
      mu = await menu();
      verifier(`${l}x${h} : le menu tient dans l'écran sans défiler`, mu.ouvert && mu.gauche >= 0 && mu.droite <= mu.l && mu.bas <= mu.h && mu.deborde <= 0, JSON.stringify({ ...mu, texte: '' }));
      await page.capture(join(captures, `${l}x${h}-menu.png`));
    }
    await page.taille(1440, 900);
  }
  await page.clic('.wav-prises button');
  verifier('« Montrer dans le Finder » nomme la prise', await page.eval(() => window.fm1.ctx.pont.simuler.essaiWav.montre) === '2027-01-03 18h05.wav');

  /* ---- ce que je joue ---- */
  await vitesse(8);
  await page.clic('.wav-direct');
  await attendre(1700);
  let b = await bouton();
  verifier('pendant la prise : « ■ 0:12 » en rouge', b.actif && /^■ 0:\d\d$/.test(b.texte) && b.couleur === 'rgb(255, 44, 52)', JSON.stringify(b));
  verifier('le menu est refermé, on peut jouer', !(await menu()).ouvert && await page.eval(() => !document.querySelector('dialog[open]')));
  if (captures) {
    for (const [l, h] of [[2560, 1308], [1440, 900], [1280, 800]]) {
      await page.taille(l, h);
      await page.capture(join(captures, `${l}x${h}-enregistre.png`));
    }
    await page.taille(1440, 900);
  }
  await page.clic('.wav-bouton');
  await attendre(500);
  b = await bouton();
  let msg = await messages();
  verifier('un clic arrête : le bouton redit « WAV », sans ouvrir le menu', !b.actif && b.texte === 'WAV' && !(await menu()).ouvert, JSON.stringify(b));
  verifier('à la fin : nom, durée, « Montrer »', /Enregistré : \d{4}-\d\d-\d\d \d\dh\d\d\.wav \(0:\d\d\)\./.test(msg) && msg.includes('Montrer'), msg);
  await vider();

  /* ---- refus et pannes ---- */
  await page.eval(() => { window.fm1.ctx.pont.simuler.essaiWav.refus = 'Micro refusé : autorise KarMAC - FM1 dans Réglages Système > Confidentialité > Micro, puis recommence.'; });
  await ouvrirMenu();
  await page.clic('.wav-direct');
  await attendre(300);
  verifier('micro refusé : une phrase, rien ne démarre', (await messages()).includes('Micro refusé') && !(await bouton()).actif);
  await page.eval(() => { window.fm1.ctx.pont.simuler.essaiWav.refus = ''; });
  await vider();
  await ouvrirMenu();
  await page.clic('.wav-direct');
  await attendre(400);
  await page.eval(() => window.fm1.ctx.pont.simuler.brancher(false));
  await attendre(600);
  verifier('débranché en jouant : la prise est gardée et le message le dit', /Enregistré : .*débranché/.test(await messages()) && !(await bouton()).actif, await messages());

  /* ---- piste par piste ---- */
  await aller('');
  await vitesse(4);
  // le Mute d'avant : la piste 2 est coupée par l'utilisateur, elle n'a pas de fichier et le reste après
  await page.eval(async () => { const { karma } = window.fm1.ctx; await karma.mixer(1, { muet: true }); await karma.vider(); });
  const avant = await muets();
  const annulable = await historique();
  const attendues = await page.eval(() => {
    const { karma } = window.fm1.ctx;
    return [0, 1, 2, 3].filter((t) => !karma.etat.pistes[t].muet && karma.etat.pistes[t].pas.slice(0, karma.etat.pistes[t].params[29] || 16).some((x) => (t === 3 ? x.voies.some((v) => v.actif) : x.temps === 'note' && x.notes.length)));
  });
  verifier('la sauvegarde de référence a au moins deux pistes à jouer', attendues.length >= 2, JSON.stringify(attendues));
  await ouvrirMenu();
  await boucles(1);
  const durees = [];
  for (const n of [1, 8]) { await boucles(n); await attendre(100); durees.push(await page.eval(() => document.querySelector('.wav-duree').textContent)); }
  verifier('la durée totale est prévue et suit les boucles', durees[0] !== durees[1] && /\d:\d\d environ/.test(durees[0]), durees.join(' / '));
  await boucles(1);
  await page.clic('.wav-serie');
  await attendre(400);
  verifier('on voit où on en est', /^Passage 1 sur \d : piste \d, /.test(await boite() ?? ''), await boite());
  await page.frapper('z', { modifiers: 4 });
  verifier('⌘Z et Espace ne font rien pendant la prise', await page.eval(() => Boolean(document.querySelector('.wav-attente[open]'))));
  if (captures) await page.capture(join(captures, '1440x900-piste-par-piste.png'));
  await finSerie();
  await attendre(400);
  let p = await passes();
  verifier('une passe par piste qui a à jouer, puis le mix', p.length === attendues.length + 1 && p.at(-1).nom === 'Mix', JSON.stringify(p.map((x) => x.nom)));
  verifier('chaque passe ne laisse que sa piste', p.slice(0, -1).every((x, i) => egal(x.muets, [0, 1, 2, 3].map((t) => t !== attendues[i]))), JSON.stringify(p.map((x) => x.muets)));
  verifier('le mix joue avec les Mute d’avant', egal(p.at(-1).muets, avant), JSON.stringify(p.at(-1).muets));
  verifier('toutes les passes : même longueur, lecture lancée, Synchro allumée', new Set(p.map((x) => x.impulsions)).size === 1 && p[0].impulsions > 0 && p.every((x) => x.joue && x.synchro), JSON.stringify(p));
  verifier('les Mute sont remis (écran et machine)', egal(await muets(), avant) && egal(await muetsMachine(), avant), JSON.stringify([await muets(), await muetsMachine(), avant]));
  verifier('rien de plus dans ⌘Z', await historique() === annulable);
  verifier('Synchro rendue, lecture arrêtée', await page.eval(() => { let e; window.fm1.ctx.pont.sur('etat', (x) => { e = x; })(); return !e.tempo.synchro && !window.fm1.ctx.karma.etat.transport.joue; }));
  msg = await messages();
  verifier('message final avec « Montrer »', /Enregistré : .+ \(0:\d\d\)\./.test(msg) && msg.includes('Montrer'), msg);
  await ouvrirMenu();
  await boucles(2);
  await page.clic('.wav-serie');
  await finSerie();
  const p2 = await passes();
  verifier('deux boucles : deux fois plus long', p2.at(-1).impulsions === 2 * p[0].impulsions, `${p[0].impulsions} ${p2.at(-1).impulsions}`);
  await vider();

  /* ---- annuler au milieu, avec Mute remis ---- */
  await aller('');
  await vitesse(1);
  const avant3 = await muets();
  await ouvrirMenu();
  await page.clic('.wav-serie');
  await page.jusqua(() => window.fm1.ctx.pont.simuler.essaiWav.passes.length >= 1);
  await attendre(300);
  verifier('au milieu : des pistes sont bien coupées', !egal(await muets(), avant3));
  await page.clic('.wav-annuler');
  await finSerie();
  await attendre(400);
  verifier('annulé : Mute remis (écran et machine), lecture arrêtée', egal(await muets(), avant3) && egal(await muetsMachine(), avant3) && await page.eval(() => !window.fm1.ctx.karma.etat.transport.joue), JSON.stringify(await muets()));
  verifier('annulé : dit, aucun fichier annoncé', (await messages()).includes('annulé') && !(await messages()).includes('Enregistré :'), await messages());
  await ouvrirMenu();
  verifier('annulé : aucune prise de plus', !(await menu()).texte.includes(new Date().toLocaleString('sv-SE').slice(0, 10) + ' '));
  await page.frapper('Escape');
  await vider();

  /* ---- coupé en route (disque plein, fermeture de l'appli, veille) : les passages finis sont gardés ---- */
  for (const raison of ['Le disque est presque plein.', 'L’appli s’est fermée.']) {
    await aller('');
    await vitesse(2);
    await ouvrirMenu();
    await page.clic('.wav-serie');
    await page.jusqua(() => window.fm1.ctx.pont.simuler.essaiWav.passes.length >= 2);
    await page.eval((r) => window.fm1.ctx.pont.simuler.wavCouper(r), raison);
    await finSerie();
    await attendre(400);
    msg = await messages();
    verifier(`${raison} le premier passage est gardé, et c’est dit`, msg.includes('Enregistré :') && msg.includes(`${raison} Seul le premier passage est gardé.`), msg);
    verifier(`${raison} Mute remis, lecture arrêtée`, egal(await muets(), [false, false, false, false]) && egal(await muetsMachine(), [false, false, false, false]) && await page.eval(() => !window.fm1.ctx.karma.etat.transport.joue));
  }
  await aller('');
  await vitesse(1);
  await ouvrirMenu();
  await page.clic('.wav-serie');
  await page.jusqua(() => window.fm1.ctx.pont.simuler.essaiWav.passes.length >= 1);
  await page.eval(() => window.fm1.ctx.pont.simuler.wavCouper('L’appli s’est fermée.'));
  await finSerie();
  verifier('coupé pendant le premier passage : rien à garder, dit, Mute remis', (await messages()).includes('L’appli s’est fermée.') && !(await messages()).includes('Enregistré :') && egal(await muets(), [false, false, false, false]), await messages());
  await vider();

  /* ---- débranché au milieu : les Mute sont remis au retour ---- */
  await aller('');
  await vitesse(1);
  await ouvrirMenu();
  await page.clic('.wav-serie');
  await page.jusqua(() => window.fm1.ctx.pont.simuler.essaiWav.passes.length >= 1);
  await attendre(400);
  await page.eval(() => window.fm1.ctx.pont.simuler.brancher(false));
  await finSerie();
  verifier('débranché : les Mute à remettre sont notés', await page.eval(() => Boolean(localStorage.getItem('fm1.wav-mutes'))));
  verifier('débranché : Synchro, allumée pour la série, est rendue', await page.jusqua(() => [...document.querySelectorAll('.barre button')].find((b) => b.textContent.trim() === 'Synchro')?.getAttribute('aria-pressed') === 'false', 3000).then(() => true, () => false));      // l'écran suit un instant après
  await page.eval(() => window.fm1.ctx.pont.simuler.brancher(true));
  await page.jusqua(() => !localStorage.getItem('fm1.wav-mutes'), 30000);
  await attendre(500);
  verifier('rebranché : les Mute sont remis', egal(await muets(), [false, false, false, false]) && egal(await muetsMachine(), [false, false, false, false]), JSON.stringify(await muetsMachine()));
  await vider();

  /* ---- grisé et dit pourquoi ---- */
  await page.aller('?jumeau'); await pret(); await attendre(600);
  await ouvrirMenu();
  mu = await menu();
  verifier('séquence vide : « Piste par piste » grisé, et dit pourquoi', mu.serie === 'true' && mu.texte.includes('La séquence est vide') && mu.direct === null, mu.texte);
  await aller('&scenario=stems');
  await ouvrirMenu();
  mu = await menu();
  verifier('STEMS : un fichier par piste en jouant ; « Piste par piste » grisé et dit pourquoi', mu.serie === 'true' && mu.texte.includes('sépare déjà les pistes') && mu.texte.includes('Un fichier par piste, plus le mix.'), mu.texte);
  await aller('&scenario=deconnecte').catch(() => {});
  await page.aller('?jumeau&scenario=deconnecte'); await attendre(600);
  await ouvrirMenu();
  mu = await menu();
  verifier('sans FM-1 : les deux grisés, « Branche le FM-1. »', mu.direct === 'true' && mu.serie === 'true' && mu.texte.includes('Branche le FM-1.'), mu.texte);

  verifier('aucune erreur dans la console', !page.erreurs.length, page.erreurs.join(' | '));
} finally {
  await page.fermer();
}
console.log(`wav : ${ok} / ${ok + ko}`);
if (ko) process.exitCode = 1;
