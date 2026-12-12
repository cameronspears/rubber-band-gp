// Real Chrome over the DevTools protocol, for the benches that drive the game in a browser.
import { spawn, spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, renameSync, readdirSync, rmdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
export const sleep = ms => new Promise(r => setTimeout(r, ms));

// A single benchmark per macOS user. Publish a populated directory atomically so a
// second launcher can't mistake a new claim for an abandoned one.
async function reserve() {
  const slot = tmpdir() + '/rubber-band-gp-browser.lock';
  const claim = mkdtempSync(slot + '-');
  const owner = String(process.pid);
  mkdirSync(claim + '/' + owner);
  const clear = (path, pid) => {
    try { rmdirSync(path + '/' + pid); rmdirSync(path); } catch {}
  };
  try {
    for (let n = 0; n < 120; ++n) {
      try {
        renameSync(claim, slot);
        return () => clear(slot, owner);
      } catch (e) {
        if (!['EEXIST', 'ENOTEMPTY'].includes(e.code)) throw e;
      }
      let names;
      try { names = readdirSync(slot); } catch { continue; }
      if (names.length === 1 && /^[1-9]\d*$/.test(names[0])) {
        try { process.kill(Number(names[0]), 0); }
        catch (e) { if (e.code === 'ESRCH') clear(slot, names[0]); }
      }
      await sleep(1000);
    }
    throw new Error('Another browser benchmark is busy. Retry after it finishes.');
  } finally { clear(claim, owner); }
}

// Each launch uses Chrome's own temporary debugging port. A failed launch must
// never attach to an unrelated browser. Headed mode preserves timing baselines.
export async function launch({ tag, flags = [], tries = 50, soft = false, onEvent, why = d => JSON.stringify(d) }) {
  if (!/^[\w-]+$/.test(tag || '')) throw new Error('Invalid temporary profile prefix');
  const release = await reserve();
  let ws, chrome, dir, id = 0, closing = false, failure;
  const pend = new Map();
  let finish;
  const done = new Promise(resolve => { finish = resolve; });
  const fail = error => {
    failure = error;
    for (const { reject, timer } of pend.values()) { clearTimeout(timer); reject(error); }
    pend.clear();
  };
  const interrupt = () => { close().then(() => process.exit(130)); };
  const terminate = () => { close().then(() => process.exit(143)); };
  function cleanup() {
    process.off('exit', close);
    process.off('SIGINT', interrupt);
    process.off('SIGTERM', terminate);
    release();
    if (dir) {
      try { rmSync(dir, { recursive: true, force: true, maxRetries: 3 }); }
      catch (e) { console.warn('Could not remove temporary browser profile:', e.message); }
    }
    finish();
  }
  function close() {
    if (closing) return done;
    closing = true;
    fail(new Error('Benchmark browser closed'));
    try { ws?.close(); } catch {}
    if (chrome?.pid && chrome.exitCode === null && chrome.signalCode === null) chrome.kill();
    else cleanup();
    return done;
  }
  try {
    const check = spawnSync('headroom', ['check', '3'], { encoding: 'utf8', timeout: 2500 });
    if (check.status === 1) throw new Error('Benchmark deferred: ' + (check.stdout || check.stderr).trim());
    dir = mkdtempSync(tmpdir() + '/' + tag);
    const mode = process.env.BENCH_HEADLESS === '1' && !flags.some(f => f.startsWith('--headless')) ? ['--headless=new'] : [];
    chrome = spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
      ['--remote-debugging-port=0', '--user-data-dir=' + dir, ...mode, ...flags, 'about:blank'], { stdio: 'ignore' });
    process.once('exit', close);
    process.once('SIGINT', interrupt);
    process.once('SIGTERM', terminate);
    chrome.once('error', err => { fail(err); close(); });
    chrome.once('exit', () => {
      if (!closing) { closing = true; fail(new Error('Chrome exited')); try { ws?.close(); } catch {} }
      cleanup();
    });
    for (let i = 0; i < tries && !ws && !failure; i++) {
      await sleep(200);
      try {
        const port = readFileSync(dir + '/DevToolsActivePort', 'utf8').split('\n')[0];
        if (!/^\d+$/.test(port)) continue;
        const res = await fetch('http://127.0.0.1:' + port + '/json', { signal: AbortSignal.timeout(1500) });
        const t = (await res.json()).find(t => t.type === 'page');
        if (t && !closing) ws = new WebSocket(t.webSocketDebuggerUrl);
      } catch {}
    }
    if (failure || !ws) throw failure || new Error('Chrome did not start');
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('Chrome connection timed out')), 5000);
      ws.onopen = () => { clearTimeout(timer); resolve(); };
      ws.onerror = () => { clearTimeout(timer); reject(new Error('Chrome connection failed')); };
      ws.onclose = () => { clearTimeout(timer); reject(new Error('Chrome disconnected')); close(); };
    });
    ws.onmessage = e => {
      const m = JSON.parse(e.data), request = pend.get(m.id);
      if (request) { clearTimeout(request.timer); request.resolve(m); pend.delete(m.id); }
      if (m.method === 'Runtime.exceptionThrown') console.log('  page error:', m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
      if (onEvent) onEvent(m);
    };
    const send = (method, params = {}) => new Promise((resolve, reject) => {
      if (failure) return reject(failure);
      const i = ++id;
      const timer = setTimeout(() => { pend.delete(i); reject(new Error(method + ' timed out')); close(); }, 300000);
      pend.set(i, { resolve, reject, timer });
      try { ws.send(JSON.stringify({ id: i, method, params })); }
      catch (err) { clearTimeout(timer); pend.delete(i); reject(err); }
    });
    const ev = async expr => { const m = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
      if (m.error) throw new Error('page: ' + m.error.message);   // e.g. the tab crashed
      if (m.result.exceptionDetails) throw new Error(why(m.result.exceptionDetails)); return m.result.result.value; };
    const until = async (expr, ms) => { const end = Date.now() + ms; while (Date.now() < end) { try { if (await ev(expr)) return true; } catch (e) { if (!soft) throw e; } await sleep(250); } if (soft) return false; throw new Error('timed out: ' + expr); };
    return { send, ev, until, dir, close };
  } catch (err) { await close(); throw err; }
}
