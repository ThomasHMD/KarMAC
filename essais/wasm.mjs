// SPDX-License-Identifier: GPL-3.0-only
// Le jumeau des essais : KARMA_WASM=<fichier.wasm> fait tourner une autre version de KARMA (ihm/jumeau/compiler.sh),
// sans rien changer à celui de l'appli.
import { fileURLToPath } from 'node:url';

export const WASM = process.env.KARMA_WASM || fileURLToPath(new URL('../ihm/jumeau/karma.wasm', import.meta.url));

// Un KARMA qui ouvre ses places SONG à l'appli (commande 95), pour les essais des trois places.
export const SONGS = process.env.KARMA_SONGS || fileURLToPath(new URL('../ihm/jumeau/karma-3.2.wasm', import.meta.url));
