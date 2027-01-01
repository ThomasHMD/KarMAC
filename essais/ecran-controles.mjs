// Les contrôles de l'écran (lancé par essais/ecran.mjs).
import { serveur, navigateur, adresse, preparer, VUES, TAILLES } from './ecran.mjs';

// Une valeur = une ligne (deux dans les pavés de liste des cartes), dans la même taille : chaque choix de chaque liste est essayé, par l'ajustement réel.
export const UNE_LIGNE = `
  const fautes = [];
  const tailles = new Set();
  const mesurer = (e, v, dit) => {
    const r = document.createRange();
    r.selectNodeContents(v);
    const rects = [...r.getClientRects()].filter((x) => x.width);
    if (!rects.length) return;
    const t = r.getBoundingClientRect();
    const h = e.getBoundingClientRect();
    const corps = parseFloat(getComputedStyle(v).fontSize);
    const lignes = Math.max(...rects.map((x) => x.top)) - Math.min(...rects.map((x) => x.top)) > corps * (e.matches('.r-arc:is([data-type="liste"], [data-type="bascule"])') ? 1.5 : 0.5);
    if (lignes || t.left < h.left - 0.5 || t.right > h.right + 0.5) fautes.push((e.dataset.cle ?? e.className) + ' « ' + dit + ' »' + (lignes ? ' sur deux lignes' : ' dépasse de ' + Math.round(t.right - h.right)));
  };
  for (const e of document.querySelectorAll('.r, .p')) {
    if (!e.getClientRects().length || getComputedStyle(e).visibility === 'hidden') continue;
    const v = e.querySelector('.v');
    if (!v || !v.getClientRects().length) continue;
    const sel = e.querySelector('select');
    const w = e.widget;
    if (e.matches('.r-cellule, .r-arc, .p')) tailles.add((e.matches('.r-arc') ? 'arc ' : e.matches('.p') ? 'pas ' : 'cellule ') + getComputedStyle(v).fontSize);
    if (w && sel) {
      const avant = w.complet;
      for (const o of sel.options) {
        const montre = o.textContent.split(' · ')[0];           // « C# · Do dièse » dans le menu, « C# » dans la case
        w.complet = montre;
        window.fm1.ctx.tableau.ajuster([w]);
        mesurer(e, v, montre + ' → ' + v.querySelector('b').textContent);
      }
      w.complet = avant;
      window.fm1.ctx.tableau.ajuster([w]);
    } else mesurer(e, v, v.textContent);
  }
  return { fautes, tailles: [...tailles] };
`;

export const COUPES = `
  const coupes = [];
  const visible = (e) => e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden' && getComputedStyle(e).clipPath === 'none';
  for (const e of document.querySelectorAll('.r .n, .r .v, .p .n, .p .v, h2, h3, .sous, .son span, .pad, .btn, .sel-nat')) {
    if (!visible(e) || e.matches('.sel-nat') || e.closest('.lib, .sr')) continue;
    const boite = e.getBoundingClientRect();
    // le texte vu : ce qui n'est que lu (clip-path) ne compte pas
    const t = { width: 0, right: -Infinity, bottom: -Infinity };
    const w = document.createTreeWalker(e, NodeFilter.SHOW_TEXT);
    while (w.nextNode()) {
      let p = w.currentNode.parentElement;
      while (p !== e && getComputedStyle(p).clipPath === 'none') p = p.parentElement;
      if (p !== e || !w.currentNode.data.trim()) continue;
      const r = document.createRange();
      r.selectNodeContents(w.currentNode);
      const c = r.getBoundingClientRect();
      if (c.width) { t.width += c.width; t.right = Math.max(t.right, c.right); t.bottom = Math.max(t.bottom, c.bottom); }
    }
    if (!t.width) continue;
    const hote = e.closest('.r, .p, button, header') ?? e.parentElement;
    const h = hote.getBoundingClientRect();
    const zone = e.closest('.zone, .piste, .barre');
    const z = zone?.getBoundingClientRect();
    if (t.right > boite.right + 1.5 || t.bottom > h.bottom + 2 || t.right > h.right + 1.5 || (z && (t.bottom > z.bottom + 0.5 || t.right > z.right + 0.5))) coupes.push(e.textContent.trim().slice(0, 30) + ' <' + hote.className + ' ' + Math.round(t.right - h.right) + ',' + Math.round(t.bottom - h.bottom) + '>');
  }
  return coupes;
`;

export const DEBORDS = `
  const d = document.documentElement;
  const hors = [];
  for (const z of document.querySelectorAll('.zone, .piste, .barre, .pied, .bas, .colonne')) {
    const r = z.getBoundingClientRect();
    if (r.right > innerWidth + 0.5 || r.bottom > innerHeight + 0.5) hors.push(z.className + ' hors fenêtre');
    if (z.matches('.colonne') && z.scrollHeight > z.clientHeight + 2) hors.push('colonne ' + z.textContent.slice(0, 30) + ' +' + (z.scrollHeight - z.clientHeight));
    if (z.matches('.zone, .piste, .barre') && (z.scrollHeight > z.clientHeight + 2 || z.scrollWidth > z.clientWidth + 2)) hors.push(z.className + ' déborde ' + (z.scrollWidth - z.clientWidth) + 'x' + (z.scrollHeight - z.clientHeight));
  }
  return { page: [d.scrollWidth - d.clientWidth, d.scrollHeight - d.clientHeight], hors };
`;

const EXCLUS_GLOBAUX = [15, 16, 17, 18, 19, 20, 21, 22, 23, 31, 60, 90];   // lecture, actions, inutilisés

const OUTILS = `
  window.outils ??= (async () => {
    const { ctx } = window.fm1;
    const j = (await import('/pont.js')).pont.jumeau;
    const cat = await import('/catalogue.js');
    const K = await import('/karma.js');
    // Les confirmations sont acceptées d'office pendant l'essai.
    new MutationObserver(() => document.querySelectorAll('dialog.confirmation[open] button[value="oui"]').forEach((b) => b.click())).observe(document.body, { childList: true, subtree: true });
    const dormir = (ms) => new Promise((r) => setTimeout(r, ms));
    const calme = async (effet) => { await dormir(effet ? 60 : 20); await ctx.karma.vider(); await dormir(30); };
    const lireP = async (t) => { const r = await j.sysex(29, [t]); return Array.from({ length: 71 }, (_, i) => K.lireV14(r, 3 + 2 * i)); };
    const lireG = async () => { const r = await j.sysex(4, []); return Array.from({ length: 108 }, (_, i) => K.lireV14(r, 2 + 142 + 2 * i)); };
    const photo = async () => {
      const pas = [];
      for (let t = 0; t < 4; t++) for (let i = 0; i < 64; i++) pas.push(Array.from(await j.sysex(t === 3 ? 33 : 30, t === 3 ? [i] : [t, i])).join());
      return { g: await lireG(), p: [await lireP(0), await lireP(1), await lireP(2), await lireP(3)], pas };
    };
    const vus = () => [...document.querySelectorAll('[data-portee][data-id]')].filter((e) => e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden');
    const reglagesVus = (piste) => vus().filter((e) => e.dataset.portee === 'global' || Number(e.dataset.piste ?? piste) === piste);
    const attendusPiste = (piste) => {
      const m = ctx.cat.moteur(piste);
      const sansBatterie = cat.DEPENDANCES.find((d) => d.si === 'moteur' && d.valeurs.includes('BATTERIE')).cles;
      return cat.PARAMETRES.filter((p) => p.portee === 'piste' && (!p.moteur || p.moteur === m) && p.type !== 'inutilisé'
        && !(m === 'BATTERIE' && sansBatterie.includes(p.cle))).map((p) => p.id);
    };
    const ouvrirTout = () => {
      const b = [...document.querySelectorAll('.seq button')].find((x) => x.textContent.trim() === 'Réglages' && x.getAttribute('aria-pressed') !== 'true' && x.getAttribute('aria-expanded') !== 'true');
      if (ctx.choix.piste === 3) b?.click();
    };
    return { ctx, j, cat, K, dormir, calme, lireP, lireG, photo, vus, reglagesVus, attendusPiste, ouvrirTout };
  })();
`;
const js = (page, corps) => page.js(`${OUTILS} const o = await window.outils; const { ctx, j, cat, K, dormir, calme, lireP, lireG, photo, reglagesVus, attendusPiste, ouvrirTout } = o; ${corps}`);

