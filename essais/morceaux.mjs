// La partie « morceaux » de composants.mjs : garder, charger, mettre en A à D, page blanche, sur le jumeau. Les gestes
// se font à la souris ou au clavier ; la preuve est relue dans la « machine » (pont.jumeau), jamais dans l'écran.
import { readFile } from 'node:fs/promises';
import { WASM } from './wasm.mjs';
import { engendrer, machineNeuve, salir, PISTES, SANS_GENERATEUR } from '../outils/page-blanche.mjs';
import { PAGE_BLANCHE } from '../ihm/page-blanche.js';

const REGLAGES_MACHINE = [12, 13, 14, 16, 24, 33, 34, 35, 36, 44, 103];
const KIT_HEX = Array.from({ length: 22 }, (_, k) => 61 + k);      // vues du kit choisi : les écrire irait dans le kit

export async function essayer({ page, titre, verifier, attendre, egal, calme, fichiers }) {
  /* ---- outils ---- */
  // Les objets de la machine, id -> 'longueur:crc'.
  const objets = () => page.eval(async () => Object.fromEntries((await window.fm1.ctx.karma.lireObjets()).map((o) => [o.id, `${o.len}:${o.crc}`])));
  // Tous les globaux, vus avec chaque piste choisie, demandés au jumeau directement ; puis la piste d'avant.
  const vues = () => page.eval(async (n) => {
    const { karma, pont: { jumeau } } = window.fm1.ctx;
    await karma.vider();
    const [avant] = await jumeau.sysex(27, []);
    const tout = [];
    for (let t = 0; t < 4; t++) {
      await jumeau.sysex(27, [t]);
      await jumeau.avancer(30);
      const l = [];
      for (let id = 0; id < n; id++) { const r = await jumeau.sysex(2, [1, id]); l.push(r[2] + r[3] * 128 - 8192); }
      tout.push(l);
    }
    await jumeau.sysex(27, [avant]);
    await jumeau.avancer(30);
    return tout;
  }, 108);
  const params = () => page.eval(async () => Promise.all([0, 1, 2, 3].map(async (t) => Array.from(await window.fm1.ctx.pont.jumeau.sysex(29, [t])).join(' '))));
  // Les réglages d'un morceau, à plat, d'après les vues.
  const duMorceau = (v) => [...Object.keys(PAGE_BLANCHE.globaux.communs).map((id) => v[0][id]), ...PAGE_BLANCHE.globaux.pistes.flatMap((p, t) => Object.keys(p).map((id) => v[t][id]))].join(' ');
  const message = () => page.eval(() => document.getElementById('messages')?.textContent ?? '');
  const attendreMessage = (re, ms = 25000) => page.jusqua((r) => new RegExp(r).test(document.getElementById('messages')?.textContent ?? ''), ms, re).then(() => true, () => false);
  const oublierMessages = () => page.eval(() => document.getElementById('messages')?.replaceChildren());
  const repos = async () => { await page.jusqua(() => !window.fm1.ctx.morceaux.enCours && !document.querySelector('.mx-attente'), 30000); await calme(150); };
  const ouvrir = async () => { if (!await page.eval(() => document.querySelector('.mx-menu').matches(':popover-open'))) await page.clic('.mx-bouton'); await page.jusqua(() => document.querySelector('.mx-menu').matches(':popover-open')); await attendre(250); };
  const fermer = () => page.eval(() => { const x = document.querySelector('.mx-menu'); if (x.matches(':popover-open')) x.hidePopover(); });
  const question = async () => { await page.jusqua(() => document.querySelector('dialog.confirmation[open]:not(.mx-attente)') !== null, 5000); return page.eval(() => { const d = document.querySelector('dialog.confirmation[open]'); return { titre: d.querySelector('h2').textContent, texte: d.querySelector('p').textContent, focus: document.activeElement.textContent, ok: d.querySelector('[value="oui"]').textContent }; }); };
  const repondre = async (v) => { await page.clic(`dialog.confirmation[open] button[value="${v}"]`); await attendre(80); };
  const sansQuestion = () => page.eval(() => !document.querySelector('dialog.confirmation[open]:not(.mx-attente)'));
  const ligne = async (nom) => { const f = (await fichiers()).find((x) => x.titre === nom && x.type === 'morceau'); return `.mx-liste li[data-nom="${f?.nom}"]`; };
  const defaire = async (refaire = false) => {
    await page.eval(() => document.activeElement?.blur?.());
    await page.frapper(refaire ? 'Z' : 'z', { code: 'KeyZ', modifiers: refaire ? 12 : 4 });
    await attendre(120);
    await repos();
  };
  const changer = (d) => page.eval(async (x) => {
    const k = window.fm1.ctx.karma;
    await k.regler(0, 1, (k.etat.pistes[0].params[1] + x) % 100);
    await k.reglerPas(0, x % 9, { notes: [40 + x], temps: 'note', velocite: 90 });
    await k.reglerPasBatterie(x % 11, 2, { actif: true });
    await k.reglerGlobal(0, 60 + x);
    await k.vider();
  }, d);
  // « Garder ta boucle » : Entrée, elle, garde la chanson entière (essayée plus bas).
  const garder = async (nom) => {
    await ouvrir();
    await page.eval((n) => { document.querySelector('.mx-champ').value = n; }, nom);
    await page.clic('.mx-garder-boucle');
    await attendre(120);
    await repos();
  };
  const espionner = () => page.eval(() => {
    if (window.__ecrits) { window.__ecrits.length = 0; return; }
    window.__ecrits = [];
    const { jumeau } = window.fm1.ctx.pont;
    const brut = jumeau.sysex;
    jumeau.sysex = (c, a = []) => { if (c === 36 || c === 3 || c === 9) window.__ecrits.push([c, ...Array.from(a).slice(0, 2)]); return brut(c, a); };
  });
  const ecrits = () => page.eval(() => window.__ecrits);
  const deposer = (nom, texte) => page.eval((n, t) => {
    const d = new DataTransfer();
    d.items.add(new File([t], n, { type: 'application/json' }));
    window.dispatchEvent(new DragEvent('drop', { dataTransfer: d, bubbles: true, cancelable: true }));
  }, nom, texte);

  await page.eval(() => window.fm1.ctx.choix.choisirPiste(0));
  await calme(300);

  /* ---- garder, renommer ---- */
  titre('garder');
  const m0 = await objets();
  await ouvrir();
  verifier(await page.eval(() => document.activeElement === document.querySelector('.mx-champ') && document.querySelector('.mx-champ').value === 'Chanson 1'), 'la popup s’ouvre sur le nom proposé');
  await page.eval(async () => { await window.fm1.ctx.karma.reglerGlobal(84, 77); await window.fm1.ctx.karma.reglerGlobal(100, 41); });
  await calme(600);
  const travail = (await objets())[0];
  const reglages = duMorceau(await vues());
  await garder('Nuit');
  verifier(await attendreMessage('« Nuit » est gardée sur le Mac'), `gardé, et dit (${await message()})`);
  const f1 = (await fichiers()).find((f) => f.type === 'morceau');
  const c1 = f1 && await page.eval((n) => window.fm1.ctx.pont.appeler('fichiers.lire', { nom: n }), f1.nom);
  verifier(f1?.nom === 'Nuit.fm1morceau.json' && egal(Object.keys(c1), ['format', 'version', 'firmware', 'nom', 'date', 'objet', 'globaux']) && c1.format === 'fm1-morceau', `fichier au format prévu (${f1?.nom})`);
  verifier(`${c1.objet.len}:${c1.objet.crc}` === travail, 'il contient le travail en cours, octet pour octet');
  verifier([...Object.values(c1.globaux.communs), ...c1.globaux.pistes.flatMap((p) => Object.values(p))].join(' ') === reglages && c1.globaux.communs[84] === 77 && c1.globaux.pistes[0][100] === 41, 'et les réglages que le projet ne contient pas');
  verifier(egal(await objets(), { ...m0, 0: travail }), 'garder n’écrit rien dans le FM-1');
  verifier(await page.eval(() => document.activeElement?.matches('.mx-charger') && document.querySelector('.mx-liste li.recu b').textContent === 'Nuit'), 'la boucle gardée est montrée, clavier sur « Charger »');
  verifier(await page.eval(() => /\d{4}, \d\d:\d\d/.test(document.querySelector('.mx-infos small').textContent) && document.querySelector('.mx-sons').textContent.split(' · ').length === 3 && !/inconnu/.test(document.querySelector('.mx-sons').textContent)), 'la ligne dit la date et les trois sons');
  // le même nom : on met à jour, après une question ; un autre nom garde les deux
  await page.eval(() => { document.querySelector('.mx-champ').value = 'nuit'; });
  await page.clic('.mx-garder-boucle');
  const memeNom = await question();
  verifier(memeNom.titre === 'Remplacer « Nuit » ?' && /Corbeille du Mac/.test(memeNom.texte) && memeNom.focus === 'Annuler', `même nom, à la casse près : question (${JSON.stringify(memeNom)})`);
  await repondre('non'); await repos();
  verifier((await fichiers()).filter((f) => f.type === 'morceau').length === 1 && (await fichiers()).find((f) => f.type === 'morceau').date === f1.date, 'non : rien n’a bougé');
  await page.clic('.mx-garder-boucle'); await question(); await repondre('oui'); await repos();
  const refaite = (await fichiers()).filter((f) => f.type === 'morceau');
  verifier(refaite.length === 1 && refaite[0].nom === 'Nuit.fm1morceau.json' && refaite[0].date > f1.date, `oui : un seul fichier, à jour (${JSON.stringify(refaite.map((f) => f.nom))})`);
  await garder('Nuit');
  await repondre('non'); await repos();
  await garder('Nuit 2');
  verifier((await fichiers()).filter((f) => f.type === 'morceau').map((f) => f.titre).toSorted().join() === 'Nuit,Nuit 2', 'un autre nom : les deux sont gardées');
  await page.clic(`${await ligne('Nuit 2')} .mx-renommer`);
  await attendre(150);
  await page.frapper('Escape');
  await attendre(100);
  verifier(await page.eval(() => document.querySelector('.mx-menu').matches(':popover-open') && !document.querySelector('.mx-champ-renommer')) && Boolean((await fichiers()).find((f) => f.titre === 'Nuit 2')), 'renommer puis Échap : rien ne change, le menu reste');
  await page.clic(`${await ligne('Nuit 2')} .mx-renommer`);
  await attendre(150);
  await page.eval(() => { document.querySelector('.mx-champ-renommer').value = 'Matin / clair'; });
  await page.frapper('Enter', { texte: '\r' });
  await attendre(300);
  verifier((await fichiers()).some((f) => f.nom === 'Matin - clair.fm1morceau.json' && f.titre === 'Matin - clair'), `renommé, fichier compris (${(await fichiers()).filter((f) => f.type === 'morceau').map((f) => f.nom)})`);
  await page.clic(`${await ligne('Matin - clair')} .mx-exporter`);
  verifier(await attendreMessage('Exporté') && await page.eval(() => window.fm1.ctx.pont.simuler.dernierExport.contenu.format === 'fm1-morceau'), 'exporté');
  await page.clic(`${await ligne('Matin - clair')} .mx-jeter`);
  await attendre(300);
  verifier(!(await fichiers()).some((f) => f.titre === 'Matin - clair') && await page.eval(() => document.activeElement?.matches('.mx-jeter')), 'corbeille, et le clavier reste dans la liste');
  await fermer();
  await page.clic('.sv-voir');
  await attendre(900);
  verifier(await page.eval(() => ![...document.querySelectorAll('.sv-titre')].some((e) => e.textContent === 'Nuit') && /\(0\)/.test(document.querySelector('.sv-voir').textContent)), 'les morceaux ne se mêlent pas aux sauvegardes');
  await page.eval(() => document.querySelector('.sv-boite').close());

  /* ---- charger ---- */
  titre('charger');
  await changer(17);
  await page.eval(async () => { const k = window.fm1.ctx.karma; await k.reglerGlobal(84, 12); await k.reglerGlobal(100, 90); await k.choisirPiste(1); await k.vider(); });
  await calme(500);
  await page.eval(async () => { const k = window.fm1.ctx.karma; await k.reglerGlobal(83, 1); await k.vider(); });      // GEN sur la piste 2
  await calme(700);
  await page.eval(() => window.fm1.ctx.choix.choisirPiste(0));
  await calme(400);
  const autre = await objets();
  const autresReglages = duMorceau(await vues());
  verifier(autre[0] !== travail && autresReglages !== reglages, 'le travail a changé, un générateur tourne');
  await ouvrir();
  await page.clic(`${await ligne('Nuit')} .mx-charger`);
  const q = await question();
  verifier(q.titre === 'Charger « Nuit » ?' && q.focus === 'Annuler' && /remplace ta boucle/.test(q.texte), `question courte, clavier sur « Annuler » (${JSON.stringify(q)})`);
  await page.frapper('Escape');
  await attendre(300);
  verifier(egal(await objets(), autre) && await page.eval(() => document.querySelector('.mx-menu').matches(':popover-open') && document.activeElement?.matches('.mx-charger')), 'Échap : rien ne change, on revient au menu');
  await page.clic(`${await ligne('Nuit')} .mx-charger`);
  await question();
  await repondre('oui');
  await repos();
  verifier(await attendreMessage('« Nuit » est chargée\\.'), `chargé, et dit (${await message()})`);
  const charge = await objets();
  verifier(charge[0] === travail, `travail en cours identique au morceau, octet pour octet (${charge[0]} / ${travail})`);
  verifier(duMorceau(await vues()) === reglages, 'réglages hors projet identiques, générateur de la piste 2 éteint');
  verifier([1, 2, 3, 4, 5, 6, 7, 9].every((id) => charge[id] === autre[id]), 'parties A à D, réglages, sons et kits intacts');
  verifier((await fichiers()).some((f) => /^Avant de charger Nuit/.test(f.titre) && f.type === 'sauvegarde' && !f.auto), 'l’état d’avant est gardé sur le Mac');
  await defaire();
  verifier((await objets())[0] === autre[0] && duMorceau(await vues()) === autresReglages, '⌘Z : le travail d’avant revient, octet pour octet, générateur compris');
  await defaire(true);
  verifier((await objets())[0] === travail && duMorceau(await vues()) === reglages, '⇧⌘Z : le morceau revient');
  await defaire();

  /* ---- mettre dans une partie ---- */
  titre('parties');
  // C vide, puis occupée ; un générateur dans le morceau
  await garder('Avec générateur');
  const gen = await ligne('Avec générateur');
  const vides = await page.eval(async () => { const { karma } = window.fm1.ctx; await karma.restaurer({ format: 'sloop-backup', version: 1, firmware: '3.1.6', objects: [...await karma.lireObjets({ objets: [0, 1] }), { id: 4, len: 0, crc: 0, data: '' }] }, { objets: [4] }); return karma.etat.projets; });
  verifier(vides[2] === false, 'partie C vidée pour l’essai');
  await ouvrir();
  const avantC = await objets();
  await oublierMessages();
  await page.clic(`${gen} [data-partie="3"]`);
  await attendre(200);
  verifier(await sansQuestion(), 'partie vide : pas de question');
  await repos();
  const enC = await objets();
  verifier(enC[4] === avantC[0], 'C contient le morceau, octet pour octet');
  verifier([0, 1, 2, 3, 5, 6, 7, 9].every((id) => enC[id] === avantC[id]) && duMorceau(await vues()) === autresReglages, 'le travail en cours et le reste n’ont pas bougé');
  verifier(/est dans la boucle C\. Une boucle du FM-1 ne retient pas les générateurs/.test(await message()), `le générateur perdu est dit (${await message()})`);
  verifier(await page.eval(() => document.querySelector('.mx-menu').matches(':popover-open')), 'le menu reste ouvert');
  await ouvrir();
  await oublierMessages();
  await page.clic(`${await ligne('Nuit')} [data-partie="3"]`);
  const qc = await question();
  verifier(qc.titre === 'Remplacer la boucle C ?' && qc.focus === 'Annuler', 'partie occupée : une question');
  await repondre('oui');
  await repos();
  verifier((await objets())[4] === travail && !/générateurs/.test(await message()), 'écrasée par l’autre morceau');
  await defaire();
  verifier((await objets())[4] === avantC[0], '⌘Z : la partie C d’avant revient');
  await defaire();
  verifier((await objets())[4] === '0:0', '⌘Z encore : la partie C est de nouveau vide');
  await defaire(true);
  verifier(egal(await objets(), enC), '⇧⌘Z : elle est remplie, tout le reste pareil');
  await ouvrir();
  await page.clic('.mx-ranger-en[data-partie="4"]');
  if (!await sansQuestion()) await repondre('oui');
  await attendre(100);
  if (await page.eval(() => document.querySelector('dialog.confirmation[open]:not(.mx-attente)') !== null)) await repondre('oui');
  await repos();
  verifier((await objets())[5] === avantC[0], 'le travail en cours sauvé en D');
  await fermer();

  /* ---- page blanche ---- */
  titre('page blanche');
  const wasm = await readFile(WASM);
  const refait = await engendrer();
  // Une autre version de KARMA doit donner les mêmes octets et les mêmes valeurs ; les réglages qu'elle ajoute (3.2 : le
  // vocodeur, réglages du FM-1) et son nom mis à part : la page blanche de l'appli n'y touche pas.
  const commun = (t) => t.replace(/"firmware": "[^"]*"/, '').replace(/,?\n\s*"(108|109|110|111)": [^\n]*?(?=,?\n)/g, '').replace(/,(\s*})/g, '$1');
  verifier(commun(refait.texte) === commun(await readFile(new URL('../ihm/page-blanche.js', import.meta.url), 'utf8')), 'ihm/page-blanche.js est ce que le firmware donne aujourd’hui');
  // La même saleté dans une machine neuve et dans celle de l'écran ; NEW d'un côté, le bouton de l'autre.
  const nouvelles = [];
  let journal;
  for (const t of PISTES) {
    const m = await machineNeuve(wasm);
    await salir(m, 108);
    journal ??= m.journal.slice();
    m.piste(t);
    m.nouveau();
    nouvelles.push(Array.from({ length: 108 }, (_, id) => m.global(id)));
  }
  const sage = await machineNeuve(wasm);
  await salir(sage, 108, SANS_GENERATEUR);
  sage.nouveau();
  const projetNew = (await sage.objets([0]))[0];
  // la machine de l'écran repart d'un FM-1 neuf, puis reçoit les mêmes écritures
  await page.aller('?jumeau');
  await page.jusqua(() => window.fm1.ctx.karma.etat.pret);
  await calme(500);
  await page.eval(async (j) => {
    const { karma, pont: { jumeau } } = window.fm1.ctx;
    for (const x of j) { if (typeof x === 'number') await jumeau.avancer(x); else await jumeau.sysex(x[0], x[1]); }
    await karma.vider();
    await karma.relire();
    await karma.vider();
  }, journal);
  await calme(600);
  const sale = await objets();
  const vuesSales = await vues();
  await espionner();
  await page.clic('.mx-vider');
  const qv = await question();
  verifier(qv.focus === 'Annuler' && /boucles A à D, ce que tu as gardé.*réglages du FM-1 ne bougent pas/.test(qv.texte), `une phrase dit ce qui reste (${qv.texte})`);
  await page.frapper('Enter', { texte: '\r' });
  await attendre(300);
  verifier(egal(await objets(), sale), 'Entrée tout de suite : l’action sans danger, rien ne change');
  await page.clic('.mx-vider');
  await question();
  await repondre('oui');
  await repos();
  const gestes = await ecrits();
  const propre = await objets();
  const vuesPropres = await vues();
  const pasPareils = [];
  for (const t of PISTES) for (let id = 0; id < 108; id++) if (!KIT_HEX.includes(id) && id !== 103 && vuesPropres[t][id] !== nouvelles[t][id]) pasPareils.push(`piste ${t + 1} ${id} : ${vuesPropres[t][id]} au lieu de ${nouvelles[t][id]}`);
  verifier(!pasPareils.length, `les 108 globaux sont ceux que NEW laisse, sur les quatre pistes (${pasPareils.slice(0, 6)})`);
  verifier(egal(await params(), sage.params().map((p) => p.join(' '))), 'tous les réglages des quatre pistes sont ceux de NEW');
  verifier(propre[0] === `${projetNew.len}:${projetNew.crc}`, `le projet est celui de NEW, octet pour octet (${propre[0]} / ${projetNew.crc})`);
  verifier(REGLAGES_MACHINE.every((id) => vuesPropres[0][id] === vuesSales[0][id]), 'réglages de la machine intacts, KNOBS compris');
  verifier([1, 2, 3, 4, 5, 6, 7, 9, 10].every((id) => propre[id] === sale[id]), `parties, réglages, sons, kits HEX et MIDI intacts (${[1, 2, 3, 4, 5, 6, 7, 9, 10].filter((id) => propre[id] !== sale[id])})`);
  verifier(!gestes.some(([c, p, id]) => c === 3 && (p !== 1 || KIT_HEX.includes(id) || [60, 90, ...REGLAGES_MACHINE].includes(id))) && gestes.filter(([c]) => c === 36).every(([, , id]) => id === 0), 'ni bouton « GO », ni kit, ni réglage de la machine, ni autre objet que le projet n’a été écrit');
  const premierObjet = gestes.findIndex(([c]) => c === 36);
  verifier(premierObjet > 0 && gestes.findLastIndex(([c]) => c === 3) < premierObjet, 'les réglages d’abord, le projet ensuite');
  await defaire();
  const remis = await objets();
  verifier(egal(remis, sale), `⌘Z : tout revient, octet pour octet, kits compris (${Object.keys(sale).filter((k) => sale[k] !== remis[k])})`);
  verifier(duMorceau(await vues()) === duMorceau(vuesSales), '⌘Z : générateurs et sens de lecture aussi');
  await defaire(true);
  verifier((await objets())[0] === propre[0] && duMorceau(await vues()) === duMorceau(vuesPropres), '⇧⌘Z : la page blanche revient');
  // PLAY pressé sur la machine après la première écriture : remise en état, au chargement comme au ⌘Z
  const playPendant = () => page.eval(() => {
    const { karma, pont } = window.fm1.ctx;
    const brut = karma.restaurer;
    karma.restaurer = async (s, o, p) => { karma.restaurer = brut; await pont.jumeau.lecture(true); return karma.restaurer(s, o, p); };
  });
  const arrete = () => page.eval(async () => !await window.fm1.ctx.karma.enLecture());
  await playPendant();
  await oublierMessages();
  await defaire();
  verifier(await arrete() && (await objets())[0] === propre[0] && duMorceau(await vues()) === duMorceau(vuesPropres), `⌘Z et PLAY en route : lecture arrêtée, rien à moitié défait (${await message()})`);
  await defaire();
  verifier(egal(await objets(), sale), 'et le ⌘Z suivant défait bien la page blanche');
  await playPendant();
  await oublierMessages();
  await page.clic('.mx-vider');
  await question();
  await repondre('oui');
  await attendre(500);
  await repos();
  verifier(/L’état d’avant est remis/.test(await message()) && await arrete(), `PLAY en route : lecture arrêtée, dit (${await message()})`);
  verifier(egal(await objets(), sale) && duMorceau(await vues()) === duMorceau(vuesSales), 'PLAY en route : générateurs et sens de lecture remis aussi');
  await page.clic('.mx-vider');
  await question();
  await repondre('oui');
  await repos();
  // des générateurs tournaient : rien ne doit jouer
  await defaire();
  await page.eval(async () => { const { karma } = window.fm1.ctx; for (const t of [0, 1, 2]) { await karma.choisirPiste(t); await new Promise((r) => setTimeout(r, 300)); await karma.reglerGlobal(83, 1); await karma.reglerGlobal(84, 127); await karma.vider(); await new Promise((r) => setTimeout(r, 300)); } await karma.reglerGlobal(91, 1); await karma.vider(); });
  await calme(700);
  await page.clic('.mx-vider');
  await question();
  await repondre('oui');
  await repos();
  const joue = await page.eval(async () => {
    const { pont } = window.fm1.ctx;
    const notes = new Set();
    let tours = 0;
    const fin = pont.jumeau.sur('etat', (e) => { if (e.joue) tours++; e.notes.forEach((l, t) => l.forEach((n) => notes.add(`${t}:${n}`))); });
    await pont.jumeau.lecture(true);
    for (let i = 0; i < 40; i++) await pont.jumeau.avancer(30);
    await pont.jumeau.lecture(false);
    await pont.jumeau.avancer(30);
    fin();
    return { notes: [...notes], tours };
  });
  verifier(joue.tours > 0 && !joue.notes.length, `générateurs allumés avant : la page blanche ne joue rien (${JSON.stringify(joue)})`);
  verifier((await objets())[0] === propre[0], 'et rien ne s’y est écrit');

  /* ---- une partie rappelée SUR la machine ---- */
  titre('partie rappelée');
  await changer(23);
  await page.eval(async () => { await window.fm1.ctx.karma.enregistrerProjet(1); });
  await calme(300);
  const boutonsSave = 1 << 7;
  await page.eval(async (save) => {
    const { pont: { jumeau }, karma } = window.fm1.ctx;
    await karma.regler(0, 1, 3);
    await karma.vider();
    await jumeau.boutons(save); await jumeau.avancer(20);
    await jumeau.touches(1); await jumeau.avancer(10);
    await jumeau.touches(0); await jumeau.avancer(10);
    await jumeau.boutons(0); await jumeau.avancer(120);
  }, boutonsSave);
  await calme(500);
  const rappel = await objets();
  verifier(rappel[0] === rappel[2], 'SAVE + touche 1 sur la machine : la partie A est rappelée');
  await page.clic('.mx-vider');
  await question();
  await repondre('oui');
  await repos();
  await page.eval(async () => { const { jumeau } = window.fm1.ctx.pont; await jumeau.lecture(true); await jumeau.avancer(60); await jumeau.encodeur(3, 1); await jumeau.avancer(300); await jumeau.lecture(false); await jumeau.avancer(100); });
  await calme(500);
  verifier((await objets())[2] === rappel[2], 'page blanche, lecture, un bouton tourné sur la machine : la partie A n’est pas écrasée');

  /* ---- le tempo du Mac ---- */
  titre('tempo');
  await changer(64);                      // 124 BPM
  await garder('À 124');
  await fermer();
  await page.eval(async () => { const { pont } = window.fm1.ctx; await pont.appeler('tempo.synchro', { synchro: true }); await pont.appeler('tempo.bpm', { bpm: 101 }); });
  await calme(300);
  const bpm = () => page.eval(() => Number(document.querySelector('.barre .bpm').value));
  await ouvrir();
  await page.clic(`${await ligne('À 124')} .mx-charger`);
  await question();
  await repondre('oui');
  await repos();
  await attendre(1100);
  verifier(await bpm() === 124, `Synchro cochée : le Mac prend le tempo du morceau (${await bpm()})`);
  await defaire();
  await attendre(1100);
  verifier(await bpm() === 101, `⌘Z : le tempo d’avant (${await bpm()})`);
  await page.clic('.mx-vider');
  await question();
  await repondre('oui');
  await repos();
  await attendre(1100);
  verifier(await bpm() === 90, `page blanche : 90 BPM (${await bpm()})`);
  // le vrai FM-1 recopie le tempo du Mac dans le projet dès qu'il est écrit : ce n'est pas une erreur de relecture
  await page.eval(async () => {
    const { pont } = window.fm1.ctx;
    await pont.appeler('tempo.bpm', { bpm: 120 });
    const { jumeau } = pont;
    const brut = jumeau.sysex;
    window.__rendreSysex = () => { jumeau.sysex = brut; };
    jumeau.sysex = async (c, a = []) => { const r = await brut(c, a); if (c === 36 && a[0] === 2 && a[1] === 0) await brut(3, [1, 0, (120 + 8192) & 127, (120 + 8192) >> 7]); return r; };
  });
  await calme(300);
  await oublierMessages();
  await page.clic('.mx-vider');
  await question();
  await repondre('oui');
  await repos();
  verifier(await attendreMessage('Page blanche\\.') && !/identique/.test(await message()), `Mac à 120, page blanche : pas de fausse alerte (${await message()})`);
  await page.eval(() => window.__rendreSysex());

  /* ---- pendant la lecture ---- */
  titre('pendant la lecture');
  await changer(31);
  await page.clic('.btn.lecture');
  await page.jusqua(() => window.fm1.ctx.karma.etat.transport.joue === true, 5000);
  await ouvrir();
  verifier(await page.eval(() => !document.querySelector('.mx-liste [aria-disabled="true"], .ch-cartes [aria-disabled="true"], .mx-garder [aria-disabled="true"], .mx-vider[aria-disabled="true"], .parties .btn:not(.vide)[aria-disabled="true"], .parties [disabled]')), 'en lecture, seule la bande de l’ordre est grisée');
  await page.clic(`${await ligne('À 124')} .mx-charger`);
  const ql = await question();
  verifier(ql.titre === 'Le FM-1 joue. L’arrêter et charger « À 124 » ?' && ql.ok === 'Arrêter et charger', `une seule question (${JSON.stringify(ql)})`);
  await repondre('non');
  verifier(await page.eval(() => window.fm1.ctx.karma.etat.transport.joue), 'Annuler : la lecture continue');
  await ouvrir();
  const attendu = await page.eval((n) => window.fm1.ctx.pont.appeler('fichiers.lire', { nom: n }).then((c) => c.objet.crc), (await fichiers()).find((f) => f.titre === 'À 124').nom);
  await page.clic(`${await ligne('À 124')} .mx-charger`);
  await question();
  await repondre('oui');
  await attendre(300);
  await repos();
  const [, crcCharge] = (await objets())[0].split(':');
  verifier(!await page.eval(() => window.fm1.ctx.karma.etat.transport.joue) && await sansQuestion(), 'arrêté tout seul, sans autre question');
  verifier(await attendreMessage('« À 124 » est chargée\\.') && Number(crcCharge) === attendu, `puis chargé (${crcCharge} / ${attendu})`);
  await page.clic('.btn.lecture');
  await page.jusqua(() => window.fm1.ctx.karma.etat.transport.joue === true, 5000);
  const demanderGarde = async (nom) => {
    await ouvrir();
    await page.eval((n) => { document.querySelector('.mx-champ').value = n; }, nom);
    await page.clic('.mx-garder-boucle');
    await attendre(150);
  };
  await demanderGarde('Pris en jouant');
  const qg = await question();
  verifier(qg.titre === 'Le FM-1 joue. L’arrêter et garder ta boucle ?' && qg.ok === 'Arrêter et garder', `garder en jouant : la question (${JSON.stringify(qg)})`);
  await repondre('oui');
  await attendre(300);
  await repos();
  verifier((await fichiers()).some((f) => f.titre === 'Pris en jouant') && !await page.eval(() => window.fm1.ctx.karma.etat.transport.joue), 'arrêté, puis gardé');
  // une note tenue au clavier MIDI passerait d'une piste à l'autre pendant la lecture du morceau
  await page.eval(() => window.fm1.ctx.pont.simuler.midi('clavier', [0x90, 60, 90]));
  await oublierMessages();
  await demanderGarde('Note tenue');
  verifier(await attendreMessage('Relâche les touches', 3000) && !(await fichiers()).some((f) => f.titre === 'Note tenue'), `note tenue : dit, rien de gardé (${await message()})`);
  await page.eval(() => window.fm1.ctx.pont.simuler.midi('clavier', [0x80, 60, 0]));
  await page.clic('.btn.lecture');
  await page.jusqua(() => window.fm1.ctx.karma.etat.transport.joue === true, 5000);
  await fermer();
  await oublierMessages();
  if (await page.eval(() => Boolean(document.querySelector('.parties .btn.vide')))) {
    await page.clic('.parties .btn.vide');
    verifier(await sansQuestion() && /est vide/.test(await message()) && await page.eval(() => window.fm1.ctx.karma.etat.transport.joue), `place vide en lecture : dit, rien n’est arrêté (${await message()})`);
  } else verifier(false, 'pas de place vide à essayer');
  await page.clic('.parties .btn:first-child');
  const qa = await question();
  verifier(/^Le FM-1 joue\. L’arrêter et charger la boucle A \?$/.test(qa.titre), `partie A : même question (${qa.titre})`);
  await repondre('oui');
  verifier(await attendreMessage('Boucle A chargée') && !await page.eval(() => window.fm1.ctx.karma.etat.transport.joue), 'arrêtée, puis chargée');
  await calme(600);
  await page.eval(() => window.fm1.ctx.pont.appeler('tempo.synchro', { synchro: false }));
  await calme(300);

  /* ---- contenu importé ---- */
  titre('import');
  const modele = await page.eval((n) => window.fm1.ctx.pont.appeler('fichiers.lire', { nom: n }), (await fichiers()).find((f) => f.titre === 'À 124').nom);
  const compteFichiers = async () => (await fichiers()).filter((f) => !f.auto).length;
  const refuse = async (nom, contenu, re, quoi) => {
    await espionner();
    await oublierMessages();
    const avant = [await compteFichiers(), await objets()];
    await espionner();
    await deposer(nom, typeof contenu === 'string' ? contenu : JSON.stringify(contenu));
    const dit = await attendreMessage(re, 5000);
    await attendre(200);
    verifier(dit && !(await ecrits()).length && egal([await compteFichiers(), await objets()], avant), `${quoi} : refusé, dit, rien d’écrit (${await message()})`);
  };
  const abime = structuredClone(modele);
  abime.objet.data = `${abime.objet.data.slice(0, 400)}${abime.objet.data[400] === 'A' ? 'B' : 'A'}${abime.objet.data.slice(401)}`;
  await refuse('abime.fm1morceau.json', abime, 'Ce fichier est abîmé', 'projet abîmé');
  await refuse('tronque.fm1morceau.json', JSON.stringify(modele).slice(0, 900), 'abîmé', 'fichier coupé');
  await refuse('photo.json', { format: 'photo', version: 1 }, 'ni une sauvegarde, ni une chanson, ni une boucle, ni un son', 'autre type');
  await refuse('demain.fm1morceau.json', { ...modele, version: 2 }, 'autre version de l’appli', 'version du fichier plus récente');
  const vieux = await page.eval(async (o) => {
    // un projet du format 6 : la machine le convertirait
    const { emballerProjet } = await import('/karma.js');
    const d = Uint8Array.from(atob(o.data), (x) => x.charCodeAt(0));
    d[0] = 0x36;
    return emballerProjet(d);
  }, modele.objet);
  await refuse('ancien.fm1morceau.json', { ...modele, objet: vieux }, 'autre version de KARMA', 'projet d’un autre format');
  // des réglages hors de la liste ou de leur étendue : bornés, ignorés
  const vicieux = { ...modele, nom: 'Vicieux', intrus: 'x', globaux: { communs: { ...modele.globaux.communs, 84: 9999, 13: 1, 90: 1, 60: 1 }, pistes: [{ ...modele.globaux.pistes[0], 99: -50, 24: 3 }, null, 'x'] } };
  await deposer('vicieux.fm1morceau.json', JSON.stringify(vicieux));
  verifier(await attendreMessage('Importé'), 'déposé sur la fenêtre : reconnu');
  await attendre(400);
  verifier(await page.eval(() => document.querySelector('.mx-menu').matches(':popover-open') && document.activeElement?.matches('.mx-charger') && document.activeElement.closest('li').querySelector('b').textContent === 'Vicieux'), 'proposé à « Charger », clavier dessus');
  const garde = await page.eval((n) => window.fm1.ctx.pont.appeler('fichiers.lire', { nom: n }), (await fichiers()).find((f) => f.titre === 'Vicieux').nom);
  verifier(!('intrus' in garde) && !('13' in garde.globaux.communs) && !('90' in garde.globaux.communs) && !('24' in garde.globaux.pistes[0]) && garde.globaux.communs[84] === 127 && garde.globaux.pistes[0][99] === 0, 'le fichier gardé n’a que des champs connus, bornés');
  const reglagesAvant = (await vues())[0];
  await espionner();
  await page.frapper('Enter', { texte: '\r' });
  await question();
  await repondre('oui');
  await repos();
  const v2 = (await vues())[0];
  verifier(v2[84] === 127 && REGLAGES_MACHINE.every((id) => v2[id] === reglagesAvant[id]) && !(await ecrits()).some(([c, , id]) => c === 3 && [13, 24, 60, 90].includes(id)), 'chargé : valeur bornée, réglages de la machine et boutons « GO » jamais écrits');
  // par le panneau du Mac
  await page.eval((c) => {
    const { pont } = window.fm1.ctx;
    const brut = pont.appeler;
    pont.appeler = async (nom, a) => {
      if (nom !== 'fichiers.importer') return brut(nom, a);
      pont.appeler = brut;
      return { ...await brut('fichiers.ecrire', { nom: 'Venu d’ailleurs.fm1morceau.json', contenu: c }), contenu: c };
    };
  }, { ...modele, nom: 'Venu d’ailleurs' });
  await ouvrir();
  await page.clic('.mx-importer');
  await attendre(600);
  verifier(await page.eval(() => document.activeElement?.matches('.mx-charger') && document.activeElement.closest('li').querySelector('b').textContent === 'Venu d’ailleurs'), 'par « Importer… » : même arrivée');
  await fermer();

  /* ---- débranché ---- */
  titre('débranché');
  await changer(8);
  await calme(300);
  const avantCoupure = await objets();
  const reglagesCoupure = duMorceau(await vues());
  await page.eval(() => {
    const { karma, pont } = window.fm1.ctx;
    const brut = karma.restaurer;
    karma.restaurer = (s, o, p) => { karma.restaurer = brut; pont.simuler.couperDans(12); return brut(s, o, p); };      // au milieu des octets
  });
  await ouvrir();
  await page.clic(`${await ligne('À 124')} .mx-charger`);
  await question();
  await oublierMessages();
  await repondre('oui');
  verifier(await attendreMessage('Le FM-1 a été débranché en route\\. Rebranche-le.*« Avant de charger À 124'), `coupé pendant l’écriture : dit, avec quoi faire (${await message()})`);
  verifier(!await page.eval(() => window.fm1.ctx.morceaux.enCours) && await page.eval(() => !document.querySelector('dialog[open]')), 'l’écran n’est pas bloqué');
  await fermer();
  const gris = await page.eval(() => [...document.querySelectorAll('.mx-vider, .parties .btn')].map((b) => [b.getAttribute('aria-disabled'), b.dataset.info]));
  verifier(gris.length === 5 && gris.every(([d, t]) => d === 'true' && t === 'Branche le FM-1.'), `boutons grisés, raison dans la bulle (${JSON.stringify(gris)})`);
  const p = await page.centre('.mx-vider');
  await page.souris('mouseMoved', { x: p.x, y: p.y + 300 }, { buttons: 0, button: 'none' });
  await page.souris('mouseMoved', p, { buttons: 0, button: 'none' });
  verifier(await page.jusqua(() => document.querySelector('.bulle:popover-open')?.textContent.includes('Branche le FM-1.'), 3000).then(() => true, () => false), 'la bulle le dit au survol');
  await page.clic('.mx-vider');
  verifier(await sansQuestion() && /Branche le FM-1/.test(await message()), 'un clic ne fait que le redire');
  await ouvrir();
  verifier(await page.eval(() => !document.querySelector('.mx-debranche').hidden && document.querySelectorAll('.mx-liste li').length > 2 && [...document.querySelectorAll('.mx-charger, .mx-mettre-en, .mx-ranger-en, .mx-garder-ok, .mx-garder-boucle')].every((b) => b.getAttribute('aria-disabled') === 'true') && !document.querySelector('.mx-exporter').hasAttribute('aria-disabled')), 'la liste reste lisible, exporter et renommer marchent');
  await fermer();
  await page.eval(() => window.fm1.ctx.pont.simuler.brancher(true));
  await page.jusqua(() => window.fm1.ctx.karma.etat.pret, 20000);
  await calme(800);
  verifier(egal(await objets(), avantCoupure), 'rebranché : les boucles sont entières');
  // les réglages que la boucle emporte sont écrits en premier : ils peuvent avoir changé, l'appli le voit et propose
  await page.jusqua(() => !window.fm1.ctx.morceaux.reprend, 15000); await attendre(300);
  const mele = duMorceau(await vues()) !== reglagesCoupure;
  verifier(await page.eval(() => /^Remettre le FM-1/.test(document.querySelector('dialog.confirmation[open] h2')?.textContent ?? '')) === mele, `réglages ${mele ? 'changés : elle propose de remettre' : 'intacts : rien à remettre'}`);
  if (mele) { await repondre('oui'); await attendre(400); await repos(); await attendre(600); }
  verifier(egal(await objets(), avantCoupure) && duMorceau(await vues()) === reglagesCoupure, 'tout est comme avant, réglages compris');
  await ouvrir();
  await page.clic(`${await ligne('À 124')} .mx-charger`);
  await question();
  await repondre('oui');
  await repos();
  verifier((await objets())[0] === `${modele.objet.len}:${modele.objet.crc}`, 'recommencer suffit');
  // la machine refuse en route : l'état d'avant est remis
  const avantRefus = await objets();
  await page.eval(() => { window.fm1.ctx.pont.jumeau.couperFlash(1); });
  await ouvrir();
  await oublierMessages();
  await page.clic(`${await ligne('Nuit').then((s) => (s.includes('undefined') ? ligne('Vicieux') : s))} [data-partie="2"]`);
  await attendre(200);
  if (!await sansQuestion()) await repondre('oui');
  await repos();
  await page.eval(() => { window.fm1.ctx.pont.jumeau.couperFlash(0); });
  verifier(/La boucle B n’est pas remplie/.test(await message()) && egal(await objets(), avantRefus), `mémoire du FM-1 en panne : dit, état d’avant intact (${await message()})`);
  await fermer();

  /* ---- vingt morceaux, au clavier seul ---- */
  titre('vingt morceaux, clavier');
  await page.eval(async (c) => {
    const { pont } = window.fm1.ctx;
    for (let i = 1; i <= 20; i++) await pont.appeler('fichiers.ecrire', { nom: `Lot ${i}.fm1morceau.json`, contenu: { ...c, nom: i === 7 ? 'Un nom vraiment très long pour un morceau qui n’en finit pas' : `Lot ${i}`, date: new Date(Date.now() - 86400000 - i * 1000).toISOString() } });
  }, modele);
  for (const [l, h] of [[1280, 800], [1440, 900], [1920, 1080], [2560, 1280]]) {
    await page.taille(l, h);
    await fermer();
    await ouvrir();
    const vu = await page.eval(() => {
      const menu = document.querySelector('.mx-menu');
      const b = menu.getBoundingClientRect();
      const ul = document.querySelector('.mx-liste');
      const coupes = [...menu.querySelectorAll('button, small, label, h2, h3, h4, .ch-duree')].filter((e) => e.scrollWidth > e.clientWidth + 1 && e.clientWidth).map((e) => e.textContent);
      ul.scrollTop = ul.scrollHeight;
      const r = [...ul.querySelectorAll('.mx-charger')].at(-1).getBoundingClientRect();
      return { dedans: b.top >= 0 && b.left >= 0 && b.bottom <= innerHeight && b.right <= innerWidth, defile: ul.scrollHeight > ul.clientHeight, dernier: r.bottom <= b.bottom && r.top > b.top, coupes, lignes: ul.children.length };
    });
    verifier(vu.dedans && vu.dernier && !vu.coupes.length && vu.lignes >= 20, `${l}x${h} : menu entier, le dernier s’atteint, rien de coupé (${JSON.stringify(vu)})`);
  }
  await page.taille(1440, 900);
  await fermer();
  await page.eval(() => document.querySelector('.mx-bouton').focus());
  const la = () => page.eval(() => { const e = document.activeElement; return `${e.className} ${e.closest('li')?.querySelector('b')?.textContent ?? ''}`; });
  await page.frapper('Enter', { texte: '\r' });
  await attendre(400);
  verifier(/mx-champ/.test(await la()), 'Entrée ouvre le menu, clavier sur le nom');
  await page.eval(() => { document.querySelector('.mx-champ').value = 'Au clavier'; });
  await page.frapper('Enter', { texte: '\r' });
  await attendre(150);
  await repos();
  verifier(/mx-charger.* Au clavier$/.test(await la()), `gardé, clavier sur son « Charger » (${await la()})`);
  await changer(5);
  await ouvrir();
  await page.eval(() => [...document.querySelectorAll('.mx-liste li')].find((x) => x.querySelector('b').textContent === 'Au clavier').querySelector('.mx-charger').focus());
  await page.frapper('Enter', { texte: '\r' });
  await question();
  await page.frapper('Tab');
  await page.frapper('Enter', { texte: '\r' });
  verifier(await attendreMessage('« Au clavier » est chargée'), 'Entrée, Tab, Entrée : chargé');
  await repos();
  await page.eval(() => document.querySelector('.mx-vider').focus());
  await page.frapper('Enter', { texte: '\r' });              // Espace, lui, lance la lecture
  await question();
  await page.frapper('Escape');
  await attendre(200);
  verifier(await sansQuestion() && /mx-vider/.test(await la()), 'page blanche : Entrée demande, Échap revient au bouton');

  /* ================================================================ la popup « Chanson » ================ */
  await page.aller('?jumeau&sauvegarde=/reference.json');
  await page.jusqua(() => window.fm1.ctx.karma.etat.pret);
  await calme(500);
  const contenu = () => page.eval(async () => (await window.fm1.ctx.karma.lireObjets({ objets: [1] }))[0].data);
  const ordre = () => page.eval(async () => (await import('/chanson.js')).lireOrdre((await window.fm1.ctx.karma.lireObjets({ objets: [1] }))[0]));
  const blocs = async () => (await ordre()).blocs.map((b) => `${'ABCD'[b.partie - 1]}${b.mesures}`).join(' ');
  const statut = () => page.eval(() => document.querySelector('.ch-statut').textContent);
  const envoye = () => page.jusqua(() => document.querySelector('.ch-statut').textContent === 'Envoyé au FM-1', 8000).then(() => true, () => false);
  const carte = (l) => `.ch-carte[data-lettre="${l}"]`;
  const bloc = (i) => `.ch-bande .ch-bloc:nth-child(${i})`;
  const nBlocs = () => page.eval(() => document.querySelectorAll('.ch-bloc').length);
  const lettres = () => page.eval(() => [...document.querySelectorAll('.ch-bloc')].map((b) => b.dataset.lettre).join(''));
  const oui = async () => { await question(); await repondre('oui'); await repos(); await attendre(300); };
  const cartesLues = () => page.jusqua(() => document.querySelectorAll('.ch-carte').length === 5 && !document.querySelector('.ch-cartes.ch-inconnues'), 8000);
  await page.eval(async () => {
    const { karma } = window.fm1.ctx;
    await karma.enregistrerProjet(1);
    await karma.reglerPas(0, 3, { notes: [70], temps: 'note', velocite: 100 });
    await karma.vider();
    await karma.enregistrerProjet(2);
    await karma.restaurer({ format: 'sloop-backup', version: 1, firmware: karma.etat.machine.version, objects: [...await karma.lireObjets({ objets: [0, 1] }), ...[4, 5].map((id) => ({ id, len: 0, crc: 0, data: '' }))] }, { objets: [4, 5] });
  });
  await calme(500);

  titre('cartes');
  const initial = await objets();
  const initialObjet1 = await contenu();
  await ouvrir();
  await cartesLues();
  const vus = await page.eval(() => [...document.querySelectorAll('.ch-carte')].map((c) => ({ lettre: c.dataset.lettre ?? '', vide: c.classList.contains('ch-vide'), traits: c.querySelectorAll('svg rect').length, sons: [...c.querySelectorAll('.ch-sons li')].map((x) => x.textContent).filter(Boolean).length, gestes: [...c.querySelectorAll('[data-geste]')].map((b) => b.textContent), mienne: c.querySelector('.ch-mienne')?.textContent ?? '' })));
  verifier(egal(vus.map((c) => c.lettre), ['', 'A', 'B', 'C', 'D']) && vus.slice(0, 3).every((c) => !c.vide && c.traits > 20 && c.sons === 4), `cinq cartes dessinées, quatre sons nommés (${JSON.stringify(vus)})`);
  verifier(egal(vus[3].gestes, ['Sauver ici']) && vus[3].vide && egal(vus[1].gestes, ['Charger', 'Sauver ici', 'Vider']) && vus[0].gestes.length === 0, 'les boutons de chaque carte');
  verifier(vus[2].mienne === 'C’est ta boucle' && !vus[1].mienne, `la boucle identique est marquée (${vus[1].mienne}/${vus[2].mienne})`);
  verifier(egal(await objets(), initial), 'ouvrir n’écrit rien');

  titre('cartes : gestes');
  await page.clic(`${carte('C')} [data-geste="sauver"]`);
  verifier(await sansQuestion(), 'carte vide : Sauver ici sans question');
  await repos(); await attendre(400);
  verifier((await objets())[4] === initial[0], 'C contient ta boucle');
  await defaire();
  verifier((await objets())[4] === '0:0', '⌘Z : C est de nouveau vide');
  await ouvrir(); await cartesLues();
  // SAVE + une touche, sur le FM-1, remplit C sans prévenir l'appli : la carte la croit vide, la question vient quand même
  const poserC = (depuis) => page.eval(async (id) => {
    const { karma, pont } = window.fm1.ctx;
    const [ta, reglages] = await karma.lireObjets({ objets: [0, 1] });
    const c = id === null ? { len: 0, crc: 0, data: '' } : (await karma.lireObjets({ objets: [id] }))[0];
    await pont.jumeau.charger({ format: 'sloop-backup', version: 1, firmware: karma.etat.machine.version, date: '', objects: [ta, reglages, { ...c, id: 4 }] }, { objets: [4] });
  }, depuis);
  await poserC(2);
  await page.clic(`${carte('C')} [data-geste="sauver"]`);
  const surC = await question();
  const pleineC = (await objets())[4];
  verifier(pleineC !== '0:0' && /^C contient une autre boucle/.test(surC.texte) && surC.ok === 'Remplacer', `la question vient quand même (${JSON.stringify(surC)})`);
  await repondre('non'); await repos();
  verifier((await objets())[4] === pleineC, 'répondre non : C garde sa boucle');
  // popup ouverte : la carte suit d'elle-même, dans les deux sens
  const vueC = (vide) => page.jusqua((v) => document.querySelector('.ch-carte[data-lettre="C"]').classList.contains('ch-vide') === v, 5000, vide).then(() => true, () => false);
  verifier(await vueC(false), 'la carte C se remplit toute seule');
  await poserC(null);
  verifier(await vueC(true), 'vidée sur le FM-1 : la carte aussi');
  await fermer(); await ouvrir(); await cartesLues();
  await page.clic(`${carte('B')} [data-geste="sauver"]`);
  verifier(await sansQuestion(), 'B contient déjà ta boucle : pas de question');
  await repos(); await attendre(300);
  await page.clic(`${carte('A')} [data-geste="charger"]`);
  const qch = await question();
  verifier(qch.titre === 'Charger la boucle A ?' && qch.focus === 'Annuler', `question (${qch.titre})`);
  await repondre('oui'); await repos(); await attendre(400);
  verifier((await objets())[0] === initial[2], 'A est devenue ta boucle, octet pour octet');
  verifier(await page.jusqua(() => document.querySelector('.ch-carte[data-lettre="A"] .ch-mienne') !== null, 8000).then(() => true, () => false), 'la carte A est marquée');
  await defaire();
  verifier((await objets())[0] === initial[0], '⌘Z : ta boucle revient');
  await ouvrir(); await cartesLues();
  await page.clic(`${carte('B')} [data-geste="vider"]`);
  const qv2 = await question();
  verifier(qv2.titre === 'Vider la boucle B ?' && qv2.focus === 'Annuler', 'Vider demande');
  await repondre('oui'); await repos(); await attendre(300);
  verifier((await objets())[3] === '0:0', 'B est vide');
  await defaire();
  verifier((await objets())[3] === initial[3], '⌘Z : B revient, octet pour octet');
  await defaire(true);
  verifier((await objets())[3] === '0:0', '⇧⌘Z : vide de nouveau');
  await defaire();

  titre('ordre : premier usage');
  await ouvrir(); await cartesLues();
  verifier(await blocs() === 'A4 B4 C4 D4' || (await nBlocs()) > 0, `ordre lu (${await blocs()})`);
  await page.eval(async () => { const { ecrireOrdre } = await import('/chanson.js'); await ecrireOrdre(window.fm1.ctx.karma, { recommencer: false, blocs: [1, 2, 3, 4].map((partie) => ({ partie, mesures: 4 })) }); });
  await fermer(); await ouvrir(); await cartesLues();
  verifier(await page.eval(() => /^C et D sont vides : le FM-1 refusera de jouer la chanson\./.test(document.querySelector('.ch-vides span').textContent) && !document.querySelector('.ch-vides').hidden), 'la phrase nomme C et D');
  verifier(await page.eval(() => [...document.querySelectorAll('.ch-bloc-vide')].length === 2 && document.querySelector('.ch-ajouter[data-partie="3"]').getAttribute('aria-disabled') === 'true' && /La boucle C est vide/.test(document.querySelector('.ch-ajouter[data-partie="3"]').dataset.bulle)), 'blocs en pointillé, « Ajouter C » grisé et dit pourquoi');
  const avantOrdre = await contenu();
  // quitter l'appli attend que l'ordre soit parti : le dernier `occupe` dit si elle est retenue
  await page.eval(() => { const { pont } = window.fm1.ctx; const vrai = pont.appeler; window.__retenue = []; pont.appeler = function (nom, args) { if (nom === 'occupe') window.__retenue.push(args.oui); return vrai.call(this, nom, args); }; });
  const retenue = () => page.eval(() => window.__retenue.at(-1));
  await page.clic('.ch-enlever');
  verifier(await retenue() === true, 'ordre pas encore parti : la fermeture attend');
  verifier(await lettres() === 'AB' && await statut() === 'Pas encore envoyé', `enlevés à l’écran (${await lettres()})`);
  verifier(await contenu() === avantOrdre, 'rien n’est écrit tout de suite');
  verifier(await envoye() && await blocs() === 'A4 B4', `écrit 2 s après (${await blocs()})`);
  verifier(await retenue() === false, 'ordre parti : la fermeture est rendue');
  await defaire();
  // l'ordre changé SUR le FM-1, popup ouverte : la bande suit, le geste d'après s'y ajoute, ⌘Z n'enlève que lui
  const surMachine = (ordre) => page.eval(async (o) => { const { ecrireOrdre } = await import('/chanson.js'); await ecrireOrdre(window.fm1.ctx.karma, o); }, ordre);
  const ordreDepart = await ordre();
  await surMachine({ recommencer: false, blocs: [{ partie: 1, mesures: 7 }, { partie: 2, mesures: 3 }] });
  verifier(await page.jusqua(() => document.querySelectorAll('.ch-bloc').length === 2 && /7 mesures/.test(document.querySelector('.ch-bloc').textContent), 5000).then(() => true, () => false), 'ordre changé sur le FM-1 : la bande suit');
  await page.clic('.ch-ajouter[data-partie="1"]'); await envoye();
  verifier(await blocs() === 'A7 B3 A4', `un geste s’ajoute à l’ordre du FM-1 (${await blocs()})`);
  await defaire();
  verifier(await blocs() === 'A7 B3', `⌘Z n’enlève que lui (${await blocs()})`);
  // changé pendant que mon geste attend de partir : rien n'est écrasé, c'est dit, et ⌘Z ne vise pas ce geste refusé
  const dernier = await page.eval(() => window.fm1.ctx.histoire.dernier);
  await page.clic('.ch-ajouter[data-partie="1"]');
  await surMachine({ recommencer: false, blocs: [{ partie: 2, mesures: 9 }] });
  verifier(await attendreMessage('L’ordre vient de changer sur le FM-1', 6000) && await blocs() === 'B9', `au même moment : l’ordre du FM-1 reste, et c’est dit (${await blocs()})`);
  verifier(await page.eval(() => window.fm1.ctx.histoire.dernier) === dernier, `le geste refusé quitte l’historique (${await page.eval(() => window.fm1.ctx.histoire.dernier)})`);
  await surMachine(ordreDepart); await attendre(2200);
  // débranché avant que l'ordre soit parti : l'appli doit pouvoir se fermer
  await page.clic('.ch-ajouter[data-partie="1"]');
  verifier(await retenue() === true, 'un geste : la fermeture attend');
  await page.eval(() => window.fm1.ctx.pont.simuler.brancher(false));
  await attendre(400);
  verifier(await retenue() === false, 'débranché : la fermeture est rendue');
  await page.eval(() => window.fm1.ctx.pont.simuler.brancher());
  await page.jusqua(() => window.fm1.ctx.karma.etat.connecte, 8000); await repos(); await attendre(600);
  await fermer(); await ouvrir(); await cartesLues();
  verifier(await contenu() === avantOrdre, 'rebranché : l’ordre du FM-1 n’a pas bougé');
  const suite = () => page.eval(() => [document.querySelector('#ch-recommencer').checked, document.querySelector('.ch-ensuite').textContent]);
  const [coche, dit1] = await suite();
  verifier(coche ? /^Elle recommence jusqu/.test(dit1) : /^À la fin, elle s’arrête et ta boucle revient/.test(dit1), `la phrase suit la case (${coche} : ${dit1})`);
  await page.clic('#ch-recommencer'); await attendre(150);
  const [coche2, dit2] = await suite();
  verifier(coche2 !== coche && (coche2 ? /^Elle recommence jusqu/ : /^À la fin, elle s’arrête/).test(dit2), `la case change la phrase (${coche2} : ${dit2})`);
  await page.clic('#ch-recommencer'); await envoye();
  await defaire(); await defaire();
  verifier(await contenu() === avantOrdre, 'retour à l’ordre d’avant');
  await page.clic('.ch-enlever'); await envoye();
  await defaire();
  verifier(await contenu() === avantOrdre, '⌘Z : l’ordre d’avant, octet pour octet');
  await defaire(true);
  verifier(await blocs() === 'A4 B4', '⇧⌘Z');

  titre('ordre : gestes');
  const base = await contenu();
  const autres = await objets();
  await ouvrir(); await cartesLues();
  await page.clic('.ch-ajouter[data-partie="1"]');
  await page.clic(`${bloc(3)} .ch-moins`);
  await page.clic(`${bloc(3)} .ch-moins`);
  await page.clic(`${bloc(3)} .ch-moins`);
  await page.clic(`${bloc(3)} .ch-moins`);
  await page.clic(`${bloc(3)} .ch-moins`);
  verifier(await page.eval(() => /^1 tour · \d+ mesures?$/.test(document.querySelector('.ch-bloc:nth-child(3) .ch-duree').textContent) && document.querySelector('.ch-bloc:nth-child(3) .ch-moins').getAttribute('aria-disabled') === 'true'), '− jusqu’à « 1 tour », puis grisé');
  await page.clic(`${bloc(3)} .ch-plus`);
  await page.clic(`${bloc(3)} .ch-plus`);
  await page.clic(`${bloc(1)} .ch-plus`);
  // Option et flèches, au clavier
  await page.eval(() => document.querySelector('.ch-bloc:nth-child(1) .ch-corps').focus());
  await page.frapper('ArrowRight', { modifiers: 1 });
  verifier(await lettres() === 'BAA' && await page.eval(() => document.activeElement === document.querySelector('.ch-bloc:nth-child(2) .ch-corps')), `Option + → : déplacé, le clavier suit (${await lettres()})`);
  await page.frapper('ArrowLeft', { modifiers: 1 });
  verifier(await lettres() === 'ABA', `Option + ← (${await lettres()})`);
  // à la souris : le premier bloc après le dernier
  const p1 = await page.centre(`${bloc(1)} .ch-duree`);
  const p3 = await page.centre(`${bloc(3)} .ch-plus`);
  await page.glisser(p1, { x: p3.x + 80, y: p3.y });
  verifier(await lettres() === 'BAA', `glisser : le bloc va à la fin (${await lettres()})`);
  // Échap annule le glisser et la popup reste
  const g1 = await page.centre(`${bloc(1)} .ch-duree`);
  await page.souris('mouseMoved', g1, { buttons: 0, button: 'none' });
  await page.souris('mousePressed', g1);
  await page.souris('mouseMoved', { x: g1.x + 500, y: g1.y });
  await page.frapper('Escape');
  await page.souris('mouseReleased', { x: g1.x + 500, y: g1.y });
  verifier(await lettres() === 'BAA' && await page.eval(() => document.querySelector('.mx-menu').matches(':popover-open') && !document.querySelector('.ch-pris, [data-ici]')), 'Échap : rien ne bouge, la popup reste');
  await page.clic(`${bloc(3)} .ch-retirer`);
  await page.clic('#ch-recommencer');
  verifier(await envoye(), 'envoyé 2 s après le dernier geste');
  const fin = await ordre();
  verifier(fin.recommencer === true && await blocs() === 'B4 A2', `l’ordre écrit (${await blocs()}, recommencer ${fin.recommencer})`);
  const apresOrdre = await contenu();
  const octets = (d) => [...atob(d)].map((c) => c.charCodeAt(0));
  const differents = await page.eval((a, b) => [...atob(a)].map((c, i) => (c === atob(b)[i] ? null : i)).filter((i) => i !== null), base, apresOrdre);
  verifier(differents.length && differents.every((i) => i >= 48 && i < 84), `objet 1 : seuls les octets 48 à 83 changent (${differents})`);
  verifier(egal({ ...await objets(), 1: 0 }, { ...autres, 1: 0 }), 'ta boucle, A à D, réglages et sons intacts');
  verifier(await page.eval(() => /^\d+( min \d\d| s) à \d+ BPM$/.test(document.querySelector('.ch-total').textContent)), `la durée est dite (${await page.eval(() => document.querySelector('.ch-total').textContent)})`);
  // Tout ce qui joue : l'objet 1 sans les entrées au-delà du nombre de blocs (elles gardent ce qu'elles avaient).
  const utile = (d) => { const o = octets(d); o.fill(0, 52 + 2 * o[48], 84); return o.join(); };
  const N = 13;
  for (let i = 0; i < N; i++) await defaire();
  verifier(utile(await contenu()) === utile(base), `${N} ⌘Z (un par geste) : l’ordre d’avant, octet pour octet sur ce qui joue`);
  for (let i = 0; i < N; i++) await defaire(true);
  verifier(utile(await contenu()) === utile(apresOrdre), `${N} ⇧⌘Z : octet pour octet sur ce qui joue`);

  titre('ordre : envoi à la fermeture et avant Lecture');
  await ouvrir(); await cartesLues();
  await page.clic('.ch-ajouter[data-partie="2"]');
  await fermer();
  await attendre(900);
  verifier(await blocs() === 'B4 A2 B4', `fermé avant 2 s : envoyé (${await blocs()})`);
  await ouvrir(); await cartesLues();
  await page.clic('.ch-ajouter[data-partie="1"]');
  await page.clic('.btn.lecture');
  await page.jusqua(() => window.fm1.ctx.karma.etat.transport.joue === true, 6000);
  verifier(await blocs() === 'B4 A2 B4 A4', `Lecture avant 2 s : l’ordre part avant (${await blocs()})`);

  titre('pendant la lecture, rien n’est lu en mémoire');
  await page.eval(() => {
    const { jumeau } = window.fm1.ctx.pont;
    window.__lu = 0;
    const brut = jumeau.sysex;
    window.__rendreSysex = () => { jumeau.sysex = brut; };
    jumeau.sysex = (c, a = []) => { if (c === 34 || c === 35) window.__lu++; return brut(c, a); };
  });
  await ouvrir();
  await attendre(1500);
  verifier(await page.eval(() => window.__lu === 0), 'ouvrir en lecture ne lit pas la mémoire');
  verifier(await page.eval(() => document.querySelector('.ch-bande.ch-figee') !== null && !document.querySelector('.ch-joue').hidden && document.querySelector('.ch-ajouter').getAttribute('aria-disabled') === 'true'), 'bande grisée, phrase et « Arrêter »');
  await page.clic('.ch-arreter');
  await page.jusqua(() => window.fm1.ctx.karma.etat.transport.joue === false, 6000);
  await attendre(500);
  verifier(await page.eval(() => window.__lu > 0 && document.querySelector('.ch-joue').hidden && document.querySelectorAll('.ch-bloc').length > 0), 'à l’arrêt : relu, la bande revient');
  await page.eval(() => window.__rendreSysex());

  titre('deux tempos');
  await fermer();
  await page.eval(async () => {
    const { karma } = window.fm1.ctx; const { ecrireOrdre } = await import('/chanson.js');
    await karma.reglerGlobal(0, 95); await karma.vider(); await karma.enregistrerProjet(1);
    await karma.reglerGlobal(0, 100); await karma.vider(); await karma.enregistrerProjet(2);
    await ecrireOrdre(karma, { recommencer: false, blocs: [{ partie: 1, mesures: 4 }, { partie: 2, mesures: 4 }] });
  });
  await ouvrir(); await cartesLues();
  const tempos = () => page.eval(() => [document.querySelector('.ch-tempos').hidden, document.querySelector('.ch-tempos').textContent, document.querySelector('.ch-carte[data-lettre="A"] .ch-bpm')?.textContent]);
  const [cache, ditTempo, surA] = await tempos();
  verifier(!cache && /^A est à 95 BPM et B à 100\. Le FM-1 joue toute la chanson à un seul tempo/.test(ditTempo) && surA === '95 BPM', `deux tempos : dit (${ditTempo}, ${surA})`);
  await page.eval(async () => { const { karma } = window.fm1.ctx; await karma.enregistrerProjet(1); });
  verifier(await page.jusqua(() => document.querySelector('.ch-tempos').hidden, 5000).then(() => true, () => false), 'le même partout : plus rien à dire');

  titre('garder et charger la chanson');
  await page.eval((n) => { document.querySelector('.mx-champ').value = n; document.querySelector('.mx-champ').focus(); }, 'Ma chanson');
  await page.frapper('Enter', { texte: '\r' });
  await attendre(200); await repos();
  const fc = (await fichiers()).find((f) => f.titre === 'Ma chanson');
  verifier(fc?.nom === 'Ma chanson.fm1chanson.json' && fc.type === 'chanson', `Entrée garde la chanson (${fc?.nom}, ${fc?.type})`);
  const gardee = await objets();
  await page.eval(async () => {
    const { karma } = window.fm1.ctx;
    const { ecrireOrdre } = await import('/chanson.js');
    await karma.reglerPas(0, 5, { notes: [52], temps: 'note', velocite: 90 }); await karma.vider();
    await karma.enregistrerProjet(3);
    await ecrireOrdre(karma, { recommencer: false, blocs: [{ partie: 3, mesures: 2 }] });
  });
  await fermer(); await calme(600);
  const changee = await objets();
  await ouvrir(); await cartesLues();
  const li = `.mx-liste li[data-nom="${fc.nom}"]`;
  verifier(await page.eval((s) => document.querySelector(`${s} .mx-genre`).textContent === 'Chanson' && /^Ordre /.test(document.querySelector(`${s} .mx-sons`).textContent) && !document.querySelector(`${s} .mx-mettre`), li), 'ligne « Chanson », sans « Mettre en »');
  const t0 = Date.now();
  await page.clic(`${li} .mx-charger`);
  const qg2 = await question();
  verifier(qg2.titre === 'Charger « Ma chanson » ?' && qg2.focus === 'Annuler', `question (${qg2.titre})`);
  await repondre('oui'); await repos();
  const duree = Date.now() - t0;
  verifier(egal(await objets(), gardee), `chargée : tout revient, octet pour octet (${duree} ms, ${Object.keys(gardee).filter((k) => gardee[k] !== changee[k]).length} objets)`);
  await defaire();
  verifier(egal(await objets(), changee), '⌘Z : la chanson d’avant, octet pour octet');
  await defaire(true);
  verifier(egal(await objets(), gardee), '⇧⌘Z');

  titre('la chanson en cours');
  const enCours = () => page.eval(() => [document.querySelector('.ch-quelle').textContent.trim(), document.querySelector('.mx-champ').value]);
  await ouvrir(); await cartesLues();
  verifier(egal(await enCours(), ['« Ma chanson »', 'Ma chanson']), `son nom est affiché et proposé (${JSON.stringify(await enCours())})`);
  await page.eval(async () => { const { karma } = window.fm1.ctx; await karma.reglerPas(0, 7, { notes: [59], temps: 'note', velocite: 90 }); await karma.vider(); });
  await fermer(); await ouvrir(); await cartesLues();
  verifier((await enCours())[0] === '« Ma chanson », changements pas gardés', `un changement se voit (${(await enCours())[0]})`);
  await page.clic(`${li} .mx-charger`);
  verifier(/« Ma chanson » a des changements pas gardés/.test((await question()).texte), 'charger : la question le rappelle');
  await repondre('non');
  await page.clic('.mx-garder-ok');
  const qr = await question();
  verifier(qr.titre === 'Remplacer « Ma chanson » ?', `garder : question (${qr.titre})`);
  await repondre('oui'); await repos();
  const avancee = await objets();
  const siennes = (await fichiers()).filter((f) => f.type === 'chanson');
  verifier(siennes.length === 1 && siennes[0].nom === fc.nom && (await enCours())[0] === '« Ma chanson »', `mise à jour, un seul fichier (${siennes.map((f) => f.nom)})`);
  await page.eval(async () => { const { karma } = window.fm1.ctx; await karma.reglerPas(0, 9, { notes: [61], temps: 'note', velocite: 90 }); await karma.vider(); });
  await page.clic(`${li} .mx-charger`); await question(); await repondre('oui'); await repos();
  verifier(egal(await objets(), avancee), 'rechargée : c’est la version à jour');
  // renommer la chanson en cours : ⌘Z et ⇧⌘Z la suivent
  await ouvrir(); await cartesLues();
  await page.clic(`${li} .mx-renommer`); await attendre(150);
  await page.eval(() => { document.querySelector('.mx-champ-renommer').value = 'Ma chanson bis'; });
  await page.frapper('Enter', { texte: '\r' }); await attendre(300);
  verifier(egal(await enCours(), ['« Ma chanson bis »', 'Ma chanson bis']), `renommée : le nom suit (${JSON.stringify(await enCours())})`);
  await defaire(); await defaire(true); await ouvrir(); await cartesLues();
  verifier((await enCours())[0] === '« Ma chanson bis »', `⌘Z puis ⇧⌘Z : toujours le nouveau nom (${(await enCours())[0]})`);
  // une autre du même titre, déposée : numérotée, et c'est celle qu'on charge qui est mise à jour
  const originale = await page.eval((n) => window.fm1.ctx.pont.appeler('fichiers.lire', { nom: n }), 'Ma chanson bis.fm1chanson.json');
  await deposer('autre.fm1chanson.json', JSON.stringify({ ...originale, ordre: { recommencer: true, blocs: [{ partie: 1, mesures: 9 }] } }));
  await page.jusqua(async () => (await window.fm1.ctx.pont.appeler('fichiers.lister')).filter((f) => f.type === 'chanson').length === 2, 8000); await attendre(700);
  const deux = (await fichiers()).filter((f) => f.type === 'chanson').map((f) => [f.nom, f.titre]);
  verifier(new Set(deux.map((x) => x[1])).size === 2, `même titre déposé : numéroté (${JSON.stringify(deux)})`);
  const doublon = deux.find((x) => x[1] !== 'Ma chanson bis')[0];
  await page.eval((n) => window.fm1.ctx.pont.appeler('fichiers.corbeille', { nom: n }), doublon);
  await page.clic(`.mx-liste li[data-nom="${doublon}"] .mx-charger`); await attendre(400);
  verifier(await sansQuestion() && /n’est plus dans le dossier/.test(await message()), `fichier disparu : dit, rien de chargé (${await message()})`);
  await ouvrir();
  await page.clic('.mx-liste li[data-nom="Ma chanson bis.fm1chanson.json"] .mx-renommer'); await attendre(150);
  await page.eval(() => { document.querySelector('.mx-champ-renommer').value = 'Ma chanson'; });
  await page.frapper('Enter', { texte: '\r' }); await attendre(300);
  await defaire(); await defaire();
  verifier(egal(await objets(), changee), 'retour à la chanson d’avant');

  titre('nouvelle chanson');
  await ouvrir(); await cartesLues();
  await page.clic('.mx-neuve');
  const qn = await question();
  verifier(qn.focus === 'Annuler' && /A à D sont vidées/.test(qn.texte), 'une confirmation');
  await repondre('oui'); await repos(); await attendre(400);
  const neuve = await objets();
  verifier([2, 3, 4, 5].every((id) => neuve[id] === '0:0') && await blocs() === 'A4' && neuve[0] !== changee[0], `A à D vides, ordre A, ta boucle à zéro (${await blocs()})`);
  await ouvrir(); await cartesLues();
  verifier(await page.eval(() => document.querySelector('.ch-vides span').textContent === 'Sauve d’abord ta boucle dans A, puis une autre dans B.' && document.querySelector('.ch-enlever').hidden), 'A à D vides : par où commencer, sans avertissement ni « Enlever ces blocs »');
  verifier(egal(await page.eval(() => [document.querySelector('.ch-quelle').textContent, document.querySelector('.mx-champ').value]), ['', 'Chanson 1']), 'plus de nom : « Chanson 1 » est proposé');
  await fermer();
  await defaire();
  verifier(egal(await objets(), changee), '⌘Z : tout revient, octet pour octet');

  titre('PLAY au milieu');
  await ouvrir(); await cartesLues();
  await playPendant();
  await oublierMessages();
  await page.clic(`${li} .mx-charger`);
  await oui();
  verifier(/L’état d’avant est remis/.test(await message()) && await arrete() && egal(await objets(), changee), `lecture arrêtée, rien à moitié (${await message()})`);

  titre('débranché au milieu');
  // la coupure tombe `n` trames après le début de l'écriture ; une vingtaine de trames par boucle
  const couper = async (n) => {
    await page.eval((x) => { const { karma, pont } = window.fm1.ctx; const brut = karma.restaurer; karma.restaurer = (...a) => { karma.restaurer = brut; pont.simuler.couperDans(x); return brut(...a); }; }, n);
    await ouvrir(); await cartesLues();
    await oublierMessages();
    await page.clic(`${li} .mx-charger`);
    await question(); await repondre('oui');
    verifier(await attendreMessage('débranché en route\\. Rebranche-le.*« Avant de charger Ma chanson »'), `${n} : dit, et où est l’état d’avant (${await message()})`);
    await page.eval(() => window.fm1.ctx.pont.simuler.brancher(true));
    await page.jusqua(() => window.fm1.ctx.karma.etat.pret, 20000);
    await page.jusqua(() => !window.fm1.ctx.morceaux.reprend, 15000);
    await attendre(300);
    return page.eval(() => document.querySelector('dialog.confirmation[open]:not(.mx-attente) h2')?.textContent ?? '');
  };
  verifier(await couper(3) === '' && /n’est pas chargée\. Rien n’a bougé/.test(await message()) && egal(await objets(), changee), `rien d’écrit : dit (${await message()})`);
  let melange = 0;
  for (const [n, reponse] of [[20, 'oui'], [32, 'non'], [45, 'oui']]) {
    const boite = await couper(n);
    if (boite) {
      melange++;
      verifier(/^Remettre le FM-1 comme avant/.test(boite) && !egal(await objets(), changee), `${n} : une partie écrite, l’appli propose (${boite})`);
      await repondre(reponse); await attendre(400); await repos();
      if (reponse === 'non') { verifier(!egal(await objets(), changee), `${n} : non, rien ne bouge`); await fermer(); await defaire(); }
    } else await defaire();
    await page.jusqua(() => !window.fm1.ctx.morceaux.enCours, 30000); await attendre(700);
    verifier(egal(await objets(), changee), `${n} : état d’avant remis${reponse === 'non' ? ' par ⌘Z' : ' en un clic'}, octet pour octet`);
    verifier(await page.eval(() => !document.querySelector('.sv-conf')?.open), `${n} : une seule question`);
  }
  verifier(melange > 0, 'au moins une coupure laisse un mélange');
  verifier((await fichiers()).some((f) => /^Avant de charger Ma chanson/.test(f.titre)), 'l’état d’avant est gardé sur le Mac');
  await ouvrir(); await cartesLues();
  await page.clic(`${li} .mx-charger`);
  await oui();
  verifier(egal(await objets(), avancee), 'recommencer suffit');
  await defaire();

  // Écrire une place fait bouger ta boucle un instant : quel que soit le moment de la coupure, tout revient, ta boucle comprise.
  titre('place coupée');
  const relier = async () => {
    await page.eval(() => window.fm1.ctx.pont.simuler.brancher(true));
    await page.jusqua(() => window.fm1.ctx.karma.etat.pret, 20000);
    await page.jusqua(() => !window.fm1.ctx.morceaux.reprend, 15000); await attendre(300);
  };
  const boite = () => page.eval(() => document.querySelector('dialog.confirmation[open]:not(.mx-attente) h2')?.textContent ?? '');
  // `n` trames après le début de l'écriture, ou juste après que la machine a pris une autre boucle à la place de la tienne
  const armer = (n) => page.eval(async (x) => {
    const { karma, pont } = window.fm1.ctx;
    if (x === 'boucle') {
      const { CMD } = await import('/karma.js'); const { jumeau } = pont; const brut = jumeau.sysex;
      jumeau.sysex = async function (c, a) { const r = await brut.call(this, c, a); if (c === CMD.PROJECT && a[0] === 0) { jumeau.sysex = brut; pont.simuler.brancher(false); } return r; };
      return;
    }
    if (x.places) {      // après la énième place écrite
      const { CMD } = await import('/karma.js'); const { jumeau } = pont; const brut = jumeau.sysex; let reste = x.places;
      jumeau.sysex = async function (c, a) { const r = await brut.call(this, c, a); if (c === CMD.BK_PUT && a[0] === 2 && --reste === 0) { jumeau.sysex = brut; pont.simuler.brancher(false); } return r; };
      return;
    }
    const brut = karma.restaurer; karma.restaurer = (...a) => { karma.restaurer = brut; pont.simuler.couperDans(x); return brut(...a); };
  }, n);
  const couperVider = async (n) => {
    await armer(n);
    await ouvrir(); await cartesLues();
    await page.clic(`${carte('B')} [data-geste="vider"]`);
    await question(); await repondre('oui');
    await page.jusqua(() => !window.fm1.ctx.morceaux.enCours && !window.fm1.ctx.karma.etat.connecte, 15000);
  };
  await changer(9); await calme(300);      // ta boucle porte quelque chose qu'aucune place n'a
  const mienne = await objets();
  for (const [n, attendu] of [[2, 'rien'], ['boucle', 'mélange'], [8, 'tout']]) {
    await couperVider(n); await relier();
    const la = await objets();
    const vu = await boite() ? 'mélange' : egal(la, mienne) ? 'rien' : 'tout';
    verifier(vu === attendu && (vu !== 'mélange' || la[0] !== mienne[0]) && (vu !== 'tout' || la[0] === mienne[0]), `coupée (${n}) : ${vu}, ${await message()}`);
    if (vu === 'mélange') { await repondre('oui'); await attendre(400); } else if (vu === 'tout') { await fermer(); await defaire(); }
    await repos(); await attendre(500);
    verifier(egal(await objets(), mienne), `coupée (${n}) : tout revient, ta boucle comprise`);
  }

  // rebranché alors qu'il joue : elle le dit, et propose à l'arrêt ; coupée encore pendant la remise : elle vise toujours l'état d'avant
  titre('coupé deux fois');
  const avantDeux = await objets();
  await armer({ places: 2 });
  await ouvrir(); await cartesLues();
  await page.clic('.mx-neuve'); await question(); await repondre('oui');
  await page.jusqua(() => !window.fm1.ctx.morceaux.enCours && !window.fm1.ctx.karma.etat.connecte, 20000);
  await page.eval(() => window.fm1.ctx.pont.simuler.brancher(true));
  await page.jusqua(() => window.fm1.ctx.karma.etat.pret, 20000);
  await page.jusqua(() => !window.fm1.ctx.morceaux.reprend, 15000); await attendre(300);
  verifier(/^Remettre/.test(await boite()) && !egal(await objets(), avantDeux), 'première coupure : elle propose de remettre');
  await armer({ places: 1 });
  await repondre('oui');
  await page.jusqua(() => window.fm1.ctx.morceaux.reprend, 20000);
  await relier();
  if (await boite()) { await repondre('oui'); await attendre(400); await repos(); await page.jusqua(() => !window.fm1.ctx.morceaux.enCours, 30000); await attendre(500); }
  verifier(egal(await objets(), avantDeux), 'coupée encore pendant la remise : l’état d’origine revient');
  await fermer();

  titre('fichier abîmé');
  const modeleC = await page.eval((x) => window.fm1.ctx.pont.appeler('fichiers.lire', { nom: x }), fc.nom);
  const abimee = structuredClone(modeleC);
  abimee.parties[0].data = `${abimee.parties[0].data.slice(0, 400)}${abimee.parties[0].data[400] === 'A' ? 'B' : 'A'}${abimee.parties[0].data.slice(401)}`;
  await espionner();
  await oublierMessages();
  const avantImport = await objets();
  await espionner();
  await deposer('abimee.fm1chanson.json', JSON.stringify(abimee));
  verifier(await attendreMessage('abîmé', 5000), `refusée, dit (${await message()})`);
  verifier(!(await ecrits()).length && egal(await objets(), avantImport), 'rien d’écrit');
  await oublierMessages();
  await deposer('venue.fm1chanson.json', JSON.stringify({ ...modeleC, nom: 'Venue' }));
  verifier(await attendreMessage('Importé', 5000) && await page.eval(() => document.querySelector('.mx-menu').matches(':popover-open') && document.activeElement?.matches('.mx-charger')), `une bonne chanson s’importe et s’offre à « Charger » (${await message()})`);
  await fermer();
}
