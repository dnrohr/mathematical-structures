import { seq, tau } from '../eigen/math';
import { randomStream } from './stochastic';
import { clamp } from './types';
// Pixel centers are half a sample from the boundary. Detector spacing is one pixel.
export const size = 64,
  detectors = 96;
export const phantom = [-12, -8, 9, 10, 8, 6, 9, -13, 4, -8, 13, 4];
export function raster(scene: number[], n = size) {
  return seq(n * n).map((i) => {
    const x = (((i % n) + 0.5) * size) / n - 32,
      y = ((Math.floor(i / n) + 0.5) * size) / n - 32;
    let z = 0;
    for (let j = 0; j < scene.length; j += 3)
      if ((x - scene[j]!) ** 2 + (y - scene[j + 1]!) ** 2 <= scene[j + 2]! ** 2) z += 1;
    return z;
  });
}
export function project(img: number[], views: number, span = 180, noise = 0, seed = 1) {
  const n = Math.sqrt(img.length),
    detectors = Math.ceil(1.5 * n),
    random = randomStream(seed);
  const sino = Array<number>(views * detectors).fill(0);
  for (let j = 0; j < views; j++) {
    const angle = ((Math.PI / 180) * span * j) / views,
      c = Math.cos(angle),
      s = Math.sin(angle);
    for (let i = 0; i < img.length; i++) {
      if (!img[i]) continue;
      const u =
        ((i % n) + 0.5 - n / 2) * c + (Math.floor(i / n) + 0.5 - n / 2) * s + (detectors - 1) / 2;
      const ix = Math.floor(u),
        r = u - ix,
        k = j * detectors + ix;
      sino[k]! += img[i]! * (1 - r);
      sino[k + 1]! += img[i]! * r;
    }
  }
  if (noise) for (let i = 0; i < sino.length; i++) sino[i]! += noise * (random() - 0.5) * 2;
  return sino;
}
// Discrete ramp impulse response, truncated to the padded detector support.
// Linear convolution directly implements zero extension without circular wrap.
export function filter(sino: number[], smooth = false, detectors = 96) {
  const result = Array<number>(sino.length).fill(0);
  for (let j = 0; j < sino.length; j += detectors) {
    for (let k = 0; k < detectors; k++) {
      let v = 0.25 * sino[j + k]!;
      for (let t = 1 - (k % 2); t < detectors; t += 2) v -= sino[j + t]! / (Math.PI * (k - t)) ** 2;
      result[j + k] = v;
    }
  }
  if (!smooth) return result;
  return result.map(
    (x, i) =>
      0.5 * x +
      0.25 *
        ((i % detectors ? result[i - 1]! : 0) +
          (i % detectors < detectors - 1 ? result[i + 1]! : 0)),
  );
}
export function reconstruct(sino: number[], span = 180, mode = 1, n = size) {
  const detectors = Math.ceil(n * 1.5),
    profiles = mode ? filter(sino, mode === 2, detectors) : sino,
    views = sino.length / detectors;
  const image = Array<number>(n * n).fill(0);
  for (let j = 0; j < views; j++) {
    const angle = ((Math.PI / 180) * span * j) / views,
      c = Math.cos(angle),
      s = Math.sin(angle);
    for (let i = 0; i < image.length; i++) {
      const u =
        ((i % n) + 0.5 - n / 2) * c + (Math.floor(i / n) + 0.5 - n / 2) * s + (detectors - 1) / 2;
      const ix = Math.floor(u),
        r = u - ix,
        k = j * detectors + ix;
      image[i]! +=
        (((1 - r) * profiles[k]! + r * profiles[k + 1]!) * Math.PI * span) /
        (180 * views * (mode ? 1 : n));
    }
  }
  return image;
}
export const rmse = (a: number[], b: number[]) =>
  Math.sqrt(a.reduce((s, x, i) => s + (x - b[i]!) ** 2, 0) / a.length);
