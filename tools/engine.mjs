// The game's own code for the headless benches: pieces of the race script, cut out by the lines that mark them,
// and three.js to run them on. No browser.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
export const THREE_URL = 'https://cdn.jsdelivr.net/npm/three@0.147.0/build/three.min.js';

export function med(values) {
  const a = values.slice().sort((x, y) => x - y), mid = a.length >> 1;
  return a.length % 2 ? a[mid] : (a[mid - 1] + a[mid]) / 2;
}

// Record a car contact where the game applies the impulse. A scrape
// can last many frames after the initial hit.
export function probeContact(code, sample) {
  const impulse = 'const j = -(1 + HIT.e)';
  const parts = code.split(impulse);
  if (parts.length !== 2) throw Error('Expected one car impact calculation');
  return parts[0] + sample + '\n      ' + impulse + parts[1];
}

// game(file, edit): a game file's script (this repo's index.html unless another is named; edit changes the text first).
// track(): maths helpers, drop physics, track builder, racing line, braking model. car(): the same with the car's
// physics, no CPU drivers. race(): the same with the drivers and the race. Each is code as text, to add to or edit.
// The page cuts track()'s pieces out of itself by the same marker lines, for its builder thread (BUILDER): change both together.
export function game(file, edit = s => s) {
  // Old snapshots have the whole game inline. The current title loads it on the first gesture.
  const page = readFileSync(file || new URL('../index.html', import.meta.url), 'utf8');
  const shared = page.includes('<script src="lib/band.js">');
  const html = edit(page.replace('<script src="lib/start.js"></script>', () =>
    '<script>' + (shared ? readFileSync(new URL('../lib/band.js', import.meta.url),'utf8') : '') +
    readFileSync(new URL('../lib/game.js', import.meta.url), 'utf8') + '</script>'));
  const L = html.split('<script>').pop().split('</script>')[0].split('\n');
  const grab = (from, to) => { const a = L.findIndex(l => l.includes(from)), b = L.findIndex((l, i) => i > a && l.includes(to)); if (a < 0 || b < 0) throw new Error('index.html changed shape near: ' + from); return L.slice(a, b).join('\n'); };
  const pick = re => L.filter(l => re.test(l)).join('\n');
  const band = cols => shared ? [
    grab('const TAU =', '// End of band solver'), grab('const FEATURED =', '// Start solving the first drop'),
    cols.test('const TEAM_COLS') ? pick(/^const TEAM_COLS/) : '',
    grab('// Circuit alignment, the way','// ---------- Track meshes')
  ] : [pick(/^const (TAU|clamp|lerp|smooth|angDiff) /), grab('function rng(', 'const store'), grab('// ---------- World constants', 'const BAND_COLORS'),
    pick(cols), grab('const BAND_W = RB', '// ---------- Band rendering'), grab('const NAMES_A', '// ---------- Track meshes')];
  const drive = (cols, to) => [...band(cols), pick(/^const CARDIM =/), grab('function nearestTrack(', '// ---------- Scenery'), grab('const MU = 1.75', to)];
  return { html, L, grab, pick,
    track: () => [...band(/^const BAND_COLORS/), pick(/^const (MU|CP|BRAKE|AI|brakeAccel) =/)].join('\n'),
    car: () => [...drive(/^const BAND_COLORS/, '// ---------- CPU drivers'), pick(/^const AI =/)].join('\n'),
    race: () => drive(/^const (BAND_COLORS|TEAM_COLS)/, '// ---------- Input').join('\n') };
}

// three.js as text: r147 from the CDN (fetched once, kept in the temp folder), or the game's own vendored build.
export async function cdnThree() { const f = tmpdir() + '/three-0.147.0.min.js'; if (!existsSync(f)) writeFileSync(f, await (await fetch(THREE_URL)).text()); return readFileSync(f, 'utf8'); }
export const libThree = () => readFileSync(new URL('../lib/three.min.js', import.meta.url), 'utf8');
// ...and running: as a module, or the way a page loads it (the vendored build sets self.THREE, then its examples use it).
export const three = src => { const module = { exports: {} }; new Function('module', 'exports', src)(module, module.exports); return module.exports; };
export const selfThree = () => { globalThis.self = globalThis; new Function(libThree())(); return globalThis.THREE; };
// The engine: the code run on THREE, giving back the names asked for.
export const run = (THREE, code, names) => new Function('THREE', code + '\nreturn { ' + names + ' };')(THREE);

// Older game files kept this ramp inside readInput. Use it as the benchmark baseline.
export function legacyKeyboard(s, key, dt, rate = !key ? 7 : Math.sign(s) === key ? 7 : 9) {
  return s + Math.max(-rate * dt, Math.min(rate * dt, key - s));
}
