// Behavior checks across modes. Uses a fake microphone (an oscillator) for Sing mode.
import { browser, page, tally, AUDIO_HELPERS } from './lib.mjs';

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
// iPhone: Sing gets ~3 dB back while the mic is on (iOS plays quieter then); elsewhere no change
ok(await E(p, () => Math.abs(master.gain.value - 1) < .02), 'no boost where iOS does not turn the sound down');
p = await singPage({ mode: 'sing', cadence: false });
await E(p, () => { navigator.audioSession = { type: 'playback' }; });
await p.click('#cPlay'); await p.waitForTimeout(400);
ok(await E(p, () => Math.abs(master.gain.value - S.vol * MIC_BOOST) < .02), 'iPhone: Sing is boosted while the mic is on');
await p.click('.tabs [data-mode=degrees]'); await p.waitForTimeout(400);
ok(await E(p, () => Math.abs(master.gain.value - S.vol) < .02 && !mic), 'boost removed when leaving Sing');
// the loudest Sing moment (cadence + drone) with the boost stays at or under the limiter
await p.addScriptTag({ content: AUDIO_HELPERS });
const pk = await E(p, async () => { const d = await __render('glass', 3.2, () => { master.gain.value = S.vol * MIC_BOOST; S.droneVol = .5; startDrone(0); playVoicings(cadenceVs(0, 'maj'), .05, .6); }); return __peak(d); });
ok(pk <= -1.4, 'boosted Sing peak stays at the limiter threshold (' + pk + ' dB)');
ok(p.errs.length === 0, 'no errors (sing boost): ' + p.errs.join('|'));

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
ok(await E(p, () => pocket && mediaEl && mediaEl.__playing && navigator.mediaSession.playbackState === 'playing' && navigator.mediaSession.metadata.album === 'ToneField'), 'Pocket mode shows as playing on the lock screen');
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

