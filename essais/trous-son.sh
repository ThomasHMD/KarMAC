#!/bin/bash
# Compile (dans un dossier temporaire) et lance les essais du son sans machine : trous reconnus, réserve et raccords.
set -euo pipefail
ici="$(cd "$(dirname "$0")/.." && pwd)"; t="$(mktemp -d)"; trap 'rm -r "$t"' EXIT
swiftc -O -wmo -swift-version 5 -parse-as-library "$ici/essais/trous-son.swift" "$ici/Ecoute.swift" "$ici/Reserve.swift" -o "$t/essai" && "$t/essai"
