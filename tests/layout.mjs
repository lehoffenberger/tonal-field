// Layout sweep: every mode, both themes, light and dark, phone sizes and landscape.
// Flags overlapping text, text off screen, clipped panels, tabs that don't fit, and pages
// that grow wider than the screen. Screenshots go to tests/shots/ (git-ignored).
import fs from 'node:fs';
import { browser, URL as APP, tally } from './lib.mjs';

const SIZES = [[320, 568], [375, 667], [390, 844], [430, 932], [844, 390], [667, 375]];
const MODES = ['intervals', 'degrees', 'sing', 'quality', 'context', 'key'];
const shots = new URL('./shots/', import.meta.url).pathname; fs.mkdirSync(shots, { recursive: true });

const check = (W) => {
  const rects = [], w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (w.nextNode()) {
    const n = w.currentNode; if (!n.textContent.trim()) continue; const el = n.parentElement;
    if (el.closest('[hidden],.sheet,script,style,svg')) continue;
    const cs = getComputedStyle(el); if (cs.visibility === 'hidden' || +cs.opacity === 0) continue;
    const fb = el.closest('#feedback'), fr = fb && fb.getBoundingClientRect();
    const r = document.createRange(); r.selectNodeContents(n);
    for (const q of r.getClientRects()) { if (q.width < 1 || q.height < 1) continue; if (fr && (q.bottom > fr.bottom + 1 || q.top < fr.top - 1)) continue; rects.push({ q, el, t: n.textContent.trim().slice(0, 18) }); }
  }
  const out = [];
  for (let i = 0; i < rects.length; i++) for (let j = i + 1; j < rects.length; j++) {
    const a = rects[i], c = rects[j]; if (a.el === c.el) continue;
    const ix = Math.min(a.q.right, c.q.right) - Math.max(a.q.left, c.q.left), iy = Math.min(a.q.bottom, c.q.bottom) - Math.max(a.q.top, c.q.top);
    if (ix > 2 && iy > 2) out.push('OVERLAP ' + a.t + ' | ' + c.t);
  }
  rects.filter(r => r.q.left < -1 || r.q.right > innerWidth + 1 || r.q.top < -1 || r.q.bottom > innerHeight + 1).forEach(r => out.push('OFFSCREEN ' + r.t));
  const fbx = document.querySelector('#feedback').getBoundingClientRect(); if (fbx.height && fbx.bottom > innerHeight + 1) out.push('FEEDBACK OFFSCREEN');
  const tb = document.querySelector('.tabs'); if (tb.scrollWidth > tb.clientWidth + 1) out.push('TABS SCROLL ' + tb.scrollWidth + '/' + tb.clientWidth);
  if (innerWidth !== W || document.documentElement.scrollWidth > W) out.push('PAGE WIDER THAN SCREEN');
  // header buttons must not overlap each other or the edge
  const hb = ['.brand', '#score', '#btnTheme', '#btnTaps', '#btnHelp', '#btnGear'].map(sel => [sel, document.querySelector(sel).getBoundingClientRect()]).filter(([, r]) => r.width);
  for (let i = 0; i < hb.length; i++) { if (hb[i][1].right > W + .5) out.push('HEADER OFFSCREEN ' + hb[i][0]); for (let j = i + 1; j < hb.length; j++) { const a = hb[i][1], c = hb[j][1]; if (Math.min(a.right, c.right) - Math.max(a.left, c.left) > 1 && Math.min(a.bottom, c.bottom) - Math.max(a.top, c.top) > 1) out.push('HEADER OVERLAP ' + hb[i][0] + '/' + hb[j][0]); } }
  const L = document.querySelector('.layout').getBoundingClientRect();
  for (const sel of ['.device', '.field', '#stdControls', '#feedback', '#keyUI', '.plate', '.grille:not(circle)', '#focusTag']) {
    const e = document.querySelector(sel); if (!e || !e.offsetParent) continue; const r = e.getBoundingClientRect(); if (r.height < 1) continue;
    if (r.bottom > L.bottom + 1 || r.top < L.top - 1 || r.left < L.left - 1 || r.right > L.right + 1) out.push('CLIPPED ' + sel);
  }
  return [...new Set(out)];
};

