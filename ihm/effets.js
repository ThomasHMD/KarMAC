// SPDX-License-Identifier: GPL-3.0-only
// Les réglages qui font réécrire la séquence ou le kit par la machine (générateurs, harmonie, son HEX). Elle réécrit
// après le geste, et l'appli ne la relit qu'ensuite (0,4 s, puis le temps de lire 256 pas). D'où une entrée
// d'annulation ouverte : elle entre dans l'historique dès que le geste finit, son contenu se calcule quand la machine
// a fini, et les gestes du même genre faits d'ici là la rejoignent.
//
//   const g = ctx.effets.commencer('Carte de grooves', 'drumgen');
//   g.ecrire('g:92', () => karma.reglerGlobal(92, 40));   // -> faux : retenu (une annulation se rejoue), écrit ensuite
//   g.fin();
//   await ctx.effets.calme();                             // plus rien d'ouvert
import { GLOBAUX_DE_PISTE, aPlat, differences, entreeDe, noterGeste, photographier, suivre, valeurDe } from './histoire.js';

export const groupeEffet = (id) => (id >= 104 ? 'harmonie' : id >= 91 ? 'drumgen' : id >= 83 ? 'gen' : id >= 61 ? 'hex' : 'acid');
const NOMS = { harmonie: 'Accords générés', gen: 'Générateur', drumgen: 'Générateur batterie', acid: 'Générateur acid', hex: 'Son HEX' };
// Ce que chaque genre peut changer (gen_seq.c, ui_studio.c) : le reste a bougé pour une autre raison.
const PORTEE = {
  drumgen: /^(g:9[1-8]$|s:3:\d+:voie:[024]$)/, gen: /^(g:|p:[0-2]:|s:[0-2]:)/, acid: /^(g:|p:[0-2]:|s:[0-2]:)/,
  harmonie: /^(g:|p:[0-2]:|s:[0-2]:)/, hex: /^(g:|p:3:)/,
};
export const aSaPortee = (genres, cle) => [...genres].some((g) => PORTEE[g].test(cle));

// `vider` : celui de karma.js, qui attend la machine seulement.
export function creerEffets({ karma, histoire, vider }) {
  let derniere = null;                      // la dernière entrée ouverte ; celles d'avant finissent toujours avant elle

  const nom = (p) => (p.libelles.size === 1 ? [...p.libelles][0] : p.genres.size === 1 ? NOMS[[...p.genres][0]] : 'Réglages des générateurs');

  function ouvrir(attente, precedente) {
    const p = {
      gestes: 0, tour: 0, libelles: new Set(), genres: new Set(), ecrites: new Map(), retenues: new Map(),
      rang: histoire.tour, selection: karma.etat.selection, commencee: false, seule: false,
      depart: null, arrivee: null, suivi: null, entree: null, contenu: null,
      depose: Promise.withResolvers(), laches: null,
    };
    const commencer = () => {
      p.selection = karma.etat.selection;
      if (!precedente) p.depart = photographier(karma);
      p.suivi = suivre(karma);
      p.commencee = true;
      for (const f of p.retenues.values()) f();
      p.retenues.clear();
    };
    const debut = attente ? attente.then(commencer) : commencer();
    p.calcul = calculer(p, debut, precedente);
    derniere = p;
    return p;
  }

  // Le contenu de l'entrée : tout ce qui a changé depuis la photo de départ, une fois la machine relue et le dernier
  // geste lâché.
  async function calculer(p, debut, precedente) {
    try {
      await debut;
      for (;;) {
        while (p.gestes) await p.laches.promise;
        const { tour } = p;
        await vider();
        if (!p.gestes && p.tour === tour) break;
      }
      if (precedente) {
        await precedente.calcul;
        p.depart = precedente.arrivee;
      }
      if (!p.depart) return;
      const corrige = new Map(p.suivi.touches);
      if (karma.etat.selection !== p.selection) {
        // ces globaux montrent la piste choisie : ceux d'une autre piste ne disent rien de ce geste
        const depart = aPlat(p.depart);
        for (const id of GLOBAUX_DE_PISTE) corrige.set(`g:${id}`, p.ecrites.get(`g:${id}`) ?? depart.get(`g:${id}`));
      }
      p.arrivee = photographier(karma, corrige);
      const liste = differences(p.depart, p.arrivee).filter((d) => p.ecrites.has(d.cle) || aSaPortee(p.genres, d.cle));
      if (liste.length) p.contenu = entreeDe(karma, nom(p), liste, p.selection, { avant: p.depart, apres: p.arrivee });
      else if (p.entree) histoire.retirer(p.entree);
    } catch (erreur) {
      console.error(erreur);
    } finally {
      p.suivi?.fin();
      if (derniere === p) derniere = null;
      p.depose.resolve();
    }
  }

  const rejouer = (p, quoi) => async () => {
    await p.calcul;
    return p.contenu ? p.contenu[quoi]() : { vide: true };
  };
  const pasCorriges = (p) => [...(p.suivi?.touches.keys() ?? [])].some((c) => c.startsWith('s:'));

  /* `seule` : une entrée à part, écrite tout de suite. Réservé à ce qui ne fait rien réécrire (couper un
     générateur) : la photo d'arrivée de l'entrée d'avant sert alors de départ. */
  function commencer(libelle, genre, { seule = false } = {}) {
    let p = derniere;
    const rejoint = p && !seule && !p.seule && p.rang === histoire.tour && p.selection === karma.etat.selection
      && (!p.entree || histoire.contient(p.entree)) && !pasCorriges(p);
    if (!rejoint) {
      const suite = seule && p?.commencee && !histoire.suite;
      const attentes = [histoire.suite, suite ? null : p?.calcul].filter(Boolean);
      p = ouvrir(attentes.length ? Promise.all(attentes) : null, suite ? p : null);
      p.seule = seule;
    }
    if (!p.gestes++) p.laches = Promise.withResolvers();
    p.tour++;
    p.libelles.add(libelle);
    p.genres.add(genre);
    if (p.entree) histoire.rejoindre(p.entree, nom(p));
    let fini = false;
    return {
      ecrire(cle, faire) {
        const f = () => {
          noterGeste(karma, cle, { sauf: p.suivi });
          faire();
          p.ecrites.set(cle, valeurDe(karma, cle));
        };
        if (p.commencee) f(); else p.retenues.set(cle, f);
        return p.commencee;
      },
      fin() {
        if (fini) return;
        fini = true;
        p.entree ??= histoire.ajouter({ libelle: nom(p), annuler: rejouer(p, 'annuler'), refaire: rejouer(p, 'refaire') });
        p.depose.resolve();
        if (!--p.gestes) p.laches.resolve();
      },
    };
  }

  histoire.ouverte = () => derniere && { depose: derniere.depose.promise, calcul: derniere.calcul };

  return {
    commencer,
    // Une annulation en cours attend le dernier geste, qui attend l'annulation d'avant : ce qui n'a pas commencé, ou
    // que la souris tient encore, ne s'attend pas ici.
    async calme() { while (derniere?.commencee && !derniere.gestes) await derniere.calcul; },
  };
}