// ---------- choose exactly what's included, and how the key behaves
p = await page(b, { mode: 'degrees', ton: 'maj', degSet: 'scale' });
await p.click('#btnGear'); await p.waitForTimeout(150);
const chip = (kind, v) => p.click(`#settings [data-pick=${kind}] [data-v="${v}"]`);
await chip('deg', 8); await chip('deg', 2);
ok(await E(p, () => S.degSet === 'custom' && JSON.stringify(degSet('maj')) === JSON.stringify([0, 4, 5, 7, 8, 9, 11])), 'degree chips: add ♭6, remove 2 (custom set)');
ok(await E(p, () => { for (let i = 0; i < 80; i++) { newDegree(); if (!degSet('maj').includes(Q.target)) return false; } return true; }), 'questions only use the picked degrees');
ok(await E(p, () => document.querySelector('#settings [data-seg=degSet] [data-v=custom]').getAttribute('aria-pressed') === 'true'), 'Custom shows as selected');
for (const v of [0, 4, 5, 7, 8, 9]) await chip('deg', v);
await chip('deg', 11);
ok(await E(p, () => JSON.stringify(degSet('maj')) === '[11]' && !!document.querySelector('#settings .pickmsg')), 'the last degree cannot be removed');
await E(p, () => document.querySelector('#settings [data-seg=degSet] [data-v=triad]').click()); await p.waitForTimeout(50);
ok(await E(p, () => JSON.stringify(degSet('maj')) === '[0,4,7]' && document.querySelectorAll('#settings [data-pick=deg] [aria-pressed=true]').length === 3), 'presets still work and update the chips');
// keys
await E(p, () => { const s = document.querySelector('#sel_key'); s.value = 'hold'; s.dispatchEvent(new Event('change', { bubbles: true })); });
ok(await E(p, () => { const k = S.heldKey; for (let i = 0; i < 30; i++) { newDegree(); if (Q.key !== k) return false; } return k != null; }), '"Random, then keep it" keeps one key');
const k0 = await E(p, () => S.heldKey); await E(p, () => document.querySelector('#settings [data-act=rekey]').click());
ok(await E(p, k => S.heldKey !== k, k0), '"new key" picks a different kept key');
await E(p, () => { const s = document.querySelector('#sel_key'); s.value = '3'; s.dispatchEvent(new Event('change', { bubbles: true })); });
ok(await E(p, () => { for (let i = 0; i < 20; i++) { newDegree(); if (Q.key !== 3) return false; } return true; }), 'a fixed key stays put');
await E(p, () => { const s = document.querySelector('#sel_key'); s.value = 'random'; s.dispatchEvent(new Event('change', { bubbles: true })); });
ok(await E(p, () => { const ks = new Set(); for (let i = 0; i < 40; i++) { newDegree(); ks.add(Q.key); } return ks.size > 4; }), 'random key changes every question');
await E(p, () => closeSheet());
// intervals: picks + fixed starting note
await E(p, () => setMode('intervals')); await p.click('#btnGear'); await p.waitForTimeout(100);
await chip('int', 6); await chip('int', 2);
ok(await E(p, () => S.intSet === 'custom' && intSet().includes(6) && !intSet().includes(2)), 'interval chips: add TT, remove M2');
await E(p, () => { const s = document.querySelector('#sel_intRoot'); s.value = '5'; s.dispatchEvent(new Event('change', { bubbles: true })); });
ok(await E(p, () => { for (let i = 0; i < 40; i++) { newInterval(); if (Q.root % 12 !== 5 || !intSet().includes(Q.target)) return false; } return true; }), 'fixed starting note (F) and only picked intervals');
await E(p, () => closeSheet());
// quality: chips + fixed root
await E(p, () => setMode('quality')); await p.click('#btnGear'); await p.waitForTimeout(100);
await chip('qual', 'maj7'); await chip('qual', 'aug');
ok(await E(p, () => S.quals.maj7 && !S.quals.aug), 'quality chips toggle');
await E(p, () => { const s = document.querySelector('#sel_qualRoot'); s.value = '2'; s.dispatchEvent(new Event('change', { bubbles: true })); });
ok(await E(p, () => { for (let i = 0; i < 30; i++) { newQuality(); if (Q.root !== 2 || Q.target === 'aug') return false; } return true; }), 'fixed root (D), aug never asked');
await E(p, () => closeSheet());
// chords in a key: single chords on/off, group switch, mixed state
await E(p, () => setMode('context')); await p.click('#btnGear'); await p.waitForTimeout(100);
await chip('chord', 'iii');
ok(await E(p, () => !pool('maj').some(c => c.id === 'iii') && document.querySelector('#g_tri').indeterminate), 'turning off iii: never asked, group shows mixed');
ok(await E(p, () => { for (let i = 0; i < 60; i++) { newContext(); if (Q.items.some(it => it.chord.id === 'iii')) return false; } return true; }), 'iii never appears in questions');
await E(p, () => { const g = document.querySelector('#g_sec'); g.checked = true; g.dispatchEvent(new Event('change', { bubbles: true })); });
ok(await E(p, () => ['VofV', 'VofVI', 'VofII', 'V7ofIV'].every(id => pool('maj').some(c => c.id === id))), 'group switch turns on all its chords');
await chip('chord', 'VofII');
ok(await E(p, () => !pool('maj').some(c => c.id === 'VofII') && pool('maj').some(c => c.id === 'VofV')), 'one chord off inside a group');
ok(p.errs.length === 0, 'no errors (picks/keys): ' + p.errs.join('|'));
// header button for tap sounds
await E(p, () => { closeSheet(); S.taps = true; renderTaps(); });
await p.click('#btnTaps'); ok(await E(p, () => S.taps === false && $('#btnTaps').getAttribute('aria-label') === 'Tap sounds off'), 'header button turns tap sounds off');
await p.click('#btnTaps'); ok(await E(p, () => S.taps === true && $('#btnTaps').getAttribute('aria-pressed') === 'true'), 'and back on');

// ---------- Get the app: instructions depend on how the app is opened
const UA = {
  iosSafari: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1',
  iosChrome: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0.6778.73 Mobile/15E148 Safari/604.1',
  android: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
  instagram: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 357.0.0.25.101',
  macSafari: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15',
};
const installText = async (ua, extra) => { const q = await page(b, { mode: 'degrees' }, { userAgent: ua, ...(extra || {}) }); await q.evaluate(() => { openSheet(); }); await q.waitForTimeout(100);
  const shown = await q.evaluate(() => !$('#openInstall').hidden); await q.evaluate(() => openInstall()); await q.waitForTimeout(100); return [q, shown, await q.evaluate(() => $('#installBody').textContent)]; };
