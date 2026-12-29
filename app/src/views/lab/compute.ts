import type { Snapshot } from './types';
// A dedicated worker per panel isolates revisions. Queue just the newest job.
export function computation(slug: string, ready: () => void) {
  let worker: Worker | undefined,
    disabled = false,
    busy = false;
  let desired = '',
    cached = '',
    data: number[][] | undefined;
  let next: Snapshot | undefined;
  function dispatch() {
    if (!worker || busy || !next || cached === desired) return;
    busy = true;
    worker.postMessage({ key: desired, slug, state: next });
    next = undefined;
  }
  function dispose() {
    worker?.terminate();
    worker = undefined;
    disabled = true;
  }
  return {
    dispose,
    request(state: Snapshot) {
      if (
        disabled ||
        !['renormalization', 'greens-function', 'complex-analysis'].includes(slug) ||
        state.values.model
      ) {
        desired = '';
        next = undefined;
        return;
      }
      const v = state.values;
      desired = JSON.stringify([
        state.input,
        v.temp,
        v.aperture,
        v.phase,
        v.band,
        v.noise,
        v.seed,
        slug === 'complex-analysis' ? 0 : Math.floor(state.time),
      ]);
      if (cached === desired) return data;
      if (!worker) {
        try {
          worker = new Worker(new URL('./simulation.worker.ts', import.meta.url), {
            type: 'module',
          });
        } catch {
          disabled = true;
          return;
        }
        worker.onmessage = (e: MessageEvent<{ key: string; data: number[][] }>) => {
          busy = false;
          if (e.data.key === desired) {
            cached = desired;
            data = e.data.data;
            next = undefined;
            ready();
          } else dispatch();
        };
        worker.onerror = () => {
          dispose();
          ready();
        };
      }
      next = state;
      dispatch();
      return null;
    },
  };
}
