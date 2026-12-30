# pitchDetector
Pitch detector app. built with Claude

https://jcyl29.github.io/pitchDetector/

## Code quality

Install the development tools with `pnpm install`.

- `pnpm format` formats the HTML, CSS, and JavaScript files with Oxfmt.
- `pnpm format:check` checks formatting without changing files.
- `pnpm lint` runs Oxlint for JavaScript, html-validate for HTML, and Stylelint for CSS.

Git runs `pnpm format:check` before each commit. To enable the tracked hook in a fresh clone, run `git config core.hooksPath .githooks`.

## Running locally

`pnpm serve` (or `python3 -m http.server 8000 --bind localhost`), then open http://localhost:8000. The server is bound to `localhost`, which browsers treat as a secure context, so the microphone prompt works.

## Using the app

1. Press **Start** and allow the microphone.
2. Hum a note and hold it steady. The bar under the meter fills; when it is full, the note is recorded into the next slot.
3. Pause (or re-articulate, "mm-mm") before humming the same note again. Humming a different note records it straight away.
4. Click a recorded note to open a menu and change it to another pitch, or to delete it. With a mouse you can also drag a note up or down to step through the same pitches. Pressing a note while playback is running stops the playback. **Play** plays the notes back as eighth notes at the playback tempo (80 BPM by default). The download icon at the top right of the card (**Export MIDI**) downloads the same notes, tempo and timing as a `.mid` file. **Reset** clears everything.

`pnpm test` runs the unit tests.

## How it works

### Detecting pitch

Each animation frame (about 60 times a second) the app reads the latest 2048 samples from the microphone. Echo cancellation, noise suppression and automatic gain are turned off, so the signal is not altered.

1. **Silence gate.** If the buffer's volume (RMS) is below the *Silence level*, the frame has no pitch.
2. **YIN algorithm.** The buffer is compared with copies of itself shifted by every possible lag. A repeating sound lines up with itself after exactly one period, so the lag where the difference dips lowest is the period of the note. The first dip below the *YIN threshold* is taken, and a parabola fitted through the points around it gives a more precise lag than whole samples allow.
3. **Frequency and clarity.** Frequency is the sample rate divided by that lag. Clarity is how close the match was (1 is a perfectly repeating wave). Breathy or noisy sounds score low.
4. **Note name.** The frequency is converted to a MIDI note number (A4 = 440 Hz = 69), rounded to the nearest note, with the leftover shown as cents sharp or flat.

This reading is shown live and is deliberately unfiltered, which is why it jumps around while you settle into a hum. Recording uses the steps below instead.

### Recording a note

The note segmenter (`src/music/note-segmenter.mjs`) turns the stream of per-frame readings into discrete notes.

- A frame counts as **voiced** if a pitch was found and its clarity is at least the *Minimum clarity*. Brief unvoiced dropouts shorter than the *Gap to release* are ignored, so they do not split a note.
- The segmenter keeps a sliding window of the last *Hold time* of voiced frames and takes the **median** pitch of the window.
- The pitch is **steady** when every frame in the window is within the *Steadiness tolerance* of that median. The progress bar shows how close the window is to being full and steady. Any outlier frame resets it, so the wobble at the start of a hum is never recorded.
- Once the window has been steady for the full hold time (at least about 85% of it and four frames), the median is rounded to the nearest note and recorded, and the app shows "Recorded".

Recording stops when all slots are full. It is also paused during playback so the microphone cannot record the speakers.

### Detecting repeats of the same note

After a note is recorded the segmenter is **held**: it will not record again until the note is released. There are three ways to release it.

1. **Silence.** No voiced pitch for at least the *Gap to release*. Hum, pause, hum again.
2. **A dip in volume.** For repeats with no pause ("mm-mm-mm"), the segmenter tracks a slowly fading peak of the volume (its memory is *Peak memory*). When the volume falls below *Volume dip* times that peak, and then rises again by *Volume re-attack* times its lowest point, that counts as a new attack and the note is released. The window is cleared, so the repeat must be steady for the full hold time again. A note that only fades away never rises again, so it is not recorded twice.
3. **A different pitch.** If the pitch settles at least *New note distance* away from the held note, it is recorded immediately, with no pause needed.

