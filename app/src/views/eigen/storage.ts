import { chapters, initial, type Snapshot } from './chapters';
import { N } from './math';

const memory = new Map<string, string>();
function key(n: number, backup: boolean) {
  return 'atlas:eigen:v1:' + chapters[n - 1]!.slug + (backup ? ':prior' : '');
}
export function save(n: number, s: Snapshot, backup = false) {
  const id = key(n, backup),
    raw = JSON.stringify(s);
  memory.set(id, raw);
  try {
    localStorage.setItem(id, raw);
  } catch {
    /* keep the session copy */
  }
}
export function load(n: number, backup = false): Snapshot | undefined {
  const id = key(n, backup);
  let raw = memory.get(id);
  if (!raw)
    try {
      raw = localStorage.getItem(id) ?? undefined;
    } catch {
      return;
    }
  if (!raw) return;
  const ch = chapters[n - 1]!;
  try {
    const data: Snapshot = JSON.parse(raw);
    const valid = (x: number, min: number, max: number) =>
      Number.isFinite(x) && x >= min && x <= max;
    if (
      !valid(data.time, 0, ch.duration) ||
      !Array.isArray(data.samples) ||
      data.samples.length !== N ||
      !data.samples.every((x) => valid(x, -1, 1)) ||
      !Array.isArray(data.weights) ||
      data.weights.length !== 7 ||
      !data.weights.every((x) => valid(x, 0, 2))
    )
      return;
    const s = initial(ch);
    if (data.speed !== undefined && [0.25, 0.5, 1, 2].includes(data.speed)) s.speed = data.speed;
    for (const [k, , min, max, step] of ch.controls) {
      const x = data.values[k]!;
      if (!valid(x, min, max) || (step === 1 && !Number.isInteger(x))) return;
      s.values[k] = x;
    }
    return { ...s, time: data.time, samples: data.samples, weights: data.weights };
  } catch {
    return;
  }
}
