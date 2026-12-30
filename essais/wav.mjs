// « Enregistrer le son » : le bouton, le menu, « Ce que je joue », « La chanson, d'un coup » (secondes avant et après,
// texture, avancement, annulation, refus, dossier), « Piste par piste » calculée, puis jouée par le FM-1 (Mute posés puis remis, boucles, annulation, arrêt
// en route, débranchement), les tailles. Contre le jumeau, jamais la vraie machine ; le son calculé est essayé par
// essais/rendu.mjs, les fichiers eux-mêmes par essais/wav-fichiers.swift.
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
  for (const t of ['Enregistrer le son (WAV)', 'Ce que je joue', 'jusqu’à ce que tu arrêtes', 'La chanson, d’un coup', 'Le FM-1 ne joue pas', 'Avant', 'Après', 'Piste par piste', 'et le mix', 'Boucles', 'ou plus', 'Dernières prises', '2027-01-03 18h05.wav', '1:14', 'Montrer dans le Finder', 'Enregistrés dans ~/Music/FM-1/Enregistrements', 'Changer…']) verifier(`menu : ${t}`, mu.texte.toLowerCase().includes(t.toLowerCase()));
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

  /* ---- la chanson, d'un coup ---- */
  const calcul = () => page.eval(() => window.fm1.ctx.pont.simuler.essaiWav.calcul);
  const chanson = () => page.eval(() => {
    const q = (s) => document.querySelector(s);
    return { grise: q('.wav-chanson').getAttribute('aria-disabled'), duree: q('.wav-total').textContent, dit: q('.wav-dit-blancs').textContent, pourquoi: q('.wav-chanson + p').textContent, choix: [...document.querySelectorAll('.wav-blancs :checked')].map((r) => Number(r.value)), fige: q('.wav-avant').disabled };
  });
  const blanc = (cote, s) => page.eval((c, v) => document.querySelector(`.wav-${c} input[value="${v}"]`).click(), cote, s);
  const lue = () => page.jusqua(() => document.querySelector('.wav-total').textContent.includes(':'));
  const finCalcul = () => page.jusqua(() => !document.querySelector('.wav-attente') && !window.fm1.ctx.wavEnSerie, 40000);
  const secondesDe = (t) => { const [m, s] = /(\d+):(\d\d)/.exec(t).slice(1).map(Number); return 60 * m + s; };
  const globalMachine = (id) => page.eval(async (n) => { const r = await window.fm1.ctx.pont.jumeau.sysex(2, [1, n]); return r[2] + r[3] * 128 - 8192; }, id);
  const modeWav = () => page.eval(() => { let e; window.fm1.ctx.pont.sur('etat', (x) => { e = x; })(); return e.wav.mode; });
  const ecrireOrdre = (blocs) => page.eval(async (b) => { const m = await import('/chanson.js'); return m.ecrireOrdre(window.fm1.ctx.karma, { recommencer: false, blocs: b }); }, blocs);

  await aller('');
  await page.eval(() => localStorage.clear());
  await aller('');
  await ecrireOrdre([{ partie: 1, mesures: 2 }, { partie: 1, mesures: 2 }]);
  await ouvrirMenu();
  await lue();
  let c = await chanson();
  const seule = secondesDe(c.duree);
  verifier('au départ : aucune seconde en plus, la durée est lue, l’absence de texture est dite', egal(c.choix, [0, 0]) && /environ$/.test(c.duree) && c.grise === null && c.dit.includes('rien ne sonne'), JSON.stringify(c));
  await blanc('avant', 5);
  await blanc('apres', 10);
  c = await chanson();
  verifier('Avant 5 s, Après 10 s : la durée totale suit', Math.abs(secondesDe(c.duree) - seule - 15) <= 1 && !c.duree.includes('environ'), `${seule} ${c.duree}`);
  await page.eval(async () => { const { karma } = window.fm1.ctx; karma.reglerGlobal(37, 3); await karma.vider(); });
  await page.jusqua(() => /on entend la pluie/.test(document.querySelector('.wav-dit-blancs').textContent));
  c = await chanson();
  verifier('la texture du moment est nommée, et ce qu’a la chanson aussi', c.dit === 'Avant et après, on entend la pluie. Pendant la chanson : pas de texture.', c.dit);
  if (captures) {
    for (const [l, h] of [[2560, 1308], [1440, 900], [1280, 800]]) {
      await page.taille(l, h);
      mu = await menu();
      verifier(`${l}x${h} : le menu tient encore, avec sa phrase la plus longue`, mu.bas <= mu.h && mu.deborde <= 0, JSON.stringify({ ...mu, texte: '' }));
      await page.capture(join(captures, `${l}x${h}-chanson.png`));
    }
    await page.taille(1440, 900);
  }
  await aller('');
  await ouvrirMenu();
  verifier('les secondes choisies sont retenues', egal((await chanson()).choix, [5, 10]));

  // en lecture : la durée attend l'arrêt, et le bouton arrête d'abord
  await page.eval(async () => { const { karma } = window.fm1.ctx; karma.reglerGlobal(37, 3); karma.reglerGlobal(38, 24); await karma.vider(); });
  await ecrireOrdre([{ partie: 1, mesures: 2 }, { partie: 1, mesures: 2 }]);
  await page.eval(() => window.fm1.ctx.lecture.basculer());
  await page.jusqua(() => window.fm1.ctx.karma.etat.transport.joue);
  const choisieMachine = () => page.eval(async () => (await window.fm1.ctx.pont.jumeau.sysex(27, []))[0]);
  const [avantMute, annulables, choisie] = [await muets(), await historique(), await choisieMachine()];
  await vitesse(0.2);
  await page.clic('.wav-chanson');
  await page.eval(() => { window.parts = []; window.jouait = 0; window.guet = setInterval(() => { const b = document.querySelector('.wav-attente progress'); if (b?.hasAttribute('value')) { parts.push(b.value); if (window.fm1.ctx.karma.etat.transport.joue) window.jouait++; } }, 15); });
  verifier('une fenêtre d’attente, le menu refermé', await boite() !== null && !(await menu()).ouvert);
  await page.jusqua(() => window.fm1.ctx.pont.simuler.essaiWav.calcul?.recues > 0, 20000);
  verifier('le pont est en mode « calcul »', await modeWav() === 'calcul');
  if (captures) await page.capture(join(captures, '1440x900-chanson-calcul.png'));
  await finCalcul();
  await attendre(300);
  c = await calcul();
  const parts = await page.eval(() => { clearInterval(window.guet); return window.parts; });
  verifier('tout le son est passé, par blocs de quelques centaines de Ko', c.fini && c.recues === c.trames && c.taux === 44100 && c.canaux === 2 && c.bloc > 100e3 && c.bloc < 400e3, JSON.stringify(c));
  verifier('la longueur du fichier est celle annoncée', Math.abs(c.trames / c.taux - seule - 15) <= 1, `${c.trames / c.taux} ${seule}`);
  verifier('on entend la pluie avant, puis la chanson', c.tete > 50 && c.crete > 4 * c.tete, `${c.tete} ${c.crete}`);
  verifier('l’avancement monte sans reculer', parts.length > 5 && parts.every((x, i) => !i || x >= parts[i - 1]) && parts.at(-1) > 0.8, parts.join());
  verifier('le FM-1 ne joue pas pendant ce temps', await page.eval(() => window.jouait) === 0 && await page.eval(() => !window.fm1.ctx.karma.etat.transport.joue));
  verifier('rien n’a changé sur le FM-1 : texture, Synchro, Mute, piste choisie, ⌘Z', await choisieMachine() === choisie && await globalMachine(42) === 0 && await globalMachine(37) === 3 && await globalMachine(13) === 0 && egal(await muets(), avantMute) && await historique() === annulables, JSON.stringify([await globalMachine(42), await globalMachine(37), await globalMachine(13)]));
  msg = await messages();
  verifier('sans chanson connue : « Chanson », avec « Montrer »', /Enregistré : Chanson\.wav \(\d:\d\d\)\./.test(msg) && msg.includes('Montrer'), msg);
  await vider();

  // le nom de la chanson en cours ; débranché après la lecture : le Mac a déjà tout
  const AVIS = 'Le disque « X » n’est pas branché : l’enregistrement est dans Musique > FM-1 > Enregistrements.';
  await page.eval((a) => { window.fm1.ctx.pont.simuler.essaiWav.avisCalcul = a; }, AVIS);
  await page.eval(() => localStorage.setItem('fm1.chanson', JSON.stringify({ nom: 'x.fm1chanson.json', titre: 'Essai du soir' })));
  await ouvrirMenu();
  await page.clic('.wav-chanson');
  await page.jusqua(() => window.fm1.ctx.pont.simuler.essaiWav.calcul?.nom === 'Essai du soir', 20000);
  await page.eval(() => window.fm1.ctx.pont.simuler.brancher(false));
  await finCalcul();
  await attendre(300);
  verifier('le fichier porte le nom de la chanson ; débranché en route, il est fini quand même', (await messages()).includes('Enregistré : Essai du soir.wav'), await messages());
  verifier('ce que l’appli ajoute (disque débranché) est dit', (await messages()).includes(AVIS), await messages());
  await page.eval(() => window.fm1.ctx.pont.simuler.brancher(true));
  await pret();
  await attendre(600);
  await vider();

  // annuler pendant le calcul
  await vitesse(0.01);
  await ouvrirMenu();
  await page.clic('.wav-chanson');
  await page.jusqua(() => window.fm1.ctx.pont.simuler.essaiWav.calcul?.fini === false && window.fm1.ctx.pont.simuler.essaiWav.calcul.recues > 0, 20000);
  await page.clic('.wav-annuler');
  await finCalcul();
  const recues = (await calcul()).recues;
  await attendre(900);
  verifier('annulé : dit, rien n’est gardé, plus rien n’arrive', (await messages()).includes('Annulé') && !(await messages()).includes('Enregistré :') && await modeWav() === null && !(await calcul()).fini && (await calcul()).recues - recues <= 65536, await messages());
  await ouvrirMenu();
  verifier('annulé : aucune prise de plus, on peut recommencer', !(await menu()).texte.includes('Essai du soir (2)') && (await chanson()).grise === null);
  await page.frapper('Escape');
  await vider();
  // annuler pendant la lecture du FM-1
  await ouvrirMenu();
  await page.clic('.wav-chanson');
  await attendre(150);
  await page.clic('.wav-annuler');
  await finCalcul();
  verifier('annulé pendant la lecture du FM-1 : pareil', (await messages()).includes('Annulé') && await modeWav() === null);
  await vider();

  // une panne de l'appli
  await vitesse(4);
  await page.eval(() => { window.fm1.ctx.pont.simuler.essaiWav.panneBloc = 'Le disque est plein.'; });
  await ouvrirMenu();
  await page.clic('.wav-chanson');
  await finCalcul();
  verifier('disque plein : dit, rien n’est gardé', (await messages()).includes('Le disque est plein.') && !(await messages()).includes('Enregistré :') && await modeWav() === null, await messages());
  await page.eval(() => { window.fm1.ctx.pont.simuler.essaiWav.panneBloc = ''; });
  await vider();

  // les refus
  const refus = async (quoi, attendu) => { const x = await chanson(); verifier(quoi, x.grise === 'true' && x.fige && x.pourquoi.includes(attendu), JSON.stringify(x)); };
  await ecrireOrdre([{ partie: 1, mesures: 2 }, { partie: 4, mesures: 2 }]);
  const pleines = await page.eval(() => window.fm1.ctx.karma.etat.projets.map(Boolean));
  if (pleines[3]) await page.eval(async () => { const m = await import('/morceaux.js'); await m.ecrirePartie(window.fm1.ctx.karma, 4, { len: 0, crc: 0, data: '' }); });
  await ouvrirMenu();
  await page.jusqua(() => /vide/.test(document.querySelector('.wav-chanson + p').textContent));
  await refus('une boucle vide dans l’ordre : grisé, et laquelle', 'D est vide. Remplis-la ou enlève-la de l’ordre, dans Chanson.');
  if (captures) await page.capture(join(captures, '1440x900-chanson-vide.png'));
  await page.clic('.wav-chanson');
  await attendre(200);
  verifier('grisé : le clic ne lance rien', await boite() === null);
  await ecrireOrdre([{ partie: 1, mesures: 2 }]);
  await page.jusqua(() => document.querySelector('.wav-chanson').getAttribute('aria-disabled') === null);
  await page.eval(() => window.fm1.ctx.pont.simuler.temoin({ texte: 'x', date: new Date(0).toISOString(), ecrits: [], etat: 'en cours' }));
  await refus('une écriture en cours', 'Une écriture dans le FM-1 n’est pas finie.');
  await page.eval(() => window.fm1.ctx.pont.simuler.temoin(null));
  await ecrireOrdre(Array.from({ length: 16 }, () => ({ partie: 1, mesures: 64 })));
  await page.eval(() => window.fm1.ctx.karma.reglerGlobal(0, 60));
  await page.jusqua(() => /longue/.test(document.querySelector('.wav-chanson + p').textContent));
  await refus('plus d’une heure', 'La chanson est trop longue : une heure au plus.');
  await ecrireOrdre([{ partie: 1, mesures: 2 }]);
  await page.jusqua(() => document.querySelector('.wav-chanson').getAttribute('aria-disabled') === null);
  await page.eval(() => window.fm1.ctx.pont.appeler('wav.serie.debut'));
  await refus('un enregistrement en cours', 'Un enregistrement est en cours.');
  await page.eval(() => window.fm1.ctx.pont.appeler('wav.annuler'));
  await page.eval(() => { const { machine } = window.fm1.ctx.karma.etat; window.vraie = machine.version; machine.version = 'FELUCCA KARMA 3.3'; window.fm1.ctx.pont.simuler.temoin(null); });
  await refus('une version de KARMA sans copie', 'Pas encore possible avec KARMA 3.3.');
  await page.eval(() => { window.fm1.ctx.karma.etat.machine.version = window.vraie; window.fm1.ctx.pont.simuler.temoin(null); });

  /* ---- le dossier ---- */
  await page.clic('.wav-changer');
  await attendre(300);
  verifier('« Changer… » : le nouveau dossier est dit et montré', (await messages()).includes('dans ~/Music/Essais') && (await menu()).texte.includes('Enregistrés dans ~/Music/Essais'), await messages());
  await vider();
  await page.eval(() => { window.fm1.ctx.pont.simuler.essaiWav.choix = null; });
  if (!(await menu()).ouvert) await ouvrirMenu();
  await page.clic('.wav-changer');
  await attendre(300);
  verifier('panneau annulé : rien ne change, rien n’est dit', !(await messages()).includes('vont maintenant') && (await menu()).texte.includes('~/Music/Essais'));

  /* ---- piste par piste, calculée par le Mac ---- */
  await aller('');
  await page.eval(() => localStorage.clear());
  await aller('');
  await vitesse(20);
  const parPiste = () => page.eval(() => ({ grise: document.querySelector('.wav-serie').getAttribute('aria-disabled'), dit: document.querySelector('.wav-serie + p').textContent, duree: document.querySelector('.wav-duree').textContent, fige: document.querySelector('.wav-boucles').disabled }));
  const regler = (fait) => page.eval(fait);
  await regler(async () => { const { karma } = window.fm1.ctx; karma.mixer(1, { muet: true }); karma.reglerGlobal(37, 3); karma.reglerGlobal(38, 40); await karma.vider(); });
  const aFaire = await page.eval(() => {
    const { karma } = window.fm1.ctx;
    const nom = (m) => m[0] + m.slice(1).toLowerCase();
    return [0, 1, 2, 3].filter((t) => !karma.etat.pistes[t].muet && karma.etat.pistes[t].pas.slice(0, karma.etat.pistes[t].params[29] || 16).some((x) => (t === 3 ? x.voies.some((v) => v.actif) : x.temps === 'note' && x.notes.length)))
      .map((t) => `${t + 1} ${t === 3 ? 'Batterie' : nom(karma.etat.pistes[t].nomMoteur)}`);
  });
  await ouvrirMenu();
  let pp = await parPiste();
  verifier('dit ce qui sera fait, la pluie à part', pp.dit === 'Le Mac calcule un fichier par piste, un pour la pluie, et le mix. Le FM-1 ne joue pas.' && pp.grise === null, JSON.stringify(pp));
  await boucles(1);
  await attendre(100);
  const unTour = secondesDe((await parPiste()).duree);
  await boucles(8);
  await attendre(100);
  pp = await parPiste();
  verifier('la durée d’un fichier suit les boucles', / ou plus$/.test(pp.duree) && Math.abs(secondesDe(pp.duree) - 8 * unTour) <= 4, `${unTour} ${pp.duree}`);
  await boucles(2);
  const [mutesAvant, zAvant, pisteAvant] = [await muets(), await historique(), await choisieMachine()];
  await page.eval(() => { window.jouait = 0; window.guet = setInterval(() => { if (window.fm1.ctx.karma.etat.transport.joue || window.fm1.ctx.pont.simuler.essaiWav.passes?.length) window.jouait++; }, 10); });
  await page.clic('.wav-serie');
  verifier('une fenêtre d’attente, le menu refermé', await boite() !== null && !(await menu()).ouvert);
  await finCalcul();
  await attendre(300);
  c = await calcul();
  verifier('un fichier par piste qui joue, la texture, le mix', egal(c.voies, [...aFaire, 'Texture', 'Mix']) && aFaire.length >= 2, `${JSON.stringify(c.voies)} ${JSON.stringify(aFaire)}`);
  verifier('tout le son est passé, à la longueur annoncée', c.fini && c.recues === c.trames && c.trames / c.voies.length / c.taux >= 2 * unTour - 1 && c.trames / c.voies.length / c.taux < 2 * unTour + 12, JSON.stringify(c));
  msg = await messages();
  verifier('sans chanson en cours, le dossier porte la date ; message et « Montrer »', /Enregistré : \d{4}-\d\d-\d\d \d\dh\d\d.* \(\d:\d\d\)\./.test(msg) && msg.includes('Montrer'), msg);
  verifier('le FM-1 n’a rien joué et n’a pas bougé', await page.eval(() => { clearInterval(window.guet); return window.jouait; }) === 0 && egal(await muets(), mutesAvant) && egal(await muetsMachine(), mutesAvant) && await historique() === zAvant && await choisieMachine() === pisteAvant && await globalMachine(37) === 3 && await globalMachine(13) === 0);
  await vider();
  await page.eval(() => localStorage.setItem('fm1.chanson', JSON.stringify({ nom: 'Essai.fm1chanson.json', titre: 'Essai du soir' })));
  await ouvrirMenu();
  await page.clic('.wav-serie');
  await finCalcul();
  await attendre(300);
  verifier('avec une chanson en cours, le dossier porte son titre', (await messages()).includes('Enregistré : Essai du soir - pistes ('), await messages());
  await vider();
  await regler(async () => { const { karma } = window.fm1.ctx; karma.reglerGlobal(37, 0); karma.reglerGlobal(27, 20); await karma.vider(); });
  await ouvrirMenu();
  verifier('sans texture, le bruit de Dust a son fichier', (await parPiste()).dit.includes('un pour le bruit de Dust,'), (await parPiste()).dit);
  await regler(async () => { const { karma } = window.fm1.ctx; karma.reglerGlobal(27, 0); await karma.vider(); });
  await attendre(100);
  verifier('ni texture ni Dust : les pistes et le mix', (await parPiste()).dit.startsWith('Le Mac calcule un fichier par piste, et le mix.'), (await parPiste()).dit);
  // annuler ; un bloc refusé
  await vitesse(0.05);
  await page.clic('.wav-serie');
  await page.jusqua(() => window.fm1.ctx.pont.simuler.essaiWav.calcul?.fini === false && window.fm1.ctx.pont.simuler.essaiWav.calcul.recues > 0, 20000);
  await page.clic('.wav-annuler');
  await finCalcul();
  await attendre(200);
  verifier('annulé : dit, rien n’est gardé', (await messages()).includes('Annulé. Aucun fichier') && await modeWav() === null && !(await calcul()).fini, await messages());
  await vider();
  await vitesse(20);
  await page.eval(() => { window.fm1.ctx.pont.simuler.essaiWav.panneBloc = 'Le disque est plein.'; });
  await ouvrirMenu();
  await page.clic('.wav-serie');
  await finCalcul();
  await attendre(200);
  verifier('disque plein : dit, rien d’annoncé', (await messages()).includes('Le disque est plein.') && !(await messages()).includes('Enregistré :'), await messages());
  await page.eval(() => { window.fm1.ctx.pont.simuler.essaiWav.panneBloc = null; });
  await vider();
  // en lecture : elle s'arrête d'abord
  await page.eval(() => window.fm1.ctx.lecture.basculer());
  await page.jusqua(() => window.fm1.ctx.karma.etat.transport.joue);
  await ouvrirMenu();
  await page.clic('.wav-serie');
  await finCalcul();
  await attendre(200);
  verifier('en lecture : elle s’arrête, puis les fichiers sont faits', (await calcul()).fini && await page.eval(() => !window.fm1.ctx.karma.etat.transport.joue) && (await messages()).includes('Enregistré :'), await messages());
  await vider();
  // trop long : le nombre de boucles reste au choix ; sons USR : le FM-1 joue
  await regler(async () => { const { karma } = window.fm1.ctx; karma.reglerGlobal(0, 40); for (const t of [0, 1, 2, 3]) { karma.regler(t, 29, 64); karma.regler(t, 30, 8); } await karma.vider(); });
  await ouvrirMenu();
  await boucles(8);
  await attendre(100);
  pp = await parPiste();
  verifier('plus d’une heure : refusé, et on peut choisir moins de boucles', pp.grise === 'true' && pp.dit.includes('trop longue') && !pp.fige, JSON.stringify(pp));
  await regler(async () => { const { karma } = window.fm1.ctx; karma.reglerGlobal(37, 7); karma.reglerGlobal(38, 40); await karma.vider(); });
  await attendre(100);
  pp = await parPiste();
  verifier('un son USR1 : le FM-1 joue, et c’est dit', pp.dit.startsWith('Le Mac n’a pas tes sons USR1 à USR4 : le FM-1 joue'), pp.dit);

  // En SONG, l'écran peut montrer la boucle qui joue : ce qui compte est la tienne, relue à l'arrêt. Ici l'écran croit à la pluie.
  await aller('');
  await vitesse(20);
  await regler(async () => { const { karma } = window.fm1.ctx; karma.reglerGlobal(37, 7); karma.reglerGlobal(38, 40); await karma.vider(); karma.etat.globaux[37] = 3; });
  await ouvrirMenu();
  verifier('l’écran montre une autre boucle que la tienne', (await parPiste()).dit.startsWith('Le Mac calcule un fichier par piste'), (await parPiste()).dit);
  await page.clic('.wav-serie');
  await finCalcul();
  await attendre(400);
  verifier('… mais la tienne a un son USR : dit, rien de faux n’est enregistré', (await messages()).includes('Recommence : le FM-1 la jouera.') && !(await messages()).includes('Enregistré :'), await messages());
  await ouvrirMenu();
  await page.jusqua(() => document.querySelector('.wav-serie + p').textContent.startsWith('Le Mac n’a pas tes sons USR1'), 5000).catch(() => {});
  verifier('… et l’essai d’après la fait jouer par le FM-1', (await parPiste()).dit.startsWith('Le Mac n’a pas tes sons USR1 à USR4 : le FM-1 joue'), (await parPiste()).dit);
  await vider();

  /* ---- piste par piste, jouée par le FM-1 : une version de KARMA que le Mac n'a pas ---- */
  const sansCopie = () => page.eval(() => { window.fm1.ctx.karma.etat.machine.version = 'FELUCCA KARMA 3.3'; });
  await aller('');
  await sansCopie();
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
  verifier('et dit pourquoi il la joue', (await menu()).texte.includes('Le Mac ne sait pas encore calculer KARMA 3.3 : le FM-1 joue la séquence une fois par piste'), (await menu()).texte);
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
  await sansCopie();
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
    await sansCopie();
  await sansCopie();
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
  await sansCopie();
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
  await sansCopie();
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
  verifier('STEMS : « Piste par piste » reste possible, le Mac la calcule', mu.serie === null && mu.texte.includes('Le Mac calcule un fichier par piste'), mu.texte);
  await sansCopie();
  await page.frapper('Escape');
  await ouvrirMenu();
  mu = await menu();
  verifier('STEMS, jouée par le FM-1 : un fichier par piste en jouant ; « Piste par piste » grisé et dit pourquoi', mu.serie === 'true' && mu.texte.includes('sépare déjà les pistes') && mu.texte.includes('Un fichier par piste, plus le mix.'), mu.texte);
  await aller('&scenario=deconnecte').catch(() => {});
  await page.aller('?jumeau&scenario=deconnecte'); await attendre(600);
  await ouvrirMenu();
  mu = await menu();
  verifier('sans FM-1 : les trois grisés, « Branche le FM-1. »', mu.direct === 'true' && mu.serie === 'true' && (await chanson()).grise === 'true' && mu.texte.includes('Branche le FM-1.'), mu.texte);

  verifier('aucune erreur dans la console', !page.erreurs.length, page.erreurs.join(' | '));
} finally {
  await page.fermer();
}
console.log(`wav : ${ok} / ${ok + ko}`);
if (ko) process.exitCode = 1;