// Chaque réglage affiché : bougé à l'écran, sa valeur change sur le jumeau (la « machine ») ; puis l'inverse.
const DEUX_SENS = (dejaFaits) => `
  const piste = ctx.choix.piste;
  const deja = new Set(${JSON.stringify(dejaFaits)});
  const liste = [...new Map(reglagesVus(piste).map((e) => [e.dataset.portee + ':' + e.dataset.id, [e.dataset.portee, Number(e.dataset.id)]])).entries()].filter(([k]) => !deja.has(k));
  const ecran = [];
  const retour = [];
  const faits = [];
  for (const [cle, [portee, id]] of liste) {
    const lire = async () => (portee === 'global' ? (await lireG())[id] : (await lireP(piste))[id]);
    const el = () => reglagesVus(piste).find((e) => e.dataset.portee === portee && Number(e.dataset.id) === id);
    const e = el();
    if (!e) continue;
    const d = portee === 'global' ? ctx.karma.descGlobal(id) : ctx.karma.desc(piste, id);
    const avant = await lire();
    const sel = e.querySelector('select');
    if (sel) {
      const autre = [...sel.options].map((x) => Number(x.value)).find((v) => v !== avant && v !== Number(sel.value));
      if (autre === undefined) { ecran.push(cle + ' sans autre choix'); continue; }
      sel.value = autre;
      sel.dispatchEvent(new Event('change', { bubbles: true }));
    } else {
      const bascule = e.getAttribute('role') === 'switch';
      const cible = e.matches('[role]') ? e : e.querySelector('[role], input, button') ?? e;
      cible.focus();
      cible.dispatchEvent(new KeyboardEvent('keydown', { key: bascule ? ' ' : avant >= d.max ? 'ArrowDown' : 'ArrowUp', bubbles: true, cancelable: true }));
    }
    await calme(portee === 'global' && K.effetGlobal(id));
    await dormir(portee === 'global' && K.effetGlobal(id) ? 500 : 0);
    await ctx.karma.vider();
    let apres = await lire();
    // Firmware : sur un kit HEX d'usine, la première écriture d'un réglage HEX copie le kit et peut rendre l'ancienne valeur.
    if (apres === avant && portee === 'global' && K.effetGlobal(id) === 'kit' && sel) {
      sel.value = [...sel.options].map((x) => Number(x.value)).filter((v) => v !== avant)[1] ?? sel.value;
      sel.dispatchEvent(new Event('change', { bubbles: true }));
      await calme(true); await dormir(500); await ctx.karma.vider();
      apres = await lire();
    }
    if (apres === avant) ecran.push(cle + ' ' + (d.label) + ' reste à ' + avant);
    faits.push(cle);
    // la machine change, l'écran suit
    const autre = avant === apres ? (avant >= d.max ? avant - 1 : avant + 1) : avant;
    const o14 = [(autre + 8192) & 127, (autre + 8192) >> 7];
    if (portee === 'global') await j.sysex(3, [1, id, ...o14]); else await j.sysex(31, [piste, id, ...o14]);
    const voulu = await lire();
    await ctx.karma.relire({ pas: false });
    // l'écran se redessine à l'image suivante, plus tard quand le Mac est chargé : 2 s au plus
    const entree = ctx.cat.param(portee, id, undefined, piste);
    const r = ctx.cat.format(entree, voulu);
    const limite = performance.now() + 2000;
    let f, ecrit, etat, suit;
    do {
      await dormir(40);
      f = el();
      if (!f) break;
      const s = f.querySelector('select');
      ecrit = s ? s.selectedOptions[0]?.textContent ?? '' : f.querySelector('.v')?.textContent ?? '';
      etat = portee === 'global' ? ctx.karma.etat.globaux[id] : ctx.karma.etat.pistes[piste].params[id];
      suit = etat === voulu && (ecrit.includes(r.texte) || f.getAttribute('aria-valuetext')?.includes(r.texte) || f.title.includes(r.texte) || f.getAttribute('aria-valuenow') === String(voulu));
    } while (!suit && performance.now() < limite);
    if (f && !suit) retour.push(cle + ' ' + d.label + ' : écran « ' + ecrit + ' », machine ' + voulu + ' (' + r.texte + ')');
  }
  return { n: liste.length, ecran, retour, faits };
`;

// Ce qui aurait attrapé les défauts trouvés à la relecture.
export const TRAME = `
  const vu = (e) => e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden';
  const hauteurs = {};
  for (const [zone, sel] of [['panneau', '.detail'], ['globaux', '.globaux'], ['cartes', '.piste .mix'], ['séquence', '.seq']]) {
    hauteurs[zone] = [...new Set([...document.querySelectorAll(sel)].flatMap((z) => [...z.querySelectorAll('.r-cellule, .r-action, .p')]).filter(vu).map((e) => Math.round(e.getBoundingClientRect().height)))];
  }
  const surTrait = [];
  for (const a of [...document.querySelectorAll('.r-arc[data-type="valeur"]')].filter(vu)) {
    const c = a.querySelector('svg').getBoundingClientRect();
    const v = a.querySelector('.v b');
    const r = document.createRange();
    r.selectNodeContents(v);
    const t = r.getBoundingClientRect();
    const corps = parseFloat(getComputedStyle(v).fontSize) * 0.66;          // hauteur d'un chiffre
    const rayon = ((16 - 1.5) / 40) * c.width + 0.5;                         // bord intérieur du trait
    const loin = Math.hypot(Math.max(c.x + c.width / 2 - t.left, t.right - c.x - c.width / 2), Math.abs(t.y + t.height / 2 - c.y - c.height / 2) + corps / 2);
    if (loin > rayon) surTrait.push(v.textContent + ' (' + Math.round(loin) + ' > ' + Math.round(rayon) + ' px)');
  }
  const polices = [...new Set([...document.querySelectorAll('.r .v b, .p .v')].filter(vu).map((e) => getComputedStyle(e).fontFamily.split(',')[0].replaceAll('"', '')))];
  const pluriel = [...document.querySelectorAll('.r .v, .p .v')].filter(vu).map((e) => e.textContent).filter((t) => /(^|[^0-9,])[+−-]?[01]\\s*(octaves|demi-tons|mesures|cents)/.test(t));
  const cases = [...document.querySelectorAll('.bt-case')].filter(vu).map((e) => e.getBoundingClientRect().height);
  return { hauteurs, surTrait, polices, pluriel, caseBatterie: cases.length ? Math.min(...cases) : null };
`;

