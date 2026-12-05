// node all.mjs <root> <out.json> [sizes...]: every featured-hunt drop through <root>/tools/terrain-bench.mjs, 4 at a time
import { spawn } from 'node:child_process'; import { writeFileSync } from 'node:fs';
const [root, out, ...sz] = process.argv.slice(2), N = { s: 500, m: 1000, l: 6000 }, codes = [];
for (const s of sz.length ? sz : ['s', 'm', 'l']) for (let i = 1; i <= N[s]; i++) codes.push(`${s}-${i}`);
const chunks = []; for (let i = 0; i < codes.length; i += 25) chunks.push(codes.slice(i, i + 25));
const res = []; let next = 0, done = 0; const t0 = Date.now();
const run = () => new Promise(ok => { const go = () => { if (next >= chunks.length) return ok(); const c = chunks[next++];
  const p = spawn('node', [root + '/tools/terrain-bench.mjs', ...c]); let o = ''; p.stdout.on('data', d => o += d); p.stderr.on('data', d => o += d);
  p.on('close', () => { const m = o.match(/^JSON (\[.*\])$/m); if (m) res.push(...JSON.parse(m[1])); else console.error('chunk failed', c[0], o.slice(-300)); done++; if (done % 20 === 0) console.log(done, '/', chunks.length, Math.round((Date.now() - t0) / 1000), 's'); go(); }); }; go(); });
await Promise.all([run(), run(), run(), run()]);
writeFileSync(out, JSON.stringify(res));
const keys = ['nan', 'poke', 'ledge', 'deck', 'hang', 'pillar', 'underlump', 'cliff', 'crease'], tot = {}; for (const r of res) for (const k of keys) tot[k] = (tot[k] || 0) + (r[k] || 0);
const bad = r => keys.filter(k => k !== 'crease').reduce((a, k) => a + (r[k] || 0), 0);
console.log(res.length, 'maps', JSON.stringify(tot), 'maps with any:', res.filter(r => bad(r) + (r.crease || 0) > 0).length);
console.log('worst:', res.sort((a, b) => bad(b) - bad(a)).slice(0, 15).map(r => `${r.code} ${bad(r)}`).join(', '));
