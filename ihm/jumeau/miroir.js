// SPDX-License-Identifier: GPL-3.0-only
// La machine dessinée : le jumeau reçoit l'état de la machine, puis chaque changement, et joue la même séquence.
// Ce qu'on FAIT sur le dessin (ses potards, boutons, touches) est suivi sur la vraie machine, ou bien le dessin est
// recalé : les deux ne divergent pas. Rien n'est écrit sur la machine sans un geste.
//
//   const miroir = new Miroir(karma, jumeau);   // karma connecté, jumeau = await creer()
//   await miroir.demarrer();                    // miroir.arreter()
//   miroir.sur('suivi', ({entree}))             // ce qu'un geste a changé sur la machine : {libelle, annuler, refaire}
//   miroir.sur('recale', ({texte}))             // le geste n'a pas pu suivre, le dessin est revenu à la machine
//   miroir.sur('refus', ({bouton}))             // 'PLAY' | 'REC' | 'SAVE' : pas transmis au dessin
//   miroir.boutonsPermis(masque) -> masque
//   miroir.horloge(e)  : l'événement `horloge` du pont (lecture lancée par l'appli)
//   miroir.retardSon : ms ajoutées par le relais entre ce que la machine joue et ce qu'on entend (0 : pas de relais) ;
//                      retardDe(etat.relais) -> la valeur à lui donner
//   miroir.son(e)     : l'événement `son` du pont {quand} : un début de son après un silence. Après un PLAY appuyé sur
//                      la machine, il donne le départ exact.
//   miroir.cale  : true quand le départ de la lecture est connu (lancée par le Mac, ou vue partir sur la machine)
import { CMD, restaurerObjets, lireObjets, v14, u35, lireV14, unpack7, decoderPas, decoderBatterie, TEMPS, effetGlobal, estTonalite, PISTE_BATTERIE } from '../karma.js';
import { aSaPortee, groupeEffet } from '../effets.js';
import { grille, instant, debutDeBloc } from '../composants/sequenceur-temps.js';
import { photographier, differences, entreeDe, appliquer, aPlat, noterGeste, GLOBAUX_EXCLUS, GLOBAUX_DE_PISTE } from '../histoire.js';

const OBJETS = [6, 7, 9, 10, 2, 3, 4, 5, 0, 1];   // sons, kits HEX, MIDI, projets, projet en cours, réglages
const COPIES = [1, 2, 3, 4, 5];       // ce qui suit la machine en route : l'ordre (réglages) et les projets A à D
const REFUSES = [[10, 'PLAY'], [11, 'REC'], [7, 'SAVE']];
const G_SYNC = 13;
const G_GEN = 83;
const REPOS_GESTE = 120;          // après le dernier geste, on suit
const BOUTON_TENU = 1200;         // un bouton gardé enfoncé n'empêche pas de suivre
const FIN_GESTE = 900;            // sans rien, le geste est fini : une seule entrée d'annulation
const sorteDe = (cle) => cle.split(':')[0];

export const RETARD_MACHINE = 8;  // ms de l'ordre de départ au son à l'entrée du Mac (mesuré : 7 à 10)
export const RETARD_ECRAN = 20;   // ms : une image dessinée se voit environ 20 ms après son calcul
// Par le Mac, le son arrive en retard de ce que le relais annonce ; au casque sur le FM-1, il ne passe pas par lui.
export const retardDe = (relais) => (relais?.marche ? relais.retard ?? 0 : 0);

// ms entre le départ et le premier pas qui sonne, toutes pistes confondues ; null : rien ne sonne.
export function premierSon({ pistes, globaux }, bpm) {
  const solo = pistes.some((p) => p.solo);
  let premier = null;
  for (const p of pistes) {
    if (p.muet || (solo && !p.solo) || p.niveau === 0) continue;
    const g = grille({
      longueur: p.params[29] ?? 16, division: p.params[30] ?? 2, swing: p.params[31] ?? 0, swingGeneral: globaux[1] ?? 0,
      decalages: p.pas.map((x) => x?.decalage ?? 0),
    });
    for (let k = 0; k < g.longueur; k++) {
      const x = p.pas[k];
      if (!x?.voies?.some((v) => v.actif) && !(x?.notes?.length && x.temps === 'note')) continue;
      const ms = (instant(g, k) * 60000) / (bpm * 24);
      if (premier === null || ms < premier) premier = ms;
      break;
    }
  }
  return premier;
}

