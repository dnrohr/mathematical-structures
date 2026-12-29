import { lattice } from './stochastic';
import { echoes, focus } from './optics';
import type { Snapshot } from './types';

self.onmessage = (event: MessageEvent<{ key: string; slug: string; state: Snapshot }>) => {
  const { key, slug, state } = event.data,
    v = state.values;
  if (slug === 'renormalization') {
    self.postMessage({ key, data: [lattice(81, v.seed!, Math.floor(state.time), v.temp!)] });
    return;
  }
  const sensors = echoes(state.input!, v.aperture!, v.phase!, v.noise!, v.seed!);
  const data =
    slug === 'greens-function'
      ? [focus(sensors.slice(0, 1 + Math.floor(state.time)), v.band!)]
      : [focus(sensors, v.band!), focus(sensors, v.band!, false)];
  self.postMessage({ key, data });
};