// Contre-passe n° 3 : filet loin du texte, flèche hors de l'étiquette, étiquettes de la machine, titres alignés.
export const FINITION = `
  const vu = (e) => e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden';
  const boite = (e) => { const r = document.createRange(); r.selectNodeContents(e); return r.getBoundingClientRect(); };
  const croise = (a, b) => a.left < b.right - 0.5 && b.left < a.right - 0.5 && a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5;
  const filet = [], fleche = [], sans = [];
  let filets = 0;
  for (const e of [...document.querySelectorAll('.r')].filter(vu)) {
    const s = getComputedStyle(e);
    const nom = e.dataset.cle ?? e.className;
    const large = Math.max(0, ...[...s.boxShadow.matchAll(/([\d.]+)px 0px 0px 0px inset/g)].map((m) => Number(m[1])));
    if (large) {
      filets++;
      const bord = e.getBoundingClientRect().left + parseFloat(s.borderLeftWidth) + large;
      for (const t of e.querySelectorAll(':scope > .n, :scope > .v')) {
        const b = boite(t);
        if (b.width && vu(t) && b.left - bord < 2.9) filet.push(nom + ' ' + t.textContent + ' à ' + (b.left - bord).toFixed(1) + ' px');
      }
    }
    const tag = e.querySelector(':scope > .tag');
    if (!tag || !e.matches('.r-cellule')) continue;
    if (tag.textContent && !vu(tag)) sans.push(nom);
    if (!vu(tag)) continue;
    const t = boite(tag);
    const n = boite(e.querySelector(':scope > .n'));
    if (croise(t, n)) fleche.push(nom + ' : étiquette sur le nom');
    if (e.dataset.type === 'liste') {
      const a = getComputedStyle(e, '::after');
      const c = e.getBoundingClientRect();
      const droite = c.right - parseFloat(s.borderRightWidth) - parseFloat(a.right);
      const haut = c.top + parseFloat(s.borderTopWidth) + parseFloat(a.top);
      const f = { right: droite, left: droite - parseFloat(a.borderLeftWidth) - parseFloat(a.borderRightWidth), top: haut, bottom: haut + parseFloat(a.borderTopWidth) };
      if (croise(t, f)) fleche.push(nom + ' : flèche sur « ' + tag.textContent + ' »');
    }
  }
  // le trait « modifié » d'un arc reste au-dessus de son nom
  for (const e of [...document.querySelectorAll('.r-arc.modif[data-type="valeur"]')].filter(vu)) {
    const a = getComputedStyle(e, '::before');
    const fond = e.getBoundingClientRect().top + parseFloat(getComputedStyle(e).borderTopWidth) + parseFloat(a.top) + parseFloat(a.height);
    const n = boite(e.querySelector(':scope > .n'));
    if (fond > n.top + 1) filet.push((e.dataset.cle ?? '') + ' : trait sur le nom (' + (fond - n.top).toFixed(1) + ' px)');
  }
  const bas = [...document.querySelectorAll('.detail .colonne > .haut + .mod > header')].map((x) => Math.round(x.getBoundingClientRect().top));
  return { filet, filets, fleche, sans, bas };
`;

async function tailles(nav, srv, verifier, l, h) {
  const page = await nav.page(l, h);
  await page.aller(adresse(srv.url));
  // BANDE=1 : les mêmes contrôles, la bande de progression de la chanson affichée (SONG MODE)
  if (process.env.BANDE) await page.js(`window.fm1.ctx.morceaux.suivi = () => ({ nom: 'Une chanson au nom assez long', bpm: 120, mesures: 5.5, inconnue: false, recommencer: false, blocs: [{ lettre: 'A', mesures: 4 }, { lettre: 'B', mesures: 20 }, { lettre: 'C', mesures: 1 }] }); await new Promise((r) => setTimeout(r, 400));`);
  for (const [nom, piste, moteur] of VUES) {
    await preparer(page, piste, moteur);
    const c = await page.js(COUPES);
    const d = await page.js(DEBORDS);
    const t = await page.js(TRAME);
    const inegales = Object.entries(t.hauteurs).filter(([, x]) => x.length > 1).map(([z, x]) => `${z} ${x.join('/')}`);
    // sous 900 px de haut la page défile (trame de 900 px) : seuls la largeur et les zones doivent tenir
    const hors = h < 900 ? d.hors.filter((x) => !x.endsWith('hors fenêtre')) : d.hors;
    verifier(`${l}x${h} ${nom} : ${h < 900 ? `aucun débord en largeur ni par zone (page défilante, ${d.page[1]} px tolérés sous 900)` : 'sans défilement ni débord'}`, !d.page[0] && (h < 900 ? d.page[1] <= 110 : !d.page[1]) && !hors.length, hors.slice(0, 4).join(' ; '));
    verifier(`${l}x${h} ${nom} : aucun texte coupé`, !c.length, `${c.length} : ${[...new Set(c)].slice(0, 8).join(' | ')}`);
    verifier(`${l}x${h} ${nom} : une seule hauteur de cellule par zone`, !inegales.length, inegales.join(' ; ') || Object.values(t.hauteurs).map((x) => x[0]).join('/'));
    verifier(`${l}x${h} ${nom} : aucun chiffre sur le trait d’un arc`, !t.surTrait.length, t.surTrait.slice(0, 5).join(' ; '));
    verifier(`${l}x${h} ${nom} : valeurs en une seule police`, t.polices.length === 1 && t.polices[0] === 'Terminus', t.polices.join(', '));
    if (l >= 2560 && piste === 1) {
      const n = await page.js(`const { MOTEURS } = await import('/catalogue.js');
        const nom = Object.values(MOTEURS).flatMap((m) => (m.sons ?? []).map((x) => x.nom)).reduce((a, b) => (b.length > a.length ? b : a), '');
        const b = document.querySelector('.pistes [data-piste="0"] .son b'); const avant = b.textContent; b.textContent = nom;
        const r = [nom, b.scrollWidth, b.clientWidth]; b.textContent = avant; return r;`);
      verifier(`${l}x${h} ${nom} : le plus long nom de son tient en entier (« ${n[0]} »)`, n[1] <= n[2], `${n[1]} > ${n[2]} px`);
    }
    const fi = await page.js(FINITION);
    verifier(`${l}x${h} ${nom} : filet « modifié » ou actif à 3 px du texte au moins (${fi.filets} filets)`, !fi.filet.length, fi.filet.slice(0, 4).join(' ; '));
    verifier(`${l}x${h} ${nom} : ni flèche ni nom sur l’étiquette de la machine`, !fi.fleche.length, fi.fleche.slice(0, 4).join(' ; '));
    verifier(`${l}x${h} ${nom} : titres de la rangée basse alignés`, fi.bas.length >= 3 && Math.max(...fi.bas) - Math.min(...fi.bas) <= 1, fi.bas.join('/'));
    if (l === 2560 && h < 1440) {
      verifier(`${l}x${h} ${nom} : étiquette de la machine sur toutes les cellules`, !fi.sans.length, `${fi.sans.length} sans : ${fi.sans.slice(0, 6).join(', ')}`);
      const m = await page.js(`const r = (s) => document.querySelector(s).getBoundingClientRect();
        const petits = [...document.querySelectorAll('.r > .n, .r > .v b, .r > .tag, .p .n, .p .v')].filter((e) => e.getClientRects().length && parseFloat(getComputedStyle(e).fontSize) < 11).length;
        return { bas: Math.round(r('.sol').height), ecran: Math.round(r('.mc canvas').width), cellule: Math.round(r('.detail .r-cellule').height), petits };`);
      verifier(`${l}x${h} ${nom} : zone basse ${m.bas} px, écran simulé ${m.ecran} px, cellules ${m.cellule} px, texte d’au moins 11 px`, m.bas >= 500 && m.ecran === 480 && m.cellule >= 34 && !m.petits, `${m.petits} textes trop petits`);
    }
    const u = await page.js(UNE_LIGNE);
    const melange = ['cellule', 'arc', 'pas'].filter((s) => u.tailles.filter((t) => t.startsWith(s + ' ')).length > 1);
    verifier(`${l}x${h} ${nom} : une valeur = une ligne`, !u.fautes.length, `${u.fautes.length} : ${[...new Set(u.fautes)].slice(0, 6).join(' | ')}`);
    verifier(`${l}x${h} ${nom} : une seule taille de valeur`, !melange.length, u.tailles.join(', '));
    verifier(`${l}x${h} ${nom} : singulier et pluriel`, !t.pluriel.length, t.pluriel.join(' ; '));
    if (piste === 4 && (h === 900 || h === 800)) verifier(`${l}x${h} : cases de batterie d’au moins 18 px`, t.caseBatterie >= 18, `${t.caseBatterie?.toFixed(1)} px`);
  }
  verifier(`${l}x${h} : zéro erreur console`, !page.erreurs.length, page.erreurs.slice(0, 3).join(' ; '));
}

