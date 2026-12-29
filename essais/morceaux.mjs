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
  const garder = async (nom) => {
    await ouvrir();
    await page.eval((n) => { const c = document.querySelector('.mx-champ'); c.value = n; c.focus(); }, nom);
    await page.frapper('Enter', { texte: '\r' });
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
  verifier(await page.eval(() => document.activeElement === document.querySelector('.mx-champ') && document.querySelector('.mx-champ').value === 'Morceau 1'), 'le menu s’ouvre sur le nom proposé');
  await page.eval(async () => { await window.fm1.ctx.karma.reglerGlobal(84, 77); await window.fm1.ctx.karma.reglerGlobal(100, 41); });
  await calme(600);
  const travail = (await objets())[0];
  const reglages = duMorceau(await vues());
  await garder('Nuit');
  verifier(await attendreMessage('« Nuit » est gardé sur le Mac'), `gardé, et dit (${await message()})`);
  const f1 = (await fichiers()).find((f) => f.type === 'morceau');
  const c1 = f1 && await page.eval((n) => window.fm1.ctx.pont.appeler('fichiers.lire', { nom: n }), f1.nom);
  verifier(f1?.nom === 'Nuit.fm1morceau.json' && egal(Object.keys(c1), ['format', 'version', 'firmware', 'nom', 'date', 'objet', 'globaux']) && c1.format === 'fm1-morceau', `fichier au format prévu (${f1?.nom})`);
  verifier(`${c1.objet.len}:${c1.objet.crc}` === travail, 'il contient le travail en cours, octet pour octet');
  verifier([...Object.values(c1.globaux.communs), ...c1.globaux.pistes.flatMap((p) => Object.values(p))].join(' ') === reglages && c1.globaux.communs[84] === 77 && c1.globaux.pistes[0][100] === 41, 'et les réglages que le projet ne contient pas');
  verifier(egal(await objets(), { ...m0, 0: travail }), 'garder n’écrit rien dans le FM-1');
  verifier(await page.eval(() => document.activeElement?.matches('.mx-charger') && document.querySelector('.mx-liste li.recu b').textContent === 'Nuit'), 'le morceau gardé est montré, clavier sur « Charger »');
  verifier(await page.eval(() => /\d{4}, \d\d:\d\d/.test(document.querySelector('.mx-infos small').textContent) && document.querySelector('.mx-sons').textContent.split(' · ').length === 3 && !/inconnu/.test(document.querySelector('.mx-sons').textContent)), 'la ligne dit la date et les trois sons');
  await garder('Nuit');
  verifier((await fichiers()).filter((f) => f.type === 'morceau').map((f) => f.titre).toSorted().join() === 'Nuit,Nuit 2', 'même nom : « Nuit 2 », l’autre n’est pas écrasé');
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
  verifier(q.titre === 'Charger « Nuit » ?' && q.focus === 'Annuler' && /remplace le travail en cours/.test(q.texte), `question courte, clavier sur « Annuler » (${JSON.stringify(q)})`);
  await page.frapper('Escape');
  await attendre(300);
  verifier(egal(await objets(), autre) && await page.eval(() => document.querySelector('.mx-menu').matches(':popover-open') && document.activeElement?.matches('.mx-charger')), 'Échap : rien ne change, on revient au menu');
  await page.clic(`${await ligne('Nuit')} .mx-charger`);
  await question();
  await repondre('oui');
  await repos();
  verifier(await attendreMessage('« Nuit » est chargé\\.'), `chargé, et dit (${await message()})`);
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
  verifier(/est dans la partie C\. Une partie du FM-1 ne retient pas les générateurs/.test(await message()), `le générateur perdu est dit (${await message()})`);
  verifier(await page.eval(() => document.querySelector('.mx-menu').matches(':popover-open')), 'le menu reste ouvert');
  await ouvrir();
  await oublierMessages();
  await page.clic(`${await ligne('Nuit')} [data-partie="3"]`);
  const qc = await question();
  verifier(qc.titre === 'Remplacer la partie C ?' && qc.focus === 'Annuler', 'partie occupée : une question');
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
  verifier((await objets())[5] === avantC[0], 'le travail en cours rangé en D');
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
  verifier(qv.focus === 'Annuler' && /parties A à D, tes morceaux.*réglages du FM-1 ne bougent pas/.test(qv.texte), `une phrase dit ce qui reste (${qv.texte})`);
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
  verifier(await page.eval(() => !document.querySelector('.mx-menu [disabled], .mx-menu [aria-disabled="true"], .mx-vider[aria-disabled="true"], .parties .btn:not(.vide)[aria-disabled="true"], .parties [disabled]')), 'aucun bouton grisé');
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
  verifier(await attendreMessage('« À 124 » est chargé\\.') && Number(crcCharge) === attendu, `puis chargé (${crcCharge} / ${attendu})`);
  await page.clic('.btn.lecture');
  await page.jusqua(() => window.fm1.ctx.karma.etat.transport.joue === true, 5000);
  const demanderGarde = async (nom) => {
    await ouvrir();
    await page.eval((n) => { const c = document.querySelector('.mx-champ'); c.value = n; c.focus(); }, nom);
    await page.frapper('Enter', { texte: '\r' });
    await attendre(150);
  };
  await demanderGarde('Pris en jouant');
  const qg = await question();
  verifier(qg.titre === 'Le FM-1 joue. L’arrêter et garder ce morceau ?' && qg.ok === 'Arrêter et garder', `garder en jouant : la question (${JSON.stringify(qg)})`);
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
  await page.clic('.parties .btn:first-child');
  const qa = await question();
  verifier(/^Le FM-1 joue\. L’arrêter et charger la partie A \?$/.test(qa.titre), `partie A : même question (${qa.titre})`);
  await repondre('oui');
  verifier(await attendreMessage('Partie A chargée') && !await page.eval(() => window.fm1.ctx.karma.etat.transport.joue), 'arrêtée, puis chargée');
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
  await refuse('photo.json', { format: 'photo', version: 1 }, 'ni une sauvegarde, ni un morceau, ni un son', 'autre type');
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
  verifier(await attendreMessage('Morceau importé'), 'déposé sur la fenêtre : reconnu');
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
  verifier(await attendreMessage('Le FM-1 a été débranché\\. « À 124 » n’est pas chargé\\. Rebranche-le et recommence'), `coupé pendant l’écriture : dit, avec quoi faire (${await message()})`);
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
  verifier(await page.eval(() => !document.querySelector('.mx-debranche').hidden && document.querySelectorAll('.mx-liste li').length > 2 && [...document.querySelectorAll('.mx-charger, .mx-mettre-en, .mx-ranger-en, .mx-garder-ok')].every((b) => b.getAttribute('aria-disabled') === 'true') && !document.querySelector('.mx-exporter').hasAttribute('aria-disabled')), 'la liste reste lisible, exporter et renommer marchent');
  await fermer();
  await page.eval(() => window.fm1.ctx.pont.simuler.brancher(true));
  await page.jusqua(() => window.fm1.ctx.karma.etat.pret, 20000);
  await calme(800);
  verifier(egal(await objets(), avantCoupure), 'rebranché : le travail est entier, rien n’est à moitié écrit');
  verifier(await page.eval(() => !document.querySelector('dialog[open]')), 'et rien n’est annoncé comme interrompu');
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
  verifier(/La partie B n’est pas remplie/.test(await message()) && egal(await objets(), avantRefus), `mémoire du FM-1 en panne : dit, état d’avant intact (${await message()})`);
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
      const coupes = [...menu.querySelectorAll('button, small, label, .mx-mettre > span, h2, h3')].filter((e) => e.scrollWidth > e.clientWidth + 1 && e.clientWidth).map((e) => e.textContent);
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
  verifier(await attendreMessage('« Au clavier » est chargé'), 'Entrée, Tab, Entrée : chargé');
  await repos();
  await page.eval(() => document.querySelector('.mx-vider').focus());
  await page.frapper('Enter', { texte: '\r' });              // Espace, lui, lance la lecture
  await question();
  await page.frapper('Escape');
  await attendre(200);
  verifier(await sansQuestion() && /mx-vider/.test(await la()), 'page blanche : Entrée demande, Échap revient au bouton');
}
