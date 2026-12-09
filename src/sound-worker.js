// Renders sounds off the page's thread and hands each part back as it's done (see work() in engine.js)
import { parts } from './drums.js';

const buffers = (data) => (Array.isArray(data) ? data.flatMap(buffers) : data instanceof Float32Array ? [data.buffer]
  : data && typeof data === 'object' ? Object.values(data).flatMap(buffers) : []);

self.onmessage = (e) => {
  for (const [name, data] of parts(e.data.job, e.data.rate)) self.postMessage({ name, data }, buffers(data));
  self.postMessage({ done: true });
};
