import { initial } from '../eigen/chapters';
import { matrix, limit, checkSavedPair } from '../eigen/spectral';
import { id, eigen, type Lab, type Snapshot } from './types';
const memory = new Map<string, string>();
function key(l: Lab, prior: boolean) {
  return (
    (l.tour === eigen ? 'atlas:eigen:v1:' + l.slug : 'atlas:lab:v1:' + id(l)) +
    (prior ? ':prior' : '')
  );
}
export function fresh(l: Lab): Snapshot {
  const s = initial(l);
  if (l.start !== undefined) s.time = l.start;
  if (l.init) s.input = l.init();
  return s;
}
export function save(l: Lab, s: Snapshot, prior = false) {
  const k = key(l, prior),
    raw = JSON.stringify(s);
  memory.set(k, raw);
  try {
    localStorage.setItem(k, raw);
    return true;
  } catch {
    return false;
  }
}
export function validate(l: Lab, data: Snapshot): Snapshot {
  const valid = (x: number, min: number, max: number) => Number.isFinite(x) && x >= min && x <= max;
  if (
    !valid(data.time, 0, l.duration) ||
    (l.init && data.input === undefined) ||
    (data.speed !== undefined && ![0.25, 0.5, 1, 2].includes(data.speed)) ||
    !Array.isArray(data.samples) ||
    data.samples.length !== 48 ||
    !data.samples.every((x) => valid(x, -1, 1)) ||
    !Array.isArray(data.weights) ||
    data.weights.length !== 7 ||
    !data.weights.every((x) => valid(x, 0, 2))
  )
    throw Error('Invalid experiment data');
  const s = fresh(l);
  if (data.speed !== undefined && [0.25, 0.5, 1, 2].includes(data.speed)) s.speed = data.speed;
  for (const [k, , min, max, step] of l.controls) {
    const x = data.values[k]!;
    const entry = l.eigenIndex === 1 && k !== 'angle';
    if (
      !(entry ? valid(x, -limit, limit) : valid(x, min, max)) ||
      (Number.isInteger(step) && !Number.isInteger(x))
    )
      throw Error('Invalid ' + k);
    s.values[k] = x;
  }
  if (data.input !== undefined) {
    if (
      !Array.isArray(data.input) ||
      !data.input.every(Number.isFinite) ||
      !(l.eigenIndex === 1 ? checkSavedPair(data.input, matrix(s.values)) : l.valid?.(data.input))
    )
      throw Error('Invalid transfer data');
    s.input = data.input.slice();
  }
  return { ...s, time: data.time, samples: data.samples.slice(), weights: data.weights.slice() };
}
export function load(l: Lab, prior = false) {
  const k = key(l, prior);
  try {
    const raw = memory.get(k) ?? localStorage.getItem(k);
    if (raw) return validate(l, JSON.parse(raw));
  } catch {
    /* Ignore unavailable storage or an incompatible snapshot. */
  }
}
export function progress(l: Lab, change?: 'visit' | 'toggle') {
  const k = 'atlas:progress:' + id(l);
  let value = memory.get(k);
  try {
    value ??= localStorage.getItem(k) ?? undefined;
  } catch {
    /* session only */
  }
  if (change) {
    value =
      change === 'toggle'
        ? value === 'complete'
          ? 'explored'
          : 'complete'
        : value === 'complete'
          ? value
          : 'explored';
    memory.set(k, value);
    try {
      localStorage.setItem(k, value);
    } catch {
      /* session only */
    }
  }
  return value === 'complete' || value === 'explored' ? value : 'unvisited';
}
