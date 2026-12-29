import { describe, it, expect } from 'vitest';
import {
  transform,
  modes,
  laplacian,
  spectrum,
  sum,
  propagate,
  seq,
  N,
  tau,
  fourier,
  shift,
  wave,
  diffuse,
} from '../src/views/eigen/math';
describe('Eigenvalue Tour', () => {
  it('recognizes reversal, null image and a quarter turn', () => {
    expect(transform(Math.PI / 2, 2, 0, 0, -1).scale).toBeCloseTo(-1);
    expect(transform(0, 0, 0, 0, 1).residual).toBe(0);
    for (const t of seq(12)) expect(transform(t, 0, -1, 1, 0).residual).toBeCloseTo(1);
  });
  it('separates the two frequencies and superposes them', () => {
    for (const t of seq(10)) {
      const a = modes(1, 1, 1.5, t),
        b = modes(1, -1, 1.5, t),
        mixed = modes(1, 0, 1.5, t);
      expect(a[0]).toBeCloseTo(Math.cos(t));
      expect(b[1]).toBeCloseTo(-Math.cos(2 * t));
      for (const j of [0, 1] as const) expect(mixed[j]).toBeCloseTo((a[j] + b[j]) / 2);
    }
  });
  it.each([0, 0.05, 1, 2])('preserves probability and heat with bridge %s', (w) => {
    const l = laplacian([1, 1, 1, w, 1, 1, 1]),
      basis = spectrum(l);
    expect(basis.filter((p) => p.value < 1e-9)).toHaveLength(w ? 1 : 2);
    basis.forEach(({ v, value }) => {
      expect(sum(v.map((z) => z * z))).toBeCloseTo(1, 10);
      l.forEach((r, i) => expect(sum(r.map((x, j) => x * v[j]!))).toBeCloseTo(value * v[i]!, 9));
    });
    expect(propagate(basis, 2, 1, true)[3]).toBeCloseTo(w / 12, 10);
    for (const walk of [true, false])
      for (const time of [0, 1, 8, 30, 180]) {
        const values = propagate(basis, 0, time, walk);
        expect(Math.min(...values)).toBeGreaterThan(-1e-10);
        expect(sum(values)).toBeCloseTo(1, 9);
        if (!w) expect(sum(values.slice(3))).toBeCloseTo(0, 10);
      }
  });
  it('reconstructs an arbitrary signal including the alternating mode', () => {
    const samples = seq(N).map((i) => (i % 5 === 0 ? 1 : -0.2));
    fourier(samples, 24, 0).values.forEach((v, i) => expect(v).toBeCloseTo(samples[i]!, 10));
    const { terms } = fourier(wave(), 24, 1);
    expect(terms[3]!.decay).toBeLessThan(terms[1]!.decay);
    expect(terms[1]!.decay).toBeCloseTo(Math.exp(-4 * Math.sin(tau / (2 * N)) ** 2), 10);
  });
  it('commutes with translation only on the uniform example', () => {
    const profile = wave();
    for (const weight of [0, 1]) {
      const a = diffuse(shift(profile, 12), 25, weight),
        b = shift(diffuse(profile, 25, weight), 12);
      const error = Math.max(...a.map((v, i) => Math.abs(v - b[i]!)));
      if (weight) expect(error).toBeLessThan(1e-9);
      else expect(error).toBeGreaterThan(0.01);
    }
  });
});