let [q, shown, t] = await installText(UA.iosSafari);
ok(shown && t.includes('Share') && t.includes('Add to Home Screen') && t.includes('Add'), 'iPhone Safari: Share → Add to Home Screen steps');
ok(!t.includes('Copy progress'), 'no progress note when there is nothing to carry over');
// opening the steps from Settings counts as seen (nudge off); reset to test the nudge itself
await q.evaluate(() => { closeInstall(); store.set('tf2.nudgeOff', false); for (let i = 0; i < 5; i++) { nextQuestion(); answerDegree(Q.target); } }); await q.waitForTimeout(150);
ok(await q.evaluate(() => !!document.querySelector('#feedback .nudge-line')), 'after five answers, one line under the answer suggests the app');
await q.evaluate(() => { nextQuestion(); answerDegree(Q.target); }); await q.waitForTimeout(150);
ok(await q.evaluate(() => !document.querySelector('#feedback .nudge-line')), 'only once per launch');
await q.evaluate(() => { nudgedThisLaunch = false; nextQuestion(); answerDegree(Q.target); }); await q.waitForTimeout(150);
await q.evaluate(() => document.querySelector('[data-act=nudgego]').click()); await q.waitForTimeout(100);
ok(await q.evaluate(() => !$('#install').hidden && !document.querySelector('.nudge-line') && $('#installBody').textContent.includes('Copy progress')), 'How opens the steps, with the copy-your-progress note');
await q.evaluate(() => { closeInstall(); nudgedThisLaunch = false; nextQuestion(); answerDegree(Q.target); }); await q.waitForTimeout(150);
ok(await q.evaluate(() => !document.querySelector('.nudge-line')), 'never again once used');
ok(q.errs.length === 0, 'no errors (iOS Safari install): ' + q.errs.join('|')); await q.close();
[q, shown, t] = await installText(UA.iosChrome);
ok(shown && t.includes('Add to Home Screen') && t.includes('Safari'), 'iPhone Chrome: share-sheet steps, Safari as fallback'); await q.close();
[q, shown, t] = await installText(UA.instagram);
ok(t.includes('built-in browser') && t.includes('Open in Safari'), 'in-app browser: open in Safari first'); await q.close();
[q, shown, t] = await installText(UA.macSafari);
ok(t.includes('Add to Dock'), 'Mac Safari: File → Add to Dock'); await q.close();
// Android/Chrome: the browser offers installation directly → our Install button uses it
q = await page(b, { mode: 'degrees' }, { userAgent: UA.android });
await q.evaluate(() => { window.__prompted = false; const e = new Event('beforeinstallprompt', { cancelable: true }); e.prompt = () => { window.__prompted = true; }; e.userChoice = Promise.resolve({ outcome: 'accepted' }); dispatchEvent(e); openInstall(); });
ok(await q.evaluate(() => !!document.querySelector('#doInstall')), 'Android: a one-tap Install button');
await q.evaluate(() => document.querySelector('#doInstall').click()); await q.waitForTimeout(150);
ok(await q.evaluate(() => window.__prompted && !document.querySelector('#doInstall')), 'Install opens the browser’s install prompt');
await q.evaluate(() => { closeInstall(); dispatchEvent(new Event('appinstalled')); });
ok(await q.evaluate(() => store.get('tf2.nudgeOff', false)), 'after installing, no more suggestions');
ok(q.errs.length === 0, 'no errors (Android install): ' + q.errs.join('|')); await q.close();
// already the home-screen app: nothing to set up, no entry, no nudge
q = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, userAgent: UA.iosSafari }).then(c => c.newPage());
await q.addInitScript(() => { Object.defineProperty(navigator, 'standalone', { value: true }); localStorage.setItem('tf2.seen', 'true'); });
await q.goto('http://localhost:8765/'); await q.waitForTimeout(400);
ok(await q.evaluate(() => $('#openInstall').hidden && IS_APP()), 'home-screen app: no "Get the app" entry');
await q.evaluate(() => { for (let i = 0; i < 6; i++) { nextQuestion(); answerDegree(Q.target); } }); await q.waitForTimeout(2200);
ok(await q.evaluate(() => !document.querySelector('.nudge-line')), 'home-screen app: no suggestion'); await q.close();

