// SPDX-License-Identifier: GPL-3.0-only
// La barre du haut : connexion, son vers le Mac, clavier, synchro, BPM, Lecture, les boucles A à D,
// annuler et rétablir, « modifié depuis la sauvegarde », processeur.
import { image } from '../image.js';
import { poserTexte } from '../texte.js';
import { elt } from './reglage.js';
import { court, info, lier } from './bulle.js';
import { griser } from './jeu-commun.js';

const MODE_EN_LECTURE = 'Arrête la lecture pour passer de LOOP à SONG.';

const PARTIES = ['A', 'B', 'C', 'D'];
const SATURE = {
  ecoute: { mot: 'Saturé', faire: 'La sortie du Mac sature : baisse Écoute.' },
  fm1: { mot: 'FM-1 à fond', faire: 'Le FM-1 arrive déjà à fond : baisse MASTER ou le Volume de la piste.' },
};
// Le synthé lui-même n'arrive plus à suivre : passe devant « saturé », et se dit aussi au casque.
function surchargeDe({ surcharge, pistes }) {
  if (!surcharge) return null;
  const p = pistes[surcharge.piste];
  const moteur = surcharge.piste === 3 ? 'Batterie' : p?.nomMoteur ? p.nomMoteur.charAt(0) + p.nomMoteur.slice(1).toLowerCase() : '';
  return {
    mot: `FM-1 à bout (${Math.round(surcharge.cpu * 100)} %)`,
    faire: `Le synthé n’arrive plus à calculer tous les sons : ça craque. La piste la plus lourde est la ${surcharge.piste + 1}${moteur ? ` (${moteur})` : ''} : coupe-la ou change son son.`,
  };
}
const bouton = (texte, classe = 'btn', nom) => {
  const b = elt('button', classe, texte);
  b.type = 'button';
  if (nom) b.setAttribute('aria-label', nom);
  return b;
};
const bloc = (classe, ...e) => { const d = elt('div', `bloc ${classe}`); d.append(...e); return d; };
const etiquette = (texte, champ, code, module) => {
  const l = elt('label');
  lier(l, module, { bouton: false });
  l.append(icone(code), elt('span', 'lib', texte), champ);
  return l;
};
const icone = (code) => { const i = elt('span', 'ic', String.fromCharCode(code)); i.setAttribute('aria-hidden', 'true'); return i; };