export function fft(re: number[], im: number[], inverse = false) {
  const n = re.length;
  if (!n || n & (n - 1) || im.length !== n) throw Error('Expected matching power-of-two lengths');
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    while (j & bit) {
      j ^= bit;
      bit >>= 1;
    }
    j ^= bit;
    if (i < j) {
      [re[i], re[j]] = [re[j]!, re[i]!];
      [im[i], im[j]] = [im[j]!, im[i]!];
    }
  }
  for (let span = 2; span <= n; span *= 2) {
    for (let k = 0; k < span / 2; k++) {
      const a = ((inverse ? 1 : -1) * tau * k) / span,
        c = Math.cos(a),
        s = Math.sin(a);
      for (let i = k; i < n; i += span) {
        const j = i + span / 2,
          x = c * re[j]! - s * im[j]!,
          y = s * re[j]! + c * im[j]!;
        re[j] = re[i]! - x;
        im[j] = im[i]! - y;
        re[i]! += x;
        im[i]! += y;
      }
    }
  }
  if (inverse)
    for (let i = 0; i < n; i++) {
      re[i]! /= n;
      im[i]! /= n;
    }
}
function fft2(re: number[], im: number[], inverse = false) {
  const cols = seq(size);
  for (const vertical of [false, true])
    for (const j of cols) {
      const keys = cols.map((i) => (vertical ? i * size + j : j * size + i));
      const a = keys.map((i) => re[i]!),
        b = keys.map((i) => im[i]!);
      fft(a, b, inverse);
      keys.forEach((ix, i) => {
        re[ix] = a[i]!;
        im[ix] = b[i]!;
      });
    }
}
export function mask(img: number[], low: number, high: number) {
  const re = img.slice(),
    im = img.map(() => 0 as number),
    power = im.slice();
  fft2(re, im);
  for (let i = 0; i < img.length; i++) {
    const x = ((i % size) + 32) % size,
      y = (Math.floor(i / size) + 32) % size,
      r = Math.hypot(x - 32, y - 32);
    if (r < low || r > high) re[i] = im[i] = 0;
    power[y * size + x] = Math.log1p(Math.hypot(re[i]!, im[i]!));
  }
  fft2(re, im, true);
  return { power, image: re };
}
// Narrow scene, monostatic sensor, normalized length units. Flat frequency
// band integration gives a sinc envelope in two-way path mismatch.
const wavelength = 4;
const distance = (x: number, y: number, sensor: number) => Math.hypot(x - sensor, 100 + y);
export function echoes(
  scene: number[],
  aperture: number,
  error: number,
  noise: number,
  seed: number,
) {
  const rng = randomStream(seed);
  return seq(49).map((i) => {
    const x = (i / 48 - 0.5) * aperture,
      phase = error * Math.sin(i * 0.47);
    const targets = seq(scene.length / 3).map((j) => {
      const r = distance(scene[3 * j]!, scene[3 * j + 1]!, x),
        phi = (-2 * tau * r) / wavelength + phase;
      const strength = scene[3 * j + 2]! / 9;
      return { r, re: strength * Math.cos(phi), im: strength * Math.sin(phi) };
    });
    return { x, targets, re: noise * (2 * rng() - 1), im: noise * (2 * rng() - 1) };
  });
}
export type Echoes = ReturnType<typeof echoes>;
export function signal(data: Echoes) {
  return data.flatMap((e) => [
    e.targets.reduce((u, t) => u + t.re, e.re),
    e.targets.reduce((u, t) => u + t.im, e.im),
  ]);
}
export function focus(data: Echoes, band: number, phase = true) {
  return seq(size ** 2).map((i) => {
    const x = (i % size) - 32,
      y = Math.floor(i / size) - 32;
    let a = 0,
      b = 0;
    for (const e of data) {
      const r = distance(x, y, e.x),
        phi = (2 * tau * r) / wavelength,
        c = Math.cos(phi),
        s = Math.sin(phi);
      let re = e.re,
        im = e.im;
      for (const t of e.targets) {
        const arg = tau * band * (r - t.r);
        const win = Math.abs(arg) < 1e-8 ? 1 : Math.sin(arg) / arg;
        re += win * t.re;
        im += win * t.im;
      }
      if (!phase) {
        re = Math.hypot(re, im);
        im = 0;
      }
      a += re * c - im * s;
      b += re * s + im * c;
    }
    return Math.hypot(a, b) / data.length;
  });
}
export function halfWidth(image: number[], vertical: boolean) {
  const peak = Math.max(...image),
    index = image.indexOf(peak),
    stride = vertical ? size : 1;
  if (!peak) return 0;
  const start = vertical ? Math.floor(index / size) : index % size;
  let cells = 1;
  for (const sign of [-1, 1])
    for (let i = 1; i < size; i++) {
      if (
        clamp(start + sign * i, 0, size - 1) !== start + sign * i ||
        image[index + sign * i * stride]! < peak / 2
      )
        break;
      cells++;
    }
  return cells;
}