export async function essayer() {
  const srv = await serveur();
  const nav = await navigateur();
  const debut = Date.now();
  let ko = 0;
  let ok_ = 0;
  const verifier = (nom, ok, detail = '') => {
    console.log(`${ok ? 'ok ' : 'KO '} ${nom}${detail ? ` : ${detail}` : ''}`);
    if (ok) ok_++;
    else ko++;
  };
  // Parties indépendantes (chaque page a son propre jumeau) ; une partie qui lève compte comme un raté.
  const partie = (nom, fn) => fn().catch((e) => verifier(nom, false, e.message.slice(0, 300)));
  try {
    await Promise.all([
      ...TAILLES.map(([l, h]) => partie(`${l}x${h}`, () => tailles(nav, srv, verifier, l, h))),
      partie('réglages', () => fonctionnel(nav, srv, verifier)),
    ]);
    await partie('gestes', () => gestes(nav, srv, verifier));       // seul : il mesure les images
  } finally {
    await nav.fermer();
    srv.fermer();
  }
  console.log(`${ok_} réussis, ${ko} ratés, en ${Math.round((Date.now() - debut) / 1000)} s`);
  process.exitCode = ko ? 1 : 0;
}

async function fonctionnel(nav, srv, verifier) {
  /* comptes, par piste et par moteur ; abréviations ; corps de texte ; les deux sens */
  const vusGlobaux = new Set();
  const erreurs = [];
  const sens = { n: 0, ecran: [], retour: [] };
  await Promise.all(VUES.map(async ([nom, piste, moteur]) => {
    const page = await nav.page(1440, 900);
    await page.aller(adresse(srv.url));
    await preparer(page, piste, moteur);
    const c = await js(page, `ouvrirTout(); await dormir(200);
      const p = ${piste - 1};
      const els = reglagesVus(p);
      const vus = new Set(els.filter((e) => e.dataset.portee === 'piste').map((e) => Number(e.dataset.id)));
      const att = attendusPiste(p);
      return { att: att.length, vus: vus.size, manque: att.filter((i) => !vus.has(i)), trop: [...vus].filter((i) => !att.includes(i)),
        globaux: els.filter((e) => e.dataset.portee === 'global').map((e) => Number(e.dataset.id)) };`);
    c.globaux.forEach((i) => vusGlobaux.add(i));
    verifier(`${nom} : ${c.vus} réglages de piste affichés sur ${c.att} attendus`, !c.manque.length && !c.trop.length && c.vus === c.att, c.manque.length || c.trop.length ? `manque ${c.manque} ; en trop ${c.trop}` : '');

    const abrege = await js(page, `
      const etiquettes = new Set(cat.PARAMETRES.map((p) => p.etiquette).filter((e) => /^[A-Z][A-Z0-9 ./]{1,}$/.test(e) && !['LFO', 'MODE', 'MIDI', 'MIX', 'BPM'].includes(e)));
      const trouve = [];
      const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      for (let n = w.nextNode(); n; n = w.nextNode()) {
        const e = n.parentElement;
        const t = n.textContent.trim();
        if (!t || !e.getClientRects().length || e.closest('.tag, .machine, .pied, option, canvas, dialog:not([open])')) continue;
        if (etiquettes.has(t)) trouve.push(t);
      }
      return trouve;`);
    verifier(`${nom} : aucune abréviation seule`, !abrege.length, [...new Set(abrege)].join(', '));
    const petit = await js(page, `
      const trop = [];
      const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      for (let n = w.nextNode(); n; n = w.nextNode()) {
        const e = n.parentElement;
        if (!n.textContent.trim() || !e.getClientRects().length || e.closest('option, svg, canvas, script, style, .sr, .lib')) continue;
        const px = parseFloat(getComputedStyle(e).fontSize);
        if (px < 10.95) trop.push(Math.round(px * 10) / 10 + 'px ' + n.textContent.trim().slice(0, 20));
      }
      return trop;`);
    verifier(`${nom} : plus petit texte ≥ 11 px`, !petit.length, [...new Set(petit)].slice(0, 5).join(' | '));

    // les globaux ne sont essayés qu'une fois : ceux de la vue synthé sur Juno, ceux de la batterie en piste 4
    const batterie = (i) => (i >= 61 && i <= 82) || (i >= 91 && i <= 98) || [25, 26, 32].includes(i);
    const dejaFaits = c.globaux.filter((i) => !(nom === 'piste1-juno' ? !batterie(i) : piste === 4 && batterie(i))).map((i) => `global:${i}`);
    const r = await js(page, DEUX_SENS(dejaFaits));
    sens.n += r.n;
    sens.ecran.push(...r.ecran.map((x) => `${nom} ${x}`));
    sens.retour.push(...r.retour.map((x) => `${nom} ${x}`));
    // MAP X et MAP Y n'ont pas de cellule : la carte de grooves les règle, dans les deux sens
    if (piste === 4) {
      const carte = await js(page, `await ctx.karma.reglerGlobal(91, 0); await ctx.karma.vider();
        const p = document.querySelector('.pave');
        const a = await lireG();
        p.focus();
        for (const key of ['ArrowRight', 'ArrowUp']) { p.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })); await dormir(60); }
        await dormir(700);
        await ctx.karma.vider();
        const b = await lireG();
        for (const id of [92, 93]) await j.sysex(3, [1, id, ...K.v14(0)]);
        await ctx.karma.relire({ pas: false });
        await dormir(300);
        return { visible: p.getClientRects().length > 0, bouge: [b[92] - a[92], b[93] - a[93]].join(), retour: p.getAttribute('aria-valuetext') };`);
      if (carte.visible) [92, 93].forEach((i) => vusGlobaux.add(i));
      verifier('carte de grooves : MAP X et MAP Y dans les deux sens', carte.bouge === '1,1' && carte.retour === 'rythme 21', JSON.stringify(carte));
    }
    erreurs.push(...page.erreurs);
  }));
  const attendusGlobaux = Array.from({ length: 108 }, (_, i) => i).filter((i) => !EXCLUS_GLOBAUX.includes(i));
  const manque = attendusGlobaux.filter((i) => !vusGlobaux.has(i));
  const trop = [...vusGlobaux].filter((i) => !attendusGlobaux.includes(i));
  verifier(`globaux : ${vusGlobaux.size} affichés sur ${attendusGlobaux.length} réglables`, !manque.length && !trop.length, `manque ${manque} ; en trop ${trop}`);
  verifier(`écran vers machine : ${sens.n - sens.ecran.length}/${sens.n} réglages`, !sens.ecran.length, sens.ecran.slice(0, 12).join(' ; '));
  verifier(`machine vers écran : ${sens.n - sens.retour.length}/${sens.n} réglages`, !sens.retour.length, sens.retour.slice(0, 12).join(' ; '));
  verifier('essai des deux sens : zéro erreur console', !erreurs.length, erreurs.slice(0, 4).join(' ; '));
}

