# DrumKitty 2003 ~* Purrfessional Beat Edition *~

A drum machine for making phat beats, dressed up as the shareware you'd have downloaded off a CD-ROM in 2003. It runs
in a browser with no install, no build and no backend.

```sh
npm start        # python3 -m http.server 4174, then open http://localhost:4174
npm test         # node --test test/
```

## What's on the desktop

| Window | What it does |
| --- | --- |
| **DrumKitty 2003** | The player. Play, stop, record, the BPM/bar/status display, tempo, swing, humanize and volume knobs, fills and bass switches, time signature, NUDGE!, BURN TO CD and Send to Friend. |
| **Step Sequencer** | Sixteen rows, one per drum. Click a step to cycle loud, normal, ghost, roll. Drag to paint, right-click to clear. Beats that change bar by bar show each bar under *View bar*. |
| **Drum Pads** | Sixteen pads. Play them with the mouse or the keyboard (`1-4`, `Q-R`, `A-F`, `Z-V`). With REC on, what you play is written into the pattern. Drop a `.wav` or `.mp3` on a pad to make it play your sound. |
| **Mixer** | A fader, pan knob, mute and solo per drum, plus the bass and the master. |
| **Visualizer** | Bars or an oscilloscope (right-click to switch). |
| **My Beats** | The sample beats and anything you've saved. |
| **beat.txt** | The beat as text. Edit it and the grid follows along, and the other way round. |
| **README.TXT, Trash Can, FREE_RINGTONES.exe** | Exactly what you think they are. |

Windows drag, resize, minimize, maximize, cascade and tile. They snap to each other's edges (hold Alt not to), and the
layout is remembered. Right-click the desktop, the taskbar and title bars for more. On a phone, the windows stack.

Keyboard: `Space` plays and stops, `T` taps the tempo, `Ctrl+Z` / `Ctrl+Y` undo and redo, `Ctrl+S` saves, `Ctrl+O`
opens My Beats, and arrow keys move around the grid.

## The sound

There are no recordings in it. Each drum is rendered at startup from a model of how the real one behaves (see
[DESIGN.md](DESIGN.md)):

- The kick, snare and toms are drumheads ringing at their inharmonic modes, with a pitch that sags as the head settles.
- Snare wires buzz in time with the bottom head.
- Cymbals are a few hundred partials that bloom after the hit.
- The shaker is bead collisions.

Every drum has a few takes, and the important ones have velocity layers, so a ghost note sounds different from a
rimshot and no two hits in a row are identical. The kit plays through a room, a compressor and a limiter.

## Writing beats in code

Beats live in `src/presets.js`, written with `beat()` from `src/beats.js`:

```js
beat('boom_bap_FINAL.mew', {
  name: 'Boom Bap (Final)', bpm: 90, swing: 0.18, fills: ['linear', 'flams', 'stop', 'dj'],
  tracks: {
    kick: ['x...|...x|..x.|....', 'x...|...x|..x.|.x..'],   // a list: one grid per bar, taking turns
    snare: { grid: '....|x...|....|x..g', nudge: 8 },        // played 8 ms late, for the lazy feel
    hat: 'x.o.|x.o.|x.o.|x.o.',
  },
  each: (bar) => (bar % 2 ? [[13, 'scratch', 0.9]] : []),  // anything worked out bar by bar
  bass: { notes: ['c...|...c|..e.|....'] },
})
```

Grid characters: `x` loud, `o` normal, `g` ghost, `1`-`9` exact velocity, `r` `t` `R` rolls, `f` flam, `?` maybe,
`.` rest. `|` and spaces are just for reading. DESIGN.md has the rest (loops, events, gain, fills).
