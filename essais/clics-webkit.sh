#!/bin/sh
# Les vrais appuis de souris survivent-ils aux rendus ? (essais/clics-webkit.swift, puis les glissers : glisser-webkit.swift) : sh essais/clics-webkit.sh [dossier ihm]
# Compile hors du dépôt, dans un dossier temporaire effacé à la fin.
set -eu
ici=$(cd "$(dirname "$0")" && pwd)
tmp=$(mktemp -d "${TMPDIR:-/tmp}/fm1-clics.XXXXXX")
trap 'rm -rf "$tmp"' EXIT
swiftc -o "$tmp/clics" "$ici/clics-webkit.swift"
swiftc -suppress-warnings -o "$tmp/glisser" "$ici/glisser-webkit.swift"
"$tmp/clics" "${1:-$ici/../ihm}"
"$tmp/glisser" "${1:-$ici/../ihm}" 2560 1308
"$tmp/glisser" "${1:-$ici/../ihm}" 1440 900
