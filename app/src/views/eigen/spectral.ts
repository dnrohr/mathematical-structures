import type { Values } from './chapters';

export type Matrix = [number, number, number, number];
export type PairSpec = {
  complex: boolean;
  first: number;
  second: number;
  u: [number, number];
  v: [number, number];
};
export const limit = 1e6;
export function matrix(v: Values): Matrix {
  return [v.a!, v.b!, v.c!, v.d!];
}
export const concise = (x: number) => String(Number(x.toPrecision(6)));
export function complexText(x: number, y: number) {
  if (!y) return concise(x);
  const imag = (Math.abs(y) === 1 ? '' : concise(Math.abs(y))) + 'i';
  return x ? concise(x) + (y < 0 ? ' − ' : ' + ') + imag : (y < 0 ? '−' : '') + imag;
}

function direction(a: number, b: number, c: number, d: number, lambda: number): [number, number] {
  // Choose the better scaled of two vectors perpendicular to a row of A − λI.
  const [x, y] =
    Math.hypot(b, lambda - a) >= Math.hypot(lambda - d, c) ? [b, lambda - a] : [lambda - d, c];
  const pivot = Math.abs(x) >= Math.abs(y) ? x : y;
  return pivot ? [x / pivot, y / pivot] : [1, 0];
}

export function analyze(A: Matrix) {
  const [a, b, c, d] = A,
    mid = (a + d) / 2,
    half = (a - d) / 2;
  const discriminant = half * half + b * c;
  const tolerance = 16 * Number.EPSILON * (half * half + Math.abs(b * c));
  const pair: PairSpec = { complex: false, first: mid, second: mid, u: [1, 0], v: [0, 1] };
  if (discriminant < -tolerance) {
    const beta = Math.sqrt(-discriminant);
    pair.complex = true;
    pair.second = beta;
    if (Math.abs(b) >= Math.abs(c)) {
      pair.u = [1, -half / b];
      pair.v = [0, beta / b];
    } else {
      pair.u = [half / c, 1];
      pair.v = [beta / c, 0];
    }
    return { kind: 'complex' as const, pair };
  }
  if (discriminant <= tolerance) {
    if (half === 0 && b === 0 && c === 0) return { kind: 'scalar' as const, pair };
    pair.u = direction(a, b, c, d, mid);
    pair.v = [...pair.u];
    return { kind: 'defective' as const, pair };
  }
  const delta = Math.sqrt(discriminant);
  // Avoid cancellation in the smaller root when the two terms nearly cancel.
  const large = mid + (mid < 0 ? -delta : delta),
    small = (a * d - b * c) / large;
  pair.first = Math.max(large, small);
  pair.second = Math.min(large, small);
  pair.u = direction(a, b, c, d, pair.first);
  pair.v = direction(a, b, c, d, pair.second);
  return { kind: 'real' as const, pair };
}

// Columns of P are either two real eigenvectors or Re(v), Im(v).
// For v = u + iw, A u = αu − βw and A w = βu + αw.
export function construct(pair: PairSpec) {
  const { complex, first: l, second: m } = pair;
  const entries = [l, m, ...pair.u, ...pair.v];
  if (!entries.every(Number.isFinite)) throw Error('Enter a finite number in every field.');
  if (complex && m === 0)
    throw Error('Use a nonzero imaginary part, or choose two real eigenpairs.');
  const norm1 = Math.hypot(...pair.u),
    norm2 = Math.hypot(...pair.v);
  if (!norm1 || !norm2)
    throw Error(
      complex
        ? 'Both the real and imaginary parts must be nonzero.'
        : 'An eigenvector cannot be zero.',
    );
  const divisor = complex ? Math.max(norm1, norm2) : norm1;
  const x = pair.u[0] / divisor,
    y = pair.u[1] / divisor,
    z = pair.v[0] / (complex ? divisor : norm2),
    w = pair.v[1] / (complex ? divisor : norm2);
  const det = x * w - z * y;
  if (!Number.isFinite(det) || Math.abs(det) < 1e-8)
    throw Error(
      complex
        ? 'The real and imaginary parts must form a well-conditioned basis. Choose two independent directions.'
        : 'These vectors are parallel or nearly parallel. Choose two independent directions.',
    );
  const A: Matrix = complex
    ? [
        l - (m * (z * w + x * y)) / det,
        (m * (x * x + z * z)) / det,
        (-m * (y * y + w * w)) / det,
        l + (m * (z * w + x * y)) / det,
      ]
    : [
        l + ((l - m) * z * y) / det,
        ((m - l) * x * z) / det,
        ((l - m) * y * w) / det,
        m + ((m - l) * z * y) / det,
      ];
  if (A.some((k) => !Number.isFinite(k) || Math.abs(k) > limit))
    throw Error(
      'Matrix entries must be finite and within ±1,000,000. Try a better separated basis or smaller eigenvalues.',
    );
  const [a, b, c, d] = A;
  const errors = complex
    ? [
        a * x + b * y - l * x + m * z,
        c * x + d * y - l * y + m * w,
        a * z + b * w - m * x - l * z,
        c * z + d * w - m * y - l * w,
      ]
    : [a * x + b * y - l * x, c * x + d * y - l * y, a * z + b * w - m * z, c * z + d * w - m * w];
  const residual =
    Math.hypot(...errors) / Math.max(Number.MIN_VALUE, Math.hypot(...A) + Math.hypot(l, m));
  const check = analyze(A);
  const scale = Math.max(Number.MIN_VALUE, Math.abs(l), Math.abs(m));
  const mismatch = complex
    ? Math.max(Math.abs(check.pair.first - l), Math.abs(check.pair.second - Math.abs(m)))
    : Math.max(
        Math.abs(check.pair.first - Math.max(l, m)),
        Math.abs(check.pair.second - Math.min(l, m)),
      );
  if (
    !Number.isFinite(residual) ||
    residual > 1e-10 ||
    check.pair.complex !== complex ||
    mismatch > scale * 1e-7 ||
    check.kind === 'defective'
  )
    throw Error(
      'These inputs lose too much precision. Separate the directions or eigenvalues and try again.',
    );
  return { A, residual };
}
export function encodePair(p: PairSpec) {
  return [Number(p.complex), p.first, p.second, ...p.u, ...p.v];
}
export function decodePair(xs: number[]): PairSpec {
  if (xs.length !== 7 || ![0, 1].includes(xs[0]!)) throw Error('Invalid eigenpair data.');
  return {
    complex: !!xs[0],
    first: xs[1]!,
    second: xs[2]!,
    u: [xs[3]!, xs[4]!],
    v: [xs[5]!, xs[6]!],
  };
}
export function checkSavedPair(xs: number[], A: Matrix) {
  const built = construct(decodePair(xs));
  return built.A.every((x, i) => Math.abs(x - A[i]!) <= 1e-12 * Math.max(1, Math.abs(x)));
}
