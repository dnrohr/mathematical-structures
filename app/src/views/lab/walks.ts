import { seq, sum } from '../eigen/math';
import { fmt } from '../eigen/draw';
import { random, type Lab, type Snapshot } from './types';
import { walkers, stats, density, heat, means, lattice, block } from './stochastic';
import { plot } from './plot';
type Control = Lab['controls'][number];
const seed: Control = ['seed', 'Random seed', 1, 999, 1, 37];
const h: Control = ['h', 'Step length', 0.5, 2, 0.25, 1];
const levels: Control = ['depth', 'Blocking depth', 0, 3, 1, 1];
const law = ['Uniform', 'Exponential', 'Bimodal', 'Cauchy'];
const base = { tour: random, discrete: true, stepSize: 1 };
export const spinGrid = (s: Snapshot) =>
  lattice(81, s.values.seed!, Math.floor(s.time), s.values.temp!);
const endpoints = (x: number[]) =>
  x.length > 0 && x.length <= 4096 && x.every((z) => Number.isInteger(z) && Math.abs(z) <= 128);
export const walkLabs: Lab[] = [
  {
    ...base,
    slug: 'markov-chains',
    short: 'Random walks',
    title: 'A crowd of coin flips',
    question: 'How predictable is the next step?',
    intro:
      'Each walker starts at zero. Follow a few paths above and watch the whole population gather into a histogram below.',
    hint: 'Set the right-step chance to 1. All paths should agree. Then try 0.5.',
    math: 'After n steps of length h with right-step probability p, the mean is nh(2p − 1). The variance is 4nh²p(1 − p).',
    deeper:
      'Every move depends only on the current position and a fresh draw. Position has a fixed parity at each step, which explains the gaps in the histogram.',
    connection:
      'Import the endpoints into Diffusion as an initial density or into Aggregation as a sample population.',
    controls: [
      ['count', 'Walkers', 16, 4096, 16, 1024],
      ['bias', 'Right-step chance', 0, 1, 0.01, 0.5],
      h,
      seed,
    ],
    presets: [
      ['Balanced', { bias: 0.5 }],
      ['Drift right', { bias: 0.62 }],
      ['All right', { bias: 1 }],
    ],
    axis: 'Step',
    duration: 128,
    start: 48,
    rate: 9,
    legend: ['Sample paths', 'Endpoint probability'],
    paint(ctx, s) {
      const p = plot(ctx),
        { trails, ends } = walkers(s),
        t = Math.floor(s.time),
        v = s.values;
      const extent = Math.max(8, Math.ceil(Math.sqrt(t) * 3), ...ends.map(Math.abs));
      p.grid(46, 36, 628, 176);
      p.text(46, 23, 'Position', p.muted, 15, 'left');
      p.text(674, 23, 'Step ' + t, p.muted, 15, 'right');
      trails.forEach((path, k) => {
        ctx.globalAlpha = k ? 0.32 : 1;
        p.line(
          path.map((z, i) => [46 + (628 * i) / Math.max(1, t), 124 - (86 * z) / extent]),
          k ? p.a : p.c,
          k ? 1.5 : 3,
        );
      });
      ctx.globalAlpha = 1;
      const hist = density(ends, extent),
        peak = Math.max(...hist),
        w = 628 / hist.length;
      p.text(360, 253, 'Where did the walkers land?');
      hist.forEach((m, i) => p.box(46 + i * w, 389, w * 0.9, (-118 * m) / peak, p.b));
      p.line([
        [46, 390],
        [674, 390],
      ]);
      for (const i of [-1, 0, 1]) p.text(360 + i * 300, 416, fmt(i * extent * v.h!), p.muted);
      const z = stats(ends);
      return {
        text:
          ends.length +
          ' walkers · Mean ' +
          fmt(z.mean * v.h!) +
          ' · Variance ' +
          fmt(z.variance * v.h! ** 2),
        series: density(ends, 128),
        space: 'position probability ' + v.h,
      };
    },
  },
  {
    ...base,
    slug: 'diffusion',
    short: 'Diffusion',
    title: 'From steps to a field',
    question: 'When does a cloud look smooth?',
    intro:
      'Move the microscope from particles to density. At time zero the cloud starts from the supplied positions. Each new step is unbiased.',
    hint: 'Double the step length and quadruple the time per step. The diffusion coefficient stays the same.',
    math: 'D = h²/(2Δt). After elapsed time t the continuous prediction adds variance 2Dt. Bin probability divided by h gives density.',
    deeper:
      'This diffusion approximation uses independent symmetric steps. A biased source can set the initial shape, but the new evolution has no drift. The reference uses a sampled, normalized Gaussian kernel.',
    connection:
      'Network diffusion applies the same idea to neighbors on a graph. Here neighbors lie on a line.',
    controls: [
      ['blend', 'Microscope · density %', 0, 100, 1, 55],
      h,
      ['dt', 'Time per step', 0.25, 4, 0.25, 1],
      seed,
    ],
    presets: [
      ['Particles', { blend: 0 }],
      ['Density', { blend: 100 }],
      ['Point source', { clear: 1 }],
    ],
    edit(s, v) {
      if (v.clear) delete s.input;
    },
    valid: endpoints,
    axis: 'Step',
    duration: 100,
    start: 20,
    rate: 6,
    legend: ['Empirical density', 'Heat equation'],
    paint(ctx, s) {
      const p = plot(ctx),
        v = s.values,
        n = Math.floor(s.time),
        start = s.input ?? [0],
        step = v.h!,
        blend = v.blend! / 100;
      const noise = walkers({
        ...s,
        values: {
          count: start.length * Math.ceil(1024 / start.length),
          bias: 0.5,
          seed: v.seed! + 104729,
        },
      }).ends;
      const positions = noise.map((z, i) => z + start[i % start.length]!);
      const hist = density(positions, 240),
        expected = heat(density(start, 240), Math.sqrt(n));
      const half = Math.min(
        240,
        Math.max(
          12,
          ...positions.map(Math.abs),
          ...start.map((x) => Math.abs(x) + Math.ceil(4 * Math.sqrt(n))),
        ),
      );
      const ref = expected.slice(240 - half, 241 + half),
        emp = hist.slice(240 - half, 241 + half),
        peak = Math.max(...emp, ...ref);
      p.grid(42, 62, 636, 285);
      p.text(
        360,
        34,
        'D = ' + fmt((step * step) / (2 * v.dt!)) + '     •     elapsed time ' + fmt(n * v.dt!),
      );
      const w = 318 / half;
      ctx.globalAlpha = blend;
      emp.forEach((m, i) => p.box(42 + i * w - w * 0.4, 347, w * 0.8, (-267 * m) / peak, p.a));
      ctx.globalAlpha = 1 - blend;
      positions
        .slice(0, 1200)
        .forEach((z, i) =>
          p.dot(
            360 + z * w + Math.sin(i) * w * 0.3,
            345 - 260 * (hist[240 + z]! / peak) * ((i * 0.618) % 1),
            2.2,
            p.a,
          ),
        );
      ctx.globalAlpha = 1;
      p.curve(ref, 42, 347, 636, 267 / peak, p.b);
      for (const i of [-1, 0, 1]) p.text(360 + i * 300, 379, fmt(i * half * step), p.muted);
      p.text(360, 414, 'Position  ·  peak density ' + fmt(peak / step), p.muted);
      return {
        text:
          'Variance ' +
          fmt(stats(positions).variance * step ** 2) +
          ' · Predicted ' +
          fmt((stats(start).variance + n) * step ** 2) +
          ' · Mass ' +
          fmt(sum(emp)),
        space: 'density ' + step,
        series: hist.map((z) => z / step),
      };
    },
  },
  {
    ...base,
    slug: 'large-number-limits',
    short: 'Aggregation',
    title: 'A shape emerges',
    question: 'Do averages always settle down?',
    intro:
      'Each bar counts results across 1,200 trials. Press Play to increase the draws per trial. Switch between means and standardized sums.',
    hint: 'Start with two peaks. Raise the sample size and compare with Cauchy draws.',
    math: 'For independent draws of finite variance σ², the mean has variance σ²/n. Standardize by subtracting μ and dividing by σ/√n.',
    deeper:
      'Cauchy draws have no finite mean or variance. The usual central limit theorem does not apply. The chart crops extreme values and reports the omitted fraction.',
    connection: 'Repeated aggregation can remove detail. Next, try combining neighbors in space.',
    controls: [['law', 'Distribution', 0, 3, 1, 2], ['standard', 'Display', 0, 1, 1, 1], seed],
    labels: { law, standard: ['Means', 'Standardized'] },
    presets: [
      ['Two peaks', { law: 2 }],
      ['Cauchy', { law: 3 }],
      ['Single draws', { single: 1 }],
    ],
    edit(s, v) {
      if (v.law !== undefined) delete s.input;
      if (v.single) s.time = 0;
    },
    valid: endpoints,
    axis: 'Extra draws',
    duration: 63,
    start: 3,
    rate: 4,
    legend: ['Trial frequencies', 'Normal reference'],
    paint(ctx, s) {
      const p = plot(ctx),
        { averages, mu, sd, n, finite } = means(s),
        standard = finite && sd > 0 && !!s.values.standard;
      const spread = standard ? 1 : sd / Math.sqrt(n),
        width = standard || !finite ? 4 : Math.max(0.1, sd * 2);
      const hist = density(
        averages.map((x) => (((x - mu) / (standard ? sd / Math.sqrt(n) : 1)) * 32) / width),
        32,
      );
      const ref = seq(65).map((i) =>
        spread > 0
          ? (width / 32 / (Math.sqrt(2 * Math.PI) * spread)) *
            Math.exp(-0.5 * (((i - 32) * width) / 32 / spread) ** 2)
          : 0,
      );
      const peak = Math.max(...hist, ...(finite ? ref : [0]));
      p.grid(40, 64, 640, 280);
      p.text(
        360,
        36,
        (s.input ? 'Saved endpoints' : law[s.values.law!]!) + '   ·   ' + n + ' draws per trial',
      );
      hist.forEach((v, i) => p.box(36 + i * 10, 344, 8, (-260 * v) / peak, p.a));
      if (finite && sd) p.curve(ref, 40, 344, 640, 260 / peak, p.b, true);
      for (const i of [-1, 0, 1]) p.text(360 + 297 * i, 374, fmt(i * width + (standard ? 0 : mu)));
      p.text(360, 412, standard ? 'Standardized sum' : 'Sample mean', p.muted);
      return {
        text:
          (finite
            ? 'Variance of means ' +
              fmt(stats(averages).variance) +
              ' · Predicted ' +
              fmt(sd ** 2 / n)
            : 'Cauchy · means only · no finite variance') +
          ' · Outside view ' +
          fmt((1 - sum(hist)) * 100) +
          '%',
      };
    },
  },
  {
    ...base,
    slug: 'renormalization',
    short: 'Scale',
    title: 'The scale microscope',
    question: 'Which patterns survive a wider view?',
    intro:
      'Watch a periodic 81 × 81 magnet evolve on the left. On the right, replace each 3 × 3 block by its majority spin. Adjust depth to zoom out.',
    hint: 'Pause before changing depth. The grid on the left stays frozen. Compare a cold sample with a hot one.',
    math: 'A spin flip changes the energy by twice the spin times its neighbor sum. With coupling and Boltzmann constant set to one, uphill flips are accepted with probability exp(−ΔE/T).',
    deeper:
      'One sweep attempts as many random flips as there are cells. A finite run can illustrate blocking and correlations. Establishing universal critical behavior requires more sizes and equilibrium analysis.',
    connection: 'Use the same frozen lattice to compare changes in units with changes of scale.',
    controls: [['temp', 'Temperature', 0.5, 5, 0.01, 2.27], levels, seed],
    presets: [
      ['Cold', { temp: 1 }],
      ['Near critical', { temp: 2.27 }],
      ['Hot', { temp: 4.5 }],
    ],
    axis: 'Sweep',
    duration: 60,
    start: 16,
    rate: 3,
    legend: ['Spin up', 'Spin down'],
    paint: (ctx, s, data) => paintSpins(ctx, data?.[0] ?? spinGrid(s), s.values.depth!, 1, false),
  },
  {
    ...base,
    slug: 'dimensional-analysis',
    short: 'Units',
    title: 'Units or scale?',
    question: 'Which operation loses information?',
    intro:
      'The left grid changes its ruler. The right grid trades nine cells for one at each level. Both cover the same physical square.',
    hint: 'Set depth to zero and switch units. Then keep the ruler still while stepping through the levels.',
    math: 'For an 81 m side, the pitch after k levels is 3ᵏ m. Multiplying by 100 expresses that pitch in centimeters without changing any cells.',
    deeper:
      'A majority spin can come from many configurations. Changing units is reversible. The blocking rule alone cannot recover the original arrangement.',
    connection:
      'Compare to the scale microscope. Retaining a copy of the fine grid lets you reverse the display even when the coarse description has lost information.',
    controls: [['units', 'Ruler', 0, 2, 1, 1]],
    labels: { units: ['Meters', 'Centimeters', 'Millimeters'] },
    presets: [
      ['Meters', { units: 0 }],
      ['Centimeters', { units: 1 }],
    ],
    axis: 'Depth',
    duration: 3,
    start: 1,
    rate: 0.65,
    legend: ['Spin up', 'Spin down'],
    init: () => lattice(81, 37, 16, 2.27),
    valid: (xs) => xs.length === 6561 && xs.every((x) => Math.abs(x) === 1),
    paint: (ctx, s) => paintSpins(ctx, s.input!, Math.floor(s.time), s.values.units!, true),
  },
];
function paintSpins(
  ctx: CanvasRenderingContext2D,
  original: number[],
  depth: number,
  unit: number,
  units: boolean,
) {
  const p = plot(ctx),
    coarse = block(original, depth),
    factor = [1, 100, 1000][unit]!,
    symbol = ['m', 'cm', 'mm'][unit]!;
  [original, coarse].forEach((xs, index) => {
    const w = Math.sqrt(xs.length),
      pitch = 324 / w,
      x = 22 + 352 * index;
    p.text(
      x + 162,
      31,
      index ? 'After ' + depth + (depth === 1 ? ' level' : ' levels') : 'Original · 81 × 81',
    );
    xs.forEach((z, i) =>
      p.box(x + (i % w) * pitch, 52 + Math.floor(i / w) * pitch, pitch, pitch, z > 0 ? p.a : p.b),
    );
    p.text(
      x + 162,
      411,
      units ? 'Pitch ' + (81 / w) * factor + ' ' + symbol : w + ' × ' + w + ' spins',
      p.muted,
    );
  });
  return {
    text: units
      ? 'Extent ' + 81 * factor + ' ' + symbol + ' · ' + coarse.length + ' cells after blocking'
      : 'Mean spin ' + fmt(sum(original) / original.length) + ' · Block width ' + 3 ** depth,
    series: coarse,
    space: 'spin ' + depth,
    width: Math.sqrt(coarse.length),
  };
}
