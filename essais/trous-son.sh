#!/bin/bash
# Compile (dans un dossier temporaire) et lance l'essai du chien de garde du son.
set -euo pipefail
ici="$(cd "$(dirname "$0")/.." && pwd)"; t="$(mktemp -d)"; trap 'rm -r "$t"' EXIT
swiftc -O -swift-version 5 -parse-as-library "$ici/essais/trous-son.swift" "$ici/Guet.swift" -o "$t/essai" && "$t/essai"
