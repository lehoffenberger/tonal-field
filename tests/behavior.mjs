// Behavior checks across modes. Uses a fake microphone (an oscillator) for Sing mode.
import { browser, page, tally } from './lib.mjs';

const b = await browser();
const ok = tally('behavior');
const E = (p, f, a) => p.evaluate(f, a);

// a controllable fake mic: window.__sing(hz, level) / __bleed(hz, level) for a drone leaking in
const FAKE_MIC = () => {
  navigator.mediaDevices.getUserMedia = async () => {
    const x = new AudioContext(); await x.resume();
    const d = x.createMediaStreamDestination();
    const mk = () => { const o = x.createOscillator(), h = x.createOscillator(), hg = x.createGain(), g = x.createGain(); hg.gain.value = .3; g.gain.value = 0; o.connect(g); h.connect(hg); hg.connect(g); g.connect(d); o.start(); h.start(); return { o, h, g }; };
    const v = mk(), bl = mk();
    window.__sing = (hz, lvl = .5) => { v.o.frequency.value = hz || 1; v.h.frequency.value = (hz || 1) * 2; v.g.gain.value = hz ? lvl : 0; };
    window.__bleed = (hz, lvl) => { bl.o.frequency.value = hz; bl.h.frequency.value = hz * 2; bl.g.gain.value = lvl; };
    return d.stream;
  };
};

// ---------- core flows
let p = await page(b, { mode: 'degrees', ton: 'maj', key: 0, degSet: 'scale' });
await E(p, () => { window.__vib = []; navigator.vibrate = x => { __vib.push(x); return true; }; });
ok(await E(p, () => !$('#cPlay').hidden && $('#btnMain').hidden), 'start button shown at first');
await p.click('#cPlay'); await p.waitForTimeout(120);
ok(await E(p, () => Q && !Q.graded && $('#prompt').textContent === ''), 'question starts with no prompt text');
await E(p, () => { __vib = []; answerDegree(Q.target); });
ok(await E(p, () => $('#prompt').classList.contains('ok') && JSON.stringify(__vib) === '[[18]]'), 'right answer: blue + success haptic');
await E(p, () => { nextQuestion(); __vib = []; answerDegree(degChoices(Q.ton).find(x => x !== Q.target)); });
ok(await E(p, () => $('#prompt').classList.contains('no') && JSON.stringify(__vib) === '[[24,70,24]]'), 'wrong answer: orange + error haptic');
// resolve: the degree rings long, then the walk home without repeating it
await E(p, () => { window.__n = []; const o = tone; window.tone = tone = function (b, m, t, d, v) { __n.push([m - tonicBase(0), +d.toFixed(2)]); return o.apply(this, arguments); };
  nextQuestion(); Q.target = 7; Q.midi = tonicBase(0) + 7; Q.items[0] = { pos: 7, midi: Q.midi }; answerDegree(7); __n = []; playResolve(); });
ok(await E(p, () => JSON.stringify(__n)) === JSON.stringify([[7, 1.25], [9, .42], [11, .42], [12, 1.2]]), 'resolve from 5 in C: long G, then A B C');
// taps on controls tick; answers don't double-tick
await E(p, () => { __vib = []; nextQuestion(); });
await p.click('#btnReplay'); ok(await E(p, () => JSON.stringify(__vib) === '[[8]]'), 'tapping a control gives a light tick');
await E(p, () => { __vib = []; }); await p.click('#nodes .chip'); await p.waitForTimeout(80);
ok(await E(p, () => __vib.length === 1 && __vib[0][0] !== 8), 'tapping an answer gives only the right/wrong haptic');
await E(p, () => { S.buzz = false; __vib = []; hap('tick'); S.buzz = true; }); ok(await E(p, () => __vib.length === 0), 'haptics can be turned off');
ok(p.errs.length === 0, 'no errors (core): ' + p.errs.join('|'));

