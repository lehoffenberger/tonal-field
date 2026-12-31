// Screenshot of Listen mode with a realistic C-major chroma (tests/shots/listen-<skin>.png).
import { browser, page } from '../lib.mjs';
import path from 'node:path';
const shots = path.resolve(new URL('../shots/', import.meta.url).pathname);
const b = await browser();
for (const skin of ['space', 'radio']) {
  const c = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, colorScheme: 'dark' }); const p = await c.newPage();
  await p.addInitScript(s => { localStorage.setItem('tf2.settings', JSON.stringify({ skin: s, mode: 'key' })); navigator.mediaDevices.getUserMedia = async () => new AudioContext().createMediaStreamDestination().stream; }, skin);
  await p.goto('http://localhost:8765/'); await p.waitForTimeout(500);
  await p.evaluate(async () => { await listenStart(); [.22, .01, .08, .01, .17, .1, .01, .19, .01, .09, .01, .07].forEach((v, i) => LS.ch[i] = v); LS.shown = { pc: 0, ton: 'maj' }; listenTick(); });
  await p.waitForTimeout(300); await p.screenshot({ path: path.join(shots, `listen-${skin}.png`) }); await c.close();
}
await b.close();
