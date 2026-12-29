import { seq, sum } from '../eigen/math';
import type { Snapshot } from './types';
export function randomStream(seed: number) {
  let x = seed >>> 0;
  return () => {
    x = (Math.imul(1664525, x) + 1013904223) >>> 0;
    return (x + 0.5) / 4294967296;
  };
}
export function walkers(s: Snapshot) {
  const { values: v, time } = s,
    steps = Math.floor(time),
    count = v.count!,
    trails: number[][] = [],
    ends = seq(count).map(() => 0 as number);
  const rng = randomStream(v.seed!);
  for (let i = 0; i < Math.min(32, count); i++) trails.push([0]);
  for (let t = 1; t <= steps; t++)
    for (let j = 0; j < count; j++) {
      ends[j]! += rng() < v.bias! ? 1 : -1;
      if (j < trails.length) trails[j]!.push(ends[j]!);
    }
  return { trails, ends };
}
export function stats(xs: number[]) {
  const mean = sum(xs) / xs.length;
  return { mean, variance: sum(xs.map((x) => (x - mean) ** 2)) / xs.length };
}
export function density(samples: number[], half: number) {
  const bins = Array<number>(2 * half + 1).fill(0);
  for (const x of samples)
    if (Math.abs(Math.round(x)) <= half) bins[half + Math.round(x)]! += 1 / samples.length;
  return bins;
}
export function heat(mass: number[], sigma: number) {
  if (sigma < 1e-6) return mass.slice();
  const kernel = seq(Math.ceil(6 * sigma) + 1).map((i) => Math.exp(-0.5 * (i / sigma) ** 2));
  const norm = 2 * sum(kernel) - 1;
  const result = Array<number>(mass.length).fill(0);
  mass.forEach((v, j) => {
    if (!v) return;
    const radius = kernel.length - 1;
    for (let i = Math.max(0, j - radius); i <= Math.min(mass.length - 1, j + radius); i++)
      result[i]! += (v * kernel[Math.abs(i - j)]!) / norm;
  });
  return result;
}
export function means(s: Snapshot) {
  const rng = randomStream(s.values.seed!),
    k = s.values.law!,
    n = 1 + Math.floor(s.time);
  const source = s.input,
    ref = source ? stats(source) : undefined;
  const mu = ref?.mean ?? (k === 1 ? 1 : 0),
    sd = ref
      ? Math.sqrt(ref.variance)
      : k === 0
        ? Math.sqrt(1 / 3)
        : k === 2
          ? Math.sqrt(1 + 0.04 / 3)
          : 1;
  const draw = () =>
    source
      ? source[Math.floor(rng() * source.length)]!
      : k === 0
        ? 2 * rng() - 1
        : k === 1
          ? -Math.log(rng())
          : k === 2
            ? (rng() < 0.5 ? -1 : 1) + 0.4 * rng() - 0.2
            : Math.tan(Math.PI * (rng() - 0.5));
  const averages = seq(1200).map(() => {
    let v = 0;
    for (let j = 0; j < n; j++) v += draw();
    return v / n;
  });
  return { averages, mu, sd, n, finite: !!source || k !== 3 };
}
export function lattice(size: number, seed: number, sweeps: number, temp: number) {
  const r = randomStream(seed),
    cells = seq(size * size).map(() => (r() < 0.5 ? -1 : (1 as number)));
  for (let j = 0; j < sweeps * cells.length; j++) {
    const i = Math.floor(r() * cells.length),
      x = i % size;
    const up = cells[(i + cells.length - size) % cells.length]!,
      down = cells[(i + size) % cells.length]!;
    const left = cells[x ? i - 1 : i + size - 1]!,
      right = cells[x === size - 1 ? i - size + 1 : i + 1]!;
    const delta = 2 * cells[i]! * (up + down + left + right);
    if (delta <= 0 || r() < Math.exp(-delta / temp)) cells[i] = -cells[i]!;
  }
  return cells;
}
export function block(cells: number[], levels: number): number[] {
  let data = cells;
  for (let l = 0; l < levels; l++) {
    const n = Math.sqrt(data.length),
      w = n / 3;
    data = seq(w * w).map((i) => {
      const start = Math.floor(i / w) * 3 * n + (i % w) * 3;
      let total = 0;
      for (let y = 0; y < 3; y++) for (let x = 0; x < 3; x++) total += data[start + y * n + x]!;
      return Math.sign(total);
    });
  }
  return data;
}
