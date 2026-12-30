import { describe, it, expect } from 'vitest';
import {
  construct,
  analyze,
  checkSavedPair,
  encodePair,
  type Matrix,
  type PairSpec,
} from '../src/views/eigen/spectral';
const turn: PairSpec = { complex: true, first: 0, second: 1, u: [1, 0], v: [0, -1] };
const real: PairSpec = { complex: false, first: 3, second: 0, u: [1, 1], v: [0, 2] };
describe('inverse eigenproblem', () => {
  it('uses either conjugate to generate a counterclockwise turn', () => {
    for (const sign of [1, -1]) {
      const { A } = construct({ ...turn, second: sign, v: [0, -sign] });
      expect(A.map((x) => x + 0)).toEqual([0, -1, 1, 0]);
    }
  });
  it('allows a real zero eigenvalue and independent repeated modes', () => {
    expect(construct(real).A.map((x) => x + 0)).toEqual([3, 0, 3, 0]);
    expect(construct({ ...real, second: 3 }).A.map((x) => x + 0)).toEqual([3, 0, 0, 3]);
    expect(analyze([1, 1, 0, 1]).kind).toBe('defective');
  });
  it('round trips skew bases, either off-diagonal pivot and real modes', () => {
    for (const A of [
      [2, -5, 1, 0],
      [0, 1, -5, 2],
      [2, 1, 3, -4],
      [0, 0, 0, 0],
      [1, 0, 0, 3],
    ] as Matrix[]) {
      const { pair } = analyze(A);
      const result = construct(pair);
      result.A.forEach((x, i) => expect(x).toBeCloseTo(A[i]!, 11));
      expect(result.residual).toBeLessThan(1e-12);
    }
  });
  it('checks the real and imaginary equations for a nonorthogonal basis', () => {
    const [a, b, c, d] = construct({ ...turn, first: 2, second: 3, u: [1, 2], v: [3, 1] }).A;
    [a + 2 * b, c + 2 * d, 3 * a + b, 3 * c + d].forEach((x, i) =>
      expect(x).toBeCloseTo([-7, 1, 9, 8][i]!, 12),
    );
  });
  it('rejects invalid or unstable inputs and stale snapshots', () => {
    for (const bad of [
      { ...turn, second: 0 },
      { ...turn, v: [2, 0] },
      { ...real, u: [0, 0] },
      { ...real, v: [1, 1 + 1e-12] },
      { ...real, first: Infinity },
      { ...real, first: 2e6 },
    ] as PairSpec[])
      expect(() => construct(bad)).toThrow();
    expect(checkSavedPair(encodePair(real), [3, 0, 3, 0])).toBe(true);
    expect(checkSavedPair(encodePair(real), [3, 0, 2, 0])).toBe(false);
    expect(() => checkSavedPair([0], [1, 0, 0, 1])).toThrow();
  });
});
