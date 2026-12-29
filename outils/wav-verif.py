#!/usr/bin/env python3
"""Mesure les prises WAV : durées, niveaux, et le mix contre la somme des pistes.
    python3 outils/wav-verif.py <dossier d'une prise « piste par piste »> [prise directe.wav]
Il faut numpy."""
import sys
from pathlib import Path
import numpy as np

def lire(f):
    d = Path(f).read_bytes()
    assert d[:4] == b"RIFF" and d[8:12] == b"WAVE", f"{f} : pas un WAV"
    i, fmt = 12, None
    while i + 8 <= len(d):
        nom, n = d[i:i + 4], int.from_bytes(d[i + 4:i + 8], "little")
        if nom == b"fmt ": fmt = d[i + 8:i + 8 + n]
        if nom == b"data": son = d[i + 8:i + 8 + n]; break
        i += 8 + n + (n & 1)
    canaux, taux, bits = int.from_bytes(fmt[2:4], "little"), int.from_bytes(fmt[4:8], "little"), int.from_bytes(fmt[14:16], "little")
    assert bits == 24, bits
    b = np.frombuffer(son[:len(son) // 3 * 3], np.uint8).reshape(-1, 3).astype(np.int32)
    x = (b[:, 0] | b[:, 1] << 8 | b[:, 2] << 16); x = np.where(x >= 1 << 23, x - (1 << 24), x) / float(1 << 23)
    return x.reshape(-1, canaux), taux

dB = lambda v: 20 * np.log10(max(float(v), 1e-9))
def enveloppe(x, taux, ms=2):
    k = max(1, taux * ms // 1000); m = np.abs(x).mean(axis=1); return m[:len(m) // k * k].reshape(-1, k).mean(axis=1)
def decalage(a, b, taux, bord=0.1):
    """Le retard de b sur a, en ms, par corrélation des attaques."""
    ea, eb = (np.maximum(np.diff(enveloppe(x, taux)), 0) for x in (a, b)); n = min(len(ea), len(eb)); m = int(bord * 1000 / 2)
    s = [float(np.dot(ea[max(0, -k):n - max(0, k)], eb[max(0, k):n - max(0, -k)])) for k in range(-m, m + 1)]
    return (int(np.argmax(s)) - m) * 2

dossier = Path(sys.argv[1]); sons = {}
for f in sorted(dossier.glob("*.wav")):
    x, t = lire(f); sons[f.stem] = x
    print(f"{f.name:22} {x.shape[1]} canaux, {t} Hz, {len(x) / t:6.2f} s, crête {dB(np.abs(x).max()):6.1f} dB, moyenne {dB(np.sqrt((x ** 2).mean())):6.1f} dB")
mix = sons.pop("Mix"); n = min(map(len, [mix, *sons.values()])); somme = sum(x[:n] for x in sons.values())
print("longueurs égales :", len({len(x) for x in [mix, *sons.values()]}) == 1)
print(f"mix contre somme des pistes : décalage {decalage(mix[:n], somme, t)} ms, niveau {dB(np.sqrt((somme ** 2).mean())) - dB(np.sqrt((mix[:n] ** 2).mean())):+.1f} dB, "
      f"enveloppes {np.corrcoef(enveloppe(mix[:n], t, 20), enveloppe(somme, t, 20))[0, 1]:.3f}")
for nom, x in sons.items():
    print(f"  {nom} : décalage avec le mix {decalage(mix[:n], x[:n], t)} ms")
