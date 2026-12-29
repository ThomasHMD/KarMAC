// La mise à jour de KARMA : bouton, dialogue, sauvegarde préalable, refus, mémoire des choix, message après coup, et la
// décision de la veille. Contre le jumeau, jamais la vraie machine ni GitHub.
//   node essais/maj-karma.mjs [dossier de captures]
import { execFileSync } from 'node:child_process';
import { mkdtemp, rm, mkdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ouvrir } from './navigateur.mjs';
import { comparer, numero } from '../ihm/karma-versions.js';

let ok = 0;
let ko = 0;
const verifier = (quoi, vrai, detail = '') => {
  if (vrai) ok++;
  else { ko++; console.log(`✗   ${quoi} ${detail}`); }
};
const attendre = (ms) => new Promise((r) => setTimeout(r, ms));

verifier('versions comparées par nombres', comparer('3.10', '3.9') > 0 && comparer('3.2', '3.1.6') > 0 && comparer('3.2.0', '3.2') === 0 && comparer('3.1.6', '3.2') < 0);
verifier('numéro lu dans les deux écritures', numero('FELUCCA KARMA 3.1.6') === '3.1.6' && numero('v3.2') === '3.2' && numero('') === null);

const temp = await mkdtemp(join(tmpdir(), 'fm1-veille-'));
try {
  const ici = fileURLToPath(new URL('.', import.meta.url));
  execFileSync('swiftc', ['-swift-version', '5', '-parse-as-library', join(ici, '../veille/attente.swift'), join(ici, 'maj-veille.swift'), '-o', join(temp, 'essai')]);
  console.log(`veille ${execFileSync(join(temp, 'essai')).toString().trim()}`);
  ok++;
} catch (e) {
  ko++;
  console.log(`✗   veille : ${e.stdout ?? e.message}`);
} finally {
  await rm(temp, { recursive: true, force: true });
}

const base = '?jumeau&sauvegarde=/reference.json';
const page = await ouvrir({ largeur: 1440, hauteur: 900 });
const captures = process.argv[2];

const pret = () => page.jusqua(() => window.fm1.ctx.karma.etat.pret);
const aller = async (requete) => { await page.aller(base + requete); await pret(); await attendre(700); };
const visible = () => page.eval(() => {
  const b = document.querySelector('.maj-bouton');
  return b.getClientRects().length ? b.textContent.replace(/\s+/g, ' ').trim() : null;
});
const dialogue = () => page.eval(() => document.querySelector('.maj-boite')?.innerText ?? null);
const message = () => page.eval(() => document.querySelector('.maj-message')?.textContent ?? '');
const gardees = () => page.eval(async () => (await window.fm1.ctx.pont.appeler('fichiers.lister')).map((f) => f.titre).filter((t) => t.startsWith('Avant Karma')));
const parti = () => page.eval(() => window.fm1.ctx.pont.simuler.essaiMaj.parti);
const annoncer = async (maj) => { await page.eval((m) => window.fm1.ctx.pont.simuler.maj(m), maj); await attendre(700); };
const messages = () => page.eval(() => document.querySelector('#messages')?.innerText ?? '');

