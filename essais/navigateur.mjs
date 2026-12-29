// Chromium sans tête piloté par CDP, sans dépendance : un petit serveur de ihm/ et le WebSocket de Node.
// Utilisé par composants.mjs ; en ligne de commande : node essais/navigateur.mjs <capture.png> [largeur hauteur]
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { readFile, writeFile, mkdtemp, rm } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { WASM } from './wasm.mjs';

const ICI = fileURLToPath(new URL('.', import.meta.url));
const IHM = join(ICI, '../ihm');
export const REFERENCE = process.env.FM1_SAUVEGARDE
  ?? join(ICI, 'reference.json');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.wasm': 'application/wasm', '.ttf': 'font/ttf', '.json': 'application/json' };

const attendre = (ms) => new Promise((r) => setTimeout(r, ms));

export async function ouvrir({ largeur = 1440, hauteur = 900, requete = '' } = {}) {
  const serveur = createServer(async (q, r) => {
    const chemin = decodeURIComponent(new URL(q.url, 'http://x').pathname);
    try {
      const fichier = chemin === '/reference.json' ? REFERENCE : chemin === '/jumeau/karma.wasm' ? WASM : join(IHM, normalize(chemin === '/' ? 'index.html' : chemin));
      const corps = await readFile(fichier);
      r.writeHead(200, { 'content-type': TYPES[extname(fichier)] ?? 'application/octet-stream', 'cache-control': 'no-store' });
      r.end(corps);
    } catch { r.writeHead(404); r.end(); }
  });
  await new Promise((r) => serveur.listen(0, '127.0.0.1', r));
  const chromium = process.env.CHROMIUM ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
  const profil = await mkdtemp(join(tmpdir(), 'fm1-essai-'));
  const nav = spawn(chromium, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profil}`, '--no-first-run',
    '--mute-audio', `--window-size=${largeur},${hauteur}`, 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
  const port = await new Promise((resoudre, rejeter) => {
    let sortie = '';
    const delai = setTimeout(() => { nav.kill(); serveur.close(); rejeter(new Error('Chromium muet')); }, 20000);
    nav.stderr.on('data', (d) => {
      sortie += d;
      const m = /DevTools listening on ws:\/\/127\.0\.0\.1:(\d+)\//.exec(sortie);
      if (m) { clearTimeout(delai); resoudre(m[1]); }
    });
  });
  const cibles = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
  const ws = new WebSocket(cibles.find((c) => c.type === 'page').webSocketDebuggerUrl);
  await new Promise((r, x) => { ws.addEventListener('open', r, { once: true }); ws.addEventListener('error', x, { once: true }); });
  let n = 0;
  const attentes = new Map();
  const erreurs = [];
  ws.addEventListener('message', ({ data }) => {
    const msg = JSON.parse(data);
    if (msg.id) {
      const a = attentes.get(msg.id);
      attentes.delete(msg.id);
      if (msg.error) a?.reject(new Error(msg.error.message)); else a?.resolve(msg.result);
    } else if (msg.method === 'Runtime.exceptionThrown') {
      erreurs.push(msg.params.exceptionDetails.exception?.description ?? msg.params.exceptionDetails.text);
    } else if (msg.method === 'Runtime.consoleAPICalled' && ['error', 'warning'].includes(msg.params.type)) {
      erreurs.push(`${msg.params.type} : ${msg.params.args.map((a) => a.description ?? a.value).join(' ')}`);
    }
  });
  const cdp = (method, params = {}) => new Promise((resolve, reject) => {
    attentes.set(++n, { resolve, reject });
    ws.send(JSON.stringify({ id: n, method, params }));
  });
  await cdp('Runtime.enable');
  await cdp('Page.enable');

  const page = {
    erreurs, cdp,
    // Évalue une fonction (ou une expression) dans la page et rend sa valeur.
    async eval(f, ...args) {
      const expression = typeof f === 'function' ? `(${f})(...${JSON.stringify(args)})` : f;
      const r = await cdp('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
      return r.result.value;
    },
    async jusqua(f, ms = 20000, ...args) {
      const fin = Date.now() + ms;
      for (;;) {
        const v = await page.eval(f, ...args);
        if (v) return v;
        if (Date.now() > fin) throw new Error(`attente dépassée : ${f}`);
        await attendre(50);
      }
    },
    async taille(l, h) {
      await cdp('Emulation.setDeviceMetricsOverride', { width: l, height: h, deviceScaleFactor: 1, mobile: false });
      await attendre(350);
    },
    async aller(q = requete) {
      await cdp('Page.navigate', { url: `http://127.0.0.1:${serveur.address().port}/index.html${q}` });
      await page.jusqua(() => window.pretPourCapture === true);
    },
    async capture(fichier) {
      const { data } = await cdp('Page.captureScreenshot', { format: 'png' });
      await writeFile(fichier, Buffer.from(data, 'base64'));
    },
    // Centre d'un élément, puis vrais événements de souris.
    centre: (selecteur) => page.eval((s) => {
      const r = document.querySelector(s)?.getBoundingClientRect();
      return r && r.width ? { x: r.x + r.width / 2, y: r.y + r.height / 2 } : null;
    }, selecteur),
    souris: (type, { x, y }, extra = {}) => cdp('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons: type === 'mouseReleased' ? 0 : extra.button === 'right' ? 2 : 1, clickCount: 1, ...extra }),
    async clic(selecteur, extra = {}) {
      const p = await page.centre(selecteur);
      if (!p) throw new Error(`introuvable : ${selecteur}`);
      await page.souris('mouseMoved', p, { buttons: 0, button: 'none' });
      await page.souris('mousePressed', p, extra);
      await page.souris('mouseReleased', p, extra);
      await attendre(30);
    },
    async glisser(de, vers, pas = 6) {
      await page.souris('mouseMoved', de, { buttons: 0, button: 'none' });
      await page.souris('mousePressed', de);
      for (let i = 1; i <= pas; i++) await page.souris('mouseMoved', { x: de.x + ((vers.x - de.x) * i) / pas, y: de.y + ((vers.y - de.y) * i) / pas });
      await page.souris('mouseReleased', vers);
      await attendre(60);
    },
    async touche(type, { key, code, modifiers = 0, texte }) {
      const vk = { Tab: 9, Enter: 13, Escape: 27, ' ': 32, ArrowLeft: 37, ArrowUp: 38, ArrowRight: 39, ArrowDown: 40, Delete: 46, Home: 36, End: 35 }[key] ?? key.toUpperCase().charCodeAt(0);
      await cdp('Input.dispatchKeyEvent', { type, key, code: code ?? key, modifiers, windowsVirtualKeyCode: vk, ...(texte && type === 'keyDown' ? { text: texte } : {}) });
    },
    async frapper(key, opts = {}) {
      await page.touche('keyDown', { key, ...opts });
      await page.touche('keyUp', { key, ...opts });
      await attendre(30);
    },
    async fermer() {
      ws.close();
      nav.kill();
      await new Promise((r) => (nav.exitCode === null ? nav.once('exit', r) : r()));
      serveur.closeAllConnections();
      serveur.close();
      await rm(profil, { recursive: true, force: true });
    },
  };
  await page.taille(largeur, hauteur);
  return page;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [sortie, l = 1440, h = 900, q = '?jumeau&sauvegarde=/reference.json', script] = process.argv.slice(2);
  const page = await ouvrir({ largeur: Number(l), hauteur: Number(h) });
  try {
    await page.aller(q);
    if (script) console.log(await page.eval(await readFile(script, 'utf8')));
    await attendre(1200);
    await page.capture(sortie);
  } finally {
    console.log(page.erreurs.join('\n'));
    await page.fermer();
  }
}