export class Miroir {
  #karma;
  #jumeau;
  #fins = [];
  #abonnes = new Map();
  #file = Promise.resolve();
  #minuteries = {};
  #origines = null;
  #chargement = false;            // la connexion qui l'a lancé est annoncée juste après : une fois suffit
  #geste = null;                  // {avant, avantMachine, ecrites, masque, touches, aTouches, depuis}
  #masqueVu = 0;
  #applique = false;
  #derniereCorrection = 0;
  #suit = null;                   // 'mac', 'machine' ou null : l'horloge que suit la lecture du dessin
  #mac = null;                    // le dernier événement `horloge` du pont
  #origine = 0;                   // la noire, depuis START, où le bloc en cours d'une chanson ou d'une chaîne a commencé
  #stat = null;                   // le dernier STAT : {joue, ms}
  #mesure = null;                 // {trajet, ecart} : heure du Mac moins heure de la machine, prise au trajet le plus court
  #depart = null;                 // PLAY sur la machine : {ms (à son heure), noires, bpm}
  #aRelire = false;               // un changement vu pendant la lecture : à comparer à l'arrêt
  #porte = new Map();             // les objets 1 à 5 que le dessin porte : id -> {id, len, crc, data}
  #retardSon = 0;                 // ms ajoutées à l'heure de l'ancre : le dessin seul, rien d'autre ne s'y cale
  #son = null;                    // le dernier début de son entendu par le relais (heure du Mac)
  joue = false;
  pas = null;

  constructor(karma, jumeau) {
    this.#karma = karma;
    this.#jumeau = jumeau;
  }