Notes shorter than the hold time are not recorded.

### Editing and playback

Each recorded note is a native `<select>` listing every semitone within the *Edit range* above and below it, followed by a **Delete note** option. Deleting frees a slot so recording can continue. Playback schedules each note back to back with the Web Audio API, using a piano-like tone made from several decaying sine-wave harmonics, so no audio libraries are needed.

**Export MIDI** writes a Standard MIDI File (format 0, one track, piano) with the tempo set to the current *Playback tempo*. Every note is an eighth note (240 ticks at 480 ticks per quarter note), back to back, exactly as played. The note length is fixed in `src/music/timing.mjs`, not a setting, and playback and export both read it from there.

## Settings

Open **Settings** under the buttons. Changes apply immediately and are saved in your browser (`localStorage`). Hover a label for a short hint, and **Restore defaults** resets everything. With a mouse you can drag a number up or down to change it (hold Shift for finer steps); a plain click on the number lets you type instead. On phones and tablets the inputs are plain native number fields, so tapping one opens the number keypad. Values are checked by the browser's own input validation (min, max, step), so an invalid entry is flagged and not applied. The list, ranges and defaults live in `src/settings/settings.mjs`, and the panel is generated from it.

| Setting | Default | Range | What it does |
| --- | --- | --- | --- |
| Notes to record | 8 | 1–32 | Number of slots. Changing it clears the recording. |
| Playback tempo | 80 BPM | 30–240 | Speed of playback. Each recorded note plays as an eighth note, which at 80 BPM is 0.375 s. |
| Hold time | 200 ms | 50–1000 | How long the pitch must stay steady before it is recorded. Lower catches shorter notes but accepts more wobble. |

**Advanced** (hidden under the Advanced toggle; the three settings above cover most tuning):

| Setting | Default | Range | What it does |
| --- | --- | --- | --- |
| Steadiness tolerance | 0.35 semitones | 0.1–1 | How far the pitch may drift from its median during the hold time. Loosen it for hums with vibrato, tighten it if wrong notes slip in. |
| Gap to release | 120 ms | 40–500 | Silence this long releases the held note so the same pitch can be recorded again. Lower it if quick repeats merge, raise it if one note is recorded twice. |
| Silence level | 0.01 | 0.001–0.1 | Input quieter than this (RMS) is ignored. Raise it if room noise triggers notes, lower it if a quiet hum is missed. |
| Minimum clarity | 0.85 | 0.5–0.99 | Frames less periodic than this (breath, noise) count as unvoiced. |
| Volume dip | 0.5 | 0.1–0.9 | Volume must fall below this fraction of its recent peak to count as a repeat with no pause. |
| Volume re-attack | 1.5× | 1.1–4 | After a dip, the volume must rise by this factor to release the note. |
| New note distance | 0.7 semitones | 0.5–2 | A steady pitch this far from the held note is recorded without needing a pause. |
| Peak memory | 1500 ms | 200–5000 | How quickly the remembered volume peak fades. Used for dip detection. |
| YIN threshold | 0.12 | 0.02–0.4 | Pitch detector strictness. Lower gives fewer octave errors but more dropouts. |
| Edit range | 1 octave | 1–3 | How many octaves above and below a recorded note the edit menu offers. |

## Project layout

Tests sit next to the code they cover (`*.test.mjs`).

- `src/main.mjs`: entry point.
- `src/app/`: the controller that wires everything together.
- `src/audio/`: microphone input, pitch detection and note playback.
- `src/music/`: note and frequency conversion, note timing, MIDI file encoding, and the note segmenter that turns pitch frames into notes.
- `src/settings/`: the list of tunable settings, their defaults and persistence.
- `src/ui/`: the DOM views (tuner readout, note slots, settings panel) and the stylesheet.
- `src/lib/`: small shared helpers (math, option picking, DOM creation, file download, drag-to-adjust).