const b = await browser();
const ok = tally('layout');
for (const scheme of ['dark', 'light']) for (const skin of ['space', 'radio']) for (const [w, h] of SIZES) {
  const c = await b.newContext({ viewport: { width: w, height: h }, colorScheme: scheme, hasTouch: true, isMobile: w < 700 });
  const p = await c.newPage(); const errs = []; p.on('pageerror', e => errs.push(String(e)));
  await p.addInitScript(s => {
    localStorage.setItem('tf2.settings', JSON.stringify({ skin: s }));
    navigator.mediaDevices.getUserMedia = async () => new AudioContext().createMediaStreamDestination().stream;
  }, skin);
  await p.goto(APP); await p.waitForTimeout(600);
  for (const m of MODES) {
    await p.click(`.tabs [data-mode=${m}]`); await p.waitForTimeout(200);
    const states = [['idle', null]];
    if (m === 'sing') states.push(['answered', () => p.evaluate(async () => { await startSing(); singDone(false); })]);
    else if (m === 'key') states.push(['picked', () => p.evaluate(() => { kPick(3); kSetTon('min'); kCheck(); })]);
    if (m === 'key') states.push(['listening', () => p.evaluate(async () => { await listenStart(); LS.shown = { pc: 3, ton: 'min' }; LS.ch[3] = .3; listenTick(); })]);
    else states.push(['answered', () => p.evaluate(() => {
      mainAction(); const v = document.querySelector('#nodes .chip').dataset.v;
      if (Q.mode === 'context') { while (!Q.graded) answerContext(v); } else if (Q.mode === 'intervals') answerInterval(v); else if (Q.mode === 'quality') answerQuality(v); else answerDegree(v);
    })]);
    for (const [name, fn] of states) {
      if (fn) { await fn(); await p.waitForTimeout(220); }
      const r = await p.evaluate(check, w);
      ok(r.length === 0, `${scheme} ${skin} ${w}x${h} ${m}/${name}: ${r.slice(0, 5).join(' ;; ')}`);
      if (scheme === 'dark' && (w === 390 || w === 844)) await p.screenshot({ path: `${shots}${skin}-${w}-${m}-${name}.png` });
    }
  }
  ok(errs.length === 0, `errors ${scheme} ${skin} ${w}: ${errs.join('|')}`);
  await c.close();
}
// slide-out panels: Settings and Progress (with data) must not overflow sideways or overlap text
const panelCheck = (sel) => {
  const panel = document.querySelector(sel + ' .panel'), out = [];
  if (panel.scrollWidth > panel.clientWidth + 1) out.push('PANEL WIDER ' + panel.scrollWidth + '/' + panel.clientWidth);
  const rects = [], w = document.createTreeWalker(panel, NodeFilter.SHOW_TEXT);
  while (w.nextNode()) { const n = w.currentNode; if (!n.textContent.trim()) continue; const el = n.parentElement; if (el.closest('[hidden]')) continue;
    const r = document.createRange(); r.selectNodeContents(n); for (const q of r.getClientRects()) if (q.width > 1) rects.push({ q, el, t: n.textContent.trim().slice(0, 16) }); }
  for (let i = 0; i < rects.length; i++) for (let j = i + 1; j < rects.length; j++) { const a = rects[i], c = rects[j]; if (a.el === c.el) continue;
    const ix = Math.min(a.q.right, c.q.right) - Math.max(a.q.left, c.q.left), iy = Math.min(a.q.bottom, c.q.bottom) - Math.max(a.q.top, c.q.top); if (ix > 2 && iy > 2) out.push('OVERLAP ' + a.t + ' | ' + c.t); }
  const pr = panel.getBoundingClientRect();
  panel.querySelectorAll('svg').forEach(s => { const r = s.getBoundingClientRect(); if (r.right > pr.right + 1 || r.left < pr.left - 1) out.push('CHART OUTSIDE PANEL'); });
  return [...new Set(out)];
};
for (const scheme of ['dark', 'light']) for (const skin of ['space', 'radio']) for (const [w, h] of [[320, 568], [390, 844]]) {
  const c = await b.newContext({ viewport: { width: w, height: h }, colorScheme: scheme, hasTouch: true, isMobile: true });
  const p = await c.newPage(); const errs = []; p.on('pageerror', e => errs.push(String(e)));
  await p.addInitScript(s => localStorage.setItem('tf2.settings', JSON.stringify({ skin: s, mode: 'degrees' })), skin);
  await p.goto(APP); await p.waitForTimeout(500);
  await p.evaluate(() => { for (let i = 0; i < 8; i++) { nextQuestion(); if (i % 3) answerDegree(Q.target); else { Q.target = 8; answerDegree(7); } } });
  for (const m of ['intervals', 'degrees', 'sing', 'quality', 'context', 'key']) {
    await p.evaluate(m => { setMode(m); openSheet(); }, m); await p.waitForTimeout(150);
    let r = await p.evaluate(panelCheck, '#sheet'); ok(r.length === 0, `settings ${scheme} ${skin} ${w} ${m}: ${r.slice(0, 4).join(' ;; ')}`);
    await p.evaluate(() => closeSheet());
  }
  for (const m of ['degrees', 'quality', 'context']) {
    await p.evaluate(m => openProgress(m), m); await p.waitForTimeout(150);
    const r = await p.evaluate(panelCheck, '#progress'); ok(r.length === 0, `progress ${scheme} ${skin} ${w} ${m}: ${r.slice(0, 4).join(' ;; ')}`);
    if (scheme === 'dark' && w === 390 && m === 'degrees') await p.screenshot({ path: `${shots}${skin}-progress.png` });
    await p.evaluate(() => closeProgress());
  }
  await p.evaluate(() => openInstall()); await p.waitForTimeout(150);
  { const r = await p.evaluate(panelCheck, '#install'); ok(r.length === 0, `get-the-app ${scheme} ${skin} ${w}: ${r.slice(0, 4).join(' ;; ')}`); }
  await p.evaluate(() => closeInstall());
  if (scheme === 'dark' && w === 390) { await p.evaluate(() => openSheet()); await p.waitForTimeout(150); await p.screenshot({ path: `${shots}${skin}-settings.png` }); }
  ok(errs.length === 0, `panel errors ${scheme} ${skin} ${w}: ${errs.join('|')}`);
  await c.close();
}
await b.close();
process.exitCode = ok.done() ? 1 : 0;
