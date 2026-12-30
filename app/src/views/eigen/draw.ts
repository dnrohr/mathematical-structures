import type { Snapshot } from './chapters';
import { analyze, concise } from './spectral';
import {
  diffuse,
  edges,
  fourier,
  laplacian,
  modes,
  N,
  propagate,
  seq,
  shift,
  spectrum,
  sum,
  tau,
  transform,
} from './math';
export const ns = 'http://www.w3.org/2000/svg';
export const fmt = (n: number) => String(+n.toFixed(3));
type Point = [number, number];
const ink = 'var(--ink)',
  a = 'var(--ev-a)',
  b = 'var(--ev-b)',
  c = 'var(--ev-c)',
  rule = 'var(--ev-grid)';
export const points: Point[] = [
  [85, 94],
  [85, 252],
  [224, 173],
  [416, 173],
  [555, 94],
  [555, 252],
];
const letters = 'ABCDEF';
function pen(svg: SVGSVGElement) {
  const root = document.createElementNS(ns, 'g');
  svg.replaceChildren(root);
  function add(tag: string, attrs: Record<string, number | string>) {
    const el = document.createElementNS(ns, tag);
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
    root.append(el);
    return el;
  }
  function line(p: Point[], color = rule, width = 1, dash = '', opacity = 1) {
    return add('polyline', {
      points: p.map(([x, y]) => x.toFixed(2) + ',' + y.toFixed(2)).join(' '),
      fill: 'none',
      stroke: color,
      'stroke-width': width,
      'stroke-dasharray': dash || 'none',
      opacity,
      'stroke-linejoin': 'round',
      'stroke-linecap': 'round',
    });
  }
  function dot(
    x: number,
    y: number,
    r: number,
    color: string,
    stroke = 'none',
    width = 1,
    opacity = 1,
  ) {
    return add('circle', { cx: x, cy: y, r, fill: color, stroke, 'stroke-width': width, opacity });
  }
  function label(x: number, y: number, s: string, color = ink, sz = 16) {
    add('text', { x, y, fill: color, 'font-size': sz, 'text-anchor': 'middle' }).textContent = s;
  }
  function arrow(x: number, y: number, color: string, dash: string) {
    const dir = Math.atan2(y, x),
      tip: Point = [320 + x, 190 + y];
    line([[320, 190], tip], color, 4, dash);
    if (Math.hypot(x, y) > 10)
      line(
        [
          [tip[0] - 13 * Math.cos(dir - 0.48), tip[1] - 13 * Math.sin(dir - 0.48)],
          tip,
          [tip[0] - 13 * Math.cos(dir + 0.48), tip[1] - 13 * Math.sin(dir + 0.48)],
        ],
        color,
        4,
      );
  }
  return { line, dot, label, arrow };
}
export function draw(
  svg: SVGSVGElement,
  chapter: number,
  state: Snapshot,
  report?: (values: number[]) => void,
) {
  const { line, dot, label, arrow } = pen(svg);
  const { time: t, values: v, samples, weights } = state;
  const get = (key: string) => v[key]!;
  if (chapter === 1) {
    const [aa, bb, cc, dd] = ['a', 'b', 'c', 'd'].map(get) as [number, number, number, number];
    const m = transform((get('angle') * tau) / 360, aa, bb, cc, dd);
    const { pair } = analyze([aa, bb, cc, dd]);
    const alpha = pair.first,
      beta = pair.second;
    const radius = Math.hypot(alpha, beta),
      theta = Math.atan2(beta, alpha);
    // In the complex-pair case J = (A − αI)/β satisfies J² = −I.
    // Follow the continuous rotation in modal coordinates, landing exactly at A.
    function coefficients(f: number) {
      if (f === 0 || f === 1 || !pair.complex) return [1 - f, f] as const;
      const amplitude = radius ** f;
      const weight = (amplitude * Math.sin(f * theta)) / beta;
      return [amplitude * Math.cos(f * theta) - alpha * weight, weight] as const;
    }
    const [identity, weight] = coefficients(t);
    const scale =
      154 /
      Math.max(
        1.45,
        Math.hypot(aa, bb),
        Math.hypot(cc, dd),
        Math.hypot(identity + weight * aa, weight * bb),
        Math.hypot(weight * cc, identity + weight * dd),
      );
    const xy = (x: number, y: number): Point => [
      320 + scale * (identity * x + weight * (aa * x + bb * y)),
      190 - scale * (identity * y + weight * (cc * x + dd * y)),
    ];
    for (let i = -6; i <= 6; i++) {
      line([
        [0, 190 + i * scale],
        [640, 190 + i * scale],
      ]);
      line([
        [320 + i * scale, 0],
        [320 + i * scale, 380],
      ]);
      line([xy(i, -6), xy(i, 6)], a, i ? 1 : 2, '', i ? 0.22 : 0.48);
      line([xy(-6, i), xy(6, i)], a, i ? 1 : 2, '', i ? 0.22 : 0.48);
    }
    dot(320, 190, scale, 'none', b, 1.5, 0.65).setAttribute('stroke-dasharray', '3 6');
    if (pair.complex) {
      const path: Point[] = [];
      for (let i = 0; i <= 192; i++) {
        const [q, r] = coefficients(i / 24);
        const X = 320 + scale * (q * m.x + r * m.u),
          Y = 190 - scale * (q * m.y + r * m.v);
        if (Math.abs(X - 320) > 680 || Math.abs(Y - 190) > 430) break;
        path.push([X, Y]);
        if (i % 24 === 0 && i > 0) dot(X, Y, 3.2, c);
      }
      line(path, c, 2, '4 4', 0.85);
    }
    const x = scale * m.x,
      y = -scale * m.y,
      [u, w] = xy(m.x, m.y);
    line(
      [
        [320 - x * 5, 190 - y * 5],
        [320 + x * 5, 190 + y * 5],
      ],
      b,
      1.5,
      '6 8',
      0.65,
    );
    report?.([(u - 320) / scale, (190 - w) / scale]);
    arrow(u - 320, w - 190, a, '');
    arrow(x, y, b, '8 6');
    dot(320, 190, 5, ink);
    dot(320 + x, 190 + y, 13, b, 'none', 1, 0.18);
    dot(320 + x, 190 + y, 7, b);
    label(320 + x + 14, 190 + y + 22, 'v', b, 20);
    label(u + (u > 320 ? -23 : 23), w - 12, t === 1 ? 'Av' : 'v(t)', a, 20);
    return (
      'A = [' +
      concise(aa) +
      '  ' +
      concise(bb) +
      ' ; ' +
      concise(cc) +
      '  ' +
      concise(dd) +
      ']   ·   Av = (' +
      fmt(m.u) +
      ', ' +
      fmt(m.v) +
      ')   ·   ' +
      (pair.complex
        ? 'Dots: repeated steps'
        : m.residual <= 1e-10 * Math.max(Number.MIN_VALUE, Math.hypot(aa, bb, cc, dd))
          ? 'Eigenvector!  λ = ' + concise(m.scale)
          : 'Off-axis component  ' + fmt(m.residual))
    );
  }
  if (chapter === 2) {
    const left = get('left'),
      right = get('right'),
      k = get('k');
    const at = (time: number) => modes(left, right, k, time);
    const [x, y] = at(t),
      p = 212 + 68 * x,
      q = 428 + 68 * y;
    report?.([x, y]);
    for (const X of [36, 604])
      line(
        [
          [X, 54],
          [X, 166],
        ],
        ink,
        5,
      );
    for (const X of [212, 428])
      line(
        [
          [X, 32],
          [X, 182],
        ],
        rule,
        2,
        '6 5',
      );
    function spring(start: number, end: number, color: string) {
      line(
        seq(23).map((i) => [
          start + ((end - start) * i) / 22,
          110 + (i === 0 || i === 22 ? 0 : i % 2 ? 10 : -10),
        ]),
        color,
        2.5,
      );
    }
    spring(36, p - 23, a);
    if (k) spring(p + 23, q - 23, c);
    spring(q + 23, 604, b);
    for (const [X, color, name] of [
      [p, a, '1'],
      [q, b, '2'],
    ] as const) {
      dot(X, 110, 34, color, 'none', 1, 0.13);
      dot(X, 110, 24, color);
      label(X, 116, name, 'var(--ev-paper)', 18);
    }
    for (const Y of [239, 319])
      line(
        [
          [36, Y],
          [604, Y],
        ],
        rule,
        1.5,
      );
    for (const j of [0, 1] as const) {
      const Y = 239 + 80 * j;
      line(
        seq(241).map((i) => [36 + (568 * i) / 240, Y - 32 * at(i / 15)[j]]),
        j ? b : a,
        2.8,
      );
      dot(36 + t * 35.5, Y - 32 * at(t)[j], 6, j ? b : a);
    }
    line(
      [
        [36 + t * 35.5, 192],
        [36 + t * 35.5, 365],
      ],
      ink,
      1.5,
      '4 4',
    );
    return (
      'x₁ = ' +
      fmt(x) +
      '   ·   x₂ = ' +
      fmt(y) +
      '   ·   ω₁ = 1, ω₂ = ' +
      fmt(Math.sqrt(1 + 2 * k)) +
      ' rad/s'
    );
  }
  if (chapter <= 5) {
    const basis = spectrum(laplacian(weights)),
      mode = Math.round(t);
    const vals =
      chapter === 4 ? basis[mode]!.v : propagate(basis, get('source') - 1, t, chapter === 3);
    report?.(chapter === 4 ? basis.map((v) => v.value) : vals);
    edges.forEach(([j, k], i) => {
      const [x, y] = points[j]!,
        [u, w] = points[k]!,
        weight = weights[i]!,
        selected = i + 1 === get('edge');
      line(
        [
          [x, y],
          [u, w],
        ],
        selected ? c : ink,
        weight ? 2 + weight * 4 : 1.5,
        weight ? '' : '4 6',
        selected ? 1 : 0.45,
      );
      dot((x + u) / 2, (y + w) / 2, 13, 'var(--ev-paper)', selected ? c : rule, 2);
      label((x + u) / 2, (y + w) / 2 + 5, String(i + 1), selected ? c : ink, 14);
    });
    points.forEach(([x, y], i) => {
      const value = vals[i]!,
        color = (chapter === 4 ? value < -1e-8 : i >= 3) ? b : a,
        r = 18 + 27 * Math.sqrt(Math.abs(value));
      dot(x, y, r + 7, color, 'none', 1, 0.1);
      dot(x, y, r, 'var(--ev-paper)', color, 3);
      label(x, y + 6, letters[i]!, color, 19);
      label(
        x,
        y < 100 ? y - 55 : y + 63,
        chapter === 4 ? fmt(value) : fmt(value * 100) + '%',
        ink,
        16,
      );
    });
    if (chapter === 4) {
      basis.forEach(({ value }, i) => {
        const x = 195 + 50 * i;
        line(
          [
            [x, 352],
            [x, 352 - value * 9],
          ],
          i === mode ? b : a,
          9,
        );
        label(x, 375, String(i + 1), ink, 14);
      });
      label(320, 52, 'λ = ' + fmt(basis[mode]!.value), a, 20);
      return (
        'Mode ' +
        (mode + 1) +
        '   ·   λ₂ = ' +
        fmt(basis[1]!.value) +
        '   ·   ' +
        (basis.filter((o) => Math.abs(o.value - basis[mode]!.value) < 1e-8).length > 1
          ? 'Repeated eigenvalue • basis not unique'
          : 'Node values  ' + vals.map(fmt).join('  '))
      );
    }
    const fraction = sum(vals.slice(3));
    line(
      [
        [60, 353],
        [580, 353],
      ],
      a,
      10,
    );
    if (fraction > 1e-8)
      line(
        [
          [580 - 520 * fraction, 353],
          [580, 353],
        ],
        b,
        10,
      );
    return (
      (chapter === 3 ? 'Probability' : 'Heat') +
      ' on A–C: ' +
      fmt(100 * (1 - fraction)) +
      '%   ·   D–F: ' +
      fmt(100 * fraction) +
      '%   ·   Total: ' +
      fmt(100 * sum(vals)) +
      '%'
    );
  }
  if (chapter === 6) {
    const { terms, values } = fourier(samples, get('limit'), t);
    report?.(values);
    const path = (xs: number[]) =>
      xs.map((z, i): Point => [38 + (564 * i) / (N - 1), 143 - 89 * z]);
    for (let i = 0; i < 9; i++)
      line([
        [38 + i * 70.5, 24],
        [38 + i * 70.5, 262],
      ]);
    for (const y of [54, 143, 232])
      line(
        [
          [38, y],
          [602, y],
        ],
        rule,
        2,
      );
    line(path(samples), b, 2.5, '6 6');
    line(path(values), a, 3.5);
    const i = get('sample') - 1;
    dot(38 + 12 * i, 143 - 89 * samples[i]!, 6, b);
    line(
      [
        [38, 343],
        [602, 343],
      ],
      rule,
      2,
    );
    terms.forEach(({ amplitude }, k) =>
      line(
        [
          [38 + 23.5 * k, 343],
          [38 + 23.5 * k, 343 - amplitude * 54],
        ],
        k === 0 ? c : a,
        8,
      ),
    );
    for (const k of [0, 4, 8, 12, 16, 20, 24]) label(38 + k * 23.5, 368, String(k));
    return (
      'Harmonics 0–' +
      get('limit') +
      '   ·   Mean ' +
      fmt(terms[0]!.a) +
      '   ·   RMS difference ' +
      fmt(Math.sqrt(sum(values.map((z, i) => (z - samples[i]!) ** 2)) / N))
    );
  }
  const shiftBy = get('shift'),
    link = get('link'),
    steps = Math.floor(t);
  const first = diffuse(shift(samples, shiftBy), steps, link),
    second = shift(diffuse(samples, steps, link), shiftBy);
  report?.(first);
  function ring(x: number, xs: number[], color: string, name: string) {
    const point = (i: number, r: number): Point => [
      x + r * Math.sin(((i - 0.5) * tau) / N),
      180 - r * Math.cos(((i - 0.5) * tau) / N),
    ];
    label(x, 32, name, ink, 19);
    dot(x, 180, 90, 'none', ink, 1.5, 0.6).setAttribute('stroke-dasharray', '4 5');
    const curve = xs.map((z, i) => point(i, 90 + 41 * z));
    curve.forEach((p, i) => line([point(i, 90), p], color, 3, '', 0.4));
    line([...curve, curve[0]!], color, 2.8);
    curve.forEach(([u, w]) => dot(u, w, 2.8, color));
    line([point(0, 90), point(1, 90)], c, link === 1 ? 3 : 7, link ? '' : '1 6');
    label(x, 185, '× ' + fmt(link), c, 18);
  }
  ring(163, first, a, 'Shift → diffuse');
  ring(477, second, b, 'Diffuse → shift');
  const diff = first.map((z, i) => z - second[i]!);
  line([
    [38, 343],
    [602, 343],
  ]);
  line(
    diff.map((z, i) => [38 + 12 * i, 343 - 18 * z]),
    c,
    3,
  );
  return (
    'Max difference  ' +
    fmt(Math.max(...diff.map(Math.abs))) +
    '   ·   ' +
    (link === 1
      ? 'Uniform links preserve shift symmetry'
      : 'Unequal links can break shift symmetry')
  );
}
