import { it, expect, describe } from 'vitest';
import { labs } from '../src/views/lab/registry';
import { fresh, validate } from '../src/views/lab/state';
import { decode, encode } from '../src/views/lab/collection';
import { id } from '../src/views/lab/types';
import { transfers, previewCopy } from '../src/views/lab/transfers';
import { walkers, stats, density, heat, block, lattice, means } from '../src/views/lab/stochastic';
import { seq, sum, tau } from '../src/views/eigen/math';
import {
  raster,
  project,
  phantom,
  rmse,
  reconstruct,
  fft,
  mask,
  focus,
  echoes,
  halfWidth,
  signal,
} from '../src/views/lab/optics';
describe('saved experiments', () => {
  it('round trips all 18 models and their inputs and rejects a damaged collection', () => {
    expect(new Set(labs.map(id)).size).toBe(18);
    const items = labs.map((l) => ({
      uid: 'test',
      name: l.title,
      group: 'examples',
      state: fresh(l),
      lab: id(l),
    }));
    expect(decode(encode(items)).map((x) => x.state)).toEqual(items.map((x) => x.state));
    items.at(-1)!.state.input = [1e6];
    expect(() => decode(encode(items))).toThrow();
    expect(() => decode('{"format":"atlas-experiments","version":2,"items":[]}')).toThrow();
  });
  it('converts each input independently and produces a valid new snapshot', () => {
    for (const link of transfers) {
      const src = fresh(link.from),
        dest = fresh(link.to),
        before = JSON.stringify([src, dest]);
      const next = previewCopy(link, src, dest);
      expect(JSON.stringify([src, dest])).toBe(before);
      expect(validate(link.to, next)).toEqual(next);
      expect(next.samples).not.toBe(src.samples);
      if (link.from.slug === 'greens-function') expect(next.input).toEqual(src.input);
    }
  });
});
describe('microscopic limits', () => {
  it('preserves the step law, drift, and replay', () => {
    const s = fresh(labs[7]!);
    s.time = 4;
    s.values.count = 4096;
    const x = walkers(s);
    expect(walkers(s)).toEqual(x);
    expect(Math.abs(stats(x.ends).variance - 4)).toBeLessThan(0.3);
    expect(density(x.ends, 4)[4]).toBeCloseTo(6 / 16, 1);
    s.values.bias = 1;
    expect(walkers(s).ends.every((z) => z === 4)).toBe(true);
  });
  it('keeps mass and adds the diffusion variance', () => {
    const d = density([-1, 1], 40),
      out = heat(d, 4);
    expect(sum(out)).toBeCloseTo(1, 10);
    expect(sum(out.map((x, i) => x * (i - 40) ** 2))).toBeCloseTo(17, 4);
  });
  it('checks finite variance and Cauchy behavior separately', () => {
    const s = fresh(labs[9]!);
    s.time = 15;
    s.values.law = 0;
    expect(stats(means(s).averages).variance).toBeCloseTo(1 / 48, 2);
    s.values.law = 3;
    expect(means(s).finite).toBe(false);
  });
  it('checks blocking sign symmetry, sizes, and temperature dependence', () => {
    const spin = lattice(81, 23, 20, 1);
    const coarse = block(spin, 2);
    expect(coarse).toHaveLength(81);
    expect(
      block(
        spin.map((z) => -z),
        2,
      ),
    ).toEqual(coarse.map((z) => -z));
    expect(block(spin, 0)).toEqual(spin);
    expect(block(Array(81).fill(1), 2)).toEqual([1]);
    const agreement = (x: number[]) => sum(x.map((z, i) => z * x[(i + 1) % x.length]!));
    expect(agreement(spin)).toBeGreaterThan(agreement(lattice(81, 23, 20, 5)));
  });
});
describe('2D imaging', () => {
  it('uses the expected line integral and detector coordinates', () => {
    const disk = project(raster([0, 0, 9]), 2);
    expect(disk[48]).toBe(18);
    expect(disk[96 + 48]).toBe(18);
    const img = Array(4096).fill(0);
    img[35 * 64 + 29] = 1;
    const rays = project(img, 2);
    expect(rays[45]).toBe(1);
    expect(rays[96 + 51]).toBe(1);
  });
  it('distinguishes sampling density, noise and missing angles', () => {
    const img = raster(phantom);
    const baseline = rmse(img, reconstruct(project(img, 90)));
    expect(baseline).toBeLessThan(0.08);
    expect(rmse(img, reconstruct(project(img, 12)))).toBeGreaterThan(baseline);
    expect(rmse(img, reconstruct(project(img, 90, 90), 90))).toBeGreaterThan(baseline);
    expect(rmse(img, reconstruct(project(img, 90, 180, 2)))).toBeGreaterThan(baseline);
  });
  it('keeps the larger reference grid accurate', () => {
    const input = raster(phantom, 128);
    const out = reconstruct(project(input, 120), 180, 1, 128);
    expect(rmse(out, input)).toBeLessThan(0.07);
  });
  it('matches a direct Fourier sum and respects passbands', () => {
    const a = [2, 0, 3, 4, 5, 0, 0, -2],
      im = Array(8).fill(0),
      re = a.slice();
    fft(re, im);
    for (const k of seq(8)) {
      expect(re[k]).toBeCloseTo(sum(a.map((x, i) => x * Math.cos((tau * k * i) / 8))), 9);
      expect(im[k]).toBeCloseTo(-sum(a.map((x, i) => x * Math.sin((tau * k * i) / 8))), 9);
    }
    const img = raster(phantom);
    expect(rmse(mask(img, 0, 46).image, img)).toBeLessThan(1e-9);
    expect(sum(mask(img, 5, 0).image)).toBe(0);
  });
  it('focuses one reflector, checks phase, aperture and bandwidth', () => {
    const data = echoes([4, 3, 9], 96, 0, 0, 1),
      image = focus(data, 0.32);
    expect(image.indexOf(Math.max(...image))).toBe(35 * 64 + 36);
    expect(halfWidth(image, true)).toBeLessThan(halfWidth(focus(data, 0.07), true));
    expect(halfWidth(image, false)).toBeLessThan(
      halfWidth(focus(echoes([4, 3, 9], 16, 0, 0, 1), 0.32), false),
    );
    expect(signal(data)).toHaveLength(98);
    const rotated = data.map((e) => ({
      ...e,
      targets: e.targets.map((t) => ({ ...t, re: -t.im, im: t.re })),
    }));
    expect(rmse(focus(rotated, 0.32), image)).toBeLessThan(1e-9);
    expect(Math.max(...focus(echoes([4, 3, 9], 96, 3, 0, 1), 0.32))).toBeLessThan(0.95);
  });
});
