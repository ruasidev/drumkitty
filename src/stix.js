// Stix, the assistant: a drumstick with eyes who pops up with tips whether you asked or not, as was the custom.
// "Don't show me tips" is remembered. say() lets the app make him comment on things. TIPS also feed Tip of the Day.
export const TIPS = [
  'Hi!! It looks like you\'re making a beat. Would you like help? (I can\'t actually help. I\'m a stick. But I believe in u :3)',
  'There are already loads of beats in My Beats (the folder on ur desktop)!! Lo-fi, jungle, breakbeats, jazz... double-click one and press play :D',
  'Clicking a step more than once changes it: x is LOUD, o is normal, g is a ghost note, r is a roll.',
  'Right-click a step to clear it. Like a pro ^_^',
  'Hold the mouse down and drag across a row to paint a bunch of steps at once!! :D',
  'Keys 1 2 3 4, Q W E R, A S D F and Z X C V play the pads. Space bar is play/stop.',
  'Press REC and play the pads along with the beat. DrumKitty writes it down 4 u.',
  'The AIRHORN pad is a big responsibility. Use it wisely. Or don\'t lol',
  'NUDGE! shakes the window and throws in a fill. Try it, it\'s fun xD',
  'Burn to CD makes a real .wav file! The CD part is pretend tho.',
  'Set TIME SIG to 7½/BANANA. Nobody likes it. Do it anyway :3',
  'You can write the beat as text in beat.txt (it\'s on the desktop). The grid follows along by itself!',
  'Drag windows around by their title bars. Double-click a title bar to make it big!',
  'Right-click the desktop or the taskbar for more stuff. There is always more stuff.',
  'This program has 0 samples in it. Every drum is worked out from physics while the splash screen is up. PHYSICS!! o_O',
  'Got a sound on ur computer? Drag the .wav onto a pad and that pad plays it!! Right-click the pad to get the old one back.',
  'Tap T along with a song (or click the BPM on the display) and DrumKitty figures out the tempo 4 u ^_^',
  'Made a mistake? Ctrl+Z!! Ctrl+Y if u didn\'t actually make a mistake.',
  'Windows stick to each other when u drag them close, like magnets :3 Hold Alt if u don\'t want them to.',
  'Hit a drum softly and it sounds different, not just quieter. Ghost notes (g) are super soft snare hits. Try them!!',
  'The Command Prompt is on ur desktop. Type DEMO and watch it make a whole beat by itself :O',
  'In the Command Prompt, EVERY 4 RAND HAT makes a new hat pattern every 4 bars. Forever. Or until EVERY OFF.',
  'Set the KIT to Dusty and it sounds like a record from ur dad\'s basement. In a good way ^_^',
  'Right-click a Visualizer to change it. Window > New Visualizer for another one. Have 8!! Nobody can stop u.',
  'Chords go in beat.txt: keys: Cmaj9:8 Am9:8. The KEYS row under the grid shows them.',
  'COLOR 0A in the Command Prompt. U are now a hacker. Congrats.',
  'Send to Friend puts your whole beat in a link. Paste it in your away message!! <3',
  'Stuck? Edit, then I\'m Feeling Lucky. w00t',
  'Remember to save your beats! File, then Save As. Don\'t lose your phat beats like I lost my other stick ;_;',
  'The Mixer has a fader for every drum. Turn the cowbell up. Then turn it up more.',
  'Every time u make a beat, a kitty somewhere purrs. Probably. :3'
];
export function stix() {
  const el = document.getElementById('stix'), text = document.getElementById('stixText'), never = document.getElementById('stixNever');
  let i = Math.floor(Math.random() * TIPS.length), timer = 0;
  const off = () => { try { return localStorage.getItem('dk-stix-off') === '1'; } catch (err) { return false; } };
  const setOff = (v) => { try { localStorage.setItem('dk-stix-off', v ? '1' : '0'); } catch (err) { /* storage is optional */ } never.checked = v; if (v) hide(); };
  const show = (msg) => { text.textContent = msg; el.hidden = false; clearTimeout(timer); timer = setTimeout(hide, 14000); };
  const hide = () => { el.hidden = true; };
  document.getElementById('stixNext').addEventListener('click', () => { i = (i + 1) % TIPS.length; show(TIPS[i]); });
  document.getElementById('stixBye').addEventListener('click', hide);
  never.addEventListener('change', () => setOff(never.checked));
  never.checked = off();
  // Now and then, unprompted, as is tradition
  setInterval(() => { if (!off() && el.hidden && !document.hidden) { i = (i + 1) % TIPS.length; show(TIPS[i]); } }, 100000);
  return {
    tip() { if (!off()) show(TIPS[i]); },
    // ask = true: shown even with tips off (when you went looking for him)
    say(msg, ask) { if (ask || !off()) show(msg); },
    hide, off, setOff
  };
}