export async function gestes(nav, srv, verifier) {
  const page = await nav.page(1440, 900);
  await page.aller(adresse(srv.url));
  await preparer(page, 1, 'ACID');
  // couper, changer de son ou parcourir une autre carte au clavier : la piste choisie reste la même
  for (const [geste, sel] of [['Mute', '.r-mute'], ['son suivant', '.fleche[aria-label^="Son suivant"]'], ['Tab (focus)', '.son']]) {
    const [mx, my] = await js(page, `const r = document.querySelector('.pistes [data-piste="1"] ${sel.replaceAll("'", "\\'")}').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2];`);
    if (geste === 'Tab (focus)') await js(page, `document.querySelector('.pistes [data-piste="1"] .son').focus(); document.querySelector('.pistes [data-piste="1"] .r-arc').focus(); await dormir(200);`);
    else { await page.souris('mousePressed', mx, my); await page.souris('mouseReleased', mx, my); }
    const [choisie, machine] = await js(page, 'await dormir(500); await ctx.karma.vider(); return [ctx.choix.piste, ctx.karma.etat.selection];');
    verifier(`${geste} sur la piste 2 : la piste 1 reste choisie (écran ${choisie + 1}, machine ${machine + 1})`, choisie === 0 && machine === 0);
  }
  await js(page, `const b = document.querySelector('.pistes [data-piste="1"] .r-mute'); if (ctx.karma.etat.pistes[1].muet) b.click(); await dormir(100); await ctx.karma.vider(); await ctx.changerSon(1, ctx.karma.etat.pistes[1].moteur, 0); ctx.histoire.vider();`);

  const centre = (sel) => js(page, `const r = document.querySelector('${sel}').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2];`);
  const val = (id) => js(page, `await ctx.karma.vider(); return (await lireP(0))[${id}];`);
  const cutoff = '.pistes [data-piste="0"] .r[data-id="64"]';
  const debut = await js(page, 'await ctx.karma.vider(); ctx.histoire.vider(); return photo();');

  // glisser (avec mesure des images), Maj, molette, saisie, origine
  let [x, y] = await centre(cutoff);
  await js(page, `window.images = []; let t = performance.now(); const f = (n) => { window.images.push(n - t); t = n; if (window.images.length < 600) requestAnimationFrame(f); }; requestAnimationFrame(f);`);
  const v0 = await val(64);
  await page.souris('mousePressed', x, y);
  for (let i = 1; i <= 90; i++) { await page.souris('mouseMoved', x, y - i * 1.5); await new Promise((r) => setTimeout(r, 8)); }
  await page.souris('mouseReleased', x, y - 135);
  const v1 = await val(64);
  const images = await js(page, 'return window.images.slice(3, 100);');
  const tri = images.toSorted((a, b) => a - b);
  const p95 = tri[Math.floor(tri.length * 0.95)] ?? 0;
  verifier(`glisser vers le haut : Cutoff ${v0} → ${v1}`, v1 > v0 + 20);
  verifier(`glisser : images ${images.length}, médiane ${tri[tri.length >> 1]?.toFixed(1)} ms, 95e centile ${p95.toFixed(1)} ms`, p95 <= 34);
  await js(page, 'await ctx.histoire.annuler();');
  verifier('un glisser = une entrée : annuler rend la valeur de départ', (await val(64)) === v0 && !(await js(page, 'return ctx.histoire.peutAnnuler;')));
  await page.souris('mousePressed', x, y, { modifiers: 8 });
  await page.souris('mouseMoved', x, y - 40, { modifiers: 8 });
  await page.souris('mouseReleased', x, y - 40, { modifiers: 8 });
  const fin = (await val(64)) - v0;
  verifier(`Maj : glisser fin (+${fin} pour 40 px)`, fin > 0 && fin < 15);
  const v2 = await val(64);
  await page.p('Input.dispatchMouseEvent', { type: 'mouseWheel', x, y, deltaX: 0, deltaY: -80 });
  await new Promise((r) => setTimeout(r, 700));
  verifier('molette', (await val(64)) > v2);
  await js(page, `const e = document.querySelector('${cutoff}'); e.focus(); e.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); await dormir(50);
    const c = e.querySelector('input'); c.value = '55 %'; c.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));`);
  const tape = await js(page, `await ctx.karma.vider(); await dormir(120); return document.querySelector('${cutoff} .v').textContent;`);
  verifier(`saisie « 55 % » → ${tape}`, tape.replace(/\s/g, '') === '55%');
  const defaut = await js(page, 'return ctx.karma.desc(0, 64).def;');
  await page.souris('mousePressed', x, y, { modifiers: 1 });
  await page.souris('mouseReleased', x, y, { modifiers: 1 });
  await new Promise((r) => setTimeout(r, 100));
  verifier('Option-clic : valeur d’origine', (await val(64)) === defaut);
  await js(page, `const e = document.querySelector('${cutoff}'); e.focus(); e.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true })); await dormir(700); e.dispatchEvent(new KeyboardEvent('keydown', { key: 'Delete', bubbles: true }));`);
  await new Promise((r) => setTimeout(r, 100));
  verifier('Suppr : valeur d’origine', (await val(64)) === defaut);

  // réglages qui réécrivent la séquence, changement de son, puis tout annuler
  await preparer(page, 4);
  await js(page, `const t = ctx.tableau.transaction('Générateur de batterie'); ouvrirTout();
    const sel = document.querySelector('.detail .r[data-id="91"] select'); sel.value = 1; sel.dispatchEvent(new Event('change', { bubbles: true }));
    await dormir(900); await ctx.karma.vider();`);
  const reecrit = await js(page, 'return (await photo()).pas.slice(192).join("|");');
  verifier('générateur de batterie : les pas sont réécrits', reecrit !== debut.pas.slice(192).join('|'));
  await preparer(page, 1, 'ACID');
  await js(page, 'await ctx.changerSon(0, ctx.karma.etat.pistes[0].moteur, 3); await ctx.karma.vider();');
  await js(page, 'let n = 0; while (ctx.histoire.peutAnnuler && n++ < 30) await ctx.histoire.annuler(); await dormir(900); await ctx.karma.vider();');
  const fini = await js(page, 'return photo();');
  const ecarts = [];
  fini.g.forEach((v, i) => { if (v !== debut.g[i] && i !== 15) ecarts.push(`g${i} ${debut.g[i]}→${v}`); });
  fini.p.forEach((p, t) => p.forEach((v, i) => { if (v !== debut.p[t][i]) ecarts.push(`p${t}.${i} ${debut.p[t][i]}→${v}`); }));
  fini.pas.forEach((v, i) => { if (v !== debut.pas[i]) ecarts.push(`pas${i}`); });
  verifier('tout annuler rend l’état exact (globaux, réglages, pas)', !ecarts.length, `${ecarts.length} écarts : ${ecarts.slice(0, 8).join(', ')}`);

  // annuler ne touche pas à ce qui a changé depuis sur la machine
  await preparer(page, 1, 'ACID');
  const a = await js(page, `ctx.histoire.vider(); await ctx.karma.vider();
    const avant = ctx.karma.etat.pistes[0].preset;
    await ctx.changerSon(0, ctx.karma.etat.pistes[0].moteur, avant === 3 ? 4 : 3); await ctx.karma.vider();
    const o14 = (v) => [(v + 8192) & 127, (v + 8192) >> 7];
    await j.sysex(31, [2, 64, ...o14(99)]);                                     // un potard de la piste 3
    await j.sysex(30, [1, 4, 1, 67, 0, 0, 0, 0, 0, 100, 0, 0, 0]);             // une note au pas 5 de la piste 2
    await ctx.karma.relire(); await ctx.karma.vider();
    const pas = async () => Array.from(await j.sysex(30, [1, 4])).join();
    const la = await pas();
    await ctx.histoire.annuler(); await ctx.karma.vider(); await dormir(100);
    const apres = { son: ctx.karma.etat.pistes[0].preset === avant, potard: (await lireP(2))[64], pas: (await pas()) === la };
    await ctx.histoire.refaire(); await ctx.karma.vider(); await dormir(100);
    return { ...apres, refait: (await lireP(2))[64] === 99 && (await pas()) === la };`);
  verifier('annuler un son après des changements sur la machine : ils restent', a.son && a.potard === 99 && a.pas && a.refait, JSON.stringify(a));
  const b = await js(page, `ctx.histoire.vider(); await ctx.karma.vider();
    const t = ctx.tableau.transaction('Cutoff'); const s = { portee: 'piste', piste: 'choisie', id: 64 };
    t.poser(s, ctx.karma.etat.pistes[0].params[64] === 20 ? 30 : 20); t.fin(); await ctx.karma.vider();
    await j.sysex(31, [0, 64, (77 + 8192) & 127, (77 + 8192) >> 7]); await ctx.karma.relire({ pas: false });
    await ctx.histoire.annuler(); await ctx.karma.vider(); await dormir(80);
    return { valeur: (await lireP(0))[64], message: document.getElementById('messages')?.textContent ?? '' };`);
  verifier('annuler un réglage changé depuis sur la machine : laissé tel quel, et dit', b.valeur === 77 && b.message.includes('laissé tel quel'), JSON.stringify(b));

  // la piste d'un glisser est figée à son début, même si la sélection change en route
  await preparer(page, 1, 'ACID');
  await js(page, 'ctx.histoire.vider();');
  [x, y] = await centre(cutoff);
  const avantG = await js(page, 'await ctx.karma.vider(); return [(await lireP(0))[64], (await lireP(1))[64]];');
  await page.souris('mousePressed', x, y);
  await page.souris('mouseMoved', x, y + 20);
  await js(page, 'ctx.choix.choisirPiste(1); await dormir(200);');
  await page.souris('mouseMoved', x, y + 60);
  await page.souris('mouseReleased', x, y + 60);
  const apresG = await js(page, 'await ctx.karma.vider(); return [(await lireP(0))[64], (await lireP(1))[64]];');
  verifier(`glisser puis changer de piste : seule la piste 1 bouge (${avantG} → ${apresG})`, apresG[0] !== avantG[0] && apresG[1] === avantG[1]);
  verifier('gestes : zéro erreur console', !page.erreurs.length, page.erreurs.slice(0, 4).join(' ; '));

  // une annulation qui échoue garde son entrée
  const e2 = await js(page, `ctx.histoire.vider(); let n = 0;
    ctx.histoire.ajouter({ libelle: 'essai', annuler: async () => { if (!n++) throw new Error('déconnecté'); }, refaire: async () => {} });
    await ctx.histoire.annuler(); const garde = ctx.histoire.peutAnnuler; await ctx.histoire.annuler();
    return { garde, rejouee: n === 2 && !ctx.histoire.peutAnnuler && ctx.histoire.peutRefaire };`);
  verifier('annulation qui échoue : l’entrée reste, et repasse au second essai', e2.garde && e2.rejouee, JSON.stringify(e2));

  // Synchro cochée : un seul tempo, la cellule et la barre toujours égales
  await preparer(page, 1, 'ACID');
  const tp = await js(page, `const { pont } = await import('/pont.js');
    const cellule = () => document.querySelector('.globaux .r[data-id="0"]');
    const lu = () => [Number(cellule().getAttribute('aria-valuenow')), Number(document.querySelector('.barre .bpm').value)];
    const barre = async (v) => { const b = document.querySelector('.barre .bpm'); b.value = v; b.dispatchEvent(new Event('change')); await calme(); await dormir(150); };
    const fleche = async () => { cellule().focus(); cellule().dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true, cancelable: true })); await dormir(150); cellule().blur(); await calme(); };
    await pont.appeler('tempo.synchro', { synchro: true }); await pont.appeler('tempo.bpm', { bpm: 101 }); await dormir(200);
    const depart = lu(); await fleche(); const parCellule = lu(); const mac1 = pont.jumeau ? null : null;
    await barre(133); const parBarre = lu();
    await pont.appeler('tempo.synchro', { synchro: false }); await dormir(200); await barre(88); const sans = lu();
    return { depart, parCellule, parBarre, sans, machine: (await lireG())[0] };`);
  verifier('Synchro : la barre et la cellule « Tempo » montrent et règlent le même tempo', String(tp.depart) === '101,101' && String(tp.parCellule) === '102,102' && String(tp.parBarre) === '133,133', JSON.stringify(tp));
  verifier('sans Synchro : la barre règle le tempo de la machine, la cellule suit', String(tp.sans) === '88,88' && tp.machine === 88, JSON.stringify(tp));

  // libellés courts : aucun mot trompeur, « × » expliqué, volume de batterie avec son unité
  await preparer(page, 4);
  const lib = await js(page, `const bannis = ['Choisie', 'FM-1', '2 sens', 'Éclats', 'Pliage', 'Phase', 'Filtré', 'Joué', 'En prise', 'Les deux', 'Bas', 'Haut', 'Bande', 'Douce', 'Dure', 'Récent', 'Tourne', 'Bégaie', '12 %', '25 %', '37 %', 'Hasard S&H'];
    const trompeurs = Object.entries(cat.COURTS).flatMap(([long, c]) => c.filter((x) => bannis.includes(x)).map((x) => long + ' → ' + x));
    const e = [...document.querySelectorAll('.detail .r[data-cle="global.HEX CLICK.TRANS"]')][0];
    const w = e.widget; const avant = w.complet;
    w.complet = 'Goutte (absent : non joué)'; ctx.tableau.ajuster([w]);
    const x = { court: e.querySelector('.v b').textContent, bulle: e.title, aide: w.infos().texte };
    w.complet = avant; ctx.tableau.ajuster([w]);
    return { trompeurs, ...x, volume: document.querySelector('.pistes [data-piste="3"] .r-barre .v').textContent };`);
  verifier('libellés courts : aucun mot trompeur', !lib.trompeurs.length, lib.trompeurs.join(' ; '));
  verifier('« × » expliqué dans l’aide et l’infobulle', lib.court.includes('×') && lib.bulle.includes('absente') && lib.aide.includes('absente'), JSON.stringify([lib.court, lib.bulle]));
  verifier(`volume de la batterie avec son unité (${lib.volume})`, lib.volume.includes('%'));

  // Page non visible (écran du Mac éteint) : WebKit ne rappelle plus requestAnimationFrame, l'écran doit se remplir.
  // La même page avec et sans requestAnimationFrame montre la même chose.
  const releve = `const lus = [...document.querySelectorAll('.r[data-id], .seq .p, .barre .bpm, .connexion')].filter((e) => e.getClientRects().length)
      .map((e) => (e.matches('.bpm') ? e.value : (e.dataset?.id ?? e.className) + '=' + (e.querySelector('select')?.selectedOptions[0]?.textContent ?? e.querySelector('.v')?.textContent ?? e.textContent).trim()));
    return { lus, piste: document.querySelectorAll('.r[data-piste="0"][data-id]:not([hidden])').length, total: document.querySelectorAll('body *').length };`;
  const ouvrirPage = async (sansImage) => {
    const x = await nav.page(1440, 900);
    if (sansImage) await x.p('Page.addScriptToEvaluateOnNewDocument', { source: 'window.requestAnimationFrame = () => 0;' });
    await x.aller(adresse(srv.url));
    await preparer(x, 1, 'ACID');
    await js(x, 'await dormir(700);');
    return x;
  };
  const [temoin, nv] = [await ouvrirPage(false), await ouvrirPage(true)];
  const [plein, cache] = [await js(temoin, releve), await js(nv, releve)];
  const manque = plein.lus.filter((x, i) => cache.lus[i] !== x);
  verifier(`sans requestAnimationFrame : ${cache.lus.length} valeurs (réglages, globaux, barre, grille) identiques à la page normale`, plein.lus.length > 150 && cache.lus.length === plein.lus.length && !manque.length && cache.piste >= 70 && cache.total === plein.total, `${manque.length} différentes : ${manque.slice(0, 5).join(' ; ')} (${cache.total}/${plein.total} éléments)`);
  const venu = await js(nv, `await j.sysex(31, [0, 64, (91 + 8192) & 127, (91 + 8192) >> 7]); await ctx.karma.relire({ pas: false }); await dormir(700);
    return document.querySelector('.pistes [data-piste="0"] .r[data-id="64"]').getAttribute('aria-valuenow');`);
  verifier('sans requestAnimationFrame : un changement venu de la machine s’affiche', venu === '91', venu);
  const avant = await js(nv, releve);
  const apres = await js(nv, `for (const cachee of [true, false]) { Object.defineProperty(document, 'hidden', { configurable: true, get: () => cachee }); document.dispatchEvent(new Event('visibilitychange')); await dormir(400); } ${releve}`);
  verifier('page cachée puis visible : rien en double, rien ne manque', apres.total === avant.total && String(apres.lus) === String(avant.lus) && !nv.erreurs.length, JSON.stringify({ avant: avant.total, apres: apres.total, erreurs: nv.erreurs.slice(0, 2) }));

  // connexion ratée en route : jamais « prêt », la reprise se voit, puis l'écran arrive
  const c = await nav.page(1440, 900);
  await c.aller(adresse(srv.url, '&scenario=deconnecte'));
  const reprise = await js(c, `const { pont } = await import('/pont.js');
    const vrai = pont.sysex; let n = 0;
    pont.sysex = async (cmd, args) => { if (++n === 60 || n === 61) throw new Error('pas de réponse'); return vrai.call(pont, cmd, args); };
    const vus = [];
    const noter = () => vus.push([document.body.dataset.etat, ctx.karma.etat.pret, document.querySelector('.connexion').textContent]);
    const m = setInterval(noter, 50);
    pont.simuler.brancher();
    for (let i = 0; i < 200 && !ctx.karma.etat.pret; i++) await dormir(100);
    await dormir(200); clearInterval(m); noter();
    return { faux: vus.filter(([e, p]) => e === 'pret' && !p).length, dit: vus.some(([, , t]) => t.includes('nouvel essai')), fin: vus.at(-1) };`);
  verifier('connexion ratée en route : jamais « prêt » avant la fin, reprise visible, puis prêt', !reprise.faux && reprise.dit && reprise.fin[0] === 'pret', JSON.stringify(reprise));

  // où sort le son : le Mac ou le FM-1 seul ; au casque, rien qui parle du Mac ni du micro, et le reste se commande
  for (const l of [2560, 1440, 1280]) {
    const k = await nav.page(l, 900);
    await k.aller(adresse(srv.url, '&scenario=casque'));
    const s = await js(k, `const b = document.querySelector('.barre');
      const [mac, fm1] = b.querySelectorAll('.ecoute .btn');
      const vus = () => [...b.querySelectorAll('.bloc.son *, .bloc *')].filter((e) => e.matches('input[type=range], .vu, .alerte, .dit-fm1') && e.getClientRects().length).map((e) => e.className || e.type).join(' ');
      const dit = () => [mac.getAttribute('aria-pressed'), fm1.getAttribute('aria-pressed'), vus()].join('|');
      const casque = dit(); mac.click(); await dormir(200); const sur = dit(); fm1.click(); await dormir(200); const retour = dit();
      const avant = ctx.karma.etat.pistes[0].params[1]; await ctx.karma.regler(0, 1, avant ? 0 : 60); await dormir(200);
      return { casque, sur, retour, regle: ctx.karma.etat.pistes[0].params[1] !== avant, deborde: b.scrollWidth - b.clientWidth };`);
    verifier(`${l} px, son au casque du FM-1 : ni volume ni micro du Mac, aller et retour, réglages commandés, barre entière`,
      s.casque === (l > 1500 ? 'false|true|dit-fm1' : 'false|true|') && s.sur === 'true|false|range vu' && s.retour === s.casque && s.regle && s.deborde <= 0 && !k.erreurs.length, JSON.stringify(s));
  }

  // la barre au plus plein : son sur le Mac, micro refusé ou accordé (volume et niveau montrés), tonalité au nom le plus long avec des pistes à part, réglage
  // changé, annulation possible, LOOP | SONG affiché (KARMA 3.2) ; rien ne se touche, rien n'est coupé
  // (`maj` : avec le bouton de mise à jour de KARMA)
  for (const [l, h, micro, maj] of [[2560, 1308], [2560, 1280], [1920, 1080], [1440, 900], [1280, 800]].flatMap(([x, y]) => ['', '&maj=nouvelle'].flatMap((m) => [[x, y, 'refusé', m], [x, y, 'accordé', m]]))) {
    const b = await nav.page(l, h);
    await b.aller(adresse(srv.url, `${micro === 'refusé' ? '&scenario=micro-refuse' : ''}${maj}`));
    const s = await js(b, `const { karma, histoire } = ctx;
      Object.defineProperty(karma.etat, 'modeChanson', { get: () => false, set() {} });
      await ctx.transaction('essai', async () => { karma.regler(0, 25, 6); karma.regler(0, 26, 14); karma.regler(1, 26, 6); karma.regler(1, 25, 2); karma.regler(2, 25, 4); await karma.vider(); });
      await dormir(900);
      const barre = document.querySelector('.barre');
      const mesurer = () => {
      const vus = [...barre.querySelectorAll('button, select, input, .vu, .cpu, .connexion, .p-unit, .modifie, .sv-direct, .led, .marque-titre, .ic, .repere, .lib-parties')]
        .filter((e) => e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden' && getComputedStyle(e).clipPath === 'none' && !e.closest('[popover]') && !e.parentElement.closest('button'));
      const r = vus.map((e) => [e, e.getBoundingClientRect()]).sort((a, c) => a[1].left - c[1].left);
      const nom = (e) => (e.textContent.trim().slice(0, 18) || e.className || e.type);
      const touche = []; for (let i = 0; i < r.length; i++) for (let j = i + 1; j < r.length; j++) if (r[j][1].left < r[i][1].right - 0.5 && r[j][1].top < r[i][1].bottom - 1 && r[i][1].top < r[j][1].bottom - 1) touche.push(nom(r[i][0]) + ' / ' + nom(r[j][0]));
      const coupe = vus.filter((e) => !e.matches('select, input') && e.scrollWidth > e.clientWidth + 1 && e.clientWidth && !e.matches('.ic, .bulle-i')).map(nom);
      return { touche, coupe, wav: document.querySelector('.wav-bouton').textContent.trim(), maj: Boolean(document.querySelector('.maj-bouton')?.getClientRects().length), mode: Boolean(barre.querySelector('.mode-lecture').getClientRects().length), deborde: Math.round(r.at(-1)[1].right - barre.getBoundingClientRect().right), tonalite: document.querySelector('.tn-bouton').textContent };
      };
      const repos = mesurer();
      // puis pendant une prise du son : « ■ 15:00 » à la place de « WAV »
      j.wav = (await import('/pont.js')).pont.simuler.essaiWav; j.wav.vitesse = 1000;
      await ctx.pont.appeler('wav.direct', { noms: [] });
      await dormir(1100);
      const prise = mesurer();
      await ctx.pont.appeler('wav.arreter');
      return { repos, prise };`);
    for (const [quand, x] of [['', s.repos], [', son en cours d’enregistrement', s.prise]]) {
      verifier(`${l}x${h}, micro ${micro}${maj && ', mise à jour annoncée'}${quand}, barre au plus plein : rien ne se touche ni n’est coupé`, !x.touche.length && !x.coupe.length && x.deborde <= 0 && x.mode && x.maj === Boolean(maj) && (quand ? /^■ \d+:\d\d$/.test(x.wav) : x.wav === 'WAV'), JSON.stringify(x));
    }
  }

  // à sa taille (2560 × 1308) : « Garder une version » et les pistes à part en toutes lettres, jamais « +2 » ; devant A à D,
  // « Boucle » n'a plus la place à côté de LOOP | SONG : le groupe garde son nom pour les lecteurs d'écran
  for (const [mode, casque, maj] of [['son sur le Mac', false, ''], ['casque', true, ''], ['son sur le Mac, mise à jour annoncée', false, '&maj=nouvelle']]) {
    const g = await nav.page(2560, 1308);
    await g.aller(adresse(srv.url, maj));
    const vu = await js(g, `Object.defineProperty(ctx.karma.etat, 'modeChanson', { get: () => false, set() {} });
      ${casque ? "[...document.querySelectorAll('.barre .ecoute .btn')][1].click();" : ''}
      await ctx.transaction('essai', async () => { ctx.karma.regler(1, 25, 2); ctx.karma.regler(2, 25, 4); await ctx.karma.vider(); });
      await dormir(1200);
      const barre = document.querySelector('.barre');
      const vus = (e) => e.getClientRects().length && getComputedStyle(e).clipPath === 'none' && getComputedStyle(e).visibility !== 'hidden';
      const lu = (s) => [...barre.querySelectorAll(s)].filter(vus).map((e) => e.textContent).join(' ');
      const fin = Math.max(...[...barre.querySelectorAll('.bloc.droite > *')].filter((e) => e.getClientRects().length).map((e) => e.getBoundingClientRect().right));
      const nom = barre.querySelector('.tn-nom');
      return [barre.querySelector('.parties').getAttribute('aria-label'), lu('.mode-lecture .btn'), lu('.sv-sauver .sv-long'), lu('.tn-apart, .tn-apart-court'), Math.round(fin - barre.getBoundingClientRect().right), barre.scrollWidth - barre.clientWidth, nom.scrollWidth - nom.clientWidth];`);
    verifier(`2560x1308, ${mode} : A à D nommées, LOOP et SONG, « une version », « + 2 pistes à part » à l’écran, rien ne déborde ni ne s’abrège`, vu[0] === 'Charger la boucle A, B, C ou D' && vu[1] === 'LOOP SONG' && vu[2].trim() === 'une version' && vu[3] === '+ 2 pistes à part' && vu.slice(4).every((x) => x <= 0), JSON.stringify(vu));
  }

  // « Tonique » et « Gamme » ne nomment qu’une chose : la piste ; l’acid et la suite d’accords disent ce qu’ils règlent
  const n = await nav.page(1440, 900);
  await n.aller(adresse(srv.url));
  await preparer(n, 1, 'ACID');
  const noms = await js(n, `return [...document.querySelectorAll('.r .n')].filter((e) => e.getClientRects().length).map((e) => e.textContent);`);
  const fois = (x) => noms.filter((y) => y === x).length;
  verifier('une seule « Tonique », une seule « Gamme » à l’écran', fois('Tonique') === 1 && fois('Gamme') === 1, `${fois('Tonique')} / ${fois('Gamme')}`);
  verifier('acid et suite d’accords : leurs noms', ['Tonique acid', 'Gamme acid', 'Tonique générale', 'Gamme générale'].every((x) => fois(x) === 1), noms.filter((x) => /Tonique|Gamme/.test(x)).join(', '));

  // débranché : lisible, gelé, annoncé
  const d = await nav.page(1440, 900);
  await d.aller(adresse(srv.url, '&scenario=deconnecte'));
  const etat = await js(d, `return [document.body.dataset.etat, !document.getElementById('debranche').hidden, document.querySelectorAll('.r:not([hidden])').length];`);
  verifier(`débranché : annoncé, ${etat[2]} réglages lisibles`, etat[0] === 'hors-ligne' && etat[1] && etat[2] > 80);
  verifier('débranché : zéro erreur console', !d.erreurs.length, d.erreurs.slice(0, 4).join(' ; '));
}
