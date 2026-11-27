// Audio checks: levels, headroom (the limiter must stay idle), phone-speaker loudness,
// glass/sine behaving like the piano on a small speaker, and an audible drone.
import { browser, page, tally, AUDIO_HELPERS } from './lib.mjs';

const b = await browser();
const p = await page(b);
await p.addScriptTag({ content: AUDIO_HELPERS });
const ok = tally('audio');
const SR = 48000;

const r = await p.evaluate(async () => {
  const out = {};
  for (const snd of ['glass', 'sine', 'grand']) {
    const chord = await __render(snd, 2.2, () => playVoicings([voicing(0, 'maj', 0, null)], .05, 1.8));
    const cad = await __render(snd, 3.2, () => { startDrone(0); playVoicings(cadenceVs(0, 'maj'), .05, .6); });
    const note = await __render(snd, 2, () => { const bb = bus(); tone(bb, tonicBase(0) + 4, .05, 1.2, SOLO); });
    const ph = await __phone(chord);
    out[snd] = {
      chordPeak: __peak(chord), cadenceDronePeak: __peak(cad), notePeak: __peak(note),
      chordPhone: __db(ph, 0, 48000*1.5),
      // how much the sound fades from the start of the chord to ~1.3 s later (piano ~ -15 dB)
      fade: +(__db(chord, 48000*1.0, 48000*1.6) - __db(chord, 48000*.05, 48000*.35)).toFixed(1),
    };
  }
  // drone on its own vs a single note, through the phone speaker
  const dr = await __render('glass', 3, () => startDrone(0), { droneVol: .5 });
  const nt = await __render('glass', 2, () => { const bb = bus(); tone(bb, tonicBase(0) + 4, .05, 1.2, SOLO); });
  out.drone = { phone: __db(await __phone(dr), 48000*1.6, 48000*2.8), notePhone: __db(await __phone(nt), 48000*.1, 48000*1.2) };
  out.drone.belowNote = +(out.drone.notePhone - out.drone.phone).toFixed(1);
  // tap click: energy-weighted average frequency (lower = less shrill)
  out.click = {};
  for (const sk of ['space', 'radio']) {
    S.skin = sk; const d = await __render('glass', .2, () => tapSound());
    const N = 4096, re = new Float64Array(N), im = new Float64Array(N); for (let i = 0; i < N; i++) re[i] = d[i] || 0;
    for (let i = 1, j = 0; i < N; i++) { let bit = N >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; } }
    for (let len = 2; len <= N; len <<= 1) { const a = -2 * Math.PI / len; for (let i = 0; i < N; i += len) for (let k = 0; k < len / 2; k++) { const c = Math.cos(a * k), sn = Math.sin(a * k), xr = re[i + k + len / 2] * c - im[i + k + len / 2] * sn, xi = re[i + k + len / 2] * sn + im[i + k + len / 2] * c; re[i + k + len / 2] = re[i + k] - xr; im[i + k + len / 2] = im[i + k] - xi; re[i + k] += xr; im[i + k] += xi; } }
    let num = 0, den = 0; for (let k = 1; k < N / 2; k++) { const e = re[k] * re[k] + im[k] * im[k]; num += e * k * 48000 / N; den += e; }
    out.click[sk] = { centroid: Math.round(num / den), peak: __peak(d) };
  }
  S.skin = 'space';
  // bass always below the chord
  let bad = 0;
  for (let rt = 0; rt < 12; rt++) for (const q of Object.keys(QUAL)) for (let inv = 0; inv < 4; inv++) for (const prev of [null, 55, 60, 66, 70]) { const v = voicing(rt, q, inv, prev); if (v.bass >= v.upper[0]) bad++; }
  out.bassAboveChord = bad;
  return out;
});
console.log(JSON.stringify(r));
for (const s of ['glass', 'sine', 'grand']) {
  ok(r[s].chordPeak < -1.5 && r[s].cadenceDronePeak < -1.5 && r[s].notePeak < -1.5, `${s}: peaks stay under the limiter (${r[s].chordPeak}/${r[s].cadenceDronePeak}/${r[s].notePeak})`);
  ok(r[s].chordPeak > -10 && r[s].notePeak > -12, `${s}: not too quiet (${r[s].chordPeak}/${r[s].notePeak})`);
  ok(r[s].chordPhone > -26, `${s}: audible on a phone speaker (${r[s].chordPhone} dB)`);
}
ok(r.glass.fade < -8 && r.sine.fade < -8, `glass/sine fade like struck notes (${r.glass.fade}/${r.sine.fade})`);
ok(Math.abs(r.glass.chordPhone - r.grand.chordPhone) < 3, 'glass as loud as the piano on a phone');
ok(r.drone.belowNote < 26, `drone audible on a phone speaker (${r.drone.belowNote} dB under a note)`);
ok(r.drone.belowNote > 16, `drone sits well under the notes (${r.drone.belowNote} dB)`);
for (const sk of ['space', 'radio']) {
  ok(r.click[sk].centroid < 1400 && r.click[sk].centroid > 550, `${sk} click is low but phone-audible (centre ${r.click[sk].centroid} Hz)`);
  ok(r.click[sk].peak < -6 && r.click[sk].peak > -30, `${sk} click level (${r.click[sk].peak} dB)`);
}
ok(r.bassAboveChord === 0, 'bass always under the chord');
ok(p.errs.length === 0, 'no page errors: ' + p.errs.join('|'));
await b.close();
process.exitCode = ok.done() ? 1 : 0;
