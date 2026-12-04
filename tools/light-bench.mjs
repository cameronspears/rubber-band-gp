// Light bench: how far the game's lighting is from physically exact light, shot by shot.
//
//   node tools/light-bench.mjs [seed ...] [--spp 256] [--size 960x540]      default seed m-204
//
// For each seed it builds the circuit in real Chrome, freezes the race at the start, and renders 5 fixed shots
// (chase view, under a bridge, a bridge from the side, an open straight, aerial) twice: once with the game's own
// lighting, once with a path tracer (three-gpu-pathtracer on WebGPU) given the same geometry, sun and sky. Both go
// through the game's finishing pass, every surface plain (one colour per material), so only the light transport
// differs. See tools/light-bench-page.js.
//
// Scores, per shot:
//   FLIP    NVIDIA's perceptual difference (0 = identical, 1 = as different as can be), mean over the image
//   stops   brightness error by which way the surface faces: up (roads, grass), wall, down (bridge decks, roofs).
//           median is the bias (+ = game too bright), |mean| the typical size. 1 stop = twice as bright.
// Images land in tools/light-bench-out/<seed>/<shot>.png: game | reference | error (red too bright, blue too dark,
// full colour at 2 stops).
//
// First run fetches three r187, three-gpu-pathtracer and NVIDIA's flip-evaluator into the temp folder.
import { spawn, spawnSync } from 'node:child_process';
import { createServer } from 'node:http';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { extname, join } from 'node:path';
const ROOT = new URL('..', import.meta.url).pathname, TMP = tmpdir(), OUT = join(ROOT, 'tools/light-bench-out');
const args = process.argv.slice(2), opt = (k, d) => { const i = args.indexOf(k); return i < 0 ? d : args.splice(i, 2)[1]; };
const EVAL = opt('--eval', null), SPP = +opt('--spp', 256), [CW, CH] = opt('--size', '960x540').split('x').map(Number), seeds = args.length ? args : ['m-204'];

// Tools, once: the path tracer bundled into one module (one copy of three), and a Python with FLIP.
const PT = join(TMP, 'lb-pt'), BUNDLE = join(PT, 'pt.js'), PY = join(TMP, 'lb-venv/bin/python');
const run = (cmd, a, cwd) => { const r = spawnSync(cmd, a, { cwd, stdio: 'inherit' }); if (r.status) throw new Error(cmd + ' ' + a.join(' ') + ' failed'); };
if (!existsSync(BUNDLE)) {
  console.log('Fetching the path tracer (once)...'); mkdirSync(PT, { recursive: true });
  writeFileSync(join(PT, 'package.json'), '{"private":true}');
  writeFileSync(join(PT, 'entry.js'), "export * as T from 'three/webgpu';\nexport { WebGPUPathTracer } from 'three-gpu-pathtracer/webgpu';\n");
  run('npm', ['install', '--no-audit', '--no-fund', 'three@0.187.0', 'three-gpu-pathtracer@0.0.28', 'three-mesh-bvh@0.9.18', 'esbuild'], PT);
  run('npx', ['esbuild', 'entry.js', '--bundle', '--format=esm', '--outfile=pt.js', '--external:@pmndrs/upscaler', '--external:oidn-webgpu', '--external:xatlas-web', '--log-level=warning'], PT);
}
if (!existsSync(PY)) { console.log('Installing FLIP (once)...'); run('python3', ['-m', 'venv', join(TMP, 'lb-venv')]); run(PY, ['-m', 'pip', 'install', '-q', 'flip-evaluator', 'pillow', 'numpy']); }

