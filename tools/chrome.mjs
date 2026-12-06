// Real Chrome over the DevTools protocol, for the benches that drive the game in a browser.
import { spawn } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
export const sleep = ms => new Promise(r => setTimeout(r, ms));

// launch({ port, tag, flags }): Chrome on a blank page with a fresh profile (a temp folder named tag...) and the tool's own flags.
// Gives back send (any protocol call), ev (run an expression in the page, give its value), until (poll an expression), close, dir.
// Page errors are printed; onEvent sees every other protocol event. tries: how many 200 ms waits for Chrome to come up.
// soft: until gives false in place of throwing, and takes a throwing expression as not yet. why: an exception's details as the error text.
export async function launch({ port, tag, flags, tries = 50, soft = false, onEvent, why = d => JSON.stringify(d) }) {
  const dir = mkdtempSync(tmpdir() + '/' + tag), chrome = spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', [`--remote-debugging-port=${port}`, `--user-data-dir=${dir}`, ...flags, 'about:blank'], { stdio: 'ignore' });
  let ws, id = 0; const pend = new Map();
  for (let i = 0; i < tries && !ws; i++) { await sleep(200); try { const t = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find(t => t.type === 'page'); if (t) ws = new WebSocket(t.webSocketDebuggerUrl); } catch {} }
  if (!ws) { chrome.kill(); throw new Error('Chrome did not start'); }
  await new Promise(r => ws.onopen = r);
  ws.onmessage = e => { const m = JSON.parse(e.data); if (pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); }
    if (m.method === 'Runtime.exceptionThrown') console.log('  page error:', m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
    if (onEvent) onEvent(m); };
  const send = (method, params = {}, sessionId) => new Promise(r => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params, sessionId })); });   // sessionId: a worker attached with Target.setAutoAttach (flatten)
  const ev = async expr => { const m = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
    if (m.error) throw new Error('page: ' + m.error.message);   // e.g. the tab crashed
    if (m.result.exceptionDetails) throw new Error(why(m.result.exceptionDetails)); return m.result.result.value; };
  const until = async (expr, ms) => { const end = Date.now() + ms; while (Date.now() < end) { try { if (await ev(expr)) return true; } catch (e) { if (!soft) throw e; } await sleep(250); } if (soft) return false; throw new Error('timed out: ' + expr); };
  return { send, ev, until, dir, close: () => { ws.close(); chrome.kill(); } };
}
