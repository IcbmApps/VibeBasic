// Makes the Windows installer's pictures (src-tauri/installer/): the sidebar of the Welcome and Finish pages (164 x 314)
// and the header of the other pages (150 x 57), as the 24-bit BMP files NSIS wants. They show the VibeBasic wordmark and
// blocks (the splash and the New Project banner) and the AI window's robot, drawn by src/ai/aiAnimation.ts itself.
//
//   node scripts/installer-art.mjs
//
// Needs Microsoft Edge (it takes the pictures, headless) and Python with Pillow (it writes the BMP files).
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { JSDOM } from 'jsdom';
import { createServer } from 'vite';

const root = resolve(import.meta.dirname, '..');
const out = join(root, 'src-tauri', 'installer');
const edge = ['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe'].find(existsSync);
if (!edge) throw new Error('Microsoft Edge was not found.');

// the robot's scene as the AI window draws it, 166 px tall (its row in the dialog has room for that)
const dom = new JSDOM('<!DOCTYPE html><body></body>', { pretendToBeVisual: true });
const win = dom.window;
Object.defineProperty(win.HTMLElement.prototype, 'clientHeight', { get: () => 170 });
// as a real one, it reports the size after the scene's first layout
win.ResizeObserver = class { constructor(cb) { this.cb = cb; } observe() { setTimeout(() => this.cb(), 0); } disconnect() {} };
const vite = await createServer({ root, logLevel: 'error', server: { middlewareMode: true } });
let scene;
try {
  const { createAiAnimation } = await vite.ssrLoadModule('/src/ai/aiAnimation.ts');
  const anim = createAiAnimation(win.document);
  win.document.body.append(anim.el);
  await new Promise(r => setTimeout(r, 1500));   // a few frames, so the eyes are drawn
  scene = anim.el.querySelector('svg').outerHTML.replace(/ style="[^"]*"/, '').replace(/ width="\d+" height="\d+"/, '');
  anim.dispose();
} finally { await vite.close(); }
/** The scene, cut to `viewBox`, placed at x, y in w x h. */
const sceneAt = (x, y, w, h, viewBox) => scene.replace('<svg ', `<svg x="${x}" y="${y}" width="${w}" height="${h}" preserveAspectRatio="xMidYMax slice" `)
  .replace(/viewBox="[^"]*"/, `viewBox="${viewBox}"`);

// the colours and blocks of the splash and the New Project banner
const defs = `<defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#dbe5f7"/></linearGradient>
<linearGradient id="w" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2f56d8"/><stop offset="1" stop-color="#0a1d7a"/></linearGradient>
<linearGradient id="b" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#9cc4ff"/><stop offset="1" stop-color="#4f86f0"/></linearGradient>
<linearGradient id="p" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#d5b8ff"/><stop offset="1" stop-color="#9a6af0"/></linearGradient>
<linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff0a8"/><stop offset="1" stop-color="#f5c43a"/></linearGradient></defs>`;
const blocks = `<polygon points="190,36 231.6,60 190,84 148.4,60" fill="url(#b)"/><polygon points="148.4,60 190,84 190,132 148.4,108" fill="#2a5fd6"/><polygon points="190,84 231.6,60 231.6,108 190,132" fill="#c9d3e3"/>
<polygon points="146,92 187.6,116 146,140 104.4,116" fill="url(#p)"/><polygon points="104.4,116 146,140 146,188 104.4,164" fill="#7a45d8"/><polygon points="146,140 187.6,116 187.6,164 146,188" fill="#9563ea"/>
<circle cx="146" cy="104" r="16" fill="#ff8a2a"/>
<polygon points="234,92 275.6,116 234,140 192.4,116" fill="url(#g)"/><polygon points="192.4,116 234,140 234,188 192.4,164" fill="#e9a514"/><polygon points="234,140 275.6,116 275.6,164 234,188" fill="#f5bb2a"/>`;
const spark = (x, y, s) => `<path transform="translate(${x} ${y}) scale(${s})" d="M0 -10 Q2 -2 9 0 Q2 2 0 10 Q-2 2 -9 0 Q-2 -2 0 -10 Z" fill="#fff4b0" stroke="#e9b818" stroke-width="0.8"/>`;

const pictures = {
  // the wordmark and blocks above, the robot at twice its size on its desktop below
  sidebar: [164, 314, `${defs}<rect width="164" height="314" fill="url(#bg)"/>
<text x="14" y="36" font-family="Arial, Helvetica, sans-serif" font-size="22" fill="#3b3b3b">Vibe</text>
<text x="11" y="70" font-family="'Arial Black', Arial, sans-serif" font-weight="900" font-size="34" fill="url(#w)" letter-spacing="-1">Basic</text>
<g transform="translate(68 61) scale(0.3)">${blocks}</g>${spark(146, 22, 0.9)}${spark(32, 96, 0.55)}
${sceneAt(0, 122, 164, 192, '-1 70 82 96')}`],
  // the wordmark, and the robot's head and shoulders
  header: [150, 57, `${defs}<rect width="150" height="57" fill="url(#bg)"/>
<text x="6" y="22" font-family="Arial, Helvetica, sans-serif" font-size="15" fill="#3b3b3b">Vibe</text>
<text x="4" y="45" font-family="'Arial Black', Arial, sans-serif" font-weight="900" font-size="22" fill="url(#w)" letter-spacing="-1">Basic</text>
${sceneAt(90, 1, 58, 55, '4 76 58 55')}`],
};

mkdirSync(out, { recursive: true });
const tmp = mkdtempSync(join(tmpdir(), 'vb-installer-art-'));
try {
  for (const [name, [w, h, body]] of Object.entries(pictures)) {
    const html = join(tmp, `${name}.html`), png = join(tmp, `${name}.png`);
    writeFileSync(html, `<!DOCTYPE html><html><body style="margin:0;overflow:hidden"><svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" style="display:block">${body}</svg></body></html>`);
    execFileSync(edge, ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--force-device-scale-factor=1', `--window-size=${Math.max(w, 400)},${Math.max(h, 400)}`,   // Edge will not go smaller; the picture is cut to size below
      '--no-first-run', `--user-data-dir=${join(tmp, `edge-${name}`)}`, `--screenshot=${png}`, pathToFileURL(html).href], { stdio: 'ignore' });
    // msedge.exe hands the work to another process and returns at once: the picture comes a moment later
    for (let t = 0; !existsSync(png) || statSync(png).size === 0; t += 250) {
      if (t > 30000) throw new Error(`Edge made no picture for ${name}.`);
      await new Promise(r => setTimeout(r, 250));
    }
    await new Promise(r => setTimeout(r, 500));   // written in full
    // NSIS takes BMP only: 24-bit, cut to the exact size
    execFileSync('python', ['-c', 'import sys; from PIL import Image; Image.open(sys.argv[1]).convert("RGB").crop((0, 0, int(sys.argv[3]), int(sys.argv[4]))).save(sys.argv[2])',
      png, join(out, `${name}.bmp`), String(w), String(h)]);
    console.log(`src-tauri/installer/${name}.bmp (${w} x ${h})`);
  }
} finally {
  // Edge may still hold its profile for a moment; a temp folder left behind does no harm
  try { rmSync(tmp, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 }); } catch { /* left for the system to clear */ }
}