// ---------- iPhone path: no vibrate API, so the hidden switch is toggled (once per tick), without loops
p = await page(b, { mode: 'degrees' });
await E(p, () => { Object.defineProperty(navigator, 'vibrate', { value: undefined, configurable: true }); window.__ticks = 0; document.addEventListener('change', e => { if (e.target.hasAttribute('switch')) __ticks++; }, true); });
await p.click('#cPlay'); await p.waitForTimeout(400);
ok(await E(p, () => __ticks === 1), 'iPhone: one tick per tap via the hidden switch (got ' + await E(p, () => __ticks) + ')');
await E(p, () => { __ticks = 0; hap('error'); }); await p.waitForTimeout(400);
ok(await E(p, () => __ticks === 2), 'iPhone: error = two ticks');
ok(await E(p, () => document.querySelectorAll('input[switch]').length === 1), 'iPhone: one reusable hidden switch');
ok(p.errs.length === 0, 'no errors (iOS haptics): ' + p.errs.join('|'));

// ---------- drones per mode
p = await page(b, { mode: 'context', ctxDrone: true });
await p.click('#cPlay'); await p.waitForTimeout(200);
ok(await E(p, () => !!drone && drone.pc === Q.key), 'Chords in a key: drone on the key');
await E(p, () => { S.ctxDrone = false; nextQuestion(); }); await p.waitForTimeout(100);
ok(await E(p, () => !drone), 'Chords in a key: drone can be turned off');
await p.click('.tabs [data-mode=quality]'); await E(p, () => { S.qualDrone = true; nextQuestion(); }); await p.waitForTimeout(100);
ok(await E(p, () => !!drone && drone.pc === Q.root), 'Chord quality: optional drone on the chord root');
await p.click('#btnGear'); await p.waitForTimeout(200);
ok(await E(p, () => !!document.querySelector('#settings [data-chk=qualDrone]')), 'Chord quality settings offer the drone');
ok(p.errs.length === 0, 'no errors (drones): ' + p.errs.join('|'));

// ---------- Sing: sensitivity, drone bleed, flow
const singPage = async (settings) => { const c = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }); const q = await c.newPage(); q.errs = []; q.on('pageerror', e => q.errs.push(String(e)));
  await q.addInitScript(([s]) => { localStorage.setItem('tf2.settings', JSON.stringify(s)); localStorage.setItem('tf2.seen', 'true'); }, [settings]); await q.addInitScript(FAKE_MIC);
  await q.goto('http://localhost:8765/'); await q.waitForTimeout(500); return q; };
const hzOf = (p, off = 0) => E(p, o => 440 * Math.pow(2, (tonicBase(Q.key) + Q.target + o - 69) / 12), off);
p = await singPage({ mode: 'sing', cadence: false, micSens: 'normal' });
await p.click('#cPlay'); await p.waitForTimeout(1700);
// quiet singing (rms ~0.005): too quiet for the old gate (0.01), fine for Normal now
await E(p, h => __sing(h, .006), await hzOf(p, 12)); await p.waitForTimeout(1500);
ok(await E(p, () => Q.graded && $('#prompt').classList.contains('ok')), 'Normal sensitivity hears quiet singing');
await E(p, () => __sing(0)); await p.waitForTimeout(1800);
await E(p, () => { S.micSens = 'low'; }); await E(p, h => __sing(h, .006), await hzOf(p)); await p.waitForTimeout(1500);
ok(await E(p, () => !Q.graded), 'Low sensitivity ignores that quiet singing');
await E(p, async () => { S.micSens = 'normal'; __sing(0); singDone(false); await startSing(); }); await p.waitForTimeout(1800);
// a breathy, wavering voice: brief dropouts barely drain the hold
await E(p, async h => { for (let i = 0; i < 12; i++) { __sing(i % 4 === 3 ? 0 : h, .3); await new Promise(r => setTimeout(r, 110)); } __sing(h, .3); }, await hzOf(p)); await p.waitForTimeout(400);
ok(await E(p, () => Q.graded && $('#prompt').classList.contains('ok')), 'brief dropouts still pass');
ok(p.errs.length === 0, 'no errors (sing): ' + p.errs.join('|'));
// with the drone on and leaking into the mic, the drone alone must not pass the tonic
p = await singPage({ mode: 'sing', cadence: false, singDrone: true, singSet: 'triad' });
await p.click('#cPlay'); await p.waitForTimeout(400);
await E(p, () => { Q.target = 0; markTarget(); }); const tonicHz = await hzOf(p);
await E(p, h => __bleed(h, .02), tonicHz); await p.waitForTimeout(2200);
ok(await E(p, () => !Q.graded), 'drone bleeding into the mic does not pass the note');
await E(p, h => __sing(h, .25), tonicHz * 2); await p.waitForTimeout(1500);
ok(await E(p, () => Q.graded && $('#prompt').classList.contains('ok')), 'singing over the drone passes');
ok(p.errs.length === 0, 'no errors (sing+drone): ' + p.errs.join('|'));

