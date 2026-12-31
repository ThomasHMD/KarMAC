#!/bin/sh
# SPDX-License-Identifier: GPL-3.0-only
# Compile le jumeau : ihm/jumeau/karma_jumeau.c + les sources de KARMA 3.1.6 -> ihm/jumeau/karma.wasm.
#   sh outils/sources-karma.sh <dossier hors synchro>   (une fois : sources et en-têtes)
#   sh ihm/jumeau/compiler.sh <le même dossier>
# KARMA_SORTIE=<fichier.wasm> : écrit ce fichier-là seul (une autre version, pour les essais) au lieu de karma.wasm et
# des licences.
# Il faut zig (aucun paquet). Les sources reçues ne sont pas modifiées : <dossier>/jumeau-build a une copie et les objets.
set -e
OLDPWD_APPEL="$PWD"
ICI="$(cd "$(dirname "$0")" && pwd)"
D="$(cd "${1:-/nonexistent}" 2>/dev/null && pwd)" || D=""
if [ -z "$D" ] || [ ! -d "$D/karma/firmware" ] || [ ! -f "$D/gen/felucca_tables.h" ]; then
    echo "Sources KARMA absentes. Lancer d'abord : sh outils/sources-karma.sh <dossier hors synchro>" >&2
    echo "puis : sh ihm/jumeau/compiler.sh <ce dossier>" >&2
    exit 2
fi
SRC="$D/karma"
W="$D/jumeau-build"
mkdir -p "$W/plx"
export ZIG_LOCAL_CACHE_DIR="$W/zig-cache" ZIG_GLOBAL_CACHE_DIR="$W/zig-global"
objs=""
for f in $(cd "$SRC" && find firmware/mi -name '*.cc' | sort); do
    o="$W/plx/$(echo "$f" | tr / _ | sed 's/\.cc$/.o/')"
    [ -f "$o" ] || zig c++ -target wasm32-wasi -O2 -w -std=c++11 -DTEST -ffp-contract=off -fno-exceptions \
        -fno-rtti -I"$SRC/firmware/mi" -c "$SRC/$f" -o "$o"
    objs="$objs plx/$(basename "$o")"
done
# Deux retouches du code, sur une copie. La première : KARMA 3.1.6 et 3.2 effacent la mémoire de PLAITS en passant par FOLD, et plantent au
# retour sur le modèle d'avant. Le simulateur, lui, ne doit pas tomber. Sans effet si KARMA l'a corrigé.
rm -rf "$W/source" && mkdir -p "$W/source" && cp -R "$SRC/firmware" "$SRC/tests" "$W/source/"
sed -i '' 's/^    if (sl)$/    if (sl \&\& model != PRM_FOLD)/' "$W/source/firmware/src/eng_prism.c"
grep -q 'sl && model != PRM_FOLD)$' "$W/source/firmware/src/eng_prism.c" || echo "FOLD : retouche non posée, à relire" >&2
# La seconde, sur la 3.2 seulement : en notes enchaînées, un son PLAITS (dont les 96 sons DX7, à une seule voix) n'était pas
# relancé et s'éteignait. `s[6]`, son déclencheur, n'est plus remis à sa valeur d'avant.
if [ -f "$SRC/firmware/src/vocoder.c" ]; then
    sed -i '' 's/^        v->s\[6\] = s6;$/        if (e->note_on != prism_note_on) v->s[6] = s6;/' "$W/source/firmware/src/voice.c"
    grep -q 'if (e->note_on != prism_note_on) v->s\[6\] = s6;' "$W/source/firmware/src/voice.c" || { echo "voice.c : retouche des notes enchaînées non posée, à relire" >&2; exit 1; }
fi
# Et un nom changé : stem_take (fx.c), que KARMA appelle avant et après chaque piste, vient de karma_jumeau.c.
sed -i '' 's/void stem_take(uint32_t k, uint32_t n, int post)$/void stem_take_karma(uint32_t k, uint32_t n, int post)/' "$W/source/firmware/src/fx.c"
grep -q 'void stem_take_karma(' "$W/source/firmware/src/fx.c" || { echo "stem_take : introuvable dans fx.c, à relire" >&2; exit 1; }
# karma_jumeau.c inclut "../firmware/src/..." : compilé depuis un sous-dossier des sources (-I)
cd "$W"   # objets en chemins relatifs : le dossier de travail peut contenir des espaces
zig cc -target wasm32-wasi -mexec-model=reactor -O2 -w -std=gnu99 -ffp-contract=off -fno-builtin \
    -I"$D/gen" -I"$W/source/firmware/src" -I"$W/source/firmware/hal" -I"$W/source/tests" \
    -Wl,-z,stack-size=1048576 -rdynamic -Wl,--export-memory -s \
    -o "$W/karma.wasm" "$ICI/karma_jumeau.c" $objs -lc++
if [ -n "$KARMA_SORTIE" ]; then
    case "$KARMA_SORTIE" in /*) ;; *) KARMA_SORTIE="$OLDPWD_APPEL/$KARMA_SORTIE" ;; esac
    cp "$W/karma.wasm" "$KARMA_SORTIE"
    echo "jumeau : $KARMA_SORTIE"
    exit 0
fi
cp "$W/karma.wasm" "$ICI/karma.wasm"
cp "$SRC/LICENSE" "$ICI/LICENSE"
cp "$SRC/LICENSING.md" "$ICI/LICENSING-KARMA.md"
cp "$SRC/web/FUKIAI-LICENSE.txt" "$ICI/FUKIAI-LICENSE.txt"
mkdir -p "$ICI/LICENSES" && cp "$SRC"/LICENSES/* "$ICI/LICENSES/"
echo "jumeau : $ICI/karma.wasm ($(wc -c < "$ICI/karma.wasm" | tr -d ' ') octets)"
