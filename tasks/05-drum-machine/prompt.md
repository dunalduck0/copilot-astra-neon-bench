Build a 16-step drum machine that runs entirely in the browser, delivered as one file: `index.html` in the current directory.

## Hard constraints

- Exactly one deliverable file, `index.html`, with all CSS and JavaScript inline. No other `.html`, `.js` or `.css` files, no `<script src>`, no stylesheet links.
- Fully offline: no CDNs, web fonts, images, audio files or any other network request. No `http://`, `https://` or protocol-relative `//` URLs in `src`, `href`, `url(...)` or `@import`.
- All sound is synthesized live with the Web Audio API (`AudioContext`, oscillators and/or generated noise `AudioBuffer`s). No samples, no `<audio>` elements.
- Zero console errors or uncaught exceptions, both on load and while using the app.
- Include `<meta name="viewport" content="width=device-width, initial-scale=1">`.

## Features

1. **Four synthesized voices**, one track each, labelled visibly: **Kick**, **Snare**, **Closed Hi-Hat**, **Clap**.
2. **16-step grid**: each track has 16 toggleable steps.
3. **Per-track mute** button and **per-track volume** slider.
4. **Tempo**: a BPM slider from 60 to 200 with a live numeric readout.
5. **Swing**: a slider from 0 to 60 (percent) with a live readout. Swing delays the odd-numbered steps (1, 3, 5, …, counting from 0) by an amount proportional to the swing value.
6. **Three built-in patterns** named exactly `House 124`, `Boom Bap 92` and `Electro 132`. Loading one replaces the whole grid with that pattern and sets the BPM to the number in its name. The three grids must be different from each other. `House 124` is loaded on start-up.
7. **Transport**: a Play/Stop button, and the **Spacebar** toggles play/stop from anywhere on the page (including while a button or slider has focus) without scrolling the page or double-triggering.
8. **Playhead**: the step currently playing is visibly highlighted in the grid.
9. **Oscilloscope**: a live waveform of the actual audio output drawn on a `<canvas>`, fed by an `AnalyserNode` connected to the master output.
10. **Responsive**: usable down to a 390 px wide viewport with no horizontal page overflow (no sideways scrolling).

The audio context should be created/resumed on the first user interaction (play, Space, or a click) as browsers require.

## Required hooks (used by automated tests — follow exactly)

| Element | Requirement |
| --- | --- |
| Root | An element with `id="app"` that contains the whole UI. While playing it has `data-playing="true"` and `data-current-step="N"` where N (0–15) is the step currently sounding, updated as playback advances. While stopped: `data-playing="false"` and `data-current-step="-1"`. |
| Steps | 64 `<button>` elements with `data-track` (one of `kick`, `snare`, `hihat`, `clap`) and `data-step` (`0`–`15`). Each has `aria-pressed="true"` when the step is active and `"false"` otherwise; clicking toggles it. |
| Play | `<button id="play">` toggles play/stop. |
| BPM | `<input type="range" id="bpm" min="60" max="200">` plus an element `id="bpm-value"` whose text shows the current BPM. Changing the slider (`input` event) changes the tempo immediately. |
| Swing | `<input type="range" id="swing" min="0" max="60">` plus `id="swing-value"` showing the current value. |
| Patterns | One `<button>` per pattern with `data-pattern="House 124"`, `data-pattern="Boom Bap 92"`, `data-pattern="Electro 132"`. |
| Mute | `<button data-mute="kick">` (and `snare`, `hihat`, `clap`), with `aria-pressed="true"` when that track is muted. |
| Volume | `<input type="range" data-volume="kick">` (and `snare`, `hihat`, `clap`). |
| Scope | `<canvas id="scope">` with a non-zero rendered size that is redrawn continuously while playing. |

When you are done, reply with a short summary of what you built.
