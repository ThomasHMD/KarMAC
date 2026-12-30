# Third-party licences

KarMAC is GPL-3.0-only. This page lists what it contains that was written by others. The upstream inventory is [`ihm/jumeau/LICENSING-KARMA.md`](ihm/jumeau/LICENSING-KARMA.md), an unmodified copy of KARMA 3.2's `LICENSING.md`.

## KARMA and what it is built on (inside `ihm/jumeau/karma.wasm` and `karma-3.2.wasm`)

- **Source:** <https://github.com/eatyourgreensstudio-dotcom/karma-fm1>. `karma.wasm` is built from tag `v3.1.6` (commit `1d67ab9`), `karma-3.2.wasm` from tag `v3.2` (commit `0856dd0`) plus the changes of my pull request, commit `59de3ff` of the branch `songs-over-usb` of <https://github.com/ThomasHMD/karma-fm1>. KARMA is by Ariel Muchnik, a fork of SLOOP (isod89), based on Felucca (Leo Kuroshita, Hügelton Instruments).
- **Licence:** GPL-3.0-only ([`ihm/jumeau/LICENSE`](ihm/jumeau/LICENSE)).
- **Changes:** [`ihm/jumeau/compiler.sh`](ihm/jumeau/compiler.sh) changes one line of `firmware/src/eng_prism.c`, on a copy of the sources, so that the FOLD model does not crash the simulator. Nothing else is changed. [`ihm/jumeau/karma_jumeau.c`](ihm/jumeau/karma_jumeau.c) compiles the sources to WebAssembly, with memory in place of the flash and buffers in place of USB.

| What | Author | Licence |
| --- | --- | --- |
| TB-303 engine and line generator, from X0X | Charles Vestal (Open303: Robin Schmidt) | GPL-3.0 (Open303: MIT) |
| Juno-106 style engine, from FM-106 | PatttF | GPL-3.0 |
| Drum voices and transient samples, from the LXR-02 firmware | Erica Synths | GPL-3.0-only, with the section 7 terms in [`LXR-NOTICE.md`](ihm/jumeau/LICENSES/LXR-NOTICE.md) |
| Drum maps, from Grids | Emilie Gillet | GPL-3.0-or-later |
| Plaits, Elements, Clouds, stmlib | Emilie Gillet | MIT (below) |
| String and modal models, from DaisySP and Rings | Electrosmith, Emilie Gillet | MIT (below) |
| Song harmony and USB stems, from JIANT FM | Juan Ignacio Antonucci | GPL-3.0-only |
| Vocoder and SAMPLE engine (3.2 only), from MANTRA according to the comments in KARMA's sources | as in KARMA's sources | GPL-3.0-only (file headers) |
| Instrument and drum samples (VSCO-2 CE, VCSL, Sonic Pi) | Versilian Studios and others | CC0 1.0 |

[`LICENSING-KARMA.md`](ihm/jumeau/LICENSING-KARMA.md) and [`ihm/jumeau/LICENSES/`](ihm/jumeau/LICENSES) are KARMA 3.2's copies. They also cover code that is not compiled into these binaries, among which the Bluetooth stack (Apache-2.0, BSD-2-Clause, MPL-2.0), the msfa FM engine, the screen reader protocol and the second core worker. The assets that are **not** under the GPL (an icon atlas, a panel picture and a drum sample pack by Hügelton Instruments) are not included: no icon atlas data is found in either binary.

## Toolchain runtime (inside the two `.wasm` files)

The binaries are linked by `zig` with parts of its bundled C and C++ runtime: LLVM libc++ (Apache-2.0 with LLVM exception), wasi-libc and musl (MIT and permissive licences). See <https://github.com/WebAssembly/wasi-libc> and <https://libcxx.llvm.org/>.

## Fonts

| Font | Files | Licence |
| --- | --- | --- |
| Terminus, converted to TrueType by KARMA's tools, (C) 2020 Dimitar Toshkov Zhekov | `ihm/polices/terminus.ttf` | SIL OFL 1.1 ([text](ihm/polices/Terminus-LICENSE.txt)) |
| Fukiai icon font, (C) 2026 Hügelton Instruments | `ihm/polices/fukiai.ttf` | MIT ([text](ihm/polices/FUKIAI-LICENSE.txt)) |

## MIT notice

Applies to the parts marked MIT above, with these copyright lines:

Copyright 2012 to 2021 Emilie Gillet.
Copyright (c) 2020 Electrosmith, Corp, Emilie Gillet.
Open303: Copyright (c) Robin Schmidt.

```
Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in
all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
THE SOFTWARE.
```
