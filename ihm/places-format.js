// SPDX-License-Identifier: GPL-3.0-only
// Le contenu d'une place SONG de KARMA (project.c, song_hdr_t et lz.h), dans les deux sens.
// Octets : "SNG1", parties (1 bit par boucle A à D), 3 réservés, l'ordre (36 octets, ceux de l'objet 1 en 48), 5 longueurs
// de 16 bits (A, B, C, D, ta boucle ; 0 = vide), 2 réservés = 56 ; puis chaque boucle présente, XOR avec la précédente
// présente, en bloc LZ4. Tout doit tenir dans 3840 octets.
export const TETE = 56; export const PLACE = 3840; export const PROJET = 3840;
function lz4(s) {             // glouton, comme lz.h : fin en littéraux (5 derniers octets), correspondance d'au moins 4
  const d = []; const n = s.length; const vus = new Map(); let i = 0; let ancre = 0;
  const longueur = (v) => { while (v >= 255) { d.push(255); v -= 255; } d.push(v); };
  while (n >= 13 && i < n - 12) {
    const cle = (s[i] | s[i + 1] << 8 | s[i + 2] << 16 | s[i + 3] << 24) >>> 0; const c = vus.get(cle); vus.set(cle, i);
    if (c === undefined) { i++; continue; }
    let m = 4; while (i + m < n - 5 && s[c + m] === s[i + m]) m++;
    const L = i - ancre; d.push(Math.min(L, 15) << 4 | Math.min(m - 4, 15)); if (L >= 15) longueur(L - 15);
    for (let k = ancre; k < i; k++) d.push(s[k]);
    d.push((i - c) & 255, (i - c) >> 8); if (m - 4 >= 15) longueur(m - 19);
    i += m; ancre = i;
  }
  const L = n - ancre; d.push(Math.min(L, 15) << 4); if (L >= 15) longueur(L - 15); for (let k = ancre; k < n; k++) d.push(s[k]);
  return d;
}
function delz4(s, taille) {
  const d = new Uint8Array(taille); let i = 0; let o = 0; const faux = () => { throw new Error('bloc illisible'); };
  const suite = (v) => { let b; do { if (i >= s.length) faux(); b = s[i++]; v += b; } while (b === 255); return v; };
  while (i < s.length) {
    const t = s[i++]; let L = t >> 4; if (L === 15) L = suite(L); if (L > s.length - i || L > taille - o) faux();
    d.set(s.subarray(i, i + L), o); i += L; o += L; if (i >= s.length) break;
    const rec = s[i] | s[i + 1] << 8; i += 2; if (!rec || rec > o) faux(); let m = t & 15; if (m === 15) m = suite(m); m += 4; if (m > taille - o) faux();
    while (m--) { d[o] = d[o - rec]; o++; }
  }
  if (o !== taille) faux(); return d;
}
// parties : 4 projets (Uint8Array de 3840) ou null ; boucle : le projet en cours ; ordre : 36 octets. null si trop gros.
export function emballerOctets({ parties, boucle, ordre }) {
  const tete = new Uint8Array(TETE); const v = new DataView(tete.buffer); v.setUint32(0, 0x31474E53, true); tete.set(ordre, 8);
  const corps = []; let avant = null;
  [...parties, boucle].forEach((p, k) => {
    if (!p) return; if (k < 4) tete[4] |= 1 << k;
    const b = lz4(avant ? p.map((x, i) => x ^ avant[i]) : p); v.setUint16(44 + 2 * k, b.length, true); corps.push(...b); avant = p;
  });
  if (TETE + corps.length > PLACE) return null;
  const d = new Uint8Array(TETE + corps.length); d.set(tete); d.set(corps, TETE); return d;
}
export function deballerOctets(d) {
  const v = new DataView(d.buffer, d.byteOffset, d.byteLength); if (d.length < TETE || v.getUint32(0, true) !== 0x31474E53) throw new Error('pas une chanson');
  // aussi strict que song_check de KARMA : la somme des longueurs est celle de la place
  const somme = [0, 1, 2, 3, 4].reduce((t, k) => t + v.getUint16(44 + 2 * k, true), TETE);
  if (somme !== d.length || d[4] & ~15 || !v.getUint16(52, true)) throw new Error('place abîmée');
  let o = TETE; let avant = null; const lu = [];
  for (let k = 0; k < 5; k++) {
    const n = v.getUint16(44 + 2 * k, true); if (k < 4 && !(d[4] >> k & 1)) { lu.push(null); o += n; continue; }
    const p = delz4(d.subarray(o, o + n), PROJET); if (avant) for (let i = 0; i < PROJET; i++) p[i] ^= avant[i]; o += n; lu.push(p); avant = p;
  }
  return { parties: lu.slice(0, 4), boucle: lu[4], ordre: d.slice(8, 44) };
}
