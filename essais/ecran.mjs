// Essai de l'écran dans un Chromium sans tête, contre le jumeau. Sans npm : serveur HTTP de Node et CDP par son
// WebSocket. Jamais la vraie machine.
//
//   node essais/ecran.mjs                      tout l'essai
//   node essais/ecran.mjs --captures <dossier> les captures seules (pistes 1 Acid et Juno, 2, 3, 4 ; quatre tailles)
//
// FM1_SAUVEGARDE : la sauvegarde chargée dans le jumeau (défaut : essais/reference.json, si elle est là).
// CHROMIUM : le navigateur (défaut : le Chromium de Playwright).
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { readFile, mkdir, writeFile, readdir, mkdtemp, rm } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { tmpdir, homedir } from 'node:os';
import { join, extname, normalize, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { WASM } from './wasm.mjs';

const RACINE = join(dirname(fileURLToPath(import.meta.url)), '..', 'ihm');
const REFERENCE = process.env.FM1_SAUVEGARDE ?? fileURLToPath(new URL('reference.json', import.meta.url));
export const TAILLES = [[1280, 800], [1440, 900], [1920, 1080], [2560, 1280], [2560, 1370], [2560, 1440], [3440, 1440]];
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.wasm': 'application/wasm', '.ttf': 'font/ttf', '.svg': 'image/svg+xml' };
const dormir = (ms) => new Promise((r) => setTimeout(r, ms));

export async function serveur() {
  const s = createServer(async (req, res) => {
    const chemin = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    try {
      const fichier = chemin === '/reference.json' ? REFERENCE : chemin === '/jumeau/karma.wasm' ? WASM : join(RACINE, normalize(chemin === '/' ? 'index.html' : chemin));
      const corps = await readFile(fichier);
      res.writeHead(200, { 'content-type': TYPES[extname(fichier)] ?? 'application/octet-stream', 'cache-control': 'no-store' });
      res.end(corps);
    } catch {
      res.writeHead(404);
      res.end();
    }
  });
  await new Promise((r) => s.listen(0, '127.0.0.1', r));
  return { url: `http://127.0.0.1:${s.address().port}/`, fermer: () => s.close() };
}

async function chromium() {
  if (process.env.CHROMIUM) return process.env.CHROMIUM;
  const cache = join(homedir(), 'Library/Caches/ms-playwright');
  const dossiers = (await readdir(cache)).filter((d) => d.startsWith('chromium_headless_shell-')).sort((a, b) => Number(b.split('-')[1]) - Number(a.split('-')[1]));
  for (const d of dossiers) {
    const c = join(cache, d, 'chrome-headless-shell-mac-arm64/chrome-headless-shell');
    if (existsSync(c)) return c;
  }
  throw new Error('Chromium introuvable : poser CHROMIUM');
}

export async function navigateur() {
  const profil = await mkdtemp(join(tmpdir(), 'fm1-essai-'));
  const enfant = spawn(await chromium(), ['--headless', '--remote-debugging-port=0', `--user-data-dir=${profil}`, '--no-first-run', '--mute-audio', '--hide-scrollbars', 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
  const adresse = await new Promise((resolve, reject) => {
    let texte = '';
    enfant.stderr.on('data', (d) => { texte += d; const m = /DevTools listening on (ws:\S+)/.exec(texte); if (m) resolve(m[1]); });
    enfant.on('exit', () => reject(new Error(`Chromium s’est arrêté : ${texte.slice(-400)}`)));
  });
  // même si l'essai lève, le navigateur ne survit pas au script
  process.once('exit', () => enfant.kill());
  const ws = new WebSocket(adresse);
  await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
  let n = 0;
  const attentes = new Map();
  const ecouteurs = [];
  ws.onmessage = ({ data }) => {
    const m = JSON.parse(data);
    if (m.id) {
      const a = attentes.get(m.id);
      attentes.delete(m.id);
      if (m.error) a.reject(new Error(m.error.message));
      else a.resolve(m.result);
    } else ecouteurs.forEach((f) => f(m));
  };
  const envoyer = (method, params = {}, sessionId) => new Promise((resolve, reject) => {
    attentes.set(++n, { resolve, reject });
    ws.send(JSON.stringify({ id: n, method, params, sessionId }));
  });
  return {
    async page(largeur = 1440, hauteur = 900) {
      const { targetId } = await envoyer('Target.createTarget', { url: 'about:blank' });
      const { sessionId } = await envoyer('Target.attachToTarget', { targetId, flatten: true });
      const p = (method, params) => envoyer(method, params, sessionId);
      const erreurs = [];
      const avertissements = [];
      ecouteurs.push((m) => {
        if (m.sessionId !== sessionId) return;
        if (m.method === 'Runtime.exceptionThrown') erreurs.push(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text);
        if (m.method === 'Runtime.consoleAPICalled' && ['error', 'warning'].includes(m.params.type)) {
          const t = m.params.args.map((a) => a.value ?? a.description ?? '').join(' ');
          (m.params.type === 'error' ? erreurs : avertissements).push(t);
        }
        if (m.method === 'Log.entryAdded' && m.params.entry.level === 'error') erreurs.push(`${m.params.entry.text} ${m.params.entry.url ?? ''}`);
      });
      await p('Runtime.enable');
      await p('Log.enable');
      await p('Page.enable');
      const taille = (l, h) => p('Emulation.setDeviceMetricsOverride', { width: l, height: h, deviceScaleFactor: 1, mobile: false });
      await taille(largeur, hauteur);
      const js = async (expression) => {
        // La page retient la promesse (sinon « Promise was collected » si plus rien ne la tient) et une attente sans
        // fin dit où elle est au lieu de disparaître.
        const gardee = `(() => { const p = Promise.race([(async () => { ${expression} })(), new Promise((_, r) => setTimeout(() => r(new Error('attente sans fin')), 60000))]); (window.__essais ??= []).push(p); return p; })()`;
        const r = await p('Runtime.evaluate', { expression: gardee, awaitPromise: true, returnByValue: true })
          .catch((e) => { throw new Error(`${e.message} : ${expression.trim().slice(0, 400)}`); });
        if (r.exceptionDetails) throw new Error(`${r.exceptionDetails.exception?.description ?? r.exceptionDetails.text} : ${expression.slice(-300)}`);
        return r.result.value;
      };
      return {
        p, js, erreurs, avertissements, taille,
        async aller(url, delai = 40000) {
          await p('Page.navigate', { url });
          const fin = Date.now() + delai;
          while (Date.now() < fin) {
            await dormir(150);
            if (await js('return window.pretPourCapture === true').catch(() => false)) return;
          }
          throw new Error(`pas prêt : ${erreurs.join(' | ')}`);
        },
        async capture(fichier) {
          const { data } = await p('Page.captureScreenshot', { format: 'png' });
          await writeFile(fichier, Buffer.from(data, 'base64'));
        },
        souris: (type, x, y, extra = {}) => p('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1, ...extra }),
        touche: async (key, code = key, modifiers = 0, keyCode = 0) => {
          await p('Input.dispatchKeyEvent', { type: 'keyDown', key, code, modifiers, windowsVirtualKeyCode: keyCode });
          await p('Input.dispatchKeyEvent', { type: 'keyUp', key, code, modifiers, windowsVirtualKeyCode: keyCode });
        },
      };
    },
    async fermer() {
      await envoyer('Browser.close').catch(() => {});
      enfant.kill();
      await rm(profil, { recursive: true, force: true }).catch(() => {});
    },
  };
}

export const adresse = (base, requete = '') => `${base}index.html?jumeau${existsSync(REFERENCE) ? '&sauvegarde=/reference.json' : ''}${requete}`;

// Choisir une piste (et, pour la piste 1, son moteur).
export const preparer = async (page, piste, moteur) => {
  await page.js(`
    const { ctx } = window.fm1;
    ctx.choix.choisirPiste(${piste - 1});
    await ctx.karma.vider();
    ${moteur ? `const m = ctx.karma.etat.machine.moteurs.indexOf('${moteur}');
    if (ctx.karma.etat.pistes[${piste - 1}].moteur !== m) { await ctx.karma.choisirSon(${piste - 1}, m, 0); await ctx.karma.vider(); }` : ''}
    await new Promise((r) => setTimeout(r, 350));
  `);
};

export const VUES = [['piste1-acid', 1, 'ACID'], ['piste1-juno', 1, 'JUNO'], ['piste2', 2], ['piste3', 3], ['piste4', 4]];

async function captures(dossier) {
  await mkdir(dossier, { recursive: true });
  const srv = await serveur();
  const nav = await navigateur();
  try {
    for (const [l, h] of TAILLES) {
      const page = await nav.page(l, h);
      await page.aller(adresse(srv.url));
      for (const [nom, piste, moteur] of VUES) {
        await preparer(page, piste, moteur);
        await page.capture(join(dossier, `${l}x${h}-${nom}.png`));
      }
      if (page.erreurs.length) console.log(`${l}x${h} erreurs :`, page.erreurs.slice(0, 6));
      if (page.avertissements.length) console.log(`${l}x${h} avertissements :`, page.avertissements.slice(0, 4));
      console.log(`${l}x${h} : ${VUES.length} captures`);
    }
  } finally {
    await nav.fermer();
    srv.fermer();
  }
}

/* ---------------------------------------------------------------- l'essai */

async function essai() {
  const { essayer } = await import('./ecran-controles.mjs');
  await essayer();
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const i = process.argv.indexOf('--captures');
  // pas d'await au premier niveau : ecran-controles.mjs importe ce module
  (i > 0 ? captures(process.argv[i + 1]) : essai()).catch((e) => { console.error(e); process.exitCode = 1; });
}
