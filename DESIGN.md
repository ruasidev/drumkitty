# How DrumKitty works

Plain ES modules with no build step. Everything under `src/` that doesn't touch the DOM or Web Audio is tested in node.

```
drums.js       the kits, the keys and the record noise, rendered sample by sample (pure math: worker, page or node)
engine.js      plays the rendered takes; the bass synth, keys channel, channels, room, kit effects, master bus
beats.js       the beat language: grids, lists, loops, events, each(), chords, swing; Beat Script text
beatcode.js    BEATCODE: beats as programs, run bar by bar; a beat written out as one; examples, help (pure)
beatcode-screen.js  BEATCODE.EXE's DOS screen: the code, the tracker-style pattern, output, menus, dialogs
commands.js    the DOS prompt's commands (pure: tested in node against a pretend app)
terminal.js    the DOS prompt itself: lines, history, Tab completion, DOS colours
scriptview.js  beat.txt's colours and playhead
fills.js       the fills, and which bars get one
sequencer.js   the sixteen drums, the kits' names, time signatures, timing
presets.js     the beat library
viz.js         the visualizers (any number of them) and the VU meter
lcd.js         the seven-segment digits on the player
wav.js         BURN TO CD: offline render and WAV encoding
share.js       beats in links
wm.js          the window manager and context menus
app.js         the windows' contents and everything else on the desktop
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

A beat can also name its `kit`, and carry `keys`: chord lines like `Dm9:8 G13:8`, each chord with its length in
sixteenths. `chordNotes` voices a chord (root between A2 and G#3, the rest stacked above, a slash bass under it), and
the compiler strums the notes a few milliseconds apart with the top one a little louder.

In Beat Script, `each:` is code: a function, or an expression in `bar` and `rng`, compiled by `compileEach` with a few
helpers in scope (`chance`, `pickOf`, `euclid`, `times`). The library beats' own `each()` functions are written out as
their source, so they can be edited like anything else. Beats saved on this computer keep their code. Links never
carry it, because a link from someone else should never run code in your browser.

Swing is a time warp applied after everything else, so it affects events and grids alike. `toScript` and `fromScript`
turn a beat into the text in beat.txt and back, and `fromScript` reports errors by line. A grid shorter than the bar
repeats to fill it, and `euclid(k,n)` writes one.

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
- **Cymbals and hats.** Fixed sets of partials: two hats pressed together, a crash, and a ride with its stick
  "ping". The closed hat is short enough for steady partials. Anything that rings longer goes through `shimmer`:
  noise rung through a narrow resonance at each partial, because a cymbal's modes keep trading energy and waver like
  noise. Steady sines held for seconds sound like wind chimes; the first ride did, with a 452 Hz drone. The high
  partials swell in after the hit. Each channel draws its own noise, so the overheads come out naturally different.
- **Jazz kit.** A brush (a spray of tiny hits over a few milliseconds, slower when soft, until it's a sweep) on a
  quietly answering snare; open toms; the ride with its ping turned down and widened.
- **Arena kit.** The studio drums through `gated`: a Schroeder reverb (four combs, two all-passes) whose tail a gate
  shuts after a fixed time.
- **8-bit kit.** A games console's channels: a 15-bit shift register for noise (long mode hisses, short mode rings),
  polyBLEP pulse waves, a 32-step triangle with no volume of its own, envelopes in 16 steps at 240 Hz.
- **Kitty kit.** A glottal pulse train through three moving formant resonances (ee to ah to ow) for the meows, a
  collar bell's knocked shell for the hats, breath noise for "pfft" and the hiss, a 26 Hz pulsed rumble for the purr.
- **Shaker.** Bead collisions, after Perry Cook's model of maracas: random clicks as the beads lose energy, each one
  ringing the shell.
- **Clap.** Four or five people a few milliseconds apart, plus a room.
- **Scratch.** A synthesized "ahh" played back at the speed of a hand pushing a record, louder the faster it moves.
- **Air horn.** Band-limited saws scooping into pitch.

The **dusty** kit is the studio drums tuned down and damped, then run through `dust()`: a little baked-in room (it
was sampled off a record), tape saturation, the highs rolled off, and a 26 kHz, 12-bit sampler holding each sample
with no smoothing filter. Its effects (`KIT_FX`) add vinyl surface noise while the beat plays, tape wow and flutter on
the keys (a modulated delay), and a darker master tone. The **electro** kit is an early-80s drum machine, worked out
circuit by circuit: a pinged sine for the bass drum, two tuned drums and noise for the snare, and six polyBLEP square
waves (anti-aliased) through band-passes for the hats and cymbal.

The **keys** are an electric piano: a tine at the note's pitch, its "ding" (the bar's second mode, 6.27 times up,
gone in tens of milliseconds), and a tone bar beating against it, all read through an off-center pickup. That
nonlinearity is the "bark", rounder for soft notes and growlier for hard ones. They're rendered every three
semitones at two strengths and bent to pitch when played, through a tremolo that swings them side to side.

The **bass guitars** are Karplus-Strong strings: a period of filtered noise, with the comb of where it was plucked,
goes round a loop one period long (fractional, read with interpolation, the loop filter's delay subtracted so it's in
tune) through a one-pole low-pass, losing a little each time round. The electric is heard through a pickup (another
comb) and a little saturation. The upright is darker, with a body resonance and the thump of the finger. They're
rendered every three semitones and bent to pitch. The other basses (sub, reese, acid, synth, 808) are patches built
live in `engine.js`, each with its own saturation. The kick dips the synth basses so the beat pumps, but barely
touches the guitars.

`render(kind, rate, kit)` makes every take of every velocity layer from seeded random numbers, so the kit is the same on
every load. A kit takes under a second, done in `sound-worker.js` while the splash screen is up. Only the first beat's kit
and the keys are rendered at startup; other kits render when a beat asks for one. Everything renders at 48 kHz. If the sound card runs at another rate, it renders again at that rate in the background, so the
browser never has to resample a hit.

`engine.js` plays a hit by picking the velocity layer nearest the hit's strength and a take other than the last one,
then scaling to the exact velocity. Single-layer sounds also get duller when played softly. Every instrument has a
channel with a level, a pan and a send to a convolution room. The room's impulse response comes from `drums.js` at
the context's own rate. A closed hat chokes the open one. Everything meets on a bus with glue saturation, a compressor
and a limiter. A sound dropped onto a pad replaces that drum's takes until the page closes.

## Bars

A track, the bass or the keys can be a list taking turns bar by bar, so a beat comes round again after the least
common multiple of its lists' lengths (`barsIn`). The sequencer shows a tab per bar. Before a step changes, every part
is written out bar by bar (`spreadBars`, which plays exactly the same), so the change lands in that bar only.
`addBar`, `deleteBar` and `clearBar` work the same way. A loop runs across the bar lines, so a step in it turns up in
other bars too; before one changes, `unloop` writes it out bar by bar for as long as it takes to meet the bar line
again (if that's within 16 bars), and it plays the same. Editing a step while the beat plays stops the view
following it, so the edit lands in the bar on screen.

## BEATCODE

`beatcode.js` compiles a program once (`new Function`, with the drums, settings and pattern tools in scope through
`with`) and runs it at the start of every bar, just before the sequencer compiles that bar. Each run builds a fresh
beat: settings it doesn't set carry over from the last bar, drums it doesn't mention are silent, and `mem` is kept
between bars. A new program is tried on a spare copy first, so a mistake never stops the music. `program(beat)`
writes any beat out as a program, list tracks as `[...]` taking turns by `bar`.

## The DOS prompt

`commands.js` is a table of commands working on a copy of the beat, which they hand back through `ctx.set()`, so undo,
the grid and beat.txt all follow. Anything that isn't a command, but is a drum or a Beat Script key, runs as a line of
Beat Script on top of the beat. `EVERY n command` runs at the start of every nth bar, just before the sequencer
compiles it, so the change is heard at once. `JS` runs JavaScript with the beat and a few helpers in scope.
`terminal.js` is only the window: it doesn't know what a beat is.

## The visualizers

`viz.js` runs one animation loop for every Visualizer window and the player's VU meter. It reads the master bus once a
frame, and the sequencer tells it about every hit, bar and step, so the Beat Wheel, Starfield and the others move with
the drums. Everything is drawn in hard pixels.

## The window manager

Every `<section data-win>` in index.html becomes a window. It gets a title bar, resize handles and a taskbar button.
Windows focus, minimize, maximize, close, cascade and tile, and the layout is saved in localStorage. While a window is
being dragged or resized, its edges snap to the screen's and to other windows' within 10 px. Windows can be added
after the start (`add`, `remove`), which is how extra Visualizers come and go. Under 920 px wide the
windows stack down the page. A window announces changes with `wm:open` and `wm:resize` events.
