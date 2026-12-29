#!/bin/bash
# Compile « KarMAC - FM1.app » hors synchro et l'installe dans ~/Applications, avec le branchement à chaud.
#   ./installer.sh                 installe (appli + agent launchd)
#   ./installer.sh --retirer       retire l'agent et met l'appli à la Corbeille
#   ./installer.sh --dev <dossier> fabrique « FM-1 Dev.app » dans ce dossier : rien n'est installé
set -euo pipefail
ici="$(cd "$(dirname "$0")" && pwd)"
nom="KarMAC - FM1"
installee=~/Applications/"$nom.app"
ancienne=~/Applications/FM-1.app          # son ancien nom
agent=~/Library/LaunchAgents/local.fm1-relais.veille.plist
domaine="gui/$(id -u)"

# construire <paquet.app> <chantier>
construire() {
    local appli="$1" travail="$2"
    mkdir -p "$appli/Contents/MacOS" "$appli/Contents/Resources" "$travail/FM-1.iconset"
    swiftc -O -wmo -swift-version 5 "$ici/main.swift" "$ici/Midi.swift" "$ici/Panneau.swift" "$ici/Essais.swift" "$ici/Maj.swift" "$ici/Prise.swift" "$ici/Enregistreur.swift" "$ici/Ecoute.swift" "$ici/Reserve.swift" -o "$appli/Contents/MacOS/FM-1"
    cp "$ici/veille/veille.swift" "$travail/main.swift"       # à deux fichiers, le code de premier niveau va dans main.swift
    swiftc -O -swift-version 5 "$travail/main.swift" "$ici/veille/attente.swift" -o "$appli/Contents/MacOS/FM-1-veille"
    "$appli/Contents/MacOS/FM-1" --icone "$travail/FM-1.iconset"
    iconutil -c icns "$travail/FM-1.iconset" -o "$appli/Contents/Resources/FM-1.icns"
    cp "$ici/Info.plist" "$appli/Contents/Info.plist"
    rm -rf "$appli/Contents/Resources/ihm"          # dans le paquet qu'on est en train de fabriquer
    rsync -a --exclude maquette --exclude .DS_Store "$ici/ihm/" "$appli/Contents/Resources/ihm/"
}

# Sans certificat, macOS reconnaît une appli à l'empreinte exacte de son code : chaque installation redemandait le micro.
# L'exigence par identifiant garde l'autorisation d'une version à l'autre.
signer() {
    local id; id="$(plutil -extract CFBundleIdentifier raw "$1/Contents/Info.plist")"
    codesign --force --sign - "$1/Contents/MacOS/FM-1-veille"
    codesign --force --sign - --requirements "=designated => identifier \"$id\"" "$1"
}

# L'agent en pause, rien ne rouvre l'appli (un FM-1 rebranché la relancerait entre sa sortie et la suite).
pause_agent() {
    launchctl bootout "$domaine/local.fm1-relais.veille" 2>/dev/null || true
    # bootout rend la main avant la fin : un bootstrap trop tôt échoue (« Input/output error »).
    for _ in $(seq 50); do launchctl print "$domaine/local.fm1-relais.veille" >/dev/null 2>&1 || break; sleep 0.2; done
    return 0
}

# Sur tout abandon : l'agent reprend, sinon l'appli ne s'ouvre plus au branchement.
reprendre_agent() {
    [ -e "$agent" ] || return 0
    for _ in 1 2 3; do launchctl bootstrap "$domaine" "$agent" && return 0; sleep 2; done
    echo "L'agent de branchement ne s'est pas rechargé : relancer ./installer.sh." >&2
}

retirer_agent() {
    [ -e "$agent" ] && mv "$agent" ~/.Trash/"local.fm1-relais.veille-$(date +%s).plist"
    return 0
}

# Quitte l'appli installée comme avec Cmd-Q (SYNC rendu, notes relâchées) et attend sa sortie.
quitter_appli() {
    osascript -l JavaScript -e 'ObjC.import("AppKit");
        $.NSRunningApplication.runningApplicationsWithBundleIdentifier("local.fm1-relais").js.forEach(a => a.terminate);' >/dev/null
    local ouverte="($installee|$ancienne)/Contents/MacOS/FM-1\$"
    for _ in $(seq 75); do pgrep -f "$ouverte" >/dev/null || break; sleep 0.2; done
    if pgrep -f "$ouverte" >/dev/null; then
        echo "$nom tourne encore (écriture en cours ?) : la quitter, puis relancer." >&2; exit 1
    fi
    rm -f ~/Library/Caches/local.fm1-relais.quittee
}

a_la_corbeille() {
    local a
    for a in "$installee" "$ancienne"; do [ -e "$a" ] && mv "$a" ~/.Trash/"$(basename "$a" .app)-$(date +%s).app"; done
    return 0
}

case "${1:-}" in
--dev)
    [ -n "${2:-}" ] || { echo "usage : installer.sh --dev <dossier>" >&2; exit 2; }
    mkdir -p "$2"
    dossier="$(cd "$2" && pwd)"
    case "$dossier/" in *"/Dropbox/"*) echo "Pas dans le dossier synchronisé : choisir un chantier." >&2; exit 2;; esac
    appli="$dossier/FM-1 Dev.app"
    travail="$(mktemp -d)"
    construire "$appli" "$travail"
    infos="$appli/Contents/Info.plist"
    plutil -replace CFBundleIdentifier -string local.fm1-relais.dev "$infos"
    plutil -replace CFBundleName -string "FM-1 Dev" "$infos"
    plutil -replace CFBundleDisplayName -string "FM-1 Dev" "$infos"
    plutil -remove NSMicrophoneUsageDescription "$infos"
    signer "$appli"
    rm -r "$travail"
    echo "Paquet de développement : $appli"
    ;;
--retirer)
    trap reprendre_agent EXIT
    pause_agent
    quitter_appli
    a_la_corbeille
    retirer_agent
    trap - EXIT
    echo "Retirés : l'agent de branchement et $installee (à la Corbeille). Les sauvegardes restent dans ~/Music/FM-1."
    ;;
"")
    travail="$(mktemp -d)"
    appli="$travail/$nom.app"
    construire "$appli" "$travail"
    signer "$appli"
    mkdir -p ~/Applications ~/Library/LaunchAgents
    trap reprendre_agent EXIT
    pause_agent
    quitter_appli
    a_la_corbeille
    mv "$appli" "$installee"
    rm -r "$travail"
    retirer_agent
    trap - EXIT
    sed "s|__APPLI__|$installee|" "$ici/veille/agent.plist" > "$agent"
    # FM-1 déjà branché : launchd lance le lanceur tout de suite, l'appli s'ouvre.
    for essai in 1 2 3; do
        launchctl bootstrap "$domaine" "$agent" && break
        [ "$essai" = 3 ] && { echo "L'agent de branchement ne s'est pas chargé." >&2; exit 1; }
        sleep 2
    done
    echo "Installée : $installee (s'ouvre quand le FM-1 est branché ; ./installer.sh --retirer pour l'enlever)"
    ;;
*) echo "usage : installer.sh [--retirer | --dev <dossier>]" >&2; exit 2;;
esac
