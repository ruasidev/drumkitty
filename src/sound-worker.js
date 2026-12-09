// Renders the drum kit off the page's thread and hands each sound back as it's done (see loadSounds in engine.js)
import { render } from './drums.js';

self.onmessage = (e) => {
  const { sr, kinds } = e.data;
  for (const kind of kinds) {
    const data = render(kind, sr);
    self.postMessage({ kind, data }, data.flatMap((l) => l.takes.flat().map((x) => x.buffer)));
  }
  self.postMessage({ done: true });
};
