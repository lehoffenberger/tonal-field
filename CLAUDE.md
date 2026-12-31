# ToneField — project context

## What it is
ToneField (renamed from Tonal Field) is an ear-training web app, at
lehoffenberger.github.io/tonefield/ (the repo was renamed from tonal-field; this session can't
rename repos, the owner does it in GitHub settings). Storage keys (`tf2.*`) and the backup's
internal id (`app:'tonal-field'`) keep the old name so old backups still load. Installs made at
the old /tonal-field/ address keep running offline (the service worker never caches a 404 and
falls back to its last good copy) and `checkMoved()` shows them a "ToneField has moved" panel
with Copy progress and the new address. It's a single self-contained file
(`index.html`, originally `tonal-field.html`) with inline CSS and JS, no build step
and no dependencies. The only external resources are Google Fonts (Unbounded, Sora,
VT323, Space Mono). All sound is synthesized live with the Web Audio API; there are
no audio files.

## Goal
Keep improving it, and run it as an app on my phone: hosted on GitHub Pages, added
to my home screen as an installable PWA with offline support.

## Repo layout
- `index.html` — the whole app.
- `manifest.webmanifest`, `icons/` — PWA install metadata and icons.
- `sw.js` — service worker: caches the app shell and Google Fonts for offline use.
  **Bump `VERSION` in `sw.js` whenever `index.html` or the icons change**, or phones
  keep serving the old cached copy.
- The manifest and service-worker tags live in `index.html` (`<head>` and just before `</body>`).

## Modes (tabs, beginner to advanced)
0. Intervals: two notes (up, down, both, or together); name the interval on the circle
   (P4 P5 P8 / major scale / all 12). Feedback includes a reference song.
1. Degrees: a drone/cadence sets the key, then one note plays; identify the scale
   degree on a 12-position circle (1 3 5 / scale / all 12; major or minor; 1–2 octaves).
   "Notes per question" 2–4 turns it into melodic dictation (answer in order, with Undo).
   Answers resolve by holding the degree long, then walking home (5 in C: long G, A B C).
