#!/bin/sh
# SPDX-License-Identifier: GPL-3.0-only
# Prépare un dossier hors synchro pour ihm/jumeau/compiler.sh et outils/catalogue.py :
#   sh outils/sources-karma.sh <dossier hors synchro>
# <dossier>/karma : sources de KARMA (tag et commit ci-dessous) ; <dossier>/gen : en-têtes générés.
# Il faut git et python3 avec Pillow.
set -e
DEPOT="${KARMA_DEPOT:-https://github.com/eatyourgreensstudio-dotcom/karma-fm1}"
# Une autre version : KARMA_TAG=v3.2 KARMA_COMMIT=0856dd0 sh outils/sources-karma.sh <autre dossier> (KARMA_DEPOT : un autre
# dépôt, KARMA_TAG une branche ou un tag ; celle du simulateur 3.2 est dans le README)
TAG="${KARMA_TAG:-v3.1.6}"
COMMIT="${KARMA_COMMIT:-1d67ab9}"
[ -n "$1" ] || { echo "Usage : sh outils/sources-karma.sh <dossier hors synchro>" >&2; exit 2; }
mkdir -p "$1"
D="$(cd "$1" && pwd -P)"
case "$D/" in *"/Dropbox/"*) echo "Pas dans le dossier synchronisé : choisir un chantier." >&2; exit 2;; esac
[ -e "$D/karma/.git" ] || git -c advice.detachedHead=false clone --depth 1 --branch "$TAG" "$DEPOT" "$D/karma"
lu="$(git -C "$D/karma" rev-parse HEAD)"
case "$lu" in "$COMMIT"*) ;; *) echo "$D/karma est au commit $lu, attendu $COMMIT ($TAG)." >&2; exit 1;; esac
mkdir -p "$D/gen"
export PYTHONDONTWRITEBYTECODE=1
cd "$D/karma"
for s in font:felucca_font icons:felucca_icons tables:felucca_tables samples:felucca_samples \
         drumkits:felucca_drumkits logo:sloop_logo; do
    python3 "tools/gen_${s%:*}.py" "$D/gen/${s#*:}.h" >/dev/null
done
python3 tools/gen_words.py firmware/words.tsv web/words "$D/gen/ann_words.h" >/dev/null
echo "KARMA $TAG prêt dans $D"