try {
  await aller('');
  verifier('sans annonce : pas de bouton', await visible() === null);
  await aller('&maj=hors-ligne');
  verifier('sans réseau : pas de bouton, aucun message', await visible() === null && !(await messages()).includes('Karma'));
  for (const tag of ['v3.1.6', 'v3.1.5', 'v3.0']) {
    await annoncer({ tag });
    verifier(`rien de plus récent (${tag}) : pas de bouton`, await visible() === null);
  }
  await annoncer({ tag: 'v3.10', date: '' });
  verifier('3.10 est plus récent', await visible() === 'Karma 3.10 disponible', await visible());

  await page.eval(() => localStorage.clear());
  await aller('&maj=nouvelle');
  verifier('bouton « Karma 3.2 disponible »', await visible() === 'Karma 3.2 disponible', await visible());
  await page.clic('.maj-bouton');
  const texte = await dialogue() ?? '';
  for (const t of ['Karma 3.2 est sorti', 'Ton FM-1 est en 3.1.6. La 3.2 date du 3 janvier 2027.', 'fa dièse 3', 'magnétophone', 'STUT', '« Install »',
    'Sauvegarder et mettre à jour', 'Notes complètes', 'Plus tard', 'Ignorer cette version']) verifier(`dialogue : ${t}`, texte.includes(t));
  if (captures) {
    await mkdir(captures, { recursive: true });
    for (const [l, h] of [[2560, 1308], [1440, 900], [1280, 800]]) {
      await page.taille(l, h);
      const r = await page.eval(() => { const d = document.querySelector('.maj-boite'); const q = d.getBoundingClientRect(); return [d.scrollHeight - d.clientHeight, q.top, q.bottom, innerHeight]; });
      verifier(`${l}x${h} : le dialogue tient sans défiler`, r[0] <= 0 && r[1] >= 0 && r[2] <= r[3], JSON.stringify(r));
      await page.capture(join(captures, `${l}x${h}-dialogue.png`));
      await page.eval(() => document.querySelector('.maj-boite').close());
      await page.capture(join(captures, `${l}x${h}-barre.png`));
      await page.clic('.maj-bouton');
    }
    await page.taille(1440, 900);
  }
  await page.clic('.maj-notes');
  verifier('notes complètes demandées à l’appli', await page.eval(() => window.fm1.ctx.pont.simuler.essaiMaj.notes) === 1);
  await page.frapper('Escape');
  await attendre(100);
  verifier('Échap ferme, le bouton reste', await dialogue() === null && await visible() !== null);

  // sauvegarde ratée : on s'arrête là
  await page.clic('.maj-bouton');
  await page.eval(() => {
    const p = window.fm1.ctx.pont;
    window.__vrai = p.appeler;
    p.appeler = (nom, a) => (nom === 'fichiers.ecrire' ? Promise.reject(new Error('disque plein')) : window.__vrai(nom, a));
  });
  await page.clic('.maj-aller');
  await page.jusqua(() => /échoué/.test(document.querySelector('.maj-message')?.textContent ?? ''));
  verifier('sauvegarde ratée : dit, rien ne part', (await message()).startsWith('La sauvegarde a échoué, rien n’est mis à jour.') && await parti() === null, await message());
  verifier('sauvegarde ratée : les boutons reviennent', await page.eval(() => !document.querySelector('.maj-aller').disabled));
  await page.eval(() => { window.fm1.ctx.pont.appeler = window.__vrai; });

  // aucun navigateur qui convienne : la raison de l'appli est dite telle quelle
  await page.eval(() => { window.fm1.ctx.pont.simuler.essaiMaj.refus = 'Il faut Chrome, Edge ou Brave.'; });
  await page.clic('.maj-aller');
  await page.jusqua(() => /Chrome/.test(document.querySelector('.maj-message')?.textContent ?? ''));
  verifier('pas de navigateur : dit', await message() === 'Il faut Chrome, Edge ou Brave.', await message());
  await page.eval(() => { window.fm1.ctx.pont.simuler.essaiMaj.refus = ''; });

  await page.clic('.maj-aller');
  await page.jusqua(() => window.fm1.ctx.pont.simuler.essaiMaj.parti);
  const noms = await gardees();
  verifier('sauvegarde complète « Avant Karma 3.2 … » faite avant de partir', noms.length >= 1 && noms.every((n) => n.startsWith('Avant Karma 3.2 ')), JSON.stringify(noms));
  const complete = await page.eval(async () => {
    const p = window.fm1.ctx.pont;
    const f = (await p.appeler('fichiers.lister')).find((x) => x.titre.startsWith('Avant Karma'));
    const c = await p.appeler('fichiers.lire', { nom: f.nom });
    return { ids: c.objects.length, avant: c.fm1.avantRestauration };
  });
  verifier('elle est complète et jamais effacée seule', complete.ids >= 10 && complete.avant === true, JSON.stringify(complete));
  verifier('départ avec la version d’avant', (await parti())?.avant === '3.1.6', JSON.stringify(await parti()));

  // plus tard : jusqu'au prochain lancement
  await aller('&maj=nouvelle');
  await page.clic('.maj-bouton');
  await page.clic('.maj-tard');
  await attendre(700);
  verifier('plus tard : le bouton s’en va', await visible() === null);
  await aller('&maj=nouvelle');
  verifier('au lancement suivant il revient', await visible() !== null);
  await page.clic('.maj-bouton');
  await page.clic('.maj-ignorer');
  await aller('&maj=nouvelle');
  verifier('ignorée : ne revient pas', await visible() === null);
  await annoncer({ tag: 'v3.3' });
  verifier('la suivante revient', await visible() === 'Karma 3.3 disponible', await visible());
  await page.clic('.maj-bouton');
  const pasEssayee = await dialogue() ?? '';
  verifier('pas encore essayée : dite, avec les notes, sans installation', pasEssayee.includes('Karma 3.3 est sorti. Cette appli n’a pas encore été essayée avec.')
    && pasEssayee.includes('Notes complètes') && !pasEssayee.includes('mettre à jour') && !pasEssayee.includes('Install'), pasEssayee);
  if (captures) await page.capture(join(captures, '1440x900-non-essayee.png'));
  await page.eval(() => localStorage.clear());

  // après la mise à jour
  await aller('');
  await annoncer({ tag: 'v3.1.6', avant: '3.1.6' });
  verifier('même version qu’avant : rien', !(await messages()).includes('installé'));
  await annoncer({ tag: 'v3.1.6', avant: '3.1.5' });
  verifier('version changée : « Karma 3.1.6 est installé. »', (await messages()).includes('Karma 3.1.6 est installé.'), await messages());
  verifier('dit une seule fois, et noté comme dit', await page.eval(() => document.querySelectorAll('#messages p').length) === 1);

  // la séquence joue : refus
  await aller('&maj=nouvelle&scenario=joue');
  await page.jusqua(() => window.fm1.ctx.lecture.joue);
  await page.clic('.maj-bouton');
  await page.clic('.maj-aller');
  await attendre(400);
  verifier('séquence qui joue : refus poli, ni sauvegarde ni départ', await message() === 'La séquence joue. Arrête-la, puis recommence.' && !(await gardees()).length && await parti() === null, await message());

  verifier('aucune erreur dans la page', !page.erreurs.length, page.erreurs.slice(0, 3).join(' | '));
} finally {
  await page.fermer();
}
console.log(`\n${ok} réussis, ${ko} ratés`);
process.exitCode = ko ? 1 : 0;