// ---------- share with a friend: copies the clean app link
q = await page(b, { mode: 'degrees' }, { path: '?from=test#x' });
await q.evaluate(() => { window.__copied = null; navigator.clipboard.writeText = async t => { window.__copied = t; }; openSheet(); });
await q.click('#shareLink'); await q.waitForTimeout(100);
ok(await q.evaluate(() => window.__copied === 'http://localhost:8765/' && $('#shareLink').textContent.includes('Link copied')), 'share copies the app link (no extras) and confirms');
await q.waitForTimeout(2400); ok(await q.evaluate(() => $('#shareLink').textContent.includes('Share with a friend')), 'label returns after a moment');
ok(q.errs.length === 0, 'no errors (share): ' + q.errs.join('|')); await q.close();

// ---------- Listen: live key detection from music heard through the mic
const CHORD_MIC = (prog) => { navigator.mediaDevices.getUserMedia = async () => {
  const x = new AudioContext(); await x.resume(); const d = x.createMediaStreamDestination(), mf = m => 440 * Math.pow(2, (m - 69) / 12);
  const voices = [0, 1, 2, 3].map(() => { const o = x.createOscillator(), g = x.createGain(); o.type = 'triangle'; g.gain.value = .12; o.connect(g).connect(d); o.start(); return o; });
  const t0 = x.currentTime; for (let rep = 0; rep < 12; rep++) prog.forEach((ch, i) => { const t = t0 + (rep * prog.length + i) * .6; ch.forEach((m, v) => voices[v].frequency.setValueAtTime(mf(m), t)); });
  return d.stream; }; };
const listenPage = async (prog) => { const c = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }); const q = await c.newPage(); q.errs = []; q.on('pageerror', e => q.errs.push(String(e)));
  await q.addInitScript(() => { localStorage.setItem('tf2.settings', JSON.stringify({ mode: 'key' })); localStorage.setItem('tf2.seen', 'true'); });
  await q.addInitScript(CHORD_MIC, prog); await q.goto('http://localhost:8765/'); await q.waitForTimeout(500); return q; };
// key-finding itself, on clean pitch-class profiles
q = await page(b, { mode: 'key' });
ok(await q.evaluate(() => { const ch = Array(12).fill(0); [0, 2, 4, 5, 7, 9, 11].forEach(p => ch[p] = 1); ch[0] = 2; ch[4] = 1.5; ch[7] = 1.6; const k = keyScores(ch)[0]; return k.pc === 0 && k.ton === 'maj'; }), 'key profiles: C major scale → C major');
ok(await q.evaluate(() => { const ch = Array(12).fill(0); [9, 11, 0, 2, 4, 5, 8].forEach(p => ch[(p) % 12] = 1); ch[9] = 2; ch[0] = 1.5; ch[4] = 1.6; const k = keyScores(ch)[0]; return k.pc === 9 && k.ton === 'min'; }), 'key profiles: A harmonic minor → A minor');
await q.close();
// end to end: C–F–G–C through the mic
q = await listenPage([[48, 60, 64, 67], [53, 65, 69, 72], [55, 67, 71, 74], [48, 60, 64, 67]]);
await q.click('#kListen'); await q.waitForTimeout(300);
ok(await q.evaluate(() => listening && document.body.classList.contains('listening') && !$('#lsCenter').hidden && getComputedStyle($('#piano')).display === 'none'), 'Listen: mic on, piano hidden, live readout shown');
await q.waitForTimeout(7000);
ok(await q.evaluate(() => $('#lsKey').textContent === 'C major'), 'hears C–F–G–C as C major (got ' + await q.evaluate(() => $('#lsKey').textContent) + ')');
ok(await q.evaluate(() => document.querySelector('#nodes .pcl.tonic').textContent === 'C' && document.querySelectorAll('#nodes .pcl.in').length === 6), 'circle marks C as home and the other six scale notes');
await q.click('#lsStop'); await q.waitForTimeout(200);
ok(await q.evaluate(() => !listening && !mic && !document.body.classList.contains('listening') && getComputedStyle($('#piano')).display !== 'none'), 'Stop listening restores Find the key and releases the mic');
ok(q.errs.length === 0, 'no errors (listen C): ' + q.errs.join('|')); await q.close();
// A minor with its raised 7th (E major chord): Am–Dm–E–Am
q = await listenPage([[45, 57, 60, 64], [50, 62, 65, 69], [52, 64, 68, 71], [45, 57, 60, 64]]);
await q.click('#kListen'); await q.waitForTimeout(7300);
ok(await q.evaluate(() => $('#lsKey').textContent === 'A minor'), 'hears Am–Dm–E–Am as A minor (got ' + await q.evaluate(() => $('#lsKey').textContent) + ')');
await q.click('#lsPractice'); await q.waitForTimeout(200);
ok(await q.evaluate(() => S.mode === 'degrees' && S.key === '9' && S.ton === 'min' && !mic), '"Practice in this key" opens Degrees in A minor');
ok(q.errs.length === 0, 'no errors (listen Am): ' + q.errs.join('|')); await q.close();