// ---------- Find the key: double-tap picks home (double haptic), hint after two misses
p = await page(b, { mode: 'key' });
await E(p, () => { window.__vib = []; navigator.vibrate = x => { __vib.push(x); return true; }; });
const kb = await p.locator('#piano [data-pc="2"]').boundingBox();
for (let i = 0; i < 2; i++) { await p.mouse.click(kb.x + kb.width / 2, kb.y + kb.height - 10); await p.waitForTimeout(70); }
ok(await E(p, () => K.sel === 2 && __vib.some(v => v.length === 3 && v[0] === 10)), 'double-tap picks home with a double tick');
await E(p, () => { const w = (K.key + 1) % 12; kPick(w); kSetTon('maj'); kCheck(); kPick(w); kCheck(); });
ok(await E(p, () => !$('#kHint').hidden), 'hint after two wrong checks');
ok(p.errs.length === 0, 'no errors (key): ' + p.errs.join('|'));

// ---------- voice clips and backup
p = await page(b, { mode: 'intervals' });
const missing = await E(p, async () => { const w = [...new Set([...DEGSPK, ...INTSPK, ...Object.values(QSPK), ...CHORDS.map(c => c.spk), 'hands free on', 'down'])];
  return (await Promise.all(w.map(x => fetch(voiceFile(x)).then(r => r.ok ? null : x)))).filter(Boolean); });
ok(missing.length === 0, 'every spoken phrase has a clip: ' + missing);
const dump = await E(p, () => { STATS.int['5'] = { n: 4, c: 1, conf: {}, h: [0, 0, 1, 0] }; return exportData(); });
await E(p, () => { STATS = freshStats(); });
ok(await E(p, d => importData(d) && !!STATS.int['5'], dump), 'backup round-trip');
ok(p.errs.length === 0, 'no errors (misc): ' + p.errs.join('|'));

