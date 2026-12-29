// SPDX-License-Identifier: GPL-3.0-only
// La copie en direct sur le Mac : quand copier, quoi relire, quel fichier
// écrire, quoi élaguer. Sans DOM ni minuteur : l'appelant passe les événements de karma à changement() et appelle
// tic() souvent ; tout se décide d'après l'heure (un minuteur ralenti ne décale rien d'autre que le moment).
//
//   const directe = new SauvegardeDirecte({ karma, appeler, bloque, temoin, syncOrigine, surEtat });
//   karma.sur('change', (d) => directe.changement(d));   setInterval(() => directe.tic(), 1000);
//
// surEtat({etat: ''|'copie'|'garde'|'ratee', quand: Date|null, raison: string, ecrit: nom|null})
import { verifierSauvegarde } from './karma.js';
import { GLOBAUX_DE_PISTE } from './histoire.js';

export const CALME = 5000;              // ms sans changement avant de copier
export const PLAFOND = 60000;           // ms au plus après le premier changement, si l'on ne s'arrête pas
export const ECART = 20000;             // ms au moins entre deux copies
export const LENT = 40;                 // ms : une lecture plus longue se sentirait en jouant ; en lecture, plafond seulement
export const HEURES_GARDEES = 24;
export const PAR_HEURE = 6;             // fichiers gardés par heure : un projet remplacé ouvre un nouveau fichier
export const JOURS_GARDES = 30;
const FENETRE_VUES = 1500;              // ms après un choix de piste : ses globaux « vues » se rafraîchissent
const SYNC = 13;                        // réglage que l'appli pose elle-même
const VUES = new Set([...GLOBAUX_DE_PISTE, 104, 105]);
// Seuls les noms que l'appli a écrits (ancien « Automatique AAAA-MM-JJ 00h11 » compris) ; renommé = gardé.
const NOM_AUTO = /^Automatique (\d{4})-(\d{2})-(\d{2}) (\d{2})h(\d{2})?( \d+)?\.json$/;

const deux = (n) => String(n).padStart(2, '0');
const jour = (d) => `${d.getFullYear()}-${deux(d.getMonth() + 1)}-${deux(d.getDate())}`;
export const nomHeure = (d) => `Automatique ${jour(d)} ${deux(d.getHours())}h`;

// Les fichiers automatiques à mettre à la corbeille : gardés, les 6 plus récents de chacune des 24 dernières heures
// travaillées, puis le dernier de chaque jour sur 30 jours. Rien d'autre que les automatiques n'est jamais rendu.
export function aElaguer(fichiers, maintenant = new Date()) {
  const autos = [];
  for (const f of fichiers) {
    const m = f.auto && f.type === 'sauvegarde' && NOM_AUTO.exec(f.nom);
    if (!m) continue;
    const [, a, mo, j, h] = m;
    const quand = Date.parse(f.date) || new Date(+a, mo - 1, +j, +h, +(m[5] ?? 0)).getTime();
    autos.push({ nom: f.nom, heure: `${a}-${mo}-${j} ${h}`, jour: `${a}-${mo}-${j}`, quand });
  }
  autos.sort((x, y) => y.heure.localeCompare(x.heure) || y.quand - x.quand);
  const limite = new Date(maintenant);
  limite.setDate(limite.getDate() - (JOURS_GARDES - 1));
  const depuis = jour(limite);
  const heures = new Map();
  const jours = new Set();
  const jeter = [];
  for (const f of autos) {
    const rang = heures.get(f.heure) ?? 0;
    const dansLesHeures = rang ? rang < PAR_HEURE && [...heures.keys()].indexOf(f.heure) < HEURES_GARDEES : heures.size < HEURES_GARDEES;
    const duJour = !jours.has(f.jour) && f.jour >= depuis;
    heures.set(f.heure, rang + 1);
    jours.add(f.jour);
    if (!dansLesHeures && !duJour) jeter.push(f.nom);
  }
  return jeter;
}

const empreinte = (objets) => (objets ?? []).map((o) => `${o.id}:${o.len}:${o.crc >>> 0}`).toSorted().join(' ');