1b. Sing: the key plays, a degree shows big (orange on the circle); sing it. Mic pitch
   detection (McLeod-style normalized autocorrelation, `detectPitch`) drives a live needle;
   ~0.6 s within ±45 cents passes, any octave. Skip counts as a miss. Sensitivity
   Low/Normal/High (`MIC` gate + clarity; High enables the phone's mic auto-gain). With the
   drone on, the quietest mic level is learned and only louder sound counts, so drone bleed
   can't pass a note. Brief dropouts barely drain the hold. The mic is only open
   on this tab (audioSession 'play-and-record' while open, back to 'playback' after).
   iPhone plays everything quieter while the mic is on, so with the mic open (and only where
   navigator.audioSession exists) the master gets `MIC_BOOST` (~+3 dB; more would push the
   cadence+drone peak past the limiter).
2. Chord quality: maj, min, dim, aug, plus optional maj7, 7, m7, ø7, °7, played as
   block chord, arpeggio, or both.
3. Chords in a key: a cadence sets the key, then 1–4 chords play; answer with Roman
   numerals placed on the circle at their root's position. Major-key groups: diatonic
   triads and sevenths, borrowed, secondary dominants. Minor-key groups: natural minor,
   harmonic dominants, sevenths, color chords (Dorian IV, ♭II, Picardy I).
   Optional step for single chords: type the chord name (e.g. F#m, Bb7). Spelling is
   checked; enharmonic answers get "right sound, spelled X".
   Multi-chord questions are "Musical" by default (built from harmonic function:
   tonic → predominant → dominant, secondaries resolve to their target) or "Random".
4. Find the key: inspired by Sonofield's Key Seeker. 24 procedurally generated looping
   songs in four styles, difficulty 1–5. Tap/hold piano keys to test notes; double-tap
   (or press a key twice) to choose home; pick maj/min, then check. Each visit moves the
   song to a random key (setting). Difficulty filter, tempo, random song in Settings.
   Song dots sit in a ring around the circle. After two wrong checks a bulb button plays
   the song's home chord as a hint.
   Listen (mic button): live key detection of music around you. Spectral peaks from an 8192-pt
   analyser are folded into a chroma vector, smoothed (~2 s), and correlated with the
   Krumhansl–Kessler major/minor profiles for all 24 keys (`keyScores`); the shown key changes
   only after a new one leads for ~1.2 s. The 12 note names ring the circle (C at top),
   brighter when heard; the key's notes and home stand out. "Practice in this key" sets the key
   (Always X) and opens Degrees. Labels are built once and updated in place (re-rendering every
   tick restarted their glide-in animation and kept them invisible).

## Other features
- Stats with confusion tracking. Weighting uses each item's last 20 tries (`h` array),
  so learned items stop coming up; no back-to-back repeats when 4+ items are on.
- Weak-spots practice (Settings) and session goals (10/25/50) with an end summary and
  "Practice these". Score in the header shows right/answered, goal left, streak.
- Tap the circle to start or go to the next question; optional auto-advance.
- Haptics (`hap(kind)`: tick/success/error/double/done): a tick on every control tap, one
  for right, two for wrong, three when a session ends, a double tick when choosing home.
  Android uses navigator.vibrate; iPhone (iOS 18+) has no vibration API, so the app clicks
  a hidden `<input type="checkbox" switch>` label, which plays the system haptic. Only works
  from a tap. Screen kept awake in Pocket mode.
- Drones: per-mode switches (Degrees `drone`, Chords in a key `ctxDrone`, Chord quality
  `qualDrone` on each chord's root, Sing `singDrone`). The drone is tonic + fifth as soft
  filtered sawtooths (170 Hz high-pass, 1 kHz low-pass) so phone speakers can play its
  overtones; ~21 dB under a note on a phone at the default volume (`DRONE`; the owner found
  ~12 dB under far too loud).
- Progress page (tap the header score, or Settings → Progress): today / 30-day / best-streak
  tiles, accuracy per day for 30 days (one blue series, tap a day), a mix-ups grid (rows
  played, columns answered; one orange scale) with a top mix-ups list, weak spots and the
  per-item list. Data: `STATS.days[YYYY-MM-DD][mode]={n,c}` (last 120 days), `STATS.best`.
- Streak moments every 5 in a row: "×5" badge under the score, a warp in Interstellar, an
  LED chase on the radio, a double tick.
- Tap sounds: a soft low "tok" on controls: a fast downward sine sweep (~950→430 Hz) plus
  low-passed noise, so it reads as a knock, not a note; centre ~850 Hz (Interstellar) /
  ~1 kHz (radio, a bit tighter). The first version centred ~11.7 kHz and was too shrill.
  Header speaker button (`#btnTaps`) and Settings → Tap sounds toggle it.
- Mood: Auto (night 8 pm–7 am) / Day / Night. Night forces dark, dims (overlay), halves star
  speed and count, softens the corona.
- Motion: labels glide in on mode change (`#nodes.enter`, `--i` stagger), the answer pops,
  feedback slides up, the field fades between modes; all off with reduced motion.
- Launch: iPhone launch images in icons/splash/ (made by tests/tools/splash.mjs) and, in the
  home-screen app only, a logo overlay (`#intro`) that fades into the app.
- Lock screen / earbuds for Pocket mode: a silent looping <audio> makes iOS show Now Playing;
  Media Session play/pause toggle Pocket mode, next skips, previous replays the question.
- Settings are grouped into inset cards (`groupify`) like iOS Settings.
- Share with a friend: a quiet link under the Settings rows copies the app's address (no query/hash).
- Get the app: `IS_APP()` (display-mode standalone / navigator.standalone) hides all of it in
  the home-screen app. In a browser, Settings has a "Get the app" row opening steps for the
  detected platform (`installPlatform`: iPhone Safari, iPhone Chrome/Firefox/Edge, Android,
  in-app browsers like Instagram, Mac Safari, desktop). Chrome/Edge/Android get a real
  Install button via `beforeinstallprompt`. On iPhone with progress, it offers Copy progress
  (Safari and the home-screen app don't share storage). After 5 answers, one line under an
  answer suggests it, once per launch; "Not now", "How" or installing ends that for good.
- Pick exactly what's practiced: chip rows in Settings (`pickRow`/`togglePick`). Degrees,
  Sing and Intervals have presets plus "Custom" (`degPick`/`singPick`/`intPick`); Chord
  quality toggles each quality; Chords in a key toggles single chords (`S.chordOn[id]`,
  falling back to the group switch, which shows a half-way knob when mixed). The last item
  can't be removed.
- Key: "New every question", "Random, then keep it" (`S.heldKey`, with a "new key" link)
  or "Always <key>" (Degrees, Sing, Chords in a key share it). Intervals have a Starting
  note (`intRoot`) and Chord quality a Root (`qualRoot`): random or fixed.
- Backup in Settings: copy/paste or save/load a JSON of settings + stats. On iPhone,
  Safari and the home-screen app have separate storage.
- iOS: `navigator.audioSession.type='playback'` so sound ignores the silent switch; the
  AudioContext is resumed from any non-running state (calls, app switching).
- Pocket mode (Intervals, Degrees, Chord quality, Chords in a key): hands-free. Each answer
  is spoken, then played. "Answer voice": Recorded (default) plays clips from `voice/`
  through Web Audio, so it keeps working with the screen off; Phone uses speechSynthesis
  (iOS stops it when the screen locks; first words must come from a tap); Off = music only.
  Voice clips were made with Flite (ffmpeg's `flite` filter, voice "slt"); to add a phrase,
  generate `voice/<words-with-dashes>.mp3` the same way and add it to VOICE_FILES in sw.js.
- After a miss the app plays your answer, then the right one ("Hear both", Settings).
- Sound: Grand piano uses Salamander Grand Piano samples in `piano/` (every 3 semitones,
  pitch-shifted between; credits in piano/CREDITS.txt). A convolver reverb sits on the
  master bus (per-sound amount, toggle in Settings).
- Free play: tap a chord or degree between questions to hear it.
- Loudness and clarity (tuned for phone speakers, which play almost nothing under ~500 Hz):
  levels are set with headroom (`LOUD` for chord notes, `SOLO` for single notes, chord
  notes scaled by 1/sqrt(count)) so everything peaks around -5 to -9 dBFS and the limiter
  (threshold -1.5 dB) never engages. Don't push levels into the limiter: browser
  compressors add automatic make-up gain, so a low threshold boosts then crushes the sound
  (audible pumping/saturation; this happened once). No detuned unison oscillators (they
  beat: a single glass note swung 9 dB); the drone is tonic + fifth only, so it doesn't
  double chord tones. Glass and sine are struck-then-fading (not sustained pads) with energy
  in the overtones and a 180 Hz high-pass per voice: steady, fundamental-heavy tones made
  phone speakers distort at high volume while the grand piano didn't. Keep their profile
  close to the piano's (avg power, crest factor ~15 dB, ~-11 dB decay in the first second).
  Chords sit around middle C (bass the octave below, always under the
  chord), reverb is light, block chords roll bottom to top ~22 ms per note, and Chords in a
  key has "Notes, then together" playback. Measure with an OfflineAudioContext render:
  compare against a render with the limiter neutralized (threshold 0, ratio 1, reverb off)
  and check peaks, plus a 500 Hz high-pass "phone" for speaker loudness.
- Settings and stats are saved in localStorage (wrapped in try/catch).
- Keyboard shortcuts for every mode, listed in the "?" help panel.

## Themes (one toggle button in the header)
- Interstellar: a black hole at the circle's center (corona, swirling accretion
  streaks, and a photon ring that doubles as the live waveform). Slow hyperspace-style
  star streaks emerge from the hole. A correct answer sends a blue pulse ring out from
  the center plus a gentle warp surge; a wrong answer sends an orange pulse.
  Default sound is a glassy pad.
- Pocket radio: a retro 3D handheld device ("TF-64"). Scanlined screen with a pixel
  sine-wave scope that blinks blue (right) or orange (wrong), a raised dial knob with
  an orange needle, and a speaker grille. Default sound is pure sine waves.
- Both themes have light and dark variants that follow the device setting.

## Design rules
- Palette is blue, gray and orange. Blue means correct, orange means wrong for answer
  feedback. Orange is also the decorative accent (black hole glow, radio needle, radio
  buttons, selection marks); the owner likes it and doesn't find it confusing.
- As little text as possible on the main screen. No routine prompts: the center shows
  the key name and, after answering, the answer big in blue/orange. Controls are icon
  buttons (replay, hear the key, undo, resolve home, next) with aria-labels; a ▶ in the
  center starts. Feedback is one line (your answer struck through → the right one); the
  "feel" sentence shows only after a miss. Explanations belong in the "?" help panel.
- Minimal and clean, like Sonofield. Mostly bare text, not boxed buttons.
- Everything must fit on one screen with no scrolling. The circle resizes to the
  available height. Landscape on phones puts the circle left and controls right.
- Tap targets are at least 44px; tabs use short labels under 700px wide.
- Circle labels must pop: Interstellar gives them a halo in the background color and
  fades star streaks behind them; the radio engraves them, large, on the dial.
- The radio dial nearly fills the device; the body spans nearly the full width; landscape
  centers the dial + controls pair. Realism: plastic grain, screen bezel and glass glare,
  side volume wheel, perforated grille, rubber round keys (orange for Next).
- Play buttons (start, Find the key) sit exactly at the circle's center.
- Piano keys: no text selection or callouts (-webkit-user-select / -webkit-touch-callout),
  touch defaults blocked (stops iOS double-tap zoom), and any finger lift, blur or app
  switch releases held notes.
- No overlapping text, at any screen size, in either theme.
- Settings live in a slide-out panel behind the gear icon; help lives behind "?".
- Abbreviate quality names (maj, min, dim, aug).

## Testing
`cd tests && npm install && npm test` serves the app on :8765 and runs three suites
(`node run.mjs audio|behavior|layout` for one): audio levels/headroom/phone loudness/drone,
behavior (flows, haptics incl. the iPhone switch path, drones, Sing with a fake mic,
Find the key, voice clips, backup) and the layout sweep (screenshots in tests/shots/).
Keep tests in the repo: the session scratch folder gets wiped. Playwright uses
`executablePath: '/opt/pw-browsers/chromium'`. Check both themes, light and dark, at
320×568, 375×667, 390×844, 430×932 and landscape 844×390 / 667×375 for text overlap,
clipping and page growth. CSS gotcha: narrow-phone overrides live at the end of the
stylesheet so later base rules don't silently beat them.

## Ideas not yet built
- Sampled instrument sounds.
- Real-song excerpts for Find the key.
- Syncing progress between devices.
