// SPDX-License-Identifier: GPL-3.0-only
// L'aide, dans un Chromium sans tête, contre le jumeau (jamais la vraie machine) : node essais/aide.mjs
// Trois entrées (bouton, lien de « Chanson », menu du Mac), clavier, aucune trame, images, rien de coupé, et les
// phrases des pages prouvées sur le jumeau (aide-gestes.mjs).
import { ouvrir } from './navigateur.mjs';
import { prouver } from './aide-gestes.mjs';

const page = await ouvrir({ largeur: 2560, hauteur: 1308 });
const rates = [];
let ok = 0;
const verifier = (condition, quoi) => { if (condition) ok++; else rates.push(quoi); };
const attendre = (ms) => new Promise((r) => setTimeout(r, ms));
const FICHES = ['chanson', 'jouer', 'deuxieme', 'enchainer', 'changer', 'mettre', 'avant'];
const ANCIENNES = { touches: 'deuxieme', revenir: 'avant', songs: 'chanson', autre: 'changer', ecran: 'chanson' };   // liens et menu d'avant
const DESSINEES = FICHES.slice(1);   // celles qui montrent le FM-1 et ses écrans
const textes = new Set();

const CODES = { Escape: 27, End: 35, Home: 36, ArrowLeft: 37, ArrowUp: 38, ArrowRight: 39, ArrowDown: 40, Enter: 13 };
async function frappe(key) {
  const e = { key, code: key, windowsVirtualKeyCode: CODES[key] };
  await page.cdp('Input.dispatchKeyEvent', { type: 'rawKeyDown', ...e, ...(key === 'Enter' ? { type: 'keyDown', text: '\r' } : {}) });
  await page.cdp('Input.dispatchKeyEvent', { type: 'keyUp', ...e });
  await attendre(120);
}
const etat = () => page.eval(() => {
  const b = document.querySelector('#aide-fm1');
  return {
    ouverte: Boolean(b?.matches(':popover-open')),
    fiche: b?.querySelector('[role="tab"][aria-selected="true"]')?.dataset.onglet,
    montree: [...(b?.querySelectorAll('[role="tabpanel"]') ?? [])].filter((p) => !p.hidden).map((p) => p.id.slice(5)).join(),
    focus: document.activeElement?.className ?? '',
    onglet: document.activeElement?.dataset?.onglet ?? '',
    chanson: document.querySelector('.mx-menu').matches(':popover-open'),
  };
});
const fermer = async () => { await page.eval(() => { for (const p of document.querySelectorAll('[popover]:popover-open')) p.hidePopover(); }); await attendre(150); };
const menu = async (action) => { await page.eval((a) => window.fm1.ctx.pont.simuler.menu(a), action); await attendre(200); };