export class SauvegardeDirecte {
  #karma;
  #appeler;
  #maintenant;
  #bloque;
  #temoin;
  #syncOrigine;
  #surEtat;
  #geles;
  #geler;
  #connus = new Map();          // id -> objet : ce qui n'a pas changé n'est pas relu
  #gardee = null;               // empreinte du dernier contenu sur le Mac
  #signature = null;
  #seme = false;
  #premier = null;              // premier changement pas encore copié
  #dernier = null;
  #derniere = -Infinity;        // fin de la dernière tentative
  #vuesJusqua = -Infinity;
  #selection = null;
  #avecVerrous = false;         // copie faite pendant que la séquence jouait avec des verrous
  #joue = false;
  #listes = [];                 // durées des dernières lectures de la liste (ms)
  #releve = false;              // la machine a tout relu depuis la dernière copie (projet, partie, son chargés…)
  #pistes = null;               // les pistes à la dernière copie, pour reconnaître un projet remplacé
  #dateSemee = null;
  #enCours = null;
  etat = { etat: '', quand: null, raison: '', ecrit: null };

  constructor({ karma, appeler, maintenant = () => Date.now(), bloque = () => false, temoin = () => null, syncOrigine = () => null,
    surEtat = () => {}, geles = [], surGel = () => {} }) {
    this.#karma = karma;
    this.#appeler = appeler;
    this.#maintenant = maintenant;
    this.#bloque = bloque;
    this.#temoin = temoin;
    this.#syncOrigine = syncOrigine;
    this.#surEtat = surEtat;
    this.#geles = new Set(geles);
    this.#geler = surGel;
    // Des boucles s'enchaînaient : à l'arrêt ta boucle revient, et la copie avec elle.
    karma.sur('enchaine', (oui) => { if (!oui) this.#marquer(); });
  }

  get enAttente() { return this.#premier !== null; }
  get enCours() { return this.#enCours; }

  #marquer(quand = this.#maintenant()) {
    this.#premier ??= quand;
    this.#dernier = quand;
  }

  changement({ portee, id, piste, valeur, origine }) {
    const { etat } = this.#karma;
    if (portee === 'transport') {
      const joue = Boolean(valeur?.joue);
      // à l'arrêt, la machine rend aux réglages verrouillés leur vraie valeur : recopier
      if (this.#joue && !joue && this.#avecVerrous) { this.#avecVerrous = false; this.#marquer(); }
      this.#joue = joue;
      return;
    }
    if (!etat.pret || portee === 'connexion') return;
    if (portee === 'selection') { this.#vuesJusqua = this.#maintenant() + FENETRE_VUES; return; }
    if (portee === 'global') {
      if (id === SYNC) return;
      if (origine === 'machine' && VUES.has(id) && this.#maintenant() < this.#vuesJusqua) return;
    } else if (portee === 'param') {
      // un verrou de pas fait aller et venir la valeur pendant la lecture : ce n'est pas un changement
      if (origine === 'machine' && etat.transport.joue && etat.pistes[piste]?.pas.some((p) => p && id in p.verrous)) return;
    } else if (portee === 'tout') {
      // relecture complète (autre piste choisie sur la machine, son chargé…) : seulement si le contenu a bougé
      if (this.#signature === this.#signer()) return;
      this.#releve = true;
    }
    this.#marquer();
  }

  #photo() {
    return this.#karma.etat.pistes.map((p) => [JSON.stringify(p.pas), JSON.stringify([p.moteur, p.preset, p.params])]);
  }

  // Un autre projet a pris la place du précédent : les pas d'au moins deux pistes ou les sons d'au moins trois ont changé
  // d'un coup. Le fichier de l'heure garde alors l'ancien, et la copie en ouvre un nouveau.
  #remplace(photo) {
    if (!this.#releve || !this.#pistes) return false;
    const changees = (k) => photo.filter((p, i) => p[k] !== this.#pistes[i]?.[k]).length;
    return changees(0) >= 2 || changees(1) >= 3;
  }

  #signer() {
    const { etat } = this.#karma;
    return JSON.stringify([etat.globaux.map((v, i) => (i === SYNC || VUES.has(i) ? 0 : v)),
      etat.pistes.map((p) => [p.moteur, p.preset, p.niveau, p.muet, p.params, p.pas]), etat.projets]);
  }

  // La connexion (ou reconnexion) : on copie dès que possible, sans attendre le calme.
  connexion() {
    this.#premier = this.#dernier = -Infinity;
    this.#derniere = -Infinity;
    this.#seme = false;
    return this.tic();
  }

  du(t = this.#maintenant()) {
    if (this.#premier === null) return false;
    if (t < this.#derniere) this.#derniere = t;             // horloge reculée
    // en jouant, une lecture longue retarderait le geste suivant : elle attend l'arrêt, ou le plafond
    const lent = this.#karma.etat.transport.joue && this.#listes.length > 0 && Math.min(...this.#listes) > LENT;
    return t - this.#derniere >= ECART && ((!lent && t - this.#dernier >= CALME) || t - this.#premier >= PLAFOND);
  }

  // Rend la promesse de la copie lancée, sinon null.
  tic() {
    const { etat } = this.#karma;
    // en SONG, l'objet 0 est la boucle en train de jouer : la dernière bonne copie reste
    if (this.#enCours || !etat.pret || etat.enchaine || etat.douteux || this.#karma.restaurationEnCours || this.#bloque() || !this.du()) return null;
    this.#enCours = this.#copier().finally(() => { this.#enCours = null; });
    return this.#enCours;
  }

  // Une version vient d'être gardée à la main : rien à recopier tant que la machine ne change pas.
  noter(objets, quand = new Date(this.#maintenant())) {
    this.#gardee = empreinte(objets);
    this.#seme = true;
    for (const o of objets) this.#connus.set(o.id, o);
    this.#dire({ etat: 'garde', quand, raison: '', ecrit: null });
  }

  // Un fichier a été jeté : on ne sait plus ce qui est gardé, le prochain changement écrit.
  oublier() { this.#gardee = null; this.#signature = null; }

  // Un fichier restauré est la source d'une reprise possible : la copie ne le réécrit plus.
  geler(nom) {
    if (!NOM_AUTO.test(nom)) return;
    this.#geles.add(nom);
    this.#geler([...this.#geles].slice(-20));
  }

  #dire(e) {
    this.etat = e;
    this.#surEtat(e);
  }

  // Le dernier fichier du Mac, pour ne relire et n'écrire que ce qui diffère.
  async #semer(fichiers) {
    this.#seme = true;
    this.#gardee = this.#dateSemee = null;
    const f = fichiers.find((x) => x.type === 'sauvegarde');
    if (!f) return;
    try {
      const contenu = await this.#appeler('fichiers.lire', { nom: f.nom });
      verifierSauvegarde(contenu);
      for (const o of contenu.objects) this.#connus.set(o.id, o);
      this.#gardee = empreinte(contenu.objects);
      this.#dateSemee = new Date(f.date);
    } catch { /* fichier abîmé : on relit tout et on écrit */ }
  }

  // Le nom du fichier de l'heure, sans jamais prendre la place d'un fichier qui n'est pas à remplacer.
  #choisirNom(fichiers, quand, neuf) {
    const base = nomHeure(quand);
    const titre = /« (.*) » \(/.exec(this.#temoin()?.texte ?? '')?.[1];
    const parNom = new Map(fichiers.map((f) => [f.nom, f]));
    const nom = (n) => (n === 1 ? base : `${base} ${n}`);
    // Le plus grand numéro de l'heure, pas le premier trou : un fichier renommé laisse un trou, et repartir d'avant
    // réécrirait une copie d'un autre projet.
    let debut = 1;
    for (const k of parNom.keys()) {
      const n = k.startsWith(`${base} `) && /^ (\d+)\.json$/.exec(k.slice(base.length))?.[1];
      if (n) debut = Math.max(debut, Number(n));
    }
    if (neuf && parNom.has(`${nom(debut)}.json`)) debut++;
    for (let n = debut; ; n++) {
      const court = nom(n);
      const f = parNom.get(`${court}.json`);
      if (!f || (f.auto && !this.#geles.has(f.nom) && f.titre !== titre)) return { court, existe: Boolean(f) };
    }
  }

  async #elaguer(maintenant) {
    for (const nom of aElaguer(await this.#appeler('fichiers.lister'), maintenant)) {
      if (!this.#geles.has(nom)) await this.#appeler('fichiers.corbeille', { nom });
    }
  }

  async #copier() {
    const debut = { premier: this.#premier, dernier: this.#dernier };
    const avant = this.etat;
    const signature = this.#signer();
    const photo = this.#photo();
    const releve = this.#releve;
    const depuis = this.#karma.etat.enchainements;
    this.#premier = this.#dernier = null;
    this.#dire({ ...avant, etat: 'copie', raison: '', ecrit: null });
    const remettre = () => {
      this.#premier = Math.min(debut.premier, this.#premier ?? Infinity);
      this.#dernier = Math.max(debut.dernier, this.#dernier ?? -Infinity);
    };
    try {
      const fichiers = await this.#appeler('fichiers.lister');
      const premiere = !this.#seme;           // à la connexion, le ménage se fait même sans rien écrire
      if (premiere) await this.#semer(fichiers);
      const verrous = this.#karma.etat.transport.joue
        && this.#karma.etat.pistes.some((p) => p.pas.some((x) => x && Object.keys(x.verrous).length));
      const objects = await this.#karma.lireDifference(this.#connus, { mesure: (ms) => { this.#listes = [...this.#listes, ms].slice(-3); } });
      await this.#karma.vider();                // une relecture demandée pendant celle-ci dit peut-être une autre boucle
      this.#karma.verifierTaBoucle(depuis);
      const lue = empreinte(objects);
      let ecrit = null;
      let nouveau = false;
      let quand = avant.quand;
      if (lue !== this.#gardee) {
        const instant = new Date(this.#maintenant());
        // à la connexion, on ne sait pas ce qui s'est passé sur la machine entre-temps : jamais par-dessus
        const { court, existe } = this.#choisirNom(fichiers, instant, premiere || this.#remplace(photo));
        const contenu = {
          format: 'sloop-backup', version: 1, firmware: this.#karma.etat.machine.version, date: instant.toISOString(), objects,
          fm1: { nom: court, note: '', automatique: true, syncOrigine: this.#syncOrigine() },
        };
        verifierSauvegarde(contenu);
        const r = await this.#appeler('fichiers.ecrire', {
          nom: `${court}.json`, contenu: JSON.stringify(contenu), remplacer: true, sansCorbeille: true,
        });
        verifierSauvegarde(await this.#appeler('fichiers.lire', { nom: r.nom }));
        this.#gardee = lue;
        ecrit = r.nom;
        quand = instant;
        nouveau = !existe;
      } else if (!quand) {
        const semee = this.#dateSemee;
        quand = semee && jour(semee) === jour(new Date(this.#maintenant())) ? semee : new Date(this.#maintenant());
      }
      if (premiere || nouveau) await this.#elaguer(new Date(this.#maintenant()));
      this.#signature = signature;
      this.#pistes = photo;
      if (releve) this.#releve = false;
      this.#avecVerrous = Boolean(verrous);
      this.#derniere = this.#premier === -Infinity ? -Infinity : this.#maintenant();
      this.#dire({ etat: 'garde', quand, raison: '', ecrit });
    } catch (erreur) {
      this.#derniere = this.#maintenant();
      if (['interrompue', 'lecture-en-cours'].includes(erreur.code) || /déconnecté|non branché/i.test(erreur.message)) {
        remettre();
        this.#dire({ ...avant, ecrit: null });
      } else if (erreur.code === 'change') {
        this.#premier = this.#dernier = this.#derniere;     // ça bouge encore : au prochain calme
        this.#dire({ ...avant, ecrit: null });
      } else {
        console.info('copie en direct', erreur);
        remettre();                                         // nouvel essai dans ECART, sans attendre un autre changement
        this.#dire({ etat: 'ratee', quand: avant.quand, raison: erreur.message ?? String(erreur), ecrit: null });
      }
    }
  }
}
