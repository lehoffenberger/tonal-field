// Shared helpers for the Tonal Field checks. The app must be served on http://localhost:8765/
// (run.mjs does that). Chromium comes from the machine's Playwright install.
import { chromium } from 'playwright';
import fs from 'node:fs';

export const URL = 'http://localhost:8765/';
const exe = ['/opt/pw-browsers/chromium', process.env.CHROMIUM].find(p => p && fs.existsSync(p));

export async function browser() {
  const proxy = process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY, bypass: 'localhost,127.0.0.1' } : undefined;
  return chromium.launch({ executablePath: exe, proxy, args: ['--ignore-certificate-errors', '--autoplay-policy=no-user-gesture-required'] });
}

// A phone-sized page with saved settings. Errors are collected on page.errs.
export async function page(b, settings = {}, opts = {}) {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, ...opts });
  const p = await ctx.newPage();
  p.errs = [];
  p.on('pageerror', e => p.errs.push(String(e)));
  await p.addInitScript(([s, seen]) => {
    localStorage.setItem('tf2.settings', JSON.stringify(s));
    if (seen) localStorage.setItem('tf2.seen', 'true');
  }, [settings, opts.firstRun ? false : true]);
  await p.goto(URL + (opts.path || ''));
  await p.waitForTimeout(500);
  return p;
}

export function tally(name) {
  let pass = 0, fail = 0;
  const ok = (c, m) => { if (c) pass++; else { fail++; console.log('  FAIL', m); } };
  ok.done = () => { console.log(`${name}: ${pass} passed, ${fail} failed`); return fail; };
  return ok;
}

// Runs inside the page: points the app's audio engine at an OfflineAudioContext and renders a scene.
// Reverb off and the limiter neutralized unless asked, so the numbers describe the sound itself.
export const AUDIO_HELPERS = `
window.__render = async (snd, sec, fn, o={}) => {
  const off = new OfflineAudioContext(1, 48000*sec, 48000);
  ctx = null; window.AudioContext = function(){ return off; };
  S.sound = snd; S.vol = 1; S.reverb = !!o.reverb; if (o.droneVol!=null) S.droneVol = o.droneVol; ac();
  if (!o.limiter) { comp.threshold.value = 0; comp.ratio.value = 1; }
  if (snd === 'grand') { grandLoading = null; await loadGrand(); }
  fn();
  return (await off.startRendering()).getChannelData(0);
};
// a rough phone speaker: almost nothing under ~500 Hz
window.__phone = async (d) => {
  const o = new OfflineAudioContext(1, d.length, 48000), b = o.createBuffer(1, d.length, 48000); b.copyToChannel(d, 0);
  const s = o.createBufferSource(); s.buffer = b; let n = s;
  for (let i = 0; i < 2; i++) { const h = o.createBiquadFilter(); h.type = 'highpass'; h.frequency.value = 500; h.Q.value = .707; n.connect(h); n = h; }
  n.connect(o.destination); s.start(); return (await o.startRendering()).getChannelData(0);
};
window.__db = (d, a=0, b=d.length) => { let s = 0; for (let i = a; i < b; i++) s += d[i]*d[i]; return +(10*Math.log10(s/(b-a))).toFixed(1); };
window.__peak = d => { let m = 0; for (const x of d) m = Math.max(m, Math.abs(x)); return +(20*Math.log10(m)).toFixed(1); };
`;