// ---------- the move to /tonefield/: old installs point the way; the offline cache never saves a 404
q = await page(b, { mode: 'degrees' });
await q.route('**/sw.js?moved=*', r => r.fulfill({ status: 404, body: 'Not found' }));
ok(await q.evaluate(() => checkMoved('/tonefield/')) === false, 'new address: no moved panel');
ok(await q.evaluate(() => checkMoved('/tonal-field/')) === true, 'old address answering 404: moved panel');
ok(await q.evaluate(() => !$('#install').hidden && $('#installTitle').textContent === 'ToneField has moved' && $('#installBody').textContent.includes('Copy progress') && document.querySelector('#installBody a').href === 'https://lehoffenberger.github.io/tonefield/'), 'panel offers Copy progress and the new address');
await q.evaluate(() => closeInstall()); await q.unroute('**/sw.js?moved=*'); await q.route('**/sw.js?moved=*', r => r.abort());
ok(await q.evaluate(() => checkMoved('/tonal-field/')) === false && await q.evaluate(() => $('#install').hidden), 'offline: no false alarm');
await q.evaluate(() => openInstall()); ok(await q.evaluate(() => $('#installTitle').textContent === 'Get the app'), 'Get the app keeps its own title');
ok(q.errs.length === 0, 'no errors (moved): ' + q.errs.join('|')); await q.close();
// service worker: once installed, a real 404 for the page (the site moved) serves the cached app, not the error
{ const { spawn } = await import('node:child_process'); const fs = await import('node:fs'); const os = await import('node:os'); const path = await import('node:path');
  const root = path.resolve(new URL('../', import.meta.url).pathname), top = fs.mkdtempSync(path.join(os.tmpdir(), 'tf-moved-')), dir = path.join(top, 'tonal-field'); fs.mkdirSync(dir);
  for (const f of ['index.html', 'sw.js', 'manifest.webmanifest']) fs.copyFileSync(path.join(root, f), path.join(dir, f));
  for (const d of ['icons', 'piano', 'voice']) fs.cpSync(path.join(root, d), path.join(dir, d), { recursive: true });
  const srv = spawn('python3', ['-m', 'http.server', '8766'], { cwd: top, stdio: 'ignore' }); await new Promise(r => setTimeout(r, 800));
  const c = await b.newContext(); const w = await c.newPage(); await w.goto('http://localhost:8766/tonal-field/');
  await w.evaluate(() => navigator.serviceWorker.ready); await w.reload(); await w.waitForTimeout(1000);
  const controlled = await w.evaluate(() => !!navigator.serviceWorker.controller);
  fs.rmSync(dir, { recursive: true, force: true });
  const direct = await (await fetch('http://localhost:8766/tonal-field/')).status;
  await w.reload(); await w.waitForTimeout(600); const t = await w.title();
  ok(controlled && direct === 404 && t.includes('ToneField'), `after the page 404s (${direct}), the installed app still opens (title: ${t})`);
  await c.close(); srv.kill(); fs.rmSync(top, { recursive: true, force: true }); }

await b.close();
process.exitCode = ok.done() ? 1 : 0;
