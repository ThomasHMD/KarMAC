// SPDX-License-Identifier: GPL-3.0-only
// Une version de KARMA plus récente que celle du synthé : un bouton dans la barre, un dialogue qui dit ce qu'elle
// apporte, puis sauvegarde complète et page officielle d'installation. L'appli n'écrit jamais le firmware elle-même.
import { KARMA_ESSAYEES, NOUVEAUTES, numero, comparer } from '../karma-versions.js';
import { feuille, h, pret } from './jeu-commun.js';
import { expliquer } from './sauvegardes.js';

const IGNOREE = 'fm1.maj-ignoree';
const memoire = {
  lire: () => { try { return globalThis.localStorage?.getItem(IGNOREE); } catch { return null; } },
  ecrire: (v) => { try { globalThis.localStorage?.setItem(IGNOREE, v); } catch { /* sans mémoire : tant pis */ } },
};
const jour = (iso) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : new Intl.DateTimeFormat('fr-FR', { dateStyle: 'long' }).format(d);
};

export function monter(racine, ctx) {
  feuille(new URL('./maj.css', import.meta.url));
  const { karma, pont, dire } = ctx;
  let etat = null;                 // le dernier `etat` du pont : etat.maj = {tag, date, notes, avant}
  let plusTard = false;            // jusqu'au prochain lancement
  let annoncee = false;
  let boite = null;

  const nom = h('span', {});
  const bouton = h('button', { type: 'button', class: 'btn maj-bouton', hidden: true, onclick: () => ouvrir() }, nom, ' ', h('span', { class: 'maj-dispo' }, 'disponible'));
  racine.append(bouton);
  const barre = racine.closest('.barre');

  const appeler = (quoi, args) => pont.appeler(quoi, args);
  const duSynthe = () => (karma.etat.pret ? numero(karma.etat.machine.version) : null);
  // La version à proposer, ou null : rien de plus récent, ignorée, ou remise à plus tard.
  const proposee = () => {
    const [ici, la] = [duSynthe(), numero(etat?.maj?.tag)];
    return ici && la && comparer(la, ici) > 0 && memoire.lire() !== la && !plusTard ? la : null;
  };

  function dessiner() {
    const v = proposee();
    bouton.hidden = !v;
    if (v) { nom.textContent = `Karma ${v}`; barre.dataset.maj = ''; } else delete barre.dataset.maj;
    // Après la mise à jour, à la réouverture.
    const avant = etat?.maj?.avant, ici = duSynthe();
    if (!annoncee && avant && ici && comparer(ici, numero(avant) ?? ici) > 0) {
      annoncee = true;
      dire(`Karma ${ici} est installé.`, 'ok', { libelle: 'OK', faire: () => {} });
      appeler('maj.vu').catch(() => {});
    }
  }

  function ouvrir() {
    const v = proposee();
    if (!v || boite) return;
    const essayee = KARMA_ESSAYEES.includes(v), neuf = NOUVEAUTES[v];
    const date = jour(etat.maj.date);
    const message = h('p', { class: 'maj-message', role: 'alert' });
    const liste = (titre, lignes, balise = 'ul') => [h('h2', {}, titre), h(balise, {}, ...lignes.map((l) => h('li', {}, l)))];
    const fermer = () => boite?.close();
    const notes = h('button', { type: 'button', class: 'btn maj-notes', onclick: () => appeler('maj.notes').catch((e) => { message.textContent = e.message; }) }, 'Notes complètes');
    const tard = h('button', { type: 'button', class: 'btn maj-tard', autofocus: true, onclick: () => { plusTard = true; fermer(); } }, 'Plus tard');
    const ignorer = h('button', { type: 'button', class: 'btn maj-ignorer', onclick: () => { memoire.ecrire(v); fermer(); } }, 'Ignorer cette version');
    const aller = essayee && h('button', { type: 'button', class: 'btn pri maj-aller', onclick: () => mettreAJour(v) }, 'Sauvegarder et mettre à jour');

    const corps = essayee ? [
      h('p', {}, `Ton FM-1 est en ${duSynthe()}.${date ? ` La ${v} date du ${date}.` : ''}`),
      ...(neuf ? [...liste('Ce qu’elle apporte', neuf.apporte), ...liste('Ce qui change', neuf.habitudes)] : []),
      ...liste('Pour l’installer', [
        'Clique « Sauvegarder et mettre à jour » : tout est copié sur le Mac, la page officielle s’ouvre, l’appli se ferme.',
        'Sur la page, clique « Install » et autorise le MIDI.',
        'Laisse le FM-1 branché jusqu’à la fin : l’appli se rouvre toute seule.',
      ], 'ol'),
    ] : [h('p', {}, `Karma ${v} est sorti. Cette appli n’a pas encore été essayée avec.`)];

    boite = h('dialog', { class: 'maj-boite', 'aria-labelledby': 'maj-titre' },
      h('h1', { id: 'maj-titre' }, `Karma ${v} est sorti`), ...corps, message,
      h('div', { class: 'maj-actions' }, ignorer, notes, tard, aller || null));
    boite.addEventListener('cancel', (e) => { if (boite.dataset.occupe) e.preventDefault(); });
    boite.addEventListener('close', () => { boite.remove(); boite = null; dessiner(); });
    document.body.append(boite);
    boite.showModal();

    async function mettreAJour(version) {
      const d = boite, avant = duSynthe();
      const refus = () => (!pret(ctx) ? 'Branche le FM-1.'
        : ctx.lecture.joue ? 'La séquence joue. Arrête-la, puis recommence.'
          : ctx.enregistrement ? 'Le séquenceur enregistre. Arrête-le, puis recommence.'
            : ctx.morceaux?.enCours || etat?.temoin ? 'Une écriture dans le FM-1 n’est pas finie. Termine-la, puis recommence.' : '');
      message.textContent = refus();
      if (message.textContent) return;
      d.dataset.occupe = '1';
      for (const b of [aller, tard, ignorer, notes]) b.disabled = true;
      let gardee = false;
      message.textContent = 'Sauvegarde sur le Mac…';
      try {
        await karma.vider();
        await ctx.sauvegardes.garderAvant(`Avant Karma ${version}`, `Mise à jour vers Karma ${version}`);
        gardee = true;
        if (refus()) throw new Error(refus());
        message.textContent = 'Sauvegarde faite. La page d’installation s’ouvre.';
        await appeler('maj.partir', { avant });
      } catch (e) {
        delete d.dataset.occupe;
        for (const b of [aller, tard, ignorer, notes]) b.disabled = false;
        message.textContent = gardee ? e.message : `La sauvegarde a échoué, rien n’est mis à jour. ${expliquer(e)}`;
      }
    }
  }

  const fins = [pont.sur('etat', (e) => { etat = e; dessiner(); })];
  const tic = setInterval(dessiner, 500);
  return { detruire() { clearInterval(tic); fins.forEach((f) => f()); boite?.remove(); bouton.remove(); delete barre.dataset.maj; } };
}
