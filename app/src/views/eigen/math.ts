export const seq = (n: number) => Array.from({ length: n }, (_, i) => i);
export const tau = 2 * Math.PI;
export const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
export function transform(angle: number, a: number, b: number, c: number, d: number) {
  const x = Math.cos(angle),
    y = Math.sin(angle),
    u = a * x + b * y,
    v = c * x + d * y;
  return { x, y, u, v, residual: Math.abs(x * v - y * u), scale: x * u + y * v };
}
export function modes(left: number, right: number, k: number, t: number) {
  const same = ((left + right) / 2) * Math.cos(t),
    opposite = ((left - right) / 2) * Math.cos(Math.sqrt(1 + 2 * k) * t);
  return [same + opposite, same - opposite] as const;
}
// Two triangles joined by one adjustable bridge. All weights lie in [0,2].
export const edges = [
  [0, 1],
  [1, 2],
  [2, 0],
  [2, 3],
  [3, 4],
  [4, 5],
  [5, 3],
] as const;
export function laplacian(weights: number[]) {
  const L = seq(6).map(() => seq(6).map(() => 0 as number));
  edges.forEach(([a, b], i) => {
    const w = weights[i]!;
    L[a]![a]! += w;
    L[b]![b]! += w;
    L[a]![b] = -w;
    L[b]![a] = -w;
  });
  return L;
}
// Jacobi rotations diagonalize the small real symmetric Laplacian.
// Columns of V accumulate the orthonormal change of basis.
export function spectrum(input: number[][]) {
  const A = input.map((r) => r.slice()),
    ids = seq(A.length);
  const V = ids.map((i) => ids.map((j) => Number(i === j)));
  for (let iter = 0; iter < 200; iter++) {
    let p = 0,
      q = 1,
      max = 0;
    for (const i of ids)
      for (const j of ids)
        if (i < j && Math.abs(A[i]![j]!) > max) {
          max = Math.abs(A[i]![j]!);
          p = i;
          q = j;
        }
    if (max < 1e-12) break;
    const angle = Math.atan2(2 * A[p]![q]!, A[q]![q]! - A[p]![p]!) / 2;
    const c = Math.cos(angle),
      s = Math.sin(angle);
    function rotate(row: number[]) {
      const x = row[p]!,
        y = row[q]!;
      row[p] = c * x - s * y;
      row[q] = s * x + c * y;
    }
    A.forEach(rotate);
    V.forEach(rotate);
    for (const j of ids) {
      const x = A[p]![j]!,
        y = A[q]![j]!;
      A[p]![j] = c * x - s * y;
      A[q]![j] = s * x + c * y;
    }
  }
  return ids
    .map((i) => ({ value: Math.max(0, A[i]![i]!), v: V.map((r) => r[i]!) }))
    .sort((a, b) => a.value - b.value);
}
export function propagate(
  basis: ReturnType<typeof spectrum>,
  start: number,
  t: number,
  walk: boolean,
) {
  return basis.map((_, i) =>
    sum(
      basis.map(
        ({ value, v }) =>
          v[start]! * v[i]! * (walk ? (1 - value / 12) ** Math.floor(t) : Math.exp(-value * t)),
      ),
    ),
  );
}
export const N = 48;
export const wave = () =>
  seq(N).map((i) => 0.65 * Math.sin((tau * i) / N) + 0.32 * Math.cos((3 * tau * i) / N));
export function fourier(samples: number[], limit: number, t: number) {
  const n = samples.length;
  const terms = seq(limit + 1).map((k) => {
    const angle = (tau * k) / n;
    const factor = (k === 0 || 2 * k === n ? 1 : 2) / n;
    const a = factor * sum(samples.map((y, i) => y * Math.cos(angle * i)));
    const b = factor * sum(samples.map((y, i) => y * Math.sin(angle * i)));
    // Discrete ring heat equation with unit edge conductance.
    const decay = Math.exp(-4 * Math.sin(angle / 2) ** 2 * t);
    return { a, b, decay, amplitude: Math.hypot(a, b) * decay, angle };
  });
  return {
    terms,
    values: samples.map((_, i) =>
      sum(
        terms.map(
          ({ a, b, decay, angle }) => decay * (a * Math.cos(i * angle) + b * Math.sin(i * angle)),
        ),
      ),
    ),
  };
}
export function shift(xs: number[], by: number) {
  return xs.map((_, i) => xs[(i + xs.length - by) % xs.length]!);
}
// Explicit diffusion steps on a periodic ring. Edge 0 joins samples 0 and 1.
export function diffuse(xs: number[], steps: number, edge: number) {
  let y = xs.slice();
  for (let i = 0; i < steps; i++) {
    const next = y.slice();
    y.forEach((a, j) => {
      const k = (j + 1) % y.length,
        flow = 0.24 * (j === 0 ? edge : 1) * (a - y[k]!);
      next[j]! -= flow;
      next[k]! += flow;
    });
    y = next;
  }
  return y;
}
