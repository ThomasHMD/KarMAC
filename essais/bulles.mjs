// Les infobulles, les repères « i », l'interrupteur, la séquence vide, la carte de grooves et le kit non HEX :
// de vrais événements de souris et de clavier (CDP) sur le jumeau, à trois tailles. Jamais la vraie machine.
//   node essais/bulles.mjs            les trois tailles en parallèle
//   node essais/bulles.mjs 2560 1280  une seule
import { ouvrir } from './navigateur.mjs';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const TAILLES = [[1280, 800], [1440, 900], [2560, 1280]];
if (!process.argv[2]) {
  const sorties = await Promise.all(TAILLES.map(([l, h]) => new Promise((r) => {
    const fils = spawn(process.execPath, [fileURLToPath(import.meta.url), String(l), String(h)], { stdio: ['ignore', 'pipe', 'inherit'] });
    let texte = '';
    fils.stdout.on('data', (d) => { texte += d; });
    fils.on('close', (code) => r({ code, texte }));
  })));
  for (const s of sorties) process.stdout.write(s.texte);
  const total = sorties.map((s) => /(\d+) réussis, (\d+) ratés/.exec(s.texte)).map((m) => (m ? [+m[1], +m[2]] : [0, 1]));
  const [ok, ko] = total.reduce(([a, b], [c, d]) => [a + c, b + d], [0, 0]);
  console.log(`\nTOTAL ${ok} réussis, ${ko} ratés`);
  process.exit(ko || sorties.some((s) => s.code) ? 1 : 0);
}

const [L, H] = process.argv.slice(2).map(Number);
const attendre = (ms) => new Promise((r) => setTimeout(r, ms));
let ok = 0;
const rates = [];
const verifier = (quoi, condition, detail = '') => { if (condition) ok++; else rates.push(`${L}x${H} : ${quoi} ${detail}`); };

