// SPDX-License-Identifier: GPL-3.0-only
// WebKit perd un clic quand le nœud sous la souris est remplacé pendant l'appui. Un rendu répété n'écrit donc jamais
// par `textContent` ni `replaceChildren` dans ce qui se clique (essais/clics-webkit.sh le garde).

// Le texte d'un élément, sans remplacer son nœud Text.
export function poserTexte(element, valeur) {
  const texte = String(valeur);
  const n = element.firstChild;
  if (n?.nodeType === Node.TEXT_NODE && !n.nextSibling) {
    if (n.data !== texte) n.data = texte;
  } else if (n || texte) element.textContent = texte;
}

// Un nom validé par Entrée : le clavier reste sur `el`, et Espace y lance la lecture, même dans un menu ou une
// fenêtre (app.js). Dès que le clavier part ailleurs, Espace reprend son rôle habituel.
export function apresSaisie(el) {
  if (!el) return;
  el.dataset.apresSaisie = '';
  el.focus();
  el.addEventListener('blur', () => delete el.dataset.apresSaisie, { once: true });
}

const cles = new WeakMap();

// Une liste (boutons compris) refaite seulement si sa clé de contenu change. `enfants()` les fabrique.
export function refaireSiChange(element, cle, enfants) {
  const texte = JSON.stringify(cle);
  if (cles.get(element) === texte) return;
  cles.set(element, texte);
  element.replaceChildren(...enfants());
}