try {
  await page.aller('?jumeau');
  await page.jusqua(() => window.fm1.ctx.karma.etat.pret);
  await attendre(1500);
  await page.eval(() => {
    // la règle que Panneau.swift pose dans l'appli : l'aide doit rester sélectionnable par-dessus
    const s = new CSSStyleSheet();
    s.replaceSync('* { -webkit-user-select: none; user-select: none; }');
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, s];
    const j = window.fm1.ctx.pont.jumeau;
    const trames = (window.__trames = []);
    const brut = j.sysex;
    j.sysex = (c, a = []) => { trames.push(c); return brut(c, a); };
  });

  /* ---- le bouton, le clavier ---- */
  await page.clic('.pied .ai-bouton');
  await attendre(200);
  let e = await etat();
  verifier(e.ouverte && e.fiche === 'chanson' && e.montree === 'chanson' && e.onglet === 'chanson', `bouton : ouvre la première page, focus sur son onglet (${JSON.stringify(e)})`);
  for (const [t, attendue] of [['ArrowDown', 'jouer'], ['ArrowRight', 'deuxieme'], ['ArrowUp', 'jouer'], ['ArrowLeft', 'chanson'], ['ArrowUp', 'avant'], ['Home', 'chanson'], ['End', 'avant']]) {
    await frappe(t);
    e = await etat();
    verifier(e.fiche === attendue && e.montree === attendue && e.onglet === attendue, `clavier : ${t} mène à ${attendue} (${e.fiche}, focus ${e.onglet})`);
  }
  await frappe('Escape');
  e = await etat();
  verifier(!e.ouverte && e.focus === 'ai-bouton', `Échap ferme, focus rendu au bouton (${JSON.stringify(e)})`);

  /* ---- le lien de « Chanson » ---- */
  await page.clic('.mx-bouton');
  await page.jusqua(() => document.querySelector('.mx-menu').matches(':popover-open'));
  await attendre(1500);
  await page.clic('.ch-aide');
  await attendre(200);
  e = await etat();
  verifier(e.ouverte && FICHES.includes(e.fiche) && e.chanson, `lien : ouvre une page sans fermer la popup (${JSON.stringify(e)})`);
  await frappe('Escape');
  e = await etat();
  verifier(!e.ouverte && e.chanson && e.focus.includes('ch-aide'), `Échap rend la popup « Chanson » et le focus au lien (${JSON.stringify(e)})`);

  /* ---- le menu du Mac ---- */
  await menu('aide:avant');
  e = await etat();
  verifier(e.ouverte && e.fiche === 'avant' && e.chanson, `menu par-dessus « Chanson » : la popup reste dessous (${JSON.stringify(e)})`);
  await menu('aide:enchainer');
  e = await etat();
  verifier(e.ouverte && e.fiche === 'enchainer', `menu, aide déjà ouverte : change de fiche (${e.fiche})`);
  await fermer();
  for (const cle of FICHES) {
    await menu(`aide:${cle}`);
    e = await etat();
    verifier(e.ouverte && e.montree === cle, `menu : ${cle}`);
    await fermer();
  }
  for (const [avant, cle] of Object.entries(ANCIENNES)) {
    await menu(`aide:${avant}`);
    e = await etat();
    verifier(e.ouverte && e.montree === cle, `ancienne page ${avant} : mène à ${cle} (${e.montree})`);
    await fermer();
  }
  await menu('aide');
  verifier((await etat()).ouverte, 'menu « Aide KarMAC » : ouvre');
  await fermer();

  /* ---- aucune trame, rien d'arrêté ---- */
  const parcourir = () => page.eval((fiches) => {
    window.__trames.length = 0;
    document.querySelector('.ai-bouton').click();
    const ouverte = document.querySelector('#aide-fm1').matches(':popover-open');
    for (const c of fiches) document.querySelector(`#ai-o-${c}`).click();
    document.querySelector('.ai-fermer').click();
    return [ouverte, window.__trames.length];
  }, FICHES);
  let [ouverte, n] = await parcourir();
  verifier(ouverte && n === 0, `à l’arrêt : ouvrir, parcourir, fermer n’envoie aucune trame (${n})`);
  await page.eval(() => window.fm1.ctx.pont.jumeau.lecture(true));
  await page.jusqua(() => window.fm1.ctx.karma.etat.transport.joue);
  [ouverte, n] = await parcourir();
  verifier(ouverte && n === 0, `en lecture : aucune trame non plus (${n})`);
  // dans la durée : l'aide ouverte n'ajoute aucune commande à celles que l'appli envoie déjà en lecture
  const commandes = async () => { await page.eval(() => { window.__trames.length = 0; }); await attendre(4000); return page.eval(() => [...new Set(window.__trames)]); };
  const seule = await commandes();
  await menu('aide:deuxieme');
  const avec = await commandes();
  verifier(avec.every((c) => seule.includes(c)), `aide ouverte en lecture : mêmes commandes qu’avant (${seule} / ${avec})`);
  verifier(await page.eval(() => window.fm1.ctx.karma.etat.transport.joue), 'la lecture continue');
  await fermer();
  await page.eval(() => window.fm1.ctx.pont.jumeau.lecture(false));

  /* ---- ce qu'on voit, aux deux tailles ---- */
  for (const [largeur, hauteur] of [[2560, 1308], [1440, 900], [1280, 800], [1100, 800]]) {
    await page.taille(largeur, hauteur);
    for (const cle of FICHES) {
      await menu(`aide:${cle}`);
      const vu = await page.eval(async () => {
        const b = document.querySelector('#aide-fm1');
        const p = b.querySelector('[role="tabpanel"]:not([hidden])');
        const images = [...p.querySelectorAll('img')];
        await Promise.all(images.map((i) => i.decode().catch(() => {})));
        const dessins = await Promise.all([...p.querySelectorAll('svg image')].map(async (i) => (await fetch(i.getAttribute('href'))).ok));
        const r = b.getBoundingClientRect();
        p.scrollTop = p.scrollHeight;
        const bas = Math.max(...[...p.children].map((x) => x.getBoundingClientRect().bottom));
        return {
          cassees: images.filter((i) => !i.naturalWidth).map((i) => i.src).length + dessins.filter((d) => !d).length,
          images: images.length + dessins.length,
          dedans: r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight,
          large: p.scrollWidth - p.clientWidth,
          coupes: [...p.querySelectorAll('*')].filter((x) => !(x instanceof SVGElement) && x.clientWidth && !x.classList.contains('ai-lu') && x.scrollWidth > x.clientWidth + 1).map((x) => x.className || x.tagName),
          defile: p.scrollHeight - p.clientHeight,
          atteint: bas <= p.getBoundingClientRect().bottom + 1,
          choix: getComputedStyle(p.querySelector('h3')).userSelect,
          texte: p.textContent,
        };
      });
      const la = `${cle} à ${largeur} × ${hauteur}`;
      verifier(vu.cassees === 0 && (!DESSINEES.includes(cle) || vu.images > 0), `${la} : images chargées (${vu.cassees} cassées sur ${vu.images})`);
      verifier(vu.dedans && vu.large === 0 && !vu.coupes.length, `${la} : rien de coupé en largeur (${vu.large} ${vu.coupes})`);
      verifier(vu.atteint, `${la} : le bas s’atteint en défilant (${vu.defile})`);
      verifier(vu.choix === 'text', `${la} : texte sélectionnable (${vu.choix})`);
      verifier(!/\b(parties?|sections?|slots?|sc[eè]nes?|projets?)\b/i.test(vu.texte), `${la} : vocabulaire`);
      verifier(!/\brang|rejou|\bSTOP\b(?! FIRST)|morceau|place vide/i.test(vu.texte), `${la} : ni « ranger », ni « rejouer », ni bouton STOP`);
      textes.add(vu.texte);
      await fermer();
    }
  }
  /* ---- les boutons que la page « Une autre chanson » nomme existent dans « Chanson » ---- */
  await page.clic('.mx-bouton');
  await page.jusqua(() => document.querySelector('.mx-menu').matches(':popover-open'));
  await attendre(1500);
  const boutons = await page.eval(() => [...document.querySelectorAll('.mx-menu button')].map((b) => b.textContent));
  for (const nom of ['Garder la chanson', 'Nouvelle chanson']) verifier(boutons.includes(nom), `« Chanson » a son bouton « ${nom} »`);
  await fermer();
  verifier(!page.erreurs.length, `aucune erreur dans la page (${page.erreurs.join(' | ')})`);
} finally {
  await page.fermer();
}

// chaque phrase : écrite dans une fiche, et vraie sur le jumeau
const ecrit = [...textes].join(' ').replace(/\s+/g, ' ');
const { preuves } = await prouver();
for (const [phrase, p] of preuves) {
  verifier(ecrit.includes(phrase), `preuve d’une phrase qui n’est dans aucune page : « ${phrase} »`);
  verifier(p.ok, `« ${phrase} » : ${p.mesure}`);
}

console.log(`aide : ${preuves.size} phrases prouvées sur le jumeau`);
console.log(`aide : ${ok} vérifications passées, ${rates.length} ratées`);
for (const r of rates) console.log(`  raté : ${r}`);
process.exit(rates.length ? 1 : 0);