const page = await ouvrir({ largeur: L, hauteur: H });
try {
  await page.aller('?jumeau&sauvegarde=/reference.json');
  const js = (f, ...a) => page.eval(f, ...a);
  const calme = async (ms = 120) => { await attendre(ms); await js(() => window.fm1.ctx.karma.vider()); await attendre(ms); };
  const bouger = (p, extra = {}) => page.souris('mouseMoved', p, { buttons: 0, button: 'none', ...extra });
  const etat = () => js(() => {
    const b = document.getElementById('bulle');
    const ouverte = b.matches(':popover-open');
    const r = b.getBoundingClientRect();
    return { ouverte, texte: ouverte ? b.textContent : '', r: { x: r.x, y: r.y, d: r.right, b: r.bottom, l: r.width, h: r.height }, W: document.documentElement.clientWidth, H: innerHeight, reglage: b.classList.contains('reglage') };
  });
  // un coin neutre : la marque « FM-1 » n'a pas de bulle
  const loin = async (ms = 600) => { await js(() => scrollTo(0, 0)); await bouger({ x: 12, y: 12 }); await attendre(ms); };
  await js(() => {
    window.essai = {
      boite(e) { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, d: r.right, b: r.bottom }; },
      // un point de l'élément qui lui appartient vraiment à l'écran
      point(e) {
        e.scrollIntoView({ block: 'nearest' });
        const r = e.getBoundingClientRect();
        for (const [fx, fy] of [[0.5, 0.5], [0.15, 0.5], [0.85, 0.5], [0.5, 0.2], [0.5, 0.8], [0.05, 0.5]]) {
          const x = r.x + r.width * fx;
          const y = r.y + r.height * fy;
          const s = document.elementFromPoint(x, y);
          if (s && (s === e || e.contains(s)) && (e.matches('[data-repere]') || !s.closest('[data-repere]'))) return { x, y };
        }
        return null;
      },
      visibles(sel) { return [...document.querySelectorAll(sel)].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 3 && r.height > 3; }); },
    };
  });
  const coupe = (a, b) => a.x < b.d - 0.5 && b.x < a.d - 0.5 && a.y < b.b - 0.5 && b.y < a.b - 0.5;
  const dedans = (s) => s.r.x >= 0 && s.r.y >= 0 && s.r.d <= s.W && s.r.b <= s.H;
  const choisir = async (piste) => { await js((p) => window.fm1.ctx.choix.choisirPiste(p - 1), piste); await calme(250); };
  const moteur = async (piste, nom) => {
    await js(async (p, n) => {
      const k = window.fm1.ctx.karma;
      await k.choisirSon(p - 1, k.etat.machine.moteurs.indexOf(n), 0);
    }, piste, nom);
    await calme(250);
  };

  /* ---- jamais une redite : chaque `data-bulle` et `title` face au texte visible de son élément ---- */
  await js(() => {
    const norme = (t) => t.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}:]+/gu, ' ').trim();
    const nu = (t) => norme(t).replaceAll(':', ' ').replace(/\s+/g, ' ').trim();
    const visible = (el) => {
      const bouts = [];
      const marche = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      for (let n = marche.nextNode(); n; n = marche.nextNode()) {
        const p = n.parentElement;
        if (p.closest('select, option, .sr, [hidden]') || getComputedStyle(p).visibility === 'hidden' || getComputedStyle(p).clipPath !== 'none') continue;
        const r = document.createRange();
        r.selectNodeContents(n);
        if (r.getBoundingClientRect().width > 1) bouts.push(n.data);
      }
      for (const s of el.matches('select') ? [el] : el.querySelectorAll('select')) if (s.getClientRects().length) bouts.push(s.selectedOptions[0]?.text ?? '');
      return nu(bouts.join(' '));
    };
    // réellement coupé à l'écran, ou valeur de réglage abrégée (libellé court, unité retirée)
    const abrege = (el) => [el, ...el.querySelectorAll('*')].some((x) => x.clientWidth > 0 && x.scrollWidth > x.clientWidth && getComputedStyle(x).overflowX !== 'visible')
      || Boolean(el.matches('.r') && el.widget?.parts.val && (el.widget.parts.val.textContent !== el.widget.complet || (el.widget.parts.unite.hidden && el.widget.parts.unite.textContent.trim())));
    window.redites = () => {
      const marques = document.querySelectorAll('[data-si-coupe]');
      marques.forEach((e) => e.dispatchEvent(new PointerEvent('pointerenter')));
      const fautes = [];
      let lus = 0;
      for (const el of document.querySelectorAll('[data-bulle], [title]')) {
        if (!el.getClientRects().length) continue;
        const vu = visible(el);
        for (const texte of [el.dataset.bulle, el.getAttribute('title')]) {
          if (!texte) continue;
          lus++;
          if (abrege(el)) continue;
          const dit = nu(texte);
          const deux = norme(texte).indexOf(':');
          const connus = new Set(vu.split(' '));
          const raison = dit === vu ? 'redit le texte'
            : vu && deux > 0 && nu(norme(texte).slice(0, deux)) === vu ? 'commence par le texte'
              : !dit.split(' ').some((m) => !connus.has(m) && (m.length > 3 || /^\d+$/.test(m))) ? 'n’ajoute rien' : '';
          if (raison) fautes.push(`${el.tagName.toLowerCase()}.${el.className} « ${texte} » ${raison} (« ${vu} »)`);
        }
      }
      marques.forEach((e) => e.dispatchEvent(new PointerEvent('pointerleave')));
      const muets = [...document.querySelectorAll('button:not([aria-hidden="true"])')]
        .filter((b) => b.getClientRects().length && !(b.getAttribute('aria-label') || b.getAttribute('aria-labelledby') || b.textContent.trim())).map((b) => b.outerHTML.slice(0, 80));
      return { lus, fautes, muets };
    };
  });
  const sansRedite = async (ou) => {
    if (L < 1440) return;
    const r = await js(() => window.redites());
    verifier(`${ou} : aucune redite (${r.lus} textes lus)`, r.lus > 0 && !r.fautes.length, `${r.fautes.length} : ${r.fautes.slice(0, 4).join(' ; ')}`);
    verifier(`${ou} : chaque bouton a un nom accessible`, !r.muets.length, r.muets.slice(0, 3).join(' '));
  };
  await calme(400);
  await sansRedite('accueil');
  for (const piste of [1, 2, 3, 4]) {
    await choisir(piste);
    await sansRedite(`piste ${piste} choisie`);
  }
  const generateur = async (v) => { await js(async (x) => { await window.fm1.ctx.karma.reglerGlobal(91, x); }, v); await calme(300); };
  await generateur(1);
  await sansRedite('générateur en marche');
  const ligne = await js(() => window.essai.point(document.querySelector('.bt-voie[data-voie="2"]')));
  await loin();
  await bouger(ligne);
  await bouger({ x: ligne.x + 1, y: ligne.y });
  await attendre(700);
  const dite = await etat();
  verifier('bulle d’une ligne marquée', dite.ouverte && /Écrite par le générateur à chaque tour/.test(dite.texte), dite.texte);
  await loin();
  await generateur(0);
  await js(() => window.fm1.ctx.sequenceur.ouvrir());
  await calme(400);
  await sansRedite('vue séquenceur');
  await js(() => window.fm1.ctx.sequenceur.fermer());
  await calme(300);
  // un texte réellement coupé est redonné au survol, et lui seul
  const survolCoupe = await js(() => {
    const e = document.querySelector('.piste .son b');
    const survoler = () => { e.dispatchEvent(new PointerEvent('pointerenter')); const t = e.getAttribute('title'); e.dispatchEvent(new PointerEvent('pointerleave')); return t; };
    const entier = survoler();
    e.style.maxInlineSize = '1.5rem';
    const etroit = survoler();
    e.style.maxInlineSize = '';
    return { entier, etroit, texte: e.textContent, apres: e.getAttribute('title') };
  });
  verifier('nom coupé : redonné au survol, pas quand il tient', survolCoupe.entier === null && survolCoupe.etroit === survolCoupe.texte && survolCoupe.apres === null, JSON.stringify(survolCoupe));

  /* ---- tous les modules ---- */
  const vus = new Set();
  const tousLesModules = async (etiquette, dans = '') => {
    const n = await js((d) => { window.liste = window.essai.visibles(`${d} [data-module]:not([data-repere])`); return window.liste.length; }, dans);
    for (let i = 0; i < n; i++) {
      await loin(750);
      const c = await js((k) => {
        const e = window.liste[k];
        const p = window.essai.point(e);
        return { id: e.dataset.module, p, boite: window.essai.boite(e) };
      }, i);
      if (!c.p) continue;
      const deja = vus.has(c.id);
      vus.add(c.id);
      if (deja && !['moteur-acid', 'slicer'].includes(c.id)) continue;
      await attendre(80);                  // le défilement (page de 900 px à 800) se dit après coup, et ferme
      await bouger(c.p);
      await attendre(150);
      const tot = await etat();
      await attendre(300);
      const s = await etat();
      const titre = await js(async (id) => (await import('./catalogue.js')).MODULES[id]?.titre, c.id);
      verifier(`${etiquette} ${c.id} : rien avant 300 ms`, !tot.ouverte);
      verifier(`${etiquette} ${c.id} : ouverte avec son texte`, s.ouverte && s.texte.includes(titre), s.texte.slice(0, 60));
      if (!s.ouverte) continue;
      const boite = await js((k) => window.essai.boite(window.liste[k]), i);
      verifier(`${etiquette} ${c.id} : entière dans la fenêtre`, dedans(s), JSON.stringify(s.r));
      verifier(`${etiquette} ${c.id} : ne couvre pas l’élément`, !coupe({ ...s.r }, boite), JSON.stringify([s.r, boite]));
      verifier(`${etiquette} ${c.id} : 22 rem au plus`, s.r.l <= 22 * (await js(() => parseFloat(getComputedStyle(document.documentElement).fontSize))) + 1);
    }
  };
  await choisir(1);
  // réduits à des icônes : leur bulle les nomme
  for (const [s, nom] of [['.mx-vider', 'Page blanche'], ['.barre .btn.branchements', 'Branchements']]) {
    const p = await page.centre(s);
    await page.souris('mouseMoved', p, { buttons: 0, button: 'none' });
    await attendre(900);
    verifier(`${nom} : sa bulle le nomme`, (await js(() => [...document.querySelectorAll(':popover-open')].map((e) => e.textContent).join(' '))).startsWith(nom));
    await page.souris('mouseMoved', { x: 5, y: 500 }, { buttons: 0, button: 'none' });
    await attendre(500);
  }
  await tousLesModules('piste 1');
  // les réglages du pas (Maj-clic) : une bulle par champ, la valeur à côté des curseurs
  await js(async () => { const k = window.fm1.ctx.karma; await k.reglerPas(0, 0, { notes: [57], temps: 'note', velocite: 100, niveaux: [0, 0, 0, 0], repetitions: [0, 0, 0, 0] }); await k.vider(); });
  await calme(300);
  await page.clic('#seq [data-i="0"]', { modifiers: 8 });
  await calme(300);
  const valeurs = await js(() => [...document.querySelectorAll('#seq .sq-champs .sq-val')].map((e) => e.textContent));
  verifier('réglages du pas : vélocité et décalage écrits à côté', valeurs.join() === '100,0', String(valeurs));
  const sansBulle = await js(() => [...document.querySelectorAll('#seq .sq-champs :is(label, select:not(label select), button:not(.sq-fermer))')].filter((e) => !e.dataset.module).map((e) => e.textContent.slice(0, 30)));
  verifier('réglages du pas : chaque champ a sa bulle', !sansBulle.length, sansBulle.join(' | '));
  await tousLesModules('réglages du pas', '#seq .sq-champs');
  await js(() => window.fm1.ctx.choix.choisirPas(null));
  await calme(200);
  await moteur(1, 'ACID');
  await tousLesModules('acid');
  await choisir(4);
  await tousLesModules('piste 4');
  await js(() => window.fm1.ctx.sequenceur.ouvrir());       // les modules du séquenceur en direct
  await attendre(500);
  await tousLesModules('séquenceur');
  await js(() => window.fm1.ctx.sequenceur.fermer());
  await attendre(300);
  await js(() => document.querySelector('.branchements').click());
  await calme(300);
  await sansRedite('branchements ouverts');
  await tousLesModules('branchements ouverts', '.menu-branchements');
  await js(() => document.querySelector('.menu-branchements').hidePopover());
  // la fenêtre des sauvegardes et le menu Tonalité : leurs modules ne sont visibles qu'ouverts
  await choisir(1);
  await js(() => scrollTo(0, 0));
  await page.clic('.sv-voir');
  await calme(600);
  await sansRedite('sauvegardes ouvertes');
  await tousLesModules('sauvegardes ouvertes', '.sv-boite');
  await js(() => document.querySelector('.sv-boite').close());
  await js(() => scrollTo(0, 0));
  await page.clic('.tn-bouton');
  await calme(300);
  await sansRedite('tonalité ouverte');
  await tousLesModules('tonalité ouverte', '#tn-menu');
  await js(() => document.querySelector('#tn-menu').hidePopover());
  await calme(200);
  const manquants = await js(() => window.fm1.ctx.bulles.manquants());
  verifier('chaque module affiché a son texte', !manquants.length, manquants.join());
  const attendus = await js(async () => Object.keys((await import('./catalogue.js')).MODULES));
  // le bouton micro n'existe que refusé ; le processeur est masqué dans une barre étroite ; LOOP | SONG, si KARMA dit son mode
  const sansMode = await js(() => window.fm1.ctx.karma.etat.modeChanson === null);
  const masque = await js(() => getComputedStyle(document.querySelector('.cpu')).display === 'none');
  const absents = attendus.filter((x) => !vus.has(x) && x !== 'micro' && !(x === 'processeur' && masque) && !(x === 'mode-lecture' && sansMode));
  verifier('chaque module de MODULES est à l’écran', !absents.length, absents.join());

  /* ---- une seule aide : plus de bande, et tout ce qui y parlait a sa bulle ou celle de son titre ---- */
  await choisir(1);
  await js(() => scrollTo(0, 0));
  const pied = await js(() => ({
    bande: document.querySelectorAll('.aide, #a-texte, #a-nom, #a-machine').length,
    enfants: [...document.querySelector('.pied').children].map((e) => e.className),
    h: document.querySelector('.pied').getBoundingClientRect().height,
    rem: parseFloat(getComputedStyle(document.documentElement).fontSize),
    potards: [...document.querySelectorAll('.mc-potard, .mc-bouton')].map((e) => Boolean(e.dataset.geste !== undefined && e.infosBulle?.().texte)),
    slicer: ['.sl-bande', '.sl-motifs'].map((s) => document.querySelector(s)?.dataset.geste !== undefined),
    titres: ['sequence', 'clavier', 'ecran'].filter((id) => !document.querySelector(`[data-module="${id}"]`)),
  }));
  verifier('plus de bande d’aide', !pied.bande, JSON.stringify(pied.bande));
  verifier(`une ligne fine : gestes, interrupteur et Aide (${Math.round(pied.h)} px)`, pied.enfants.join() === 'gestes,aide-bulles,ai-bouton' && pied.h <= pied.rem, JSON.stringify([pied.enfants, pied.h, pied.rem]));
  verifier(`boutons et potards de la machine : une bulle chacun (${pied.potards.length})`, pied.potards.length > 10 && pied.potards.every(Boolean));
  verifier('motifs du Slicer : une bulle', pied.slicer.every(Boolean), JSON.stringify(pied.slicer));
  verifier('grille, clavier, écran : la bulle de leur titre', !pied.titres.length, pied.titres.join());
  const muettes = () => js(() => [...document.querySelectorAll('.sq-case, .bt-case, .cl-touche')].filter((e) => e.closest('[data-bulle], [data-geste], [title]')).length);
  verifier('pas de bulle au survol des cases et des touches', !await muettes());
  await choisir(4);
  verifier('batterie : la bulle de son titre, aucune sur les cases', await js(() => Boolean(document.querySelector('[data-module="sequence-batterie"]'))) && !await muettes());
  await choisir(1);
  for (const sel of ['.mc-potard', '.mc-bouton', '.sl-motifs']) {
    await loin(450);
    const c = await js((q) => { const e = document.querySelector(q); window.cible = e; return { p: window.essai.point(e), nom: e.infosBulle().nom }; }, sel);
    await bouger(c.p);
    await attendre(350);
    const tot = await etat();
    await attendre(550);
    const s = await etat();
    const boite = await js(() => window.essai.boite(window.cible));
    verifier(`${sel} : comme un réglage, rien avant 600 ms`, !tot.ouverte);
    verifier(`${sel} : bulle avec son nom, sans le couvrir`, s.ouverte && s.reglage && s.texte.includes(c.nom) && dedans(s) && !coupe(s.r, boite), s.texte.slice(0, 60));
  }

  /* ---- au clavier : Tab ouvre la bulle d'un réglage ---- */
  await loin();
  await js(() => document.querySelector('.detail .r-cellule[data-cle="piste.ENV.ATK"]').focus());
  await page.frapper('Tab');
  const atteinte = () => js(() => { const e = document.activeElement; return { nom: e.matches('.r') ? e.widget.infos().nom : '', boite: window.essai.boite(e) }; });
  let k = await atteinte();
  await attendre(300);
  verifier('Tab : rien avant 600 ms', !(await etat()).ouverte);
  await attendre(550);
  let t = await etat();
  k = await atteinte();
  verifier('Tab : la bulle du réglage atteint', k.nom && t.ouverte && t.texte.includes(k.nom) && !coupe(t.r, k.boite), JSON.stringify([k.nom, t.texte.slice(0, 40)]));
  await page.frapper('Escape');
  verifier('Tab puis Échap : fermée', !(await etat()).ouverte);
  await page.frapper('Tab', { modifiers: 8 });
  await attendre(850);
  verifier('Maj+Tab : bulle de nouveau', (await etat()).ouverte);
  await page.frapper('Enter', { texte: '\r' });            // ouvre la saisie
  await page.frapper('5', { code: 'Digit5', texte: '5' });
  await attendre(850);
  verifier('taper une valeur la ferme', !(await etat()).ouverte && await js(() => Boolean(document.querySelector('input.saisie'))));
  await page.frapper('Escape');
  await attendre(850);
  verifier('saisie abandonnée : la bulle ne revient pas', !(await etat()).ouverte);
  await js(() => document.activeElement.blur());

  /* ---- « FM-1 » jamais sur deux lignes, même dans une bulle étroite ---- */
  const coupes = await js(async () => {
    const C = await import('./catalogue.js');
    const b = document.getElementById('bulle');
    const fautes = [];
    let lus = 0;
    const cles = [...Object.keys(C.MODULES), ...[...document.querySelectorAll('.r[data-portee]')].map((e) => `${e.dataset.portee}:${e.dataset.id}`)];
    for (const cle of new Set(cles)) {
      if (!window.fm1.ctx.bulles.montrer(cle)) continue;
      for (const largeur of ['', '6rem', '7.5rem', '9rem', '11rem', '13rem']) {
        b.style.maxInlineSize = largeur;
        const marche = document.createTreeWalker(b, NodeFilter.SHOW_TEXT);
        for (let n = marche.nextNode(); n; n = marche.nextNode()) {
          for (let i = n.data.indexOf('FM-1'); i >= 0; i = n.data.indexOf('FM-1', i + 1)) {
            const r = document.createRange();
            r.setStart(n, i);
            r.setEnd(n, i + 4);
            lus++;
            if (new Set([...r.getClientRects()].map((x) => Math.round(x.top))).size > 1) fautes.push(`${cle} ${largeur}`);
          }
        }
      }
      b.style.maxInlineSize = '';
      window.fm1.ctx.bulles.fermer();
    }
    return { fautes, lus };
  });
  verifier(`« FM-1 » jamais sur deux lignes (${coupes.lus} lus)`, coupes.lus > 20 && !coupes.fautes.length, coupes.fautes.slice(0, 4).join(', '));

  /* ---- « i » ---- */
  await choisir(1);
  const reperes = await js(() => window.essai.visibles('[data-repere]').map((e) => e.dataset.module));
  verifier(`une dizaine de « i » au plus (${reperes.length})`, reperes.length >= 6 && reperes.length <= 11, reperes.join());
  const i1 = () => js((id) => { const e = window.essai.visibles(`[data-repere][data-module="${id}"]`)[0]; return { p: window.essai.point(e), attendu: e.getAttribute('aria-expanded'), boite: window.essai.boite(e) }; }, 'voix');
  await loin();
  let r = await i1();
  await bouger(r.p);
  await attendre(40);
  verifier('« i » : rien avant 80 ms', !(await etat()).ouverte);
  await attendre(150);
  let s = await etat();
  verifier('« i » : ouverte à 80 ms', s.ouverte && s.texte.includes('Voix'), s.texte.slice(0, 40));
  verifier('« i » : ne le couvre pas, entière', dedans(s) && !coupe(s.r, r.boite));
  await loin(400);
  verifier('départ de la souris : fermée', !(await etat()).ouverte);
  const clicI = async () => { const x = await i1(); await bouger(x.p); await page.souris('mousePressed', x.p); await page.souris('mouseReleased', x.p); await attendre(80); };
  await clicI();
  s = await etat();
  verifier('clic sur « i » : épinglée', s.ouverte && (await i1()).attendu === 'true');
  await loin(500);
  verifier('épinglée : reste quand la souris part', (await etat()).ouverte);
  await clicI();
  verifier('second clic : fermée', !(await etat()).ouverte);
  await loin(200);
  await clicI();
  await page.frapper('Escape');
  verifier('Échap ferme', !(await etat()).ouverte && (await i1()).attendu === 'false');
  await loin(200);
  await clicI();
  await page.souris('mousePressed', { x: 12, y: 12 });
  await page.souris('mouseReleased', { x: 12, y: 12 });
  verifier('clic ailleurs ferme', !(await etat()).ouverte);
  // au clavier : Tab l'atteint, Entrée épingle et referme
  await loin(200);
  const atteint = await js(() => { const b = document.querySelector('[data-repere][data-module="voix"]'); const t = b.tabIndex; b.focus(); return t === 0 && document.activeElement === b; });
  verifier('« i » est un bouton atteint par Tab', atteint);
  verifier('le focus seul n’ouvre rien', !(await etat()).ouverte);
  await page.frapper('Enter', { texte: '\r' });
  await attendre(80);
  verifier('Entrée épingle', (await etat()).ouverte);
  await page.frapper('Escape');
  verifier('Échap au clavier ferme', !(await etat()).ouverte);
  await page.frapper('Enter', { texte: '\r' });
  await page.frapper('Enter', { texte: '\r' });
  await attendre(60);
  verifier('Entrée deux fois : refermée', !(await etat()).ouverte);
  await js(() => document.activeElement.blur());
  // d'un module à l'autre : la suivante vient vite
  const titreDe = (id) => js((k) => window.essai.point(window.essai.visibles(`h3[data-module="${k}"]`)[0]), id);
  await loin();
  await bouger(await titreDe('lfo'));
  await attendre(450);
  verifier('titre : ouverte', (await etat()).ouverte);
  await bouger(await titreDe('arpege'));
  await attendre(260);
  s = await etat();
  verifier('module à module : 80 ms', s.ouverte && s.texte.includes('Arp'), s.texte.slice(0, 40));
  // la souris peut entrer dans la bulle
  await bouger({ x: (s.r.x + s.r.d) / 2, y: (s.r.y + s.r.b) / 2 });
  await attendre(350);
  verifier('la souris entre dans la bulle : elle reste', (await etat()).ouverte);
  await page.cdp('Input.dispatchMouseEvent', { type: 'mouseWheel', x: 12, y: 12, deltaX: 0, deltaY: 1 });
  await attendre(80);
  verifier('la molette ferme', !(await etat()).ouverte);

  /* ---- réglages : un échantillon, dont les quatre coins ---- */
  const coins = await js(() => {
    const tous = window.essai.visibles('.r').filter((e) => e.widget);
    const pos = tous.map((e) => ({ e, r: e.getBoundingClientRect() }));
    const coin = (f) => pos.reduce((a, b) => (f(b.r) < f(a.r) ? b : a)).e;
    window.echantillon = [coin((r) => r.x + r.y), coin((r) => -r.right + r.y), coin((r) => r.x - r.bottom), coin((r) => -r.right - r.bottom),
      coin((r) => -r.right), coin((r) => -r.bottom), ...tous.filter((_, k) => k % 37 === 3)];
    return window.echantillon.length;
  });
  for (let k = 0; k < coins; k++) {
    await loin(150);
    const c = await js((n) => { const e = window.echantillon[n]; return { p: window.essai.point(e), nom: e.widget.infos().nom, cle: e.dataset.cle }; }, k);
    if (!c.p) continue;
    await bouger(c.p);
    await attendre(400);
    const tot = await etat();
    await attendre(450);
    s = await etat();
    const boite = await js((n) => window.essai.boite(window.echantillon[n]), k);
    verifier(`réglage ${c.cle} : rien avant 600 ms`, !tot.ouverte);
    verifier(`réglage ${c.cle} : ouverte avec son nom`, s.ouverte && s.reglage && s.texte.includes(c.nom), s.texte.slice(0, 40));
    verifier(`réglage ${c.cle} : entière, sans couvrir la cellule`, s.ouverte && dedans(s) && !coupe(s.r, boite), JSON.stringify([s.r, boite]));
  }
  // sans effet : sa raison vient en premier
  await loin();
  const inactif = await js(() => { const e = window.essai.visibles('.r.sans-effet').find((x) => x.widget); window.inactif = e; return e ? window.essai.point(e) : null; });
  if (inactif) {
    await bouger(inactif);
    await attendre(850);
    s = await etat();
    verifier('sans effet : dit juste après le nom', await js(() => document.querySelector('#bulle p:nth-child(2)')?.textContent.startsWith('Sans effet')), s.texte.slice(0, 80));
  }

  /* ---- glisser avec une bulle ouverte ou en attente ; cliquer sous une bulle ---- */
  const cellule = () => js(() => {
    const e = document.querySelector('.detail .r-cellule[data-cle="piste.ENV.ATK"]');
    return { p: window.essai.point(e), v: window.fm1.ctx.karma.etat.pistes[0].params[1] };
  });
  const glisser = async (attente) => {
    await loin(200);
    const c = await cellule();
    await bouger(c.p);
    await attendre(attente);
    await page.souris('mousePressed', c.p);
    for (let n = 1; n <= 6; n++) await page.souris('mouseMoved', { x: c.p.x, y: c.p.y - n * 8 });
    await attendre(750);
    const pendant = await etat();
    await page.souris('mouseReleased', { x: c.p.x, y: c.p.y - 48 });
    await calme();
    const apres = (await cellule()).v;
    await js(() => window.fm1.ctx.histoire.annuler());
    await calme();
    return { delta: apres - c.v, pendant };
  };
  const ouvertD = await glisser(850);
  const attenteD = await glisser(200);
  const interrupteur = async (oui) => {
    await js(() => document.getElementById('bulles-reglages').scrollIntoView({ block: 'nearest' }));
    const p = await js(() => window.essai.point(document.getElementById('bulles-reglages')));
    if (await js(() => document.getElementById('bulles-reglages').checked) === oui) return;
    await bouger(p);
    await page.souris('mousePressed', p);
    await page.souris('mouseReleased', p);
    await attendre(150);
  };
  await interrupteur(false);
  const sansD = await glisser(850);
  await interrupteur(true);
  verifier('glisser avec une bulle ouverte : la valeur suit exactement', ouvertD.delta === sansD.delta && sansD.delta !== 0, JSON.stringify([ouvertD.delta, sansD.delta]));
  verifier('glisser avec une bulle en attente : la valeur suit exactement', attenteD.delta === sansD.delta, JSON.stringify([attenteD.delta, sansD.delta]));
  verifier('pendant le glisser : aucune bulle', !ouvertD.pendant.ouverte && !attenteD.pendant.ouverte);
  await loin();
  const c0 = await cellule();
  await bouger(c0.p);
  await attendre(850);
  s = await etat();
  const sous = await js((r) => {
    for (const e of window.essai.visibles('.r-cellule[data-type="valeur"]')) {
      const b = e.getBoundingClientRect();
      const x = b.x + b.width / 2;
      const y = b.y + b.height / 2;
      if (x > r.x && x < r.d && y > r.y && y < r.b) {
        window.sous = e;
        return { x, y, atteinte: e.contains(document.elementFromPoint(x, y)), v: window.fm1.ctx.tableau.valeurDe(e.widget.spec) };
      }
    }
    return null;
  }, s.r);
  verifier('une cellule est sous la bulle de réglage et reste atteinte', sous?.atteinte === true, JSON.stringify(sous));
  if (sous) {
    await page.souris('mousePressed', sous);
    for (let n = 1; n <= 5; n++) await page.souris('mouseMoved', { x: sous.x, y: sous.y - n * 9 });
    await page.souris('mouseReleased', { x: sous.x, y: sous.y - 45 });
    await calme();
    const v = await js(() => window.fm1.ctx.tableau.valeurDe(window.sous.widget.spec));
    verifier('cliquer sous la bulle agit sur la cellule', v !== sous.v, `${sous.v} -> ${v}`);
    await js(() => window.fm1.ctx.histoire.annuler());
    await calme();
  }

  /* ---- rien pendant une saisie, un menu, une fenêtre ; le clavier n'ouvre pas de bulle de réglage ---- */
  const pLfo = await titreDe('lfo');            // pris avant : sous une fenêtre, le titre n'est plus atteignable
  const survole = async (ms = 500) => { await loin(450); await bouger(pLfo); await attendre(ms); return (await etat()).ouverte; };
  await js(() => document.querySelector('.detail .r-cellule[data-cle="piste.ENV.ATK"]').focus());
  await attendre(800);
  verifier('focus sans Tab sur un réglage : pas de bulle', !(await etat()).ouverte);
  await page.frapper('Enter', { texte: '\r' });
  await attendre(100);
  verifier('saisie ouverte', await js(() => Boolean(document.querySelector('input.saisie'))));
  verifier('rien pendant une saisie', !(await survole()));
  await page.frapper('Escape');
  await js(() => document.activeElement.blur());
  await js(() => { window.d = window.fm1.ctx.confirmer({ titre: 'essai' }); });
  await attendre(100);
  verifier('rien pendant une fenêtre', !(await survole()));
  await js(() => document.querySelector('dialog.confirmation').close('non'));
  await js(() => document.querySelector('.menu-branchements').showPopover());
  verifier('rien pendant un menu', !(await survole()));
  await js(() => document.querySelector('.menu-branchements').hidePopover());
  verifier('puis de nouveau', await survole());

  /* ---- l'interrupteur, retenu ---- */
  await loin();
  await interrupteur(false);
  const pointATK = (await cellule()).p;
  await loin(200);
  await bouger(pointATK);
  await attendre(850);
  verifier('interrupteur coupé : pas de bulle de réglage', !(await etat()).ouverte);
  verifier('interrupteur coupé : les modules gardent la leur', await survole());
  await page.aller('?jumeau&sauvegarde=/reference.json');
  verifier('interrupteur retenu à la réouverture', await js(() => !document.getElementById('bulles-reglages').checked));
  await js(() => { document.getElementById('bulles-reglages').click(); });
  await page.aller('?jumeau&sauvegarde=/reference.json');
  verifier('rallumé et retenu', await js(() => document.getElementById('bulles-reglages').checked));

  /* ---- séquence vide, synthé puis batterie ---- */
  await js(() => {
    window.essai = window.essai ?? {};
  });
  const centre = (sel) => js((q) => { const e = document.querySelector(q); e.scrollIntoView({ block: 'nearest' }); const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; }, sel);
  const clic = async (p) => { await bouger(p); await page.souris('mousePressed', p); await page.souris('mouseReleased', p); await calme(); };
  for (const [piste, grille, caseSel, mot] of [[1, '.sq-grille', '.sq-case', 'pour la hauteur'], [4, '.bt-grille', '.bt-case', 'frappe']]) {
    await js((p) => window.fm1.ctx.choix.choisirPiste(p - 1), piste);
    await calme(250);
    await js((g) => document.querySelector(g).closest('section').querySelector('header .sq-effacer:last-child').click(), grille);
    await attendre(150);
    await js(() => document.querySelector('dialog.confirmation button[value="oui"]').click());
    await calme(500);
    const vide = await js((g) => { const e = document.querySelector(g); return { dit: e.dataset.vide ?? '', vu: getComputedStyle(e, '::after').content, clic: getComputedStyle(e, '::after').pointerEvents }; }, grille);
    verifier(`piste ${piste} vide : la ligne d’invitation`, vide.dit.includes(mot) && vide.vu.includes(mot.slice(0, 5)) && vide.clic === 'none', JSON.stringify(vide));
    // le milieu de la grille, sous le message, pose bien une note
    const milieu = await js((g, q) => {
      const e = document.querySelector(g);
      e.scrollIntoView({ block: 'nearest' });
      const r = e.getBoundingClientRect();
      for (let dx = 0; dx < r.width / 4; dx += 3) {                // sous le message : jamais entre deux cases
        const x = r.x + r.width / 2 - dx - 1;
        const y = r.y + r.height / 2;
        if (document.elementFromPoint(x, y)?.closest(q)) return { x, y };
      }
      return null;
    }, grille, caseSel);
    verifier(`piste ${piste} : sous le message, une case`, Boolean(milieu));
    if (milieu) await clic(milieu);
    const apres = await js((g) => document.querySelector(g).dataset.vide ?? null, grille);
    verifier(`piste ${piste} : la ligne disparaît dès la première note, sans prendre le clic`, apres === null, `${apres} ${caseSel}`);
    await js(async () => { await window.fm1.ctx.histoire.annuler(); await window.fm1.ctx.histoire.annuler(); });
    await calme(300);
  }

  /* ---- la carte de grooves ---- */
  await js(() => window.fm1.ctx.choix.choisirPiste(3));
  await calme(250);
  const xy = () => js(() => { const g = window.fm1.ctx.karma.etat.globaux; return [g[92], g[93]]; });
  const phrase = () => js(() => document.querySelector('.pave-phrase').innerText.replace(/\s+/g, ' '));
  verifier('mode coupé : carte estompée, et elle dit quoi faire', await js(() => !window.fm1.ctx.karma.etat.globaux[91] && document.querySelector('.pave').classList.contains('coupe')) && /Mets Mode sur Carte de grooves/.test(await phrase()), await phrase());
  const pave = await js(() => { const e = document.querySelector('.pave'); e.scrollIntoView({ block: 'nearest' }); const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, l: r.width, h: r.height, d: r.right, b: r.bottom }; });
  verifier(`pavé assez grand (${Math.round(pave.l)} × ${Math.round(pave.h)})`, pave.l > 120 && pave.h > 48);
  const depart = await xy();
  const tirer = async (de, vers) => {
    await bouger(de);
    await page.souris('mousePressed', de);
    for (let n = 1; n <= 5; n++) await page.souris('mouseMoved', { x: de.x + ((vers.x - de.x) * n) / 5, y: de.y + ((vers.y - de.y) * n) / 5 });
    await page.souris('mouseReleased', vers);
    await calme(200);
  };
  const en = (fx, fy) => ({ x: pave.x + pave.l * fx, y: pave.y + pave.h * fy });
  await tirer(en(0.5, 0.5), en(0.9, 0.15));
  const haut = await xy();
  verifier('glisser en haut à droite : les deux valeurs montent', haut[0] > 100 && haut[1] > 90, String(haut));
  await tirer(en(0.9, 0.15), en(0.1, 0.85));
  const bas = await xy();
  verifier('glisser en bas à gauche : les deux valeurs descendent', bas[0] < 25 && bas[1] < 35, String(bas));
  await js(() => window.fm1.ctx.histoire.annuler());
  await calme(200);
  verifier('une seule annulation par geste (les deux valeurs ensemble)', String(await xy()) === String(haut), `${await xy()} / ${haut}`);
  await js(() => window.fm1.ctx.histoire.annuler());
  await calme(200);
  verifier('la seconde rend le départ', String(await xy()) === String(depart), `${await xy()} / ${depart}`);
  await js(() => document.querySelector('.pave').focus());
  for (const k of ['ArrowRight', 'ArrowRight', 'ArrowUp']) await page.frapper(k);
  await attendre(800);
  await calme(200);
  const touches = await xy();
  verifier('flèches : +2 de côté, +1 vers le haut', touches[0] === depart[0] + 2 && touches[1] === depart[1] + 1, `${depart} -> ${touches}`);
  await js(() => window.fm1.ctx.histoire.annuler());
  await calme(200);
  verifier('une rafale de flèches : une annulation', String(await xy()) === String(depart));
  await js(() => document.activeElement.blur());

  /* ---- le générateur en marche : la phrase, le bouton, les trois lignes marquées ---- */
  await generateur(1);
  verifier('en marche : la phrase de la carte', await phrase() === 'Chaque point est un rythme : glisse de l’un à l’autre.', await phrase());
  const enMarche = await js(() => {
    const [b, entete] = [document.querySelector('.garder'), document.querySelector('.garder').closest('header')];
    const [r, f, p, c] = [b.getBoundingClientRect(), b.parentElement.getBoundingClientRect(), document.querySelector('.pave-phrase').getBoundingClientRect(), document.querySelector('.pave').getBoundingClientRect()];
    const dessous = [...document.querySelectorAll('.pave-rythme')].filter((e) => { const x = e.getBoundingClientRect(); return x.x < p.right && x.right > p.x && x.y < p.bottom && x.bottom > p.y; }).length;
    return { texte: b.innerText, coupe: r.right > f.right + 0.5 || r.x < f.x - 0.5 || entete.scrollWidth > entete.clientWidth, phraseDedans: p.x >= c.x && p.right <= c.right && p.y >= c.y && p.bottom <= c.bottom, dessous,
      marquees: [...document.querySelectorAll('.bt-voie.generee')].map((e) => ({ v: Number(e.dataset.voie), coupe: e.scrollWidth > e.clientWidth })) };
  });
  verifier('« Garder ce rythme » entier dans l’en-tête', enMarche.texte === 'Garder ce rythme' && !enMarche.coupe, JSON.stringify(enMarche));
  verifier('la phrase tient dans la carte sans cacher un rythme', enMarche.phraseDedans && enMarche.dessous === 0, JSON.stringify(enMarche));
  verifier('trois lignes marquées, noms entiers', enMarche.marquees.map((x) => x.v).join() === '0,2,4' && enMarche.marquees.every((x) => !x.coupe), JSON.stringify(enMarche.marquees));
  await generateur(2);
  verifier('mode Euclidien : la carte dit qu’elle ne sert pas', /ne sert pas en mode Euclidien/.test(await phrase()), await phrase());
  await generateur(0);
  verifier('coupé : ni bouton ni marque', await js(() => !document.querySelector('.garder').getClientRects().length && !document.querySelector('.bt-voie.generee')));

  /* ---- kit non HEX ---- */
  const kit = async (v) => { await js(async (x) => { await window.fm1.ctx.karma.regler(3, 63, x); }, v); await calme(300); };
  const hex = () => js(() => {
    const mods = ['hex', 'modulation', 'transitoire', 'filtre-hex', 'finition'].map((id) => document.querySelector(`.detail h3[data-module="${id}"]`).closest('.mod'));
    const cellules = mods.flatMap((m) => [...m.querySelectorAll('.g2 > .r')]).filter((e) => !e.hidden);
    return {
      estompes: mods.filter((m) => m.classList.contains('sans-kit')).length,
      cellules: cellules.length, sans: cellules.filter((e) => e.classList.contains('sans-effet')).length,
      ligne: document.querySelector('.hex-sans')?.textContent ?? '', titre: mods[0].querySelector('h3').textContent,
      note: document.querySelector('.hex-note')?.parentElement.hidden === false ? document.querySelector('.hex-note').textContent : '',
      hors: [...document.querySelectorAll('.hex-sans, .mod > header .usine')].some((x) => {
        const b = x.getBoundingClientRect();
        const c = mods[0].getBoundingClientRect();
        return mods[0].contains(x) && b.width && (b.right > c.right + 1 || b.left < c.left - 1 || x.scrollWidth > x.clientWidth + 1);
      }),
      kit: window.fm1.ctx.karma.etat.pistes[3].params[63],
    };
  });
  await kit(10);
  let h = await hex();
  verifier('kit Trap : les cinq modules s’estompent', h.estompes === 5, JSON.stringify(h));
  verifier('kit Trap : tous leurs réglages sans effet', h.cellules > 15 && h.sans === h.cellules, `${h.sans}/${h.cellules}`);
  verifier('kit Trap : la ligne le dit, entière', h.ligne === 'Kit Trap : pas un kit HEX, sans effet' && !h.hors, h.ligne);
  const bouton = await centre('.detail .mod:has(.hex-sans) header .usine');
  await clic(bouton);
  h = await hex();
  verifier('« Kit HEX BOOM » le choisit', h.kit === 0 && h.estompes === 0 && !h.ligne && h.sans < h.cellules, JSON.stringify(h));
  verifier('kit HEX : « Son HEX », celui choisi sur le FM-1', h.titre === 'Son HEX' && h.note === 'celui choisi sur le FM-1', JSON.stringify(h));
  await js(() => window.fm1.ctx.histoire.annuler());
  await calme(300);
  verifier('et s’annule', (await hex()).kit === 10);
  await kit(0);
  await clic(await centre('.pistes [data-piste="3"] .pad[data-voie="2"]'));
  verifier('cliquer un pad ne change pas le titre', (await hex()).titre === 'Son HEX');

  verifier('aucune erreur dans la page', !page.erreurs.filter((e) => !/note : /.test(e)).length, page.erreurs.slice(0, 4).join(' | '));
} finally {
  await page.fermer();
}
console.log(rates.map((r) => `✗ ${r}`).join('\n'));
console.log(`${L}x${H} : ${ok} réussis, ${rates.length} ratés`);
