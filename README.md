# DrumKitty 2003 ~* Purrfessional Beat Edition *~

**Vibecoded project for fun**

A drum machine for making phat beats, dressed up as the shareware you'd have downloaded off a CD-ROM in 2003. It runs
in a browser with no install, no build and no backend.

```sh
npm start        # python3 -m http.server 4174, then open http://localhost:4174
npm test         # node --test test/
```

## What's on the desktop

| Window | What it does |
| --- | --- |
| **DrumKitty 2003** | The player. Play, stop, record, the BPM/bar/status display, tempo, swing, humanize and volume knobs, the FILLS/BASS/KEYS switches (right-click FILLS to pick which fills), time signature, kit, NUDGE!, BURN TO CD and Send to Friend. |
| **Step Sequencer** | Sixteen rows, one per drum. Click a step to cycle loud, normal, ghost, roll. Drag to paint, right-click to clear. Below the drums, the bass line and the chords (click them to edit them in beat.txt). A tab for each bar: a change only changes the bar on view; **+ Add Bar** copies it to make a new one. PageUp/PageDown switch bars. Play starts from the bar on view, and Stop leaves it on the bar it stopped at. With Follow on, the view moves with the beat; edit a step and it stops following, so your clicks stay in that bar. |
| **Drum Pads** | Sixteen pads. Play them with the mouse or the keyboard (`1-4`, `Q-R`, `A-F`, `Z-V`). With REC on, what you play is written into the pattern. Drop a `.wav` or `.mp3` on a pad to make it play your sound. |
| **Mixer** | A fader, pan knob, mute and solo per drum, plus the bass, the keys and the master. |
| **Visualizer** | Bars, Oscilloscope, Waterfall, Beat Wheel, Starfield, Mystify, Tunnel or VU Needles: right-click to pick, double-click for the next. Window > New Visualizer opens another; have as many as you like. |
| **beat.txt** | The beat as text, in colour, with the step that's playing lit up. Edit it and the beat follows, and the other way round. |
| **BEATCODE.EXE** | A DOS program for writing beats as programs (see below). Alt+X drops to the DOS prompt underneath. |
| **My Beats** | 65 sample beats in folders (Lo-Fi & Chill, Hip-Hop, Breakbeats, Electronic, Jazz & World, Rock & Big Drums, Odd & Silly), and anything you've saved. |
| **README.TXT, Trash Can, FREE_RINGTONES.exe** | Exactly what you think they are. |

Windows drag, resize, minimize, maximize, cascade and tile. They snap to each other's edges (hold Alt not to), and the
layout is remembered. Right-click the desktop, the taskbar and title bars for more. On a phone, the windows stack.

Keyboard: `Space` plays and stops, `T` taps the tempo, `Ctrl+Z` / `Ctrl+Y` undo and redo, `Ctrl+S` saves, `Ctrl+O`
opens My Beats, and arrow keys move around the grid.

## The sound

There are no recordings in it. Everything is rendered when it starts, from models of the real instruments (see
[DESIGN.md](DESIGN.md)). There are seven kits, and each beat picks one:

- **Studio:** drumheads ringing at their real overtones, snare wires buzzing with the head, and cymbals as noise ringing
  through hundreds of narrow resonances.
- **Dusty (lo-fi):** the same drums, tuned down and damped, as if sampled off a record into an old 12-bit sampler. It
  plays with vinyl crackle, rolled-off highs, and tape wobble on the keys.
- **Electro (808-style):** the circuits of an early-80s drum machine: a pinged bass drum, six square waves of "metal"
  for the hats and cymbal, and tuned toms.
- **Jazz:** a small bop kit played with brushes, with a dark, washy ride.
- **Arena (80s):** big drums in a big room, the reverb cut off short by a gate.
- **8-Bit:** a games console's sound chip: a shift-register noise channel, pulse waves, a 32-step triangle, volume in
  16 steps.
- **Kitty:** the toms meow, the hat is a bell on a collar, the snare goes "pfft", the crash hisses, the 808 purrs,
  and the air horn is one very loud MEOW.

The **bass** comes in seven kinds (right-click BASS on the player, or `type=` on the bass line):

- **Finger** and **Upright:** bass guitars, plucked strings modeled note by note. These are the ones for breakbeats,
  funk and jazz.
- **Sub:** a clean, round sine.
- **Reese:** detuned saws drifting against each other, for jungle and drum & bass.
- **Acid:** a squelchy, resonant filter with slides.
- **Synth:** the classic.
- **808:** always tuned where speakers can play it.

The **keys** are an electric piano: a tine with its ding, and a pickup that growls when you play hard, through a
tremolo. Every drum has a few takes, and the main ones have soft/medium/hard layers, so a ghost note sounds different
from a rimshot. Everything plays through a room, a compressor and a limiter.

## Writing beats

In **beat.txt**, one line per thing:

```
bpm: 76
kit: dusty
swing: 0.22
kick: x...|....|..x.|..x. , x...|...x|..x.|....    # a comma: the next bar
snare: ....|x...|....|x... nudge=14                 # 14 ms late, for the lazy feel
hat: o.g.                                           # short grids repeat to fill the bar
rim: euclid(5,16)
keys: Dm9:16 , G13:16 , Cmaj9:16 , Am9:8 A7b9:8      # chords and their lengths in sixteenths
bass: d...|....|..d.|.... , g...|....|..g.|....
each: bar % 4 == 3 ? [[14, 'horn', 1]] : []         # code: extra notes, worked out every bar
```

Grid characters: `x` loud, `o` normal, `g` ghost, `1`-`9` exact velocity, `r` `t` `R` rolls, `f` flam, `?` maybe,
`.` rest. `|` and spaces are just for reading.

In **BEATCODE.EXE**, a beat is a program. It runs again at the start of every bar and says what that bar plays, so it
can change as it goes. On the right, the bar shows tracker style: a row per step, the strength of each hit in hex,
the playing row lit up.

```js
bpm(76); kit('dusty'); swing(0.22)
kick ('x...|....|..x.|..x.', { nudge: -3 })
snare('....|x...|....|x...', { nudge: 14 })
hat  (ghost('o.o.', 0.4))                  // new ghost notes every bar
if (chance(0.5)) rim('....|....|....|...g')
keys(['Dm9:16', 'G13:16', 'Cmaj9:16', 'Am9:16'][bar % 4])
if (bar % 8 == 7) fill('toms')
```

F5 runs it, F8 stops, F1 is the full reference, F2 the examples. With Live Coding on, changes go in at the next bar as
you type, and a mistake keeps the last good version playing.

Under it (Alt+X) is a DOS prompt where anything from beat.txt works as a command (`kick x...|...x`, `bpm 90`), plus
pattern commands (`rand shaker 0.4 ; euclid rim 5 16`), `every 4 rand hat`, `js ...`, `alias`, `color 0a`, `help`
and `demo`. `beatcode` goes back in.

The library beats live in `src/presets.js`, written with `beat()` from `src/beats.js`. DESIGN.md has the details.
