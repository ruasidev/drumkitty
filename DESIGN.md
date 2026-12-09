# How DrumKitty works

Plain ES modules with no build step. Everything under `src/` that doesn't touch the DOM or Web Audio is tested in node.

```
drums.js     the drum sounds, rendered sample by sample (pure math; runs in a worker, the page or node)
engine.js    the kit: plays the rendered takes, the bass synth, channels, room, master bus
beats.js     the beat language: grids, lists, loops, events, each(), swing; Beat Script text
fills.js     the fills, and which bars get one
sequencer.js the kit's sixteen drums, time signatures, timing
presets.js   the beat library
wav.js       BURN TO CD: offline render and WAV encoding
share.js     beats in links
wm.js        the window manager and context menus
app.js       the windows' contents and everything else on the desktop
```

## The beat language

There are two layers, so ordinary beats stay short and odd ones need no new syntax.

1. **Events.** Every beat compiles to a list of `[at, kind, velocity]`, where `at` is in sixteenths from the start of
   the bar and may be fractional. Quintuplets, flams, pushes and anything off the grid are written this way, as
   `events: [...]` on the beat.
2. **Grids, with escape hatches.** Most of a beat is grids, one per instrument. A track can be:
   - a string, played every bar;
   - a list of strings, one per bar, taking turns;
   - `{ grid, loop: true }`, which runs at its own length across bar lines (polymeter);
   - `{ grid, nudge: ms, gain }`, for feel and level.

   `each(bar, rng)` returns extra events for any bar, for patterns that are worked out rather than written:
   improvised comping, random hat rolls, an airhorn every other bar.

Swing is a time warp applied after everything else, so it affects events and grids alike. `toScript` and `fromScript`
turn a beat into the text in beat.txt and back. `fromScript` reports errors by line, and an `each()` survives a round
trip because it's re-attached from the library by file name.

## The sound

`drums.js` renders each drum from a model of the instrument rather than a recording. A few building blocks do most of
the work:

- **`ring`** adds a decaying partial. Long partials use a rotating phasor, so hundreds of them are cheap. Drumheads use
  a version whose pitch starts high and sags back, the way a head stretched by the stick does.
- **`cloud`** adds the dense higher modes of a drumhead. The pitches are fixed per drum, so it's the same drum every
  hit. Without them a drum sounds like a sine wave with noise on it.
- **`pulse`** is the stick or beater landing. It's narrower, and so brighter, the harder the hit.
- Noise, biquad filters and soft saturation.

Each instrument is built from these:

- **Kick.** A damped head whose pitch sags, the front head answering a hair later, air from the port, and the beater
  click.
- **Snare.** The head plus the wires: noise and crackle that start a moment after the hit and are modulated at the
  head's own pitch, because the wires slap the bottom head every cycle. Ghost notes are mostly wires; full hits are
  rimshots.
- **Toms.** Deeper pitch sag and a longer ring, with the snare wires buzzing along quietly.
- **Cymbals and hats.** Fixed sets of partials (two hats pressed together, a crash, a ride with its stick "ping")
  with the high partials swelling in after the hit, plus noise. They're stereo: two overhead mics hear slightly
  different phases.
- **Shaker.** Bead collisions, after Perry Cook's model of maracas: random clicks as the beads lose energy, each one
  ringing the shell.
- **Clap.** Four or five people a few milliseconds apart, plus a room.
- **Scratch.** A synthesized "ahh" played back at the speed of a hand pushing a record, louder the faster it moves.
- **Air horn.** Band-limited saws scooping into pitch.

`render(kind, rate)` makes every take of every velocity layer from seeded random numbers, so the kit is the same on
every load. It takes about a second for the whole kit, done in `sound-worker.js` while the splash screen is up. The kit
renders at 48 kHz. If the sound card runs at another rate, it renders again at that rate in the background, so the
browser never has to resample a hit.

`engine.js` plays a hit by picking the velocity layer nearest the hit's strength and a take other than the last one,
then scaling to the exact velocity. Single-layer sounds also get duller when played softly. Every instrument has a
channel with a level, a pan and a send to a convolution room. The room's impulse response comes from `drums.js` at
the context's own rate. A closed hat chokes the open one. Everything meets on a bus with glue saturation, a compressor
and a limiter. A sound dropped onto a pad replaces that drum's takes until the page closes.

## The window manager

Every `<section data-win>` in index.html becomes a window. It gets a title bar, resize handles and a taskbar button.
Windows focus, minimize, maximize, close, cascade and tile, and the layout is saved in localStorage. While a window is
being dragged or resized, its edges snap to the screen's and to other windows' within 10 px. Under 920 px wide the
windows stack down the page. A window announces changes with `wm:open` and `wm:resize` events.