// ---------- premium: progress page, grouped settings, streaks, night, tap sounds, lock screen, motion, launch
p = await page(b, { mode: 'degrees', ton: 'maj', degSet: 'scale' });
await E(p, () => { window.__vib = []; navigator.vibrate = x => { __vib.push(x); return true; }; });
// five right in a row: logged for today, streak moment fires
await E(p, () => { for (let i = 0; i < 5; i++) { nextQuestion(); answerDegree(Q.target); } });
await p.waitForTimeout(500);
ok(await E(p, () => STATS.days[dayKey()].degrees.n === 5 && STATS.best >= 5), 'answers are logged per day; best streak kept');
ok(await E(p, () => $('#streakBadge').textContent === '×5' && $('#streakBadge').classList.contains('go') && __vib.some(v => v.length === 3 && v[0] === 10)), 'every 5 in a row: badge + double tick');
// a couple of mix-ups, then open Progress from the score
await E(p, () => { nextQuestion(); Q.target = 8; answerDegree(7); nextQuestion(); Q.target = 8; answerDegree(7); });
await p.click('#score'); await p.waitForTimeout(200);
ok(await E(p, () => !$('#progress').hidden && document.querySelectorAll('#progBody .tile').length === 3), 'score opens Progress with three tiles');
ok(await E(p, () => document.querySelectorAll('#progBody .bar').length === 30 && document.querySelectorAll('#progBody .hit').length === 30), '30-day chart has a bar (or empty mark) per day');
ok(await E(p, () => document.querySelectorAll('#progBody rect[data-tip^="Played"]').length === 132), 'mix-ups grid: 12×12 minus the diagonal');
ok(await E(p, () => [...document.querySelectorAll('.mixes li')].some(li => li.textContent.includes('♭6') && li.textContent.includes('5'))), 'top mix-ups list names ♭6 → 5');
await E(p, () => document.querySelectorAll('#progBody .hit')[29].dispatchEvent(new MouseEvent('click', { bubbles: true })));
ok(await E(p, () => !$('#tip').hidden && $('#tip').textContent.startsWith('Today')), 'tapping a day shows its numbers');
await E(p, () => document.querySelector('#progModes [data-v=intervals]').click());
ok(await E(p, () => progMode === 'intervals' && $('#progBody').textContent.includes('No mix-ups yet')), 'switching modes in Progress');
await E(p, () => closeProgress());
// grouped settings, mood, tap sounds
await p.click('#btnGear'); await p.waitForTimeout(150);
ok(await E(p, () => document.querySelectorAll('#settings .grp').length >= 4 && !!document.querySelector('#openProgress')), 'settings in grouped sections, with a Progress row');
await E(p, () => { document.querySelector('#settings [data-seg=mood] [data-v=night]').click(); });
ok(await E(p, () => document.body.dataset.mood === 'night' && document.documentElement.dataset.theme === 'dark'), 'Night mood: darker and forced dark');
await E(p, () => { document.querySelector('#settings [data-seg=mood] [data-v=day]').click(); });
ok(await E(p, () => document.body.dataset.mood === '' && !document.documentElement.dataset.theme), 'Day mood restores');
await E(p, () => closeSheet());
await E(p, () => { window.__clicks = 0; const o = AudioBufferSourceNode.prototype.start; AudioBufferSourceNode.prototype.start = function () { if (this.buffer === clickBuf) __clicks++; return o.apply(this, arguments); }; });
await p.click('#btnReplay'); ok(await E(p, () => __clicks === 1), 'tap sound on a control');
await E(p, () => { S.taps = false; __clicks = 0; }); await p.click('#btnReplay'); ok(await E(p, () => __clicks === 0), 'tap sounds can be turned off');
// motion classes
await p.click('.tabs [data-mode=intervals]'); ok(await E(p, () => $('#nodes').classList.contains('enter') && $('#field').classList.contains('swap')), 'mode switch animates labels in');
await E(p, () => { mainAction(); answerInterval(Q.target); }); ok(await E(p, () => $('#prompt').classList.contains('pop')), 'answer pops in');
ok(await E(p, () => !document.querySelector('#intro')), 'launch fade only in the home-screen app');
ok(p.errs.length === 0, 'no errors (premium): ' + p.errs.join('|'));

// lock-screen controls: Media Session handlers drive Pocket mode
p = await page(b, { mode: 'intervals', voice: 'off' });
await E(p, () => { window.__h = {}; navigator.mediaSession.setActionHandler = (a, f) => { __h[a] = f; }; HTMLMediaElement.prototype.play = function () { this.__playing = true; return Promise.resolve(); }; });
await p.click('#btnGear'); await p.click('#btnPocket'); await E(p, () => closeSheet()); await p.waitForTimeout(400);
ok(await E(p, () => pocket && mediaEl && mediaEl.__playing && navigator.mediaSession.playbackState === 'playing' && navigator.mediaSession.metadata.album === 'Tonal Field'), 'Pocket mode shows as playing on the lock screen');
const q1 = await E(p, () => JSON.stringify(Q));
await E(p, () => __h.nexttrack()); await p.waitForTimeout(150);
ok(await E(p, (a) => pocket && JSON.stringify(Q) !== a, q1), 'lock-screen next skips to a new question');
const q2 = await E(p, () => JSON.stringify(Q));
await E(p, () => __h.previoustrack()); await p.waitForTimeout(150);
ok(await E(p, (a) => JSON.stringify(Q) === a, q2), 'lock-screen previous replays the same question');
await E(p, () => __h.pause()); ok(await E(p, () => !pocket && navigator.mediaSession.playbackState === 'paused'), 'lock-screen pause stops Pocket mode');
await E(p, () => __h.play()); ok(await E(p, () => pocket), 'lock-screen play starts it again');
await E(p, () => togglePocket());
ok(p.errs.length === 0, 'no errors (media session): ' + p.errs.join('|'));

await b.close();
process.exitCode = ok.done() ? 1 : 0;
