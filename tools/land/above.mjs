// node above.mjs <root> <code> 0: load the real game from <root>, raycast down at every road sample, list any drawn mesh above the road
import { chromium } from 'playwright';
import { createServer } from 'node:http'; import { readFileSync, existsSync, writeFileSync } from 'node:fs'; import { join, extname } from 'node:path';
const [ROOT, code, si, tag = 'x'] = process.argv.slice(2), OUT = process.env.OUT || './';
const TY = { '.html': 'text/html', '.js': 'text/javascript', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.json': 'application/json', '.ogg': 'audio/ogg', '.mp3': 'audio/mpeg' };
const srv = createServer((q, r) => { const p = decodeURIComponent(q.url.split(/[?#]/)[0]), f = join(ROOT, p === '/' ? 'index.html' : p); if (!existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': TY[extname(f)] || 'application/octet-stream' }); r.end(readFileSync(f)); });
await new Promise(r => srv.listen(0, '127.0.0.1', r));
const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] }), pg = await b.newPage({ viewport: { width: 800, height: 500 } }); const errs = [];
pg.on('pageerror', e => errs.push(e.stack || e.message));
await pg.goto(process.env.ABOVE_LIVE ? `https://cameronspears.github.io/rubber-band-gp/?v=${Date.now()}#${code}` : `http://127.0.0.1:${srv.address().port}/#${code}`);   // ABOVE_LIVE: liveabove.mjs
await pg.waitForFunction(() => typeof phase !== 'undefined' && phase === 'pick', null, { timeout: 300000 });
await pg.evaluate(() => document.getElementById('dropBtn').click());
await pg.waitForFunction(() => phase === 'track', null, { timeout: 1500000, polling: 2000 }); await pg.waitForTimeout(8000);
console.log(await pg.evaluate(() => { const T = track, rc = new THREE.Raycaster(), out = []; rc.camera = cam; const mk = o => { const m = Array.isArray(o.material) ? o.material[0] : o.material; return m && m.customProgramCacheKey ? m.customProgramCacheKey() : "?" }, dn = new THREE.Vector3(0, -1, 0);
  const segs = new Map();
  for (let i = 0; i < T.M; i++) for (const o of [-5, 0, 5]) { const x = T.X[i] + T.NX[i] * o, z = T.Z[i] + T.NZ[i] * o; rc.set(new THREE.Vector3(x, T.E[i] + 60, z), dn); rc.far = 59.7;
    const h = rc.intersectObjects(scene.children, true).filter(h => h.object.visible && h.object.isMesh && !h.object.isInstancedMesh);
    for (const q of h) { const k = mk(q.object); if (/tarmac|kerb|car|wheel|carbon|line|paint|concrete|parapet|banner|fan|lamp|imp-/.test(k)) continue;
      if (q.point.y > T.E[i] + 0.3) { const s = segs.get(k) || []; s.push([i, o, +(q.point.y - T.E[i]).toFixed(1)]); segs.set(k, s); } break; } }
  for (const [k, s] of segs) out.push(k + ': ' + s.length + ' hits, samples ' + s[0][0] + '..' + s[s.length - 1][0] + ', max ' + Math.max(...s.map(v => v[2])) + ' m above road; e.g. ' + JSON.stringify(s.slice(0, 6)));
  return 'M ' + T.M + '\n' + (out.join('\n') || 'nothing above the road'); }));
console.log('errors:', errs.length ? errs : 'none'); await b.close(); srv.close();