  // ms à ajouter à l'heure de la machine pour qu'un dessin fait maintenant se voie quand son pas s'entend.
  get decalage() { return RETARD_MACHINE + this.#retardSon - RETARD_ECRAN; }
  get retardSon() { return this.#retardSon; }
  set retardSon(ms) {
    const v = Number.isFinite(ms) ? ms : 0;
    if (v === this.#retardSon) return;
    this.#retardSon = v;
    if (!v) this.#son = null;
    if (this.#suit) this.#corriger();         // en pleine lecture : sans repartir du début
  }

  // Sans relais (retard nul), personne n'écoute le FM-1.
  son({ quand }) {
    if (!this.#retardSon) return;
    this.#son = quand;
    if (this.#suit === 'machine' && this.#caler()) this.#corriger();
  }

  // PLAY sur la machine : le milieu des deux STAT se trompe de plusieurs dizaines de ms, le premier son dit mieux.
  // Accepté seulement si le départ qu'il désigne tient dans ces deux STAT, à 20 ms près.
  #caler() {
    const d = this.#depart;
    if (!d?.fenetre || d.cale || d.noires || this.#son === null) return false;
    const [arrete, joue] = d.fenetre;
    if (this.#son < arrete - 20 || this.#son > joue + 400) return false;
    const attente = premierSon(this.#karma.etat, d.bpm);
    if (attente === null) return false;
    const depart = this.#son - RETARD_MACHINE - attente;
    if (depart < arrete - 20 || depart > joue + 20) return false;
    this.#depart = { ...d, ms: depart - this.#mesure.ecart, cale: true };
    return true;
  }

  get cale() { return this.#suit === 'mac' || Boolean(this.#suit && this.#depart.encadre); }

  sur(type, fn) {
    if (!this.#abonnes.has(type)) this.#abonnes.set(type, new Set());
    this.#abonnes.get(type).add(fn);
    return () => this.#abonnes.get(type).delete(fn);
  }

  #emettre(type, detail) {
    for (const fn of this.#abonnes.get(type) ?? []) {
      try { fn(detail); } catch (erreur) { console.error(erreur); }
    }
  }

  boutonsPermis(masque) {
    let permis = masque >>> 0;
    for (const [bit, bouton] of REFUSES) {
      if (!(permis & (1 << bit))) { this.#masqueVu &= ~(1 << bit); continue; }
      permis = (permis & ~(1 << bit)) >>> 0;
      if (!(this.#masqueVu & (1 << bit))) this.#emettre('refus', { bouton });
      this.#masqueVu |= 1 << bit;
    }
    return permis;
  }

  async demarrer() {
    const j = this.#jumeau;
    // Les gestes faits sur le dessin passent par ici : l'état est photographié avant que le jumeau les reçoive.
    this.#origines = { boutons: j.boutons, touches: j.touches, encodeur: j.encodeur };
    const { boutons, touches, encodeur } = this.#origines;
    j.boutons = (masque) => {
      const permis = this.boutonsPermis(masque);
      return this.#agir((g) => { g.masque = permis; }, () => boutons(permis), permis === 0);
    };
    j.touches = (masque) => this.#agir((g) => { g.touches = masque; g.aTouches ||= masque !== 0; }, () => touches(masque), masque === 0);
    j.encodeur = (role, n) => this.#agir(() => {}, () => encodeur(role, n));
    this.#fins = [
      this.#karma.sur('change', (c) => this.#suivre(c)),
      this.#karma.sur('stat', (s) => this.#statuer(s)),
      this.#karma.sur('bloc', (quand) => this.#repartir(quand)),
      j.sur('push', () => this.#pousse()),
      j.sur('etat', (e) => { this.joue = e.joue; this.pas = e.pas; }),
    ];
    await this.recharger();
    this.#minuteries.veille = setInterval(() => j.sysex(CMD.WATCH, [3]).catch(() => {}), 2000);
  }

  arreter() {
    this.#fins.forEach((f) => f());
    this.#fins = [];
    Object.values(this.#minuteries).forEach(clearTimeout);
    if (this.#origines) Object.assign(this.#jumeau, this.#origines);
    this.#origines = null;
    this.#geste = null;
  }

  #enFile(fn) {
    this.#file = this.#file.then(fn).catch((erreur) => {
      if (erreur.message !== 'déconnecté') console.warn('miroir', erreur);
    });
    return this.#file;
  }

  #plus(cle, ms, fn) {
    clearTimeout(this.#minuteries[cle]);
    this.#minuteries[cle] = setTimeout(fn, ms);
  }

  #j = (cmd, args) => this.#jumeau.sysex(cmd, args);

  /* ---- ce que le jumeau contient ---- */

  async #photo() {
    const j = this.#j;
    const [tr, dump, ...pistes] = await Promise.all([j(CMD.TRACK), j(CMD.DUMP), ...[0, 1, 2, 3].map((t) => j(CMD.TRACK_DUMP, [t]))]);
    const { pCount, gCount, nstep } = this.#karma.etat.machine;
    const n = tr[1];
    const photo = {
      selection: tr[0],
      solo: tr[2 + 7 * n] ?? 0,
      globaux: Array.from({ length: gCount }, (_, id) => lireV14(dump, 2 + 2 * (pCount + id))),
      pistes: [],
    };
    for (let t = 0; t < 4; t++) {
      const d = pistes[t];
      const batterie = t === 3;
      const [pas, micro, fill, verrous] = await Promise.all([
        Promise.all(Array.from({ length: nstep }, (_, i) => (batterie ? j(CMD.DRUM_STEP, [i]) : j(CMD.TRACK_STEP, [t, i])))),
        j(CMD.MICRO_GET, [t]), j(CMD.FILL_GET, [t]), j(CMD.LOCK_GET, [t]),
      ]);
      const conditions = unpack7(fill.slice(1));
      const locks = Array.from({ length: verrous[1] }, (_, k) => ({ pas: verrous[2 + 4 * k], id: verrous[3 + 4 * k], valeur: lireV14(verrous, 4 + 4 * k) }));
      photo.pistes.push({
        moteur: d[1],
        preset: d[2],
        params: Array.from({ length: pCount }, (_, i) => lireV14(d, 3 + 2 * i)),
        pas: pas.map((r, i) => ({
          decalage: micro[1 + i] - 64,
          condition: (conditions[i >> 2] >> (2 * (i & 3))) & 3,
          verrous: Object.fromEntries(locks.filter((l) => l.pas === i).map((l) => [l.id, l.valeur])),
          ...(batterie ? decoderBatterie(r.slice(1)) : decoderPas(r.slice(2))),
        })),
      });
    }
    return photo;
  }

  /* ---- la machine vers le dessin ---- */

  // La première fois, et après un rebranchement : la mémoire de la machine (projets, kits, réglages).
  recharger() {
    this.#chargement = true;
    return this.#enFile(async () => {
      await this.#jumeau.accorder?.(this.#karma.etat.machine.version);
      this.#porte.clear();                      // noté seulement une fois écrit : raté, tout sera recomparé
      const objects = await this.#karma.lireObjets({ objets: OBJETS });
      const sauvegarde = { format: 'sloop-backup', version: 1, firmware: this.#karma.etat.machine.version, objects };
      await this.#jumeau.lecture(false);
      await this.#jumeau.avancer(3);
      await restaurerObjets(this.#j, sauvegarde, { objets: OBJETS });
      for (const o of objects) if (COPIES.includes(o.id)) this.#porte.set(o.id, o);
      await this.#j(CMD.WATCH, [3]);
      await this.#accorder();
      if (this.#suit) await this.#jumeau.suivre({ ...this.#ancre(), depart: true });
      else await this.#jumeau.lecture(this.#karma.etat.transport.joue);
    }).finally(() => { this.#chargement = false; });
  }

  // Lire la mémoire du FM-1 en lecture fait craquer le son, et le jumeau refuserait d'écrire.
  get #enMarche() { return Boolean(this.#suit || this.joue || this.#karma.etat.transport.joue); }

  // Une seule comparaison par rafale de changements.
  #comparerBientot(ms = 300, reprise = true) { this.#plus('comparer', ms, () => this.#comparer(reprise)); }

  // Chanson ouverte, projet enregistré : les empreintes (longueur, CRC) de la machine contre celles que le dessin porte,
  // et seuls les objets qui diffèrent sont recopiés.
  #comparer(reprise) {
    return this.#enFile(async () => {
      if (!this.#karma.etat.pret) return;       // débranché, ou en train de se connecter : recharger() lira tout
      if (this.#enMarche) { this.#aRelire = true; return; }
      this.#aRelire = false;
      try {
        const lus = await this.#karma.lireObjets({
          objets: COPIES,
          connus: new Map(this.#porte),
          progres: () => { if (this.#enMarche) throw new Error('lecture lancée'); },
        });
        const changes = lus.filter((o) => o.len !== this.#porte.get(o.id)?.len || o.crc !== this.#porte.get(o.id)?.crc);
        if (!changes.length) return;
        const la = await lireObjets(this.#j, { objets: [0, 1] });         // exigés par le contrôle de la sauvegarde
        const objects = [...la.filter((o) => !changes.some((c) => c.id === o.id)), ...changes];
        await restaurerObjets(this.#j, { format: 'sloop-backup', version: 1, objects }, { objets: changes.map((o) => o.id) });
        for (const o of changes) this.#porte.set(o.id, o);
        await this.#accorder();                 // les réglages recopiés ramènent ceux que le dessin tient à part (SYNC)
      } catch (erreur) {
        if (this.#enMarche) { this.#aRelire = true; return; }
        if (reprise && this.#karma.etat.connecte) this.#comparerBientot(2000, false);
        throw erreur;
      }
    });
  }

  accorder() { return this.#enFile(() => this.#accorder()); }

  // Copie dans le jumeau tout ce qui diffère de karma.etat. Aucune trame vers la machine.
  async #accorder() {
    const karma = this.#karma;
    const { etat } = karma;
    if (!etat.connecte || !etat.pistes[0]?.params.length || this.#geste) return;
    const j = this.#j;
    let photo = await this.#photo();
    for (let t = 0; t < 3; t++) {
      const p = etat.pistes[t];
      if (photo.pistes[t].moteur === p.moteur && photo.pistes[t].preset === p.preset) continue;
      await j(CMD.TRACK, [t]);
      await j(CMD.PRESET, [p.moteur, p.preset]);
    }
    await j(CMD.TRACK, [etat.selection]);
    await this.#jumeau.avancer(2);
    photo = await this.#photo();
    for (let id = 0; id < etat.globaux.length; id++) {
      const d = karma.descGlobal(id);
      // SYNC reste interne (le jumeau n'a pas d'horloge) ; KEY, MODE et les réglages HEX suivent les pistes et le kit.
      const voulu = id === G_SYNC ? 0 : etat.globaux[id];
      if (d.action || effetGlobal(id) === 'kit' || id === 104 || id === 105 || photo.globaux[id] === voulu) continue;
      await j(CMD.SET, [1, id, ...v14(voulu)]);
    }
    await this.#jumeau.avancer(2);
    photo = await this.#photo();
    for (let t = 0; t < 4; t++) {
      const p = etat.pistes[t];
      for (let id = 0; id < p.params.length; id++) {
        const d = karma.desc(t, id);
        if (d && d.min !== d.max && photo.pistes[t].params[id] !== p.params[id]) await j(CMD.TRACK_PARAM, [t, id, ...v14(p.params[id])]);
      }
      for (let i = 0; i < p.pas.length; i++) {
        const a = p.pas[i];
        const b = photo.pistes[t].pas[i];
        if (a && Object.keys(a).some((k) => JSON.stringify(a[k]) !== JSON.stringify(b[k]))) await this.#copierPas(t, i, a);
      }
    }
  }

  #suivre({ portee, piste, id, valeur, origine }) {
    const karma = this.#karma;
    const j = this.#j;
    if (portee === 'transport') {                 // le reste : voir #statuer
      if (!valeur.joue && this.#aRelire) this.#comparerBientot();
      return;
    }
    if (portee === 'connexion') {
      if (valeur && !this.#chargement) this.#plus('recharger', 200, () => this.recharger());
      return;
    }
    if (this.#applique) return;                   // ce que le geste en cours écrit : recopié à la fin
    if (portee === 'projets') { this.#comparerBientot(); return; }
    if (portee === 'tout') { this.#comparerBientot(); this.#plus('accord', 200, () => this.accorder()); return; }
    if (origine === 'jumeau') return;
    if (portee === 'param') this.#enFile(() => j(CMD.TRACK_PARAM, [piste, id, ...v14(valeur)]));
    else if (portee === 'global' && estTonalite(id)) {        // comme karma.js : batterie choisie, sinon la page ACID GEN réécrit
      this.#enFile(async () => {
        await j(CMD.TRACK, [PISTE_BATTERIE]);
        await j(CMD.SET, [1, id, ...v14(valeur)]);
        await this.#jumeau.avancer(3);
        await j(CMD.TRACK, [karma.etat.selection]);
      });
    } else if (portee === 'global') { if (id !== G_SYNC) this.#enFile(() => j(CMD.SET, [1, id, ...v14(valeur)])); }
    else if (portee === 'mix') this.#enFile(() => j(CMD.TRACK_MIX, [piste, ...v14(valeur.niveau), valeur.muet ? 1 : 0]));
    else if (portee === 'selection') this.#enFile(() => j(CMD.TRACK, [piste]));
    else if (portee === 'son') {
      this.#enFile(async () => {
        await j(CMD.TRACK, [piste]);
        await j(CMD.PRESET, [valeur.moteur, valeur.preset]);
      });
    } else if (portee === 'pas') {
      // L'état de karma porte déjà la nouvelle valeur.
      const pas = karma.etat.pistes[piste]?.pas[id];
      if (pas) this.#enFile(() => this.#copierPas(piste, id, pas));
    }
  }

  async #copierPas(piste, i, pas) {
    const j = this.#j;
    if (pas.voies) {
      let on = 0;
      let lvl = 0;
      let rat = 0;
      pas.voies.forEach((v, k) => {
        if (!v.actif) return;
        on |= 1 << k;
        lvl += v.niveau * 4 ** k;
        rat += v.repetitions * 4 ** k;
      });
      await j(CMD.DRUM_STEP, [i, on & 127, (on >> 7) & 127, on >> 14, ...u35(lvl), ...u35(rat)]);
    } else if (pas.notes) {
      const quad = (t) => t.reduce((m, x, k) => m | (x << (2 * k)), 0);
      const lvl = quad(pas.niveaux);
      const rat = quad(pas.repetitions);
      await j(CMD.TRACK_STEP, [piste, i, pas.notes.length, ...[0, 1, 2, 3].map((k) => pas.notes[k] ?? 0),
        TEMPS.indexOf(pas.temps), (pas.accent ? 1 : 0) | (pas.glisse ? 2 : 0), pas.velocite,
        lvl & 127, (lvl >> 7) | ((rat >> 7) << 1), rat & 127]);
    }
    await j(CMD.MICRO_SET, [piste, i, pas.decalage + 64]);
    await j(CMD.FILL_SET, [piste, i, pas.condition]);
    const r = await j(CMD.LOCK_GET, [piste]);
    for (let k = 0; k < r[1]; k++) {
      const [s, id] = [r[2 + 4 * k], r[3 + 4 * k]];
      if (s === i && !(id in pas.verrous)) await j(CMD.LOCK_SET, [piste, i, id]);
    }
    for (const [id, v] of Object.entries(pas.verrous)) await j(CMD.LOCK_SET, [piste, i, Number(id), ...v14(v)]);
  }

  /* ---- le dessin vers la machine ---- */

  // Un geste : photographié avant, donné au jumeau, puis suivi quand il se calme.
  // Tout passe par la file, le relâchement aussi : jugé hors de la file, celui d'un clic rapide doublait son appui.
  #agir(noter, faire, relache = false) {
    return this.#enFile(async () => {
      if (relache && !this.#geste) return faire();  // un relâchement hors de tout geste
      clearTimeout(this.#minuteries.fin);
      this.#geste ??= { avant: await this.#photo(), avantMachine: null, ecrites: new Set(), genres: new Set(), masque: 0, touches: 0, aTouches: false, depuis: performance.now() };
      noter(this.#geste);
      await faire();
      this.#prevoir();
    });
  }

  #prevoir() {
    const g = this.#geste;
    if (!g) return;
    const tenu = g.masque || g.touches;
    // Un potard tourné sans s'arrêter est suivi toutes les 300 ms.
    const attente = tenu ? BOUTON_TENU : performance.now() - g.depuis > 300 ? 0 : REPOS_GESTE;
    this.#plus('suivre', attente, () => this.#enFile(() => this.#synchroniser()));
    clearTimeout(this.#minuteries.fin);
    if (!tenu) this.#plus('fin', FIN_GESTE, () => this.#enFile(() => this.#terminer()));
  }

  // Le jumeau a poussé quelque chose : pendant un geste on suit ; sinon c'est lui qui dérive, on le ramène.
  #pousse() {
    if (this.#geste) { this.#prevoir(); return; }
    const attente = Math.max(500, this.#derniereCorrection + 2000 - performance.now());
    this.#plus('derive', attente, () => { this.#derniereCorrection = performance.now(); this.accorder(); });
  }

  async #recale(texte) {
    this.#geste = null;
    clearTimeout(this.#minuteries.suivre);
    clearTimeout(this.#minuteries.fin);
    this.#emettre('recale', { texte });
    await this.#jumeau.avancer(2);
    await this.#accorder();
  }

  // Ce que le geste a changé sur le jumeau, écrit sur la machine.
  async #synchroniser() {
    const g = this.#geste;
    const karma = this.#karma;
    if (!g || !karma.etat.pret) return;
    g.depuis = performance.now();
    await this.#jumeau.avancer(2);
    const apres = await this.#photo();
    const { avant } = g;
    g.avant = apres;
    const piste = apres.selection !== avant.selection;

    if (apres.solo !== avant.solo) return this.#recale('Le solo ne se pilote pas d’ici : resté sur l’écran simulé.');
    if (GLOBAUX_EXCLUS.some((id) => apres.globaux[id] !== avant.globaux[id])) return this.#recale('Les réglages de branchement ne se changent pas depuis le dessin.');

    let liste = differences(avant, apres);
    const joue = this.joue;
    liste = liste.filter((d) => {
      const [sorte, t, i] = d.cle.split(':');
      if (sorte === 'g') {
        const id = Number(t);
        if (karma.descGlobal(id).action) return false;
        if (piste && (GLOBAUX_DE_PISTE.includes(id) || effetGlobal(id) === 'kit')) return false;   // reflets de la piste
        if (g.aTouches && effetGlobal(id) === 'kit') return false;                            // reflet du son frappé
      }
      // En lecture, un verrou change la valeur sans que personne n'y touche.
      if (sorte === 'p' && joue && apres.pistes[t].pas.some((x) => i in x.verrous)) return false;
      return true;
    });
    // Un générateur réécrit les pas : la machine fait sa propre ligne, on ne lui impose pas celle du jumeau.
    const genere = liste.some((d) => sorteDe(d.cle) === 'g' && effetGlobal(Number(d.cle.slice(2))) === 'pas');
    if (genere) liste = liste.filter((d) => sorteDe(d.cle) !== 's');
    if (joue && apres.globaux[G_GEN] && liste.some((d) => d.cle.startsWith(`s:${apres.selection}:`))) {
      return this.#recale('Le générateur réécrit cette piste en lecture : resté sur l’écran simulé.');
    }
    const sons = new Set(liste.filter((d) => sorteDe(d.cle) === 'son').map((d) => d.cle.slice(4)));
    const reglages = liste.filter((d) => sorteDe(d.cle) === 'p' && !sons.has(d.cle.split(':')[1])).length;
    const pistesEcrites = new Set(liste.filter((d) => sorteDe(d.cle) === 's').map((d) => d.cle.split(':')[1])).size;
    if (!genere && (reglages > 40 || pistesEcrites > 1 || sons.size > 1)) {
      return this.#recale('Un projet entier ne se charge pas depuis le dessin : resté sur l’écran simulé.');
    }

    this.#applique = true;
    try {
      if (piste && karma.etat.selection !== apres.selection) await karma.choisirPiste(apres.selection);
      // Jamais d'écriture tant que les deux ne regardent pas la même piste.
      if (liste.length && karma.etat.selection !== apres.selection) return await this.#recale('La machine est sur une autre piste : écran simulé recalé.');
      if (!liste.length) return;
      await karma.vider();
      g.avantMachine ??= photographier(karma);
      const initial = aPlat(photographier(karma));
      const cible = new Map(initial);
      for (const d of liste) {
        if (!initial.has(d.cle)) continue;
        cible.set(d.cle, d.apres);
        g.ecrites.add(d.cle);
        noterGeste(karma, d.cle);
        const id = sorteDe(d.cle) === 'g' ? Number(d.cle.slice(2)) : null;
        if (id !== null && effetGlobal(id) === 'pas') g.genres.add(groupeEffet(id));     // la machine réécrit des pas : l'annulation les remet
      }
      await appliquer(karma, cible, initial, { retablir: false, origine: 'jumeau' });
    } catch (erreur) {
      await this.#recale(`Impossible de suivre : ${erreur.message}`);
    } finally {
      this.#applique = false;
    }
  }

  // Fin du geste : une entrée d'annulation pour tout ce qu'il a changé, et le dessin remis d'accord.
  async #terminer() {
    const g = this.#geste;
    if (!g) return;
    clearTimeout(this.#minuteries.suivre);
    await this.#synchroniser();
    if (this.#geste !== g) return;                // recalé entre-temps
    this.#geste = null;
    if (g.ecrites.size) {
      const karma = this.#karma;
      await karma.vider();
      const sons = new Set([...g.ecrites].filter((c) => c.startsWith('son:')).map((c) => c.slice(4)));
      const apres = photographier(karma);
      const liste = differences(g.avantMachine, apres)
        .filter((d) => g.ecrites.has(d.cle) || aSaPortee(g.genres, d.cle) || (d.cle.startsWith('p:') && sons.has(d.cle.split(':')[1])));
      if (liste.length) this.#emettre('suivi', { entree: entreeDe(karma, 'Machine dessinée', liste, karma.etat.selection, { avant: g.avantMachine, apres }) });
    }
    await this.#accorder();
  }

  /* ---- la lecture ---- */

  // Où en est la machine : lancée par le Mac, son horloge le dit à l'impulsion près. PLAY appuyé sur la machine : elle
  // ne dit que « je joue » et l'heure qu'il est chez elle. Le départ est pris au milieu des deux STAT qui l'encadrent
  // (à 30 ms près : un STAT toutes les 60 ms ; plus serré, le FM-1 perd des réponses, 5 remises de projet sur 36 à 30 ms), puis compté à SON heure : le quartz des deux appareils peut différer, l'écart ne grandit pas.
  #ancre() {
    const retard = this.decalage;
    if (this.#suit === 'mac') return { noires: this.#mac.compte / 24 - this.#origine, quand: this.#mac.heure + retard, bpm: this.#mac.bpm };
    const { ms, noires, bpm } = this.#depart;
    return { noires: noires - this.#origine, quand: ms + this.#mesure.ecart + retard, bpm };
  }

  #partir(suit) {
    this.#suit = suit;
    this.#enFile(() => (this.#suit === suit ? this.#jumeau.suivre({ ...this.#ancre(), depart: true }) : null));
  }

  // La machine repart au premier pas à chaque bloc : le dessin aussi, depuis la barre où il a commencé.
  #repartir(quand) {
    if (!this.#suit) return;
    const d = this.#suit === 'mac' ? { noires: this.#mac.compte / 24, ms: this.#mac.heure, bpm: this.#mac.bpm }
      : { ...this.#depart, ms: this.#depart.ms + this.#mesure.ecart };
    const debut = debutDeBloc(d.noires + ((quand - d.ms) * d.bpm) / 60000);
    if (debut === null) return;
    this.#origine = debut;
    this.#partir(this.#suit);
  }

  #corriger() { this.#jumeau.suivre(this.#ancre()).catch(() => {}); }

  #cesser() {
    this.#suit = null;
    this.#origine = 0;
    this.#enFile(async () => {
      if (this.#suit) return;
      await this.#jumeau.lecture(false);
      await this.#jumeau.avancer(3);
      this.joue = false;
      if (this.#aRelire) this.#comparerBientot();
    });
  }

  horloge(e) {
    const depart = e.joue && (!this.#mac?.joue || e.compte === 0);
    this.#mac = { ...e, depuis: depart ? Date.now() : this.#mac?.depuis };
    if (!e.joue) { if (this.#suit === 'mac') this.#cesser(); }
    else if (depart) { this.#origine = 0; this.#partir('mac'); }
    else if (this.#suit === 'mac') this.#corriger();
  }

  // À chaque STAT : {joue, bpm, ms (heure de la machine), quand (heure du Mac, au milieu du trajet), trajet}.
  #statuer({ joue, bpm, ms, quand, trajet }) {
    const avant = this.#stat;
    this.#stat = { joue, ms, quand };
    const redemarree = avant && ms < avant.ms;
    const vieux = this.#mesure && !redemarree ? this.#mesure.trajet + 0.2 : Infinity;    // le quartz dérive : une mesure s'use
    if (trajet <= vieux) this.#mesure = { trajet, ecart: quand - ms };
    else this.#mesure.trajet = vieux;
    if (!joue) {
      // Juste après un départ demandé par l'appli, la machine peut ne pas encore jouer.
      if (this.#suit === 'mac' && !avant?.joue) return;
      if (this.#suit === 'mac' && Date.now() - this.#mac.depuis < 300) return;
      if (this.#suit || this.joue) this.#cesser();
      return;
    }
    if (this.#suit === 'mac') return;
    if (this.#suit === 'machine') {
      const d = this.#depart;
      if (bpm !== d.bpm) this.#depart = { ...d, ms, noires: d.noires + ((ms - d.ms) * d.bpm) / 60000, bpm };
      this.#corriger();
      return;
    }
    if (this.#mac?.joue && Date.now() - this.#mac.depuis < 1500) { this.#partir('mac'); return; }
    const encadre = avant && !avant.joue && !redemarree && ms - avant.ms < 600;
    this.#depart = { ms: encadre ? (avant.ms + ms) / 2 : ms, noires: 0, bpm, encadre, fenetre: encadre ? [avant.quand, quand] : null };
    this.#origine = 0;
    this.#caler();                                  // le son a pu arriver avant ce STAT
    this.#partir('machine');
  }

  // Essais : avec une « machine » qui est elle-même un jumeau, l'écart en pas (piste 1).
  ecart(pasMachine) {
    return this.pas && pasMachine ? ((this.pas[0] - pasMachine[0] + 96) % 64) - 32 : null;
  }
}
