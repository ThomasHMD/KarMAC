// SPDX-License-Identifier: GPL-3.0-only
// Le jumeau des essais : KARMA_WASM=<fichier.wasm> fait tourner une autre version de KARMA (ihm/jumeau/compiler.sh),
// sans rien changer à celui de l'appli.
import { fileURLToPath } from 'node:url';

export const WASM = process.env.KARMA_WASM || fileURLToPath(new URL('../ihm/jumeau/karma.wasm', import.meta.url));
