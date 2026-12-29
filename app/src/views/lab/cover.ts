import { plot, surface } from './plot';
import { eigen, random } from './types';
import { seq } from '../eigen/math';
import { randomStream } from './stochastic';
export function cover(tour: string) {
  const canvas = surface(),
    ctx = canvas.getContext('2d')!,
    p = plot(ctx),
    rng = randomStream(41);
  canvas.setAttribute('aria-hidden', 'true');
  if (tour === eigen) {
    for (let j = 0; j < 17; j++)
      p.line(
        seq(160).map((i) => [i * 4.6, 215 + (j - 8) * 11 + Math.sin(i * 0.078 + j * 0.16) * 85]),
        j === 8 ? p.b : p.a,
        j === 8 ? 5 : 1.8,
      );
  } else if (tour === random) {
    for (let j = 0; j < 130; j++) {
      let y = 216;
      ctx.globalAlpha = j < 126 ? 0.24 : 1;
      p.line(
        seq(160).map((i) => [i * 4.6, (y += rng() > 0.5 ? 6 : -6)]),
        j < 126 ? p.a : p.b,
        j < 126 ? 2 : 4,
      );
    }
  } else {
    for (let j = 0; j < 28; j++) {
      const t = j * 0.055;
      p.line(
        seq(90).map((i) => [
          360 + (190 + j * 11) * Math.sin(i * 0.024 - 1.08),
          80 + (190 + j * 11) * (0.77 - Math.cos(i * 0.024 - 1.08)) + t * 165,
        ]),
        j === 12 ? p.b : p.a,
        j === 12 ? 5 : 2,
      );
    }
    for (const [x, y] of [
      [210, 172],
      [366, 244],
      [496, 113],
    ] as const) {
      p.dot(x, y, 13, p.b);
      p.dot(x, y, 6, p.paper);
    }
  }
  return canvas;
}