// Serve the game and the bundle.
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.bin': 'application/octet-stream' };
const server = createServer((q, r) => {
  const p = decodeURIComponent(q.url.split(/[?#]/)[0]), f = p === '/__lb/pt.js' ? BUNDLE : join(ROOT, p === '/' ? 'index.html' : p);
  if (!f.startsWith(ROOT) && f !== BUNDLE || !existsSync(f)) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': TYPES[extname(f)] || 'application/octet-stream' }); r.end(readFileSync(f));
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const URL0 = `http://127.0.0.1:${server.address().port}/`;

// Chrome over the DevTools protocol (as tools/frame-bench.mjs).
const PORT = 9334, dir = mkdtempSync(TMP + '/lb-');
const chrome = spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', [`--remote-debugging-port=${PORT}`, `--user-data-dir=${dir}`,
  `--window-size=${CW + 40},${CH + 200}`, '--no-first-run', '--no-default-browser-check', '--disable-background-timer-throttling',
  '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows', '--enable-unsafe-webgpu', 'about:blank'], { stdio: 'ignore' });
const quit = code => { chrome.kill(); server.close(); process.exit(code); };
process.on('uncaughtException', e => { console.error(e); quit(1); });
const sleep = ms => new Promise(r => setTimeout(r, ms));
let ws, id = 0; const pend = new Map();
for (let i = 0; i < 50 && !ws; i++) { await sleep(200); try { const t = (await (await fetch(`http://127.0.0.1:${PORT}/json`)).json()).find(t => t.type === 'page'); if (t) ws = new WebSocket(t.webSocketDebuggerUrl); } catch {} }
await new Promise(r => ws.onopen = r);
ws.onmessage = e => { const m = JSON.parse(e.data); if (pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); }
  if (m.method === 'Runtime.exceptionThrown') console.log('  page error:', m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
  if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') console.log('  console error:', m.params.args.map(a => a.value ?? a.description).join(' ').slice(0, 400)); };
const send = (method, params = {}) => new Promise(r => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async expr => { const m = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
  if (m.error) throw new Error('page: ' + m.error.message);   // e.g. the tab crashed
  if (m.result.exceptionDetails) throw new Error(m.result.exceptionDetails.exception?.description || JSON.stringify(m.result.exceptionDetails)); return m.result.result.value; };
const until = async (expr, ms) => { const end = Date.now() + ms; while (Date.now() < end) { if (await ev(expr)) return; await sleep(250); } throw new Error('timed out: ' + expr); };
await send('Runtime.enable');
await send('Emulation.setDeviceMetricsOverride', { width: CW, height: CH, deviceScaleFactor: 1, mobile: false });
const PAGE = readFileSync(new URL('light-bench-page.js', import.meta.url), 'utf8');

// FLIP on the game image against the reference.
const flip = (refPng, testPng) => { const r = spawnSync(PY, ['-I', '-c', `import sys, flip_evaluator as f
_, m, _ = f.evaluate(sys.argv[1], sys.argv[2], "LDR"); print(m)`, refPng, testPng], { encoding: 'utf8' });
  return r.status ? NaN : +r.stdout.trim(); };
const sideBySide = (files, out) => spawnSync(PY, ['-I', '-c', `import sys
from PIL import Image
ims = [Image.open(p).convert('RGB') for p in sys.argv[2:]]; w, h = ims[0].size
o = Image.new('RGB', (w * len(ims) + 8 * (len(ims) - 1), h), 'white')
for i, im in enumerate(ims): o.paste(im, (i * (w + 8), 0))
o.save(sys.argv[1])`, out, ...files]);

const fmt = s => s ? `${(s.median >= 0 ? '+' : '') + s.median.toFixed(2)} / ${s.meanAbs.toFixed(2)}`.padEnd(14) + `${(s.share * 100).toFixed(0)}%`.padStart(4) : '-'.padEnd(18);
const all = [];
for (const seed of seeds) {
  await send('Page.navigate', { url: 'about:blank' }); await sleep(300);
  await send('Page.navigate', { url: `${URL0}#${seed}` }); await sleep(1500);
  await until(`typeof phase !== 'undefined' && phase === 'pick'`, 60000); await sleep(1500);
  await ev(`document.getElementById('dropBtn').click()`); await until(`phase === 'track'`, 180000); await sleep(500);
  await ev(`document.getElementById('raceBtn').click()`); await until(`phase === 'racing'`, 60000); await sleep(1500);
  const setup = await ev(PAGE);
  const { info, track } = setup;
  console.log(`\n${seed}: ${track.name} (${track.venue}), ${track.bridges} bridge(s). ${info.W}x${info.H}, ${SPP} samples per pixel.`);
  console.log(`  compared: ${info.meshes} meshes, ${(info.tris / 1e6).toFixed(2)} M triangles, ${info.materials} materials; BVH ${(info.buildMs / 1000).toFixed(1)} s`);
  console.log(`  hidden in both (unlit, see-through or cut-out): ${Object.entries(info.skipped).map(([k, n]) => n > 1 ? `${k} (${n})` : k).join(', ')}`);
  console.log('  shot              FLIP    up: bias/|err| share   wall              down              trace');
  if (EVAL) { mkdirSync(OUT, { recursive: true }); writeFileSync(join(OUT, 'eval.json'), JSON.stringify(await ev(readFileSync(EVAL, 'utf8')))); console.log('  eval result: ' + join(OUT, 'eval.json')); continue; }
  const dirOut = join(OUT, seed); mkdirSync(dirOut, { recursive: true });
  for (let k = 0; k < setup.shots.length; k++) {
    const r = await ev(`LB.shot({ ...LB.shots[${k}], spp: ${SPP} })`), name = setup.shots[k];
    const f = n => join(dirOut, `${name}-${n}.png`);
    for (const n of ['game', 'ref', 'err']) writeFileSync(f(n), Buffer.from(r[n], 'base64'));
    const score = flip(f('ref'), f('game')); sideBySide([f('game'), f('ref'), f('err')], join(dirOut, `${name}.png`));
    all.push({ seed, shot: name, flip: score, ...r.stats, traceMs: r.traceMs });
    console.log(`  ${name.padEnd(16)}${score.toFixed(3).padStart(6)}   ${fmt(r.stats.up)}  ${fmt(r.stats.wall)}  ${fmt(r.stats.down)}  ${(r.traceMs / 1000).toFixed(0)} s`);
  }
}
const mean = a => a.reduce((s, v) => s + v, 0) / a.length;
console.log(`\nMean FLIP over ${all.length} shots: ${mean(all.map(a => a.flip)).toFixed(3)}`);
for (const c of ['up', 'wall', 'down']) { const v = all.filter(a => a[c]); if (v.length) console.log(`  ${c.padEnd(5)} bias ${mean(v.map(a => a[c].median)).toFixed(2)} stops, typical error ${mean(v.map(a => a[c].meanAbs)).toFixed(2)} stops`); }
writeFileSync(join(OUT, 'results.json'), JSON.stringify({ spp: SPP, size: [CW, CH], shots: all }, null, 1));
console.log(`Images: ${OUT}`);
quit(0);
