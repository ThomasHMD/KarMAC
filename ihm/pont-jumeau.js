// Le pont quand il n'y a pas de machine : le jumeau joue le FM-1, le reste (relais audio, clavier, fichiers,
// notes) est simulé en mémoire. Pour développer et essayer l'écran dans un navigateur.
//   ?jumeau               (par défaut hors de l'appli)
//   ?scenario=joue        la séquence de démonstration tourne, des notes arrivent du clavier et du FM-1
//   ?scenario=deconnecte  aucun FM-1 ; pont.simuler.brancher() le branche
//   ?scenario=casque      le son reste sur le FM-1
//   ?scenario=micro-refuse
//   ?scenario=stems       le FM-1 est réglé sur STEMS (enregistrement du son)
//   ?maj=nouvelle         GitHub annonce KARMA 3.2 (essayé) ; ?maj=non-essayee : 3.3 ; ?maj=hors-ligne : pas de réseau
import { creer } from './jumeau/jumeau.js';
import { crc32, pack7, u35 } from './karma.js';

const CMD_GET = 2;
const CMD_SET = 3;
const SYNC = 13;
const CMD_TRACK_STEP = 30;
const CMD_DRUM_STEP = 33;
const CMD_BK_PUT = 36;

// La petite boucle de démonstration : basse, accords, mélodie, batterie.
async function demo(jumeau) {
  const BASSE = [36, 0, 0, 36, 0, 0, 39, 0, 36, 0, 0, 43, 0, 41, 0, 0];
  const AIR = [0, 0, 72, 0, 75, 0, 0, 79, 0, 77, 0, 0, 75, 0, 72, 0];
  const BATTERIE = [0x11, 0x10, 0x10, 0x10, 0x14, 0x10, 0x10, 0x21, 0x11, 0x10, 0x01, 0x10, 0x1C, 0x10, 0x10, 0x20];
  const pas = (piste, i, notes) => jumeau.sysex(CMD_TRACK_STEP, [piste, i, notes.length, notes[0] ?? 0, notes[1] ?? 0,
    notes[2] ?? 0, notes[3] ?? 0, notes.length ? 0 : 2, 0, 100, 0, 0, 0]);
  for (let i = 0; i < 16; i++) {
    await pas(0, i, BASSE[i] ? [BASSE[i]] : []);
    await pas(1, i, i % 8 === 0 ? [60, 63, 67] : []);
    await pas(2, i, AIR[i] ? [AIR[i]] : []);
    let voies = 0;
    for (const [bit, voie] of [[1, 0], [4, 2], [8, 3], [16, 4], [32, 5]]) if (BATTERIE[i] & bit) voies |= 1 << voie;
    await jumeau.sysex(CMD_DRUM_STEP, [i, voies & 127, (voies >> 7) & 127, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
  }
  await jumeau.sysex(CMD_SET, [1, 0, ...[120 + 8192].flatMap((u) => [u & 127, u >> 7])]);
}

const annonce = (sorte) => {
  const tag = { nouvelle: 'v3.2', 'non-essayee': 'v3.3' }[sorte];
  return tag ? { tag, date: '2027-01-03T15:16:07Z', notes: `https://github.com/eatyourgreensstudio-dotcom/karma-fm1/releases/tag/${tag}` } : null;
};

export async function creerPont({ scenario, wasm, sauvegarde } = {}) {
  const parametres = new URLSearchParams(globalThis.location?.search ?? '');
  const choix = scenario ?? parametres.get('scenario') ?? '';
  const jumeau = await creer({ wasm });
  if (sauvegarde) await jumeau.charger(sauvegarde);

  const abonnes = { push: new Set(), midi: new Set(), etat: new Set(), horloge: new Set(), son: new Set(), menu: new Set() };
  let derniereHorloge;
  const diffuser = (type, donnees) => {
    for (const fn of abonnes[type]) {
      try { fn(donnees); } catch (erreur) { console.error(erreur); }
    }
  };

  const essaiMaj = { parti: null, notes: 0, refus: '' };   // ce que l'appli aurait fait ; `refus` : pas de navigateur
  let connecte = choix !== 'deconnecte';
  let coupureDans = -1;                     // essais : débrancher à la n-ième trame
  // Enregistrement du son, simulé : de fausses prises, et les « passes » notées pour les essais.
  // calcul : ce que « La chanson, d'un coup » a envoyé {nom, taux, canaux, trames, recues, tete, crete, bloc, fini} ;
  // choix : le dossier que le panneau du Mac rendrait (null : annulé) ; avisCalcul : ce que l'appli ajoute au résultat
  const essaiWav = { passes: [], vitesse: 1, refus: '', avis: undefined, calcul: null, choix: '~/Music/Essais', panneBloc: '', avisCalcul: '' };
  const prisesWav = [{ nom: '2027-01-03 18h05.wav', duree: 74, dossier: false }, { nom: '2027-01-02 22h41', duree: 31, dossier: true }];
  let wavMinuterie = 0;
  let wavSerie = null;                       // {passes: [], impulsions, annuler: Set}
  const nomPrise = () => new Date().toLocaleString('sv-SE').slice(0, 16).replace(':', 'h');
  const finirWav = (nom, duree, dossier) => { prisesWav.unshift({ nom, duree, dossier }); };
  const attendreWav = (ms) => new Promise((resoudre, rejeter) => {
    const t = setTimeout(() => { wavSerie?.annuler.delete(stop); resoudre(); }, ms);
    const stop = (raison) => { clearTimeout(t); rejeter(new Error(raison)); };
    wavSerie.annuler.add(stop);
  });
  const lacherWav = (raison) => { wavSerie?.annuler.forEach((f) => f(raison)); wavSerie?.annuler.clear(); };
  const etat = {
    connecte,
    wav: { possible: true, stems: choix === 'stems', mode: null, secondes: 0, ecrit: false, fini: null, dossier: '~/Music/FM-1/Enregistrements' },
    relais: {
      marche: choix !== 'casque',          // `casque` : son sur le FM-1 seul
      message: choix === 'micro-refuse' ? 'Accès au micro refusé' : choix === 'casque' ? 'Le son reste sur le FM-1 (simulé)' : 'Relais audio en marche (simulé)',
      sortie: '', sortieMac: 'Haut-parleurs du Mac',
      sorties: [{ uid: 'mac', nom: 'Haut-parleurs du Mac' }, { uid: 'casque', nom: 'Casque' }],
      // `?sature` (Écoute trop forte) ou `?sature=fm1` (le FM-1 arrive à fond)
      sature: parametres.has('sature') ? parametres.get('sature') || 'ecoute' : '',
      volume: 1, niveau: parametres.has('sature') ? 1 : 0, micro: choix === 'micro-refuse' ? 'refuse' : 'ok',
      retard: 0,
    },
    clavier: { choisi: '', auto: 'MPK mini 3', liste: ['MPK mini 3'], branche: 'MPK mini 3', direct: false },
    tempo: { possible: true, synchro: false, bpm: 90, joue: false, syncOrigine: null },
    temoin: null,
    // comme l'appli : la dernière version lue sur GitHub ; null tant que rien n'a pu être lu
    maj: annonce(parametres.get('maj')),
    // comme UserDefaults dans l'appli : retenu d'une ouverture à l'autre
    infobulles: globalThis.localStorage?.getItem('fm1.infobulles') !== 'non',
  };
  let arretsPerdus = 0;
  let ignorees = [];
  let reponses = {};
  const instant = () => structuredClone({ ...etat, connecte, wav: { ...etat.wav, possible: connecte } });
  const publier = () => diffuser('etat', instant());
  // L'horloge de l'appli, simulée : mêmes événements que Midi.swift (temps, START, STOP, tempo), 40 ms d'avance.
  const AVANCE = 40;
  let horloge = null;                       // {compte, heure, bpm, minuterie} : la prochaine impulsion annoncée
  const annoncer = (donnees) => { derniereHorloge = donnees; diffuser('horloge', donnees); };
  const battre = () => {
    const { compte, heure, bpm } = horloge;
    annoncer({ joue: true, compte, heure, bpm });
    const suivant = (compte - (compte % 24)) + 24;
    horloge.heure = heure + ((suivant - compte) * 60000) / (bpm * 24);
    horloge.compte = suivant;
    horloge.minuterie = setTimeout(battre, Math.max(0, horloge.heure - Date.now() - AVANCE));
  };
  const lancer = (joue) => {
    if (horloge) {
      clearTimeout(horloge.minuterie);
      horloge = null;
      if (!joue) annoncer({ joue: false, compte: derniereHorloge.compte, heure: Date.now(), bpm: etat.tempo.bpm });
    }
    if (!joue) return;
    horloge = { compte: 0, heure: Date.now() + AVANCE, bpm: etat.tempo.bpm };
    battre();
  };
  const changerTempo = (bpm) => {
    if (!horloge) return;
    // la prochaine impulsion à partir de maintenant, à l'ancien tempo : le nouveau part d'elle
    const iv = 60000 / (horloge.bpm * 24);
    const compte = Math.max(0, horloge.compte - Math.floor((horloge.heure - Date.now() - AVANCE) / iv));
    const heure = horloge.heure - (horloge.compte - compte) * iv;
    clearTimeout(horloge.minuterie);
    horloge = { compte, heure, bpm };
    battre();
  };
  const brancher = (oui) => {
    connecte = oui;
    if (!oui && etat.wav.mode === 'direct') appels['wav.arreter']({ avis: 'Le FM-1 a été débranché ou son réglage son a changé.' });
    if (!oui && wavSerie) { wavSerie.coupure = 'Le FM-1 a été débranché ou son réglage son a changé.'; lacherWav(wavSerie.coupure); }
    if (!oui) lancer(false);
    publier();
  };

  jumeau.sur('push', (p) => { if (connecte) diffuser('push', p); });
  jumeau.sur('midi', ({ octets }) => { if (connecte) diffuser('midi', { source: 'fm1', octets, heure: Date.now() }); });

  /* fichiers en mémoire */
  const dossier = new Map();                // nom -> contenu
  const libre = (nom) => {
    if (!dossier.has(nom)) return nom;
    const point = nom.indexOf('.');
    const [base, suite] = point < 0 ? [nom, ''] : [nom.slice(0, point), nom.slice(point)];
    let n = 2;
    while (dossier.has(`${base} ${n}${suite}`)) n++;
    return `${base} ${n}${suite}`;
  };
  const lu = (nom) => {
    if (!dossier.has(nom)) throw new Error(`Fichier introuvable : ${nom}`);
    return structuredClone(dossier.get(nom));
  };
  const appels = {
    'relais.basculer': ({ marche }) => { etat.relais.marche = marche ?? !etat.relais.marche; },
    'relais.sortie': ({ uid }) => { etat.relais.sortie = uid; },
    'relais.volume': ({ volume }) => { etat.relais.volume = Math.max(0, Math.min(2, volume)); },
    'micro.reglages': () => {},
    'infobulles.reglages': ({ oui }) => {
      etat.infobulles = Boolean(oui);
      globalThis.localStorage?.setItem('fm1.infobulles', oui ? 'oui' : 'non');
    },
    'clavier.direct': ({ oui }) => { etat.clavier.direct = Boolean(oui); publier(); },
    'clavier.choisir': ({ nom }) => {
      etat.clavier.choisi = nom;
      etat.clavier.branche = nom === '-' ? null : nom || etat.clavier.auto;
    },
    // Comme l'appli : allumée, le Mac part du tempo du FM-1 ; éteinte, le FM-1 garde celui du Mac.
    'tempo.synchro': async ({ synchro }) => {
      const change = connecte && synchro !== etat.tempo.synchro;
      const r = change ? await jumeau.sysex(CMD_GET, [1, 0]) : null;
      const bpm = change ? (r[2] | (r[3] << 7)) - 8192 : null;
      etat.tempo.synchro = synchro;
      if (change && synchro) etat.tempo.bpm = bpm;
      if (!synchro && horloge) { lancer(false); await jumeau.lecture(false); }
      await appels['tempo.reposer']();
      if (change && !synchro && bpm !== etat.tempo.bpm) await jumeau.sysex(CMD_SET, [1, 0, (etat.tempo.bpm + 8192) & 127, (etat.tempo.bpm + 8192) >> 7]);
    },
    'tempo.bpm': async ({ bpm }) => {
      etat.tempo.bpm = bpm;
      changerTempo(bpm);
      await jumeau.sysex(CMD_SET, [1, 0, (bpm + 8192) & 127, (bpm + 8192) >> 7]);
    },
    'tempo.lecture': async ({ joue }) => {
      // comme l'appli : `joue` dit ce qu'on a demandé, il ne suit pas un arrêt fait sur la machine
      const oui = joue ?? !etat.tempo.joue;
      etat.tempo.joue = oui;
      publier();
      if (!oui && arretsPerdus > 0) { arretsPerdus--; return; }
      await jumeau.lecture(oui);
      if (etat.tempo.synchro) lancer(oui);
    },
    // Comme l'appli : Synchro cochée, l'origine est notée et la machine mise sur USB ; décochée, l'origine est rendue.
    'tempo.reposer': async () => {
      const r = await jumeau.sysex(CMD_GET, [1, SYNC]);
      const lu = (r[2] | (r[3] << 7)) - 8192;
      const ecrire = (v) => jumeau.sysex(CMD_SET, [1, SYNC, (v + 8192) & 127, (v + 8192) >> 7]);
      if (etat.tempo.synchro) {
        const depart = (lu === 1 ? etat.tempo.syncOrigine : null) ?? lu;
        etat.tempo.syncOrigine = depart === 1 ? null : depart;
        if (lu !== 1) await ecrire(1);
      } else {
        if (lu === 1 && etat.tempo.syncOrigine !== null) await ecrire(etat.tempo.syncOrigine);
        etat.tempo.syncOrigine = null;
      }
    },
    occupe: ({ oui, texte, ok }) => {
      if (oui) etat.temoin = { texte, date: new Date().toISOString(), ecrits: [], etat: 'en cours' };
      // comme l'appli : rien d'écrit, rien d'interrompu
      else if (ok === false && etat.temoin?.ecrits.length) etat.temoin.etat = 'interrompue';
      else etat.temoin = null;
    },
    'temoin.effacer': () => { etat.temoin = null; },
    'maj.partir': ({ avant }) => {
      if (essaiMaj.refus) throw new Error(essaiMaj.refus);
      essaiMaj.parti = { avant };
    },
    'maj.notes': () => { essaiMaj.notes++; },
    'maj.vu': () => { if (etat.maj) delete etat.maj.avant; },
    note: ({ canal = 0, note, velocite }) => {
      const octets = [(velocite ? 0x90 : 0x80) | canal, note, velocite];
      diffuser('midi', { source: 'ecran', octets, heure: Date.now() });
      return jumeau.midi(octets);
    },
    'wav.direct': () => {
      if (essaiWav.refus) throw new Error(essaiWav.refus);
      etat.wav.mode = 'direct';
      etat.wav.secondes = 0;
      wavMinuterie = setInterval(() => { etat.wav.secondes += 1; publier(); }, 1000 / essaiWav.vitesse);
    },
    'wav.arreter': ({ avis } = {}) => {
      if (etat.wav.mode !== 'direct') return;
      clearInterval(wavMinuterie);
      const nom = `${nomPrise()}${etat.wav.stems ? '' : '.wav'}`;
      const duree = Math.max(1, etat.wav.secondes);
      finirWav(nom, duree, etat.wav.stems);
      etat.wav.mode = null;
      etat.wav.fini = { n: (etat.wav.fini?.n ?? 0) + 1, nom, duree, ...(avis && { avis }) };
      publier();
    },
    'wav.serie.debut': () => {
      if (essaiWav.refus) throw new Error(essaiWav.refus);
      etat.wav.mode = 'serie';
      wavSerie = { passes: [], impulsions: 0, annuler: new Set() };
    },
    'wav.passe.debut': async ({ impulsions }) => {
      if (wavSerie.coupure) throw new Error(wavSerie.coupure);
      wavSerie.impulsions = impulsions;
      await attendreWav(60 / essaiWav.vitesse);
    },
    'wav.passe.jouer': async ({ nom }) => {
      // l'état des Mute, tel que la machine le voit pendant la passe
      const r = await jumeau.sysex(27, []);
      const muets = [0, 1, 2, 3].map((t) => r[2 + t * 6 + 4] === 1);
      essaiWav.passes.push({ nom, impulsions: wavSerie.impulsions, joue: etat.tempo.joue, synchro: etat.tempo.synchro, muets });
      const duree = (wavSerie.impulsions * 60000) / (etat.tempo.bpm * 24);
      await attendreWav(duree / essaiWav.vitesse);
      await jumeau.lecture(false);
      lancer(false);
      etat.tempo.joue = false;
      publier();
      await attendreWav(150 / essaiWav.vitesse);
      wavSerie.passes.push({ nom, duree: duree / 1000 });
    },
    'wav.serie.fin': ({ avis } = {}) => {
      if (etat.wav.mode !== 'serie') throw new Error('Enregistrement annulé.');
      avis ??= wavSerie.coupure;
      if (!wavSerie.passes.length) throw new Error(`${avis ?? ''} Rien n’a été enregistré.`.trim());
      const nom = nomPrise();
      const duree = Math.max(...wavSerie.passes.map((x) => x.duree));
      finirWav(nom, duree, true);
      essaiWav.avis = avis;
      etat.wav.mode = null;
      return { nom, duree, ...(avis && { avis }) };
    },
    'wav.annuler': () => { lacherWav('Enregistrement annulé.'); etat.wav.mode = null; },
    'wav.calcul.debut': ({ nom, taux, canaux, trames, voies = [] }) => {
      if (essaiWav.refus) throw new Error(essaiWav.refus);
      if (etat.wav.mode) throw new Error('Un enregistrement est déjà en cours.');
      if (trames > taux * 3600) throw new Error('Trop long : une heure par fichier au plus.');
      etat.wav.mode = 'calcul';
      etat.wav.secondes = 0;
      essaiWav.calcul = { nom: nom || nomPrise(), taux, canaux, trames: trames * Math.max(1, voies.length), voies, recues: 0, tete: 0, crete: 0, bloc: 0, fini: false };
    },
    'wav.calcul.bloc': async ({ octets }) => {
      const c = essaiWav.calcul;
      if (etat.wav.mode !== 'calcul') throw new Error('Enregistrement annulé.');
      if (essaiWav.panneBloc) { etat.wav.mode = null; throw new Error(essaiWav.panneBloc); }
      if (c.occupe) throw new Error('Un bloc est arrivé avant que le précédent soit écrit.');
      c.occupe = true;
      const d = new DataView(Uint8Array.from(atob(octets), (x) => x.charCodeAt(0)).buffer);
      for (let i = 0; i < d.byteLength; i += 2) {
        const v = Math.abs(d.getInt16(i, true));
        if (c.recues * 4 + i < 4 * 4 * c.taux) c.tete = Math.max(c.tete, v);       // les quatre premières secondes
        c.crete = Math.max(c.crete, v);
      }
      c.recues += d.byteLength / 4;
      c.bloc = Math.max(c.bloc, octets.length);
      await new Promise((r) => setTimeout(r, 4 / essaiWav.vitesse));
      c.occupe = false;
    },
    'wav.calcul.fin': () => {
      const c = essaiWav.calcul;
      if (etat.wav.mode !== 'calcul') throw new Error('Enregistrement annulé.');
      etat.wav.mode = null;
      if (c.recues !== c.trames) throw new Error(`Son calculé incomplet : ${c.recues} trames reçues sur ${c.trames}.`);
      const suite = c.voies.length ? '' : '.wav';
      let nom = `${c.nom}${suite}`;
      for (let n = 2; prisesWav.some((p) => p.nom === nom); n++) nom = `${c.nom} (${n})${suite}`;
      const duree = c.trames / c.taux / Math.max(1, c.voies.length);
      finirWav(nom, duree, c.voies.length > 0);
      c.fini = true;
      return { nom, duree, gain: 4.2, fichiers: c.voies.length ? c.voies.map((v) => `${v}.wav`) : [nom], chemin: `${etat.wav.dossier}/${nom}`, ...(essaiWav.avisCalcul && { avis: essaiWav.avisCalcul }) };
    },
    'wav.dossier.choisir': () => {
      if (etat.wav.mode) throw new Error('Un enregistrement est en cours : attends la fin, puis recommence.');
      if (essaiWav.choix === null) return { annule: true };
      etat.wav.dossier = essaiWav.choix;
      return { dossier: essaiWav.choix };
    },
    'wav.prises': () => prisesWav.slice(0, 5),
    'wav.montrer': ({ nom }) => { essaiWav.montre = nom; },
    'fichiers.lister': () => [...dossier].map(([nom, c]) => ({
      nom, titre: c.fm1?.nom || c.nom || nom.replace(/\..*$/, ''), note: c.fm1?.note ?? '', date: c.date ?? '',
      firmware: c.firmware ?? '', auto: Boolean(c.fm1?.automatique),
      taille: JSON.stringify(c).length,
      type: { 'sloop-backup': 'sauvegarde', 'fm1-son': 'son', 'fm1-morceau': 'morceau', 'fm1-chanson': 'chanson' }[c.format] ?? 'autre',
    })).toSorted((a, b) => b.date.localeCompare(a.date)),
    'fichiers.lire': ({ nom }) => lu(nom),
    'fichiers.ecrire': ({ nom, contenu, remplacer }) => {
      const reel = remplacer ? nom : libre(nom);
      dossier.set(reel, structuredClone(typeof contenu === 'string' ? JSON.parse(contenu) : contenu));
      return { nom: reel };
    },
    'fichiers.renommer': ({ nom, nouveau }) => {
      const contenu = lu(nom);
      dossier.delete(nom);
      const reel = libre(nouveau);
      const titre = reel.replace(/(\.fm1son|\.fm1chanson|\.fm1morceau)?\.json$/, '');             // comme l'appli : le titre suit le nom
      if (contenu.fm1) contenu.fm1.nom = titre;
      if (contenu.format === 'fm1-morceau' || contenu.format === 'fm1-chanson') contenu.nom = titre;
      dossier.set(reel, contenu);
      return { nom: reel };
    },
    'fichiers.corbeille': ({ nom }) => { dossier.delete(nom); return {}; },
    'fichiers.exporter': ({ nom, propose, contenu }) => {
      pont.simuler.dernierExport = { propose: nom ?? propose, contenu: nom ? lu(nom) : structuredClone(contenu) };
      return { chemin: `(simulé) ~/Downloads/${nom ?? propose}` };
    },
    'fichiers.importer': () => ({ annule: true }),
    'fichiers.montrer': () => ({}),
  };

  const pont = {
    natif: false,
    jumeau,                                // la « machine » : son écran, ses boutons
    async sysex(cmd, args = []) {
      if (coupureDans === 0) { coupureDans = -1; brancher(false); }
      else if (coupureDans > 0) coupureDans--;
      if (!connecte) throw new Error('FM-1 non branché');
      if (reponses[cmd]) return Uint8Array.from(reponses[cmd]);
      if (ignorees.includes(cmd)) throw new Error(`jumeau : pas de réponse à la commande ${cmd}`);
      const r = await jumeau.sysex(cmd, args);
      if (cmd === CMD_BK_PUT && args[0] === 2 && r[2] === 0 && etat.temoin?.etat === 'en cours') etat.temoin.ecrits.push(args[1]);
      if (!connecte) throw new Error('FM-1 non branché');
      return r;
    },
    sur(type, fn) {
      abonnes[type].add(fn);
      if (type === 'etat') fn(instant());
      if (type === 'horloge' && derniereHorloge) fn(derniereHorloge);
      return () => abonnes[type].delete(fn);
    },
    async appeler(nom, args = {}) {
      const appel = appels[nom];
      if (!appel) throw new Error(`Appel inconnu : ${nom}`);
      const resultat = await appel(args);
      if (!nom.startsWith('fichiers.') && nom !== 'note' && nom !== 'wav.prises' && nom !== 'wav.calcul.bloc') publier();
      return resultat ?? {};
    },
    simuler: {
      // essais : ce que contiennent déjà les places SONG 1 à 3 (en base64) et le dossier du Mac ({nom: contenu})
      async preparer({ places = [], fichiers = {}, ignorees: sans = [], reponses: autres = {} }) {
        ignorees = sans;                  // des commandes que ce KARMA ne connaît pas : il se tait,
        reponses = autres;                // ou répond autre chose
        for (const [nom, contenu] of Object.entries(fichiers)) dossier.set(nom, contenu);
        for (const [k, b64] of places.entries()) {
          if (!b64) continue;
          const d = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
          await jumeau.sysex(CMD_BK_PUT, [0, 40 + k, ...u35(d.length), ...u35(crc32(d))]);
          for (let o = 0; o < d.length; o += 256) await jumeau.sysex(CMD_BK_PUT, [1, 40 + k, ...u35(o), ...pack7(d.subarray(o, o + 256))]);
          await jumeau.sysex(CMD_BK_PUT, [2, 40 + k]);
        }
      },
      essaiWav,
      wavCouper: (raison) => { wavSerie.coupure = raison; lacherWav(raison); },   // essais : fermeture, veille, disque
      perdreArrets: (n) => { arretsPerdus = n; },      // les n prochains STOP n'arrivent pas
      brancher: (oui = true) => brancher(oui),
      temoin: (t) => { etat.temoin = t; publier(); },     // essais : une restauration interrompue
      maj: (m) => { etat.maj = m; publier(); },           // essais : {tag, date, notes, avant?} ou null
      essaiMaj,
      sync: (v) => { etat.tempo.syncOrigine = v; publier(); },
      couperDans: (trames) => { coupureDans = trames; },
      horloge: annoncer,                                                   // essais : un événement d'horloge choisi
      perdreHorloge: () => { if (horloge) clearTimeout(horloge.minuterie); horloge = null; },   // essais : l'appli se tait
      midi: (source, octets, heure = Date.now()) => diffuser('midi', { source, octets, heure }),     // essais : une note d'un clavier MIDI
      menu: (action) => diffuser('menu', { action }),                     // essais : le menu Fichier de macOS
      dernierExport: null,
      arreter: () => { minuteries.forEach(clearInterval); clearInterval(wavMinuterie); lancer(false); jumeau.fermer(); },
    },
  };

  const minuteries = [];
  if (choix === 'joue') {
    await demo(jumeau);
    etat.tempo.bpm = 120;
    await jumeau.lecture(true);
    let n = 0;
    minuteries.push(setInterval(() => {
      const source = n % 2 ? 'clavier' : 'fm1';
      const note = [60, 63, 67, 70, 72][n % 5] - (source === 'fm1' ? 7 : 0);
      diffuser('midi', { source, octets: [0x90, note, 100] });
      setTimeout(() => diffuser('midi', { source, octets: [0x80, note, 0] }), 300);
      n++;
    }, 500));
    minuteries.push(setInterval(() => {
      etat.relais.niveau = 0.45 + 0.35 * Math.random();
      publier();
    }, 100));
  }
  return pont;
}
export default creerPont;