export function monter(racine, ctx) {
  const { karma, pont, histoire, modifie, dire, confirmer, choix } = ctx;
  let etatPont = null;
  let progres = null;

  const marque = elt('span', 'marque-titre', 'FM-1');
  const led = elt('i', 'led');
  led.setAttribute('aria-hidden', 'true');
  const connexion = elt('span', 'connexion');
  connexion.setAttribute('role', 'status');

  // où sort le son : par le Mac, ou seulement par le FM-1 (casque) ; tout le reste marche pareil
  const surMac = bouton('Son sur Mac', 'btn bascule', '');
  const surFm1 = bouton('Casque FM-1', 'btn bascule', '');
  const ecoute = elt('span', 'ecoute');
  ecoute.setAttribute('role', 'group');
  ecoute.setAttribute('aria-label', 'Où sort le son');
  ecoute.append(surMac, surFm1);
  const ditFm1 = elt('span', 'dit-fm1', 'Volume : MASTER');
  const sortie = elt('select', 'sel-nat');
  sortie.setAttribute('aria-label', 'Sortie du son');
  const volume = elt('input');
  volume.type = 'range';
  volume.min = 0;
  volume.max = 200;
  volume.setAttribute('aria-label', 'Volume d’écoute sur le Mac');
  const vu = elt('span', 'vu');
  vu.setAttribute('role', 'meter');
  vu.setAttribute('aria-label', 'Niveau du son');
  vu.setAttribute('aria-valuemin', '0');
  vu.setAttribute('aria-valuemax', '100');
  const vuMot = elt('span', 'vu-mot');          // « Saturé » : la sortie du Mac écrête, ou le FM-1 arrive à fond
  vu.append(vuMot);
  const micro = bouton('', 'btn mini alerte');

  const clavier = elt('select', 'sel-nat');
  clavier.setAttribute('aria-label', 'Clavier MIDI');
  const synchro = bouton('Synchro', 'btn bascule', 'Le Mac donne le tempo à la machine');
  const bpm = elt('input', 'bpm');
  bpm.type = 'number';
  bpm.setAttribute('aria-label', 'Tempo en BPM');
  // Entrée valide, Échap remet le tempo d’avant ; les deux rendent le clavier : Espace lance la lecture.
  bpm.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' && e.key !== 'Escape') return;
    e.preventDefault();
    e.stopPropagation();
    if (e.key === 'Escape') bpm.value = (etatPont?.tempo.synchro ? etatPont.tempo.bpm : karma.etat.globaux[0]) ?? '';
    bpm.blur();
  });
  const lecture = bouton('▶ Lecture', 'btn lecture');
  // Ce que joue Lecture, et PLAY sur le FM-1 : LOOP MODE ou SONG MODE. Change le mode, ne lance rien.
  const [enBoucle, enChanson] = [bouton('LOOP', 'btn'), bouton('SONG', 'btn')];
  const mode = elt('span', 'mode-lecture');
  mode.setAttribute('role', 'group');
  mode.setAttribute('aria-label', 'Ce que joue Lecture');
  mode.append(enBoucle, enChanson);
  const grand = bouton('Séquenceur', 'btn bascule');
  grand.id = 'bouton-sequenceur';
  grand.setAttribute('aria-pressed', 'false');
  grand.addEventListener('click', () => ctx.sequenceur?.basculer());

  const parties = elt('div', 'seg parties');
  parties.setAttribute('role', 'group');
  parties.setAttribute('aria-label', 'Charger la boucle A, B, C ou D');
  const boutons = PARTIES.map((lettre, k) => {
    const b = bouton(lettre, 'btn mini', `Charger la boucle ${lettre}`);
    b.addEventListener('click', () => charger(k + 1));
    return b;
  });
  parties.append(...boutons);
  const morceaux = elt('span', 'morceaux-ici');       // « Chanson » et « Page blanche » : composants/morceaux.js
  const wav = elt('span', 'wav-ici');                 // « WAV » : enregistrer le son, composants/wav.js

  // La sortie du son et le clavier MIDI : choisis une fois, rarement revus. Un menu, pas deux listes dans la barre.
  const branchements = bouton('', 'btn branchements');
  branchements.append(icone(0xEACC), elt('span', 'lib-br', 'Branchements'));
  const menuBr = elt('div', 'menu-ranger menu-branchements');
  menuBr.id = 'menu-branchements';
  menuBr.popover = 'auto';
  branchements.setAttribute('popovertarget', menuBr.id);

  const annuler = bouton('', 'btn icone annuler', 'Annuler (⌘Z)');
  annuler.append(icone(0xEADB));
  const refaire = bouton('', 'btn icone refaire', 'Rétablir (⇧⌘Z)');
  refaire.append(icone(0xEADA));
  const change = elt('span', 'modifie');
  change.append(elt('span', 'sr', 'Modifié depuis ta dernière version'));
  court(change, 'Changé depuis la connexion ou ta dernière version gardée. Rien à faire : tout se garde tout seul.');
  change.hidden = true;
  const sauvegardes = elt('div', 'sauvegardes-ici');
  sauvegardes.id = 'sauvegardes-emplacement';
  const cpu = elt('span', 'cpu');
  const tonalite = elt('span', 'tonalite-ici');       // le bouton de composants/tonalite.js

  // le module de chaque élément de la barre ; `info` y ajoute l'état du moment (voir maj)
  const modules = [[surMac, 'son'], [surFm1, 'son'], [micro, 'micro'], [branchements, 'branchements'], [synchro, 'synchro'], [bpm, 'tempo'], [lecture, 'lecture'], [enBoucle, 'mode-lecture'], [enChanson, 'mode-lecture'],
    ...boutons.map((b) => [b, 'parties']), [annuler, 'annuler'], [refaire, 'annuler'], [cpu, 'processeur']];
  modules.push([grand, 'sequenceur']);
  for (const [el, id] of modules) lier(el, id, { bouton: false });
  lier(vu, 'volume-mac', { bouton: false });
  const libParties = elt('span', 'lib-parties', 'Boucle');
  const iSynchro = lier(elt('span'), 'synchro');
  const iParties = lier(libParties, 'parties');

  const [parSortie, parVolume] = [etiquette('Sortie du son', sortie, 0xEAEA, 'sortie'), etiquette('Écoute', volume, 0xEAE8, 'volume-mac')];

  const parClavier = etiquette('Clavier MIDI', clavier, 0xEACC, 'clavier-midi');
  const direct = elt('input');
  direct.type = 'checkbox';
  direct.setAttribute('switch', '');
  direct.setAttribute('role', 'switch');
  const deuxCables = elt('span', 'deux-cables');
  deuxCables.append(direct, elt('span', '', 'Le clavier est aussi branché au FM-1'));
  const parDirect = etiquette('Deux câbles', deuxCables, 0xEACC, 'clavier-direct');
  menuBr.append(elt('h2', '', 'Branchements du Mac'), parSortie, parClavier, parDirect);

  racine.replaceChildren(
    bloc('marque', marque, led, connexion),
    bloc('son', ecoute, parVolume, vu, micro, ditFm1, branchements, menuBr),
    bloc('tempo', icone(0xEAA6), synchro, ...[iSynchro].filter(Boolean), bpm, elt('span', 'p-unit', 'BPM'), lecture, mode, grand, tonalite),
    bloc('', libParties, parties, ...[iParties].filter(Boolean), morceaux, wav),
    bloc('droite', change, annuler, refaire, sauvegardes, cpu),
  );

  /* ---- gestes ---- */

  const appeler = (nom, args) => pont.appeler(nom, args).catch((e) => dire(e.message, 'erreur'));
  surMac.addEventListener('click', () => appeler('relais.basculer', { marche: true }));
  surFm1.addEventListener('click', () => appeler('relais.basculer', { marche: false }));
  sortie.addEventListener('change', () => appeler('relais.sortie', { uid: sortie.value }));
  volume.addEventListener('input', () => appeler('relais.volume', { volume: Number(volume.value) / 100 }));
  micro.addEventListener('click', () => appeler('micro.reglages', {}));
  clavier.addEventListener('change', () => appeler('clavier.choisir', { nom: clavier.value }));
  direct.addEventListener('change', () => appeler('clavier.direct', { oui: direct.checked }));
  synchro.addEventListener('click', () => appeler('tempo.synchro', { synchro: !etatPont?.tempo.synchro }));
  bpm.addEventListener('change', () => {
    const v = Math.round(Number(bpm.value));
    if (!v) return maj();
    if (etatPont?.tempo.synchro) return appeler('tempo.bpm', { bpm: v });
    const t = ctx.tableau.transaction('Tempo');
    t.poser({ portee: 'global', id: 0 }, v);
    t.fin();
  });
  lecture.addEventListener('click', () => ctx.lecture.basculer());
  for (const b of [lecture, mode]) b.addEventListener('pointerenter', () => ctx.lecture.regarder?.());      // LOOP ou SONG, changé sur le FM-1 entre-temps ?
  // À l'arrêt seulement : passé en SONG MODE pendant qu'il joue, KARMA écrit la chanson par-dessus ta boucle sans la mettre
  // de côté (`song_backup`, seq.c, ne se fait qu'au départ).
  const choisirMode = async (chanson) => {
    try {
      if (ctx.lecture.joue || await karma.enLecture()) return dire(MODE_EN_LECTURE);
      await karma.jouerChanson(chanson);
    } catch (e) { dire(e.code === 'lecture-en-cours' ? 'Le FM-1 est occupé, ou REC y est allumé. Éteins REC, puis recommence.' : e.message, 'erreur'); }
    return undefined;
  };
  ctx.choisirMode = choisirMode;                              // la télécommande
  enBoucle.addEventListener('click', () => choisirMode(false));
  enChanson.addEventListener('click', () => choisirMode(true));
  annuler.addEventListener('click', () => histoire.annuler());
  refaire.addEventListener('click', () => histoire.refaire());

  // Le même chemin que « Charger » dans la fenêtre Chanson : état d'avant gardé sur le Mac, relecture, un seul ⌘Z.
  const charger = (n) => ctx.morceaux?.chargerBoucle(n);

  /* ---- affichage ---- */

  const options = (sel, liste, valeur) => {
    const sig = liste.map((o) => o.join('=')).join('|');
    if (sel.dataset.sig !== sig) {
      sel.dataset.sig = sig;
      sel.replaceChildren(...liste.map(([v, t]) => new Option(t, v)));
    }
    if (document.activeElement !== sel) sel.value = valeur;
  };

  function maj() {
    const e = etatPont;
    const k = karma.etat;
    const la = e?.connecte ?? false;
    racine.dataset.connecte = la;
    connexion.textContent = !la ? 'Branche le FM-1'
      : k.pret ? `KARMA ${k.machine.version.replace(/^.*?(\d+(?:\.\d+)+).*$/, '$1')}`
      : ctx.reprise ? `Connexion ratée, nouvel essai (${ctx.reprise})…`
      : progres ? `Connexion… ${progres}` : 'Connexion…';
    led.classList.toggle('on', la && Boolean(k.pret));
    if (e) {
      const r = e.relais;
      surMac.setAttribute('aria-pressed', String(r.marche));
      surFm1.setAttribute('aria-pressed', String(!r.marche));
      info(surMac, r.marche ? r.message : '');
      info(surFm1, r.marche ? '' : r.message);
      parSortie.hidden = !r.marche;
      parVolume.hidden = !r.marche || r.micro !== 'ok';       // sans micro, rien à écouter : la place va à l'alerte
      ditFm1.hidden = r.marche;
      options(sortie, [['', `Sortie du Mac${r.sortieMac ? ` (${r.sortieMac})` : ''}`], ...r.sorties.map((s) => [s.uid, s.nom])], r.sortie);
      if (document.activeElement !== volume) volume.value = Math.round(r.volume * 100);
      vu.style.setProperty('--niv', `${Math.round(r.niveau * 100)}%`);
      vu.setAttribute('aria-valuenow', Math.round(r.niveau * 100));
      const sature = SATURE[r.sature];
      const bout = la ? surchargeDe(k) : null;
      const alerte = bout ?? sature;
      vu.classList.toggle('sature', Boolean(alerte));
      poserTexte(vuMot, alerte?.mot ?? '');
      vu.setAttribute('aria-valuetext', alerte?.mot ?? `${Math.round(r.niveau * 100)} %`);
      info(vu, alerte?.faire ?? '');
      info(parVolume, sature?.faire ?? '');
      micro.hidden = !r.marche || r.micro === 'ok';
      vu.hidden = !bout && (!r.marche || r.micro !== 'ok');    // au casque, seule la surcharge le montre
      poserTexte(micro, r.micro === 'refuse' ? 'Micro refusé' : 'Micro en attente');
      info(micro, 'Ouvrir les réglages du Mac pour autoriser le micro (nécessaire au son)');
      const c = e.clavier;
      options(clavier, [['', c.auto ? `Automatique (${c.auto})` : 'Automatique'], ['-', 'Aucun clavier'], ...c.liste.map((n) => [n, n])], c.choisi);
      direct.checked = c.direct;
      parDirect.hidden = c.choisi === '-';                     // sans clavier, rien à doubler
      info(branchements, [r.marche ? `Son : ${sortie.selectedOptions[0]?.textContent ?? ''}` : '', `Clavier MIDI : ${clavier.selectedOptions[0]?.textContent ?? ''}`].filter(Boolean).join('. '));
      synchro.setAttribute('aria-pressed', String(e.tempo.synchro));
      synchro.disabled = !e.tempo.possible;
    }
    const sync = e?.tempo.synchro;
    const d = k.machine ? karma.descGlobal(0) : null;
    bpm.min = d?.min ?? 40;
    bpm.max = d?.max ?? 240;
    if (document.activeElement !== bpm) bpm.value = sync ? e.tempo.bpm : k.globaux[0] ?? '';
    bpm.disabled = !la;
    const { joue } = ctx.lecture;
    const { modeChanson } = karma.etat;
    poserTexte(lecture, joue ? '■ Arrêt' : '▶ Lecture');
    mode.hidden = modeChanson === null;                        // ce KARMA ne le dit pas
    for (const [b, chanson] of [[enBoucle, false], [enChanson, true]]) {
      b.setAttribute('aria-pressed', String(modeChanson === chanson));
      b.disabled = !la;
      griser(b, joue ? MODE_EN_LECTURE : '');
      info(b, joue ? MODE_EN_LECTURE : '');
    }
    lecture.setAttribute('aria-pressed', String(Boolean(joue)));
    lecture.disabled = !la;
    boutons.forEach((b, i) => {
      b.classList.toggle('vide', k.connecte && !k.projets[i]);
      const pourquoi = !la ? 'Branche le FM-1.' : k.connecte && !k.projets[i] ? 'Cette boucle est vide. Ouvre Chanson pour y sauver la tienne.' : '';
      griser(b, pourquoi);
      info(b, pourquoi);
    });
    annuler.disabled = !histoire.peutAnnuler;
    refaire.disabled = !histoire.peutRefaire;
    info(annuler, histoire.peutAnnuler ? `Annuler : ${histoire.dernier} (⌘Z)` : 'Rien à annuler');
    info(refaire, histoire.peutRefaire ? `Rétablir : ${histoire.suivant} (⇧⌘Z)` : 'Rien à rétablir');
    cpu.textContent = la && k.cpu !== undefined ? `Processeur ${Math.round(k.cpu * 100)} %` : '';
  }

  let prevu = false;
  const prevoir = () => { if (!prevu) { prevu = true; image(() => { prevu = false; maj(); }); } };
  const fins = [
    pont.sur('etat', (e) => { etatPont = e; prevoir(); }),
    ctx.lecture.sur(prevoir),
    karma.sur('surcharge', prevoir),
    karma.sur('change', ({ portee, id }) => { if (portee !== 'pas' && portee !== 'param' && (portee !== 'global' || id === 0)) prevoir(); }),
    karma.sur('progres', ({ etape, fait, total }) => { progres = etape === 'pas' ? `séquences ${Math.round((fait / total) * 100)} %` : `${etape} ${fait}/${total}`; prevoir(); }),
  ];
  histoire.addEventListener('change', prevoir);
  const voyant = () => { change.hidden = !modifie.valeur(); };
  modifie.addEventListener('change', voyant);
  // Le processeur bouge sans « change » : relu une fois par seconde.
  const tic = setInterval(maj, 1000);
  choix.addEventListener('change', prevoir);
  maj();
  return { sauvegardes, tonalite, morceaux, wav, detruire() { clearInterval(tic); fins.forEach((f) => f()); racine.replaceChildren(); } };
}
