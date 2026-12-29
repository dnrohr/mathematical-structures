import { clamp } from './types';
export const W = 720,
  H = 432;
export function surface() {
  const el = document.createElement('canvas');
  el.width = W * 2;
  el.height = H * 2;
  el.setAttribute('role', 'img');
  return el;
}
export function plot(ctx: CanvasRenderingContext2D) {
  ctx.setTransform(2, 0, 0, 2, 0, 0);
  const style = getComputedStyle(document.documentElement);
  const token = (key: string) => style.getPropertyValue('--' + key).trim();
  const ink = token('ink'),
    muted = token('ink-muted'),
    rule = token('rule'),
    paper = token('bg-raised');
  const dark = style.colorScheme === 'dark';
  const a = token(dark ? 'd-lab-a' : 'l-lab-a'),
    b = token(dark ? 'd-lab-b' : 'l-lab-b'),
    c = token(dark ? 'd-lab-c' : 'l-lab-c');
  ctx.clearRect(0, 0, W, H);
  function line(points: number[][], color = rule, width = 1, dash = false) {
    ctx.beginPath();
    for (const row of points) ctx.lineTo(row[0]!, row[1]!);
    ctx.setLineDash(dash ? [6, 6] : []);
    ctx.lineWidth = width;
    ctx.strokeStyle = color;
    ctx.stroke();
    ctx.setLineDash([]);
  }
  function dot(x: number, y: number, r: number, color = a) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
  }
  function box(x: number, y: number, w: number, h: number, color: string) {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
  }
  function text(
    x: number,
    y: number,
    message: string,
    color = ink,
    size = 16,
    align: CanvasTextAlign = 'center',
  ) {
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.font = '600 ' + size + 'px system-ui';
    ctx.fillText(message, x, y);
  }
  function curve(
    values: number[],
    x: number,
    y: number,
    w: number,
    scale: number,
    color = a,
    dash = false,
  ) {
    line(
      values.map((v, i) => [x + (i * w) / Math.max(1, values.length - 1), y - scale * v]),
      color,
      2.8,
      dash,
    );
  }
  function grid(x: number, y: number, w: number, h: number) {
    for (let i = 0; i <= 4; i++)
      line([
        [x, y + (i * h) / 4],
        [x + w, y + (i * h) / 4],
      ]);
    for (let i = 0; i <= 8; i++)
      line([
        [x + (i * w) / 8, y],
        [x + (i * w) / 8, y + h],
      ]);
  }
  function image(
    values: number[],
    cols: number,
    x: number,
    y: number,
    w: number,
    h: number,
    max = 0,
  ) {
    const rows = values.length / cols,
      el = document.createElement('canvas');
    el.width = cols;
    el.height = rows;
    const g = el.getContext('2d')!,
      pixels = g.createImageData(cols, rows);
    const limit = max || values.reduce((m, v) => Math.max(m, Math.abs(v)), 1e-10);
    values.forEach((v, i) => {
      const u = clamp(Math.abs(v) / limit, 0, 1),
        j = i * 4;
      pixels.data[j] = 15 + (v < 0 ? 238 * u : 220 * u * u);
      pixels.data[j + 1] = 27 + (v < 0 ? 110 : 220) * u;
      pixels.data[j + 2] = 43 + (v < 0 ? 28 : 193) * Math.sqrt(u);
      pixels.data[j + 3] = 255;
    });
    g.putImageData(pixels, 0, 0);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(el, x, y, w, h);
  }
  return { a, b, c, ink, muted, rule, paper, line, dot, box, text, curve, grid, image };
}
