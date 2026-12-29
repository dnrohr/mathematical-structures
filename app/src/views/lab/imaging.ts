import { seq, sum, tau } from '../eigen/math';
import { fmt } from '../eigen/draw';
import { plot } from './plot';
import { clamp, sar, type Lab, type Snapshot, type Values } from './types';
import {
  phantom,
  raster,
  project,
  reconstruct,
  mask,
  rmse,
  echoes,
  focus,
  signal,
  halfWidth,
  detectors as D,
} from './optics';
const common = { tour: sar, discrete: true, stepSize: 1 };
type Control = Lab['controls'][number];
const noise: Control = ['noise', 'Noise', 0, 2, 0.05, 0];
const seed: Control = ['seed', 'Noise seed', 1, 999, 1, 23];
const span: Control = ['span', 'Angular span (°)', 30, 180, 5, 180];
const views: Control = ['views', 'Projections', 1, 180, 1, 90];
const method: Control = ['method', 'Filter', 0, 2, 1, 1];
const filters = { method: ['Plain', 'Ramp', 'Smoothed'] };
const target: Control[] = [
  ['x', 'Horizontal', -22, 22, 1, -12],
  ['y', 'Vertical', -22, 22, 1, -8],
  ['radius', 'Radius', 1, 10, 1, 9],
];
const validScene = (xs: number[]) =>
  xs.length >= 3 &&
  xs.length <= 36 &&
  xs.length % 3 === 0 &&
  xs.every((z, i) => (i % 3 === 2 ? z >= 1 && z <= 10 : Math.abs(z) <= 22));
const scene = { init: () => phantom.slice(), valid: validScene };
const scenePresets: Lab['presets'] = [
  ['Add disk', { add: 1 }],
  ['Remove selected', { remove: 1 }],
  ['Single disk', { single: 1 }],
];
function editScene(s: Snapshot, change: Values) {
  const input = s.input!,
    v = s.values;
  if (change.single) input.splice(0, input.length, 0, 0, 5);
  if (change.add && input.length < 36) input.unshift(0, 0, 4);
  if (change.remove && input.length > 3) input.splice(0, 3);
  if (change.single || change.add || change.remove) {
    v.x = input[0]!;
    v.y = input[1]!;
    v.radius = input[2]!;
  } else if (change.x !== undefined || change.y !== undefined || change.radius !== undefined) {
    input.splice(0, 3, v.x!, v.y!, v.radius!);
  }
}
function point(s: Snapshot, x: number, y: number, first: boolean) {
  if (x < 24 || x > 336 || y < 62 || y > 374) return;
  const input = s.input!,
    v = s.values;
  const px = clamp(Math.round((x - 180) / 4.875), -22, 22),
    py = clamp(Math.round((y - 218) / 4.875), -22, 22);
  if (first) {
    const i = seq(input.length / 3).findIndex(
      (j) => Math.hypot(px - input[3 * j]!, py - input[3 * j + 1]!) <= input[3 * j + 2]!,
    );
    if (i >= 0) input.unshift(...input.splice(3 * i, 3));
  }
  input[0] = v.x = px;
  input[1] = v.y = py;
  v.radius = input[2]!;
}
function projections(s: Snapshot, n: number) {
  const v = s.values,
    img = raster(s.input!);
  return { img, sino: project(img, n, v.span!, v.noise!, v.seed!) };
}
function profile(sino: number[], row: number) {
  return sino.slice(row * D, (row + 1) * D);
}
const sceneKey = (s: Snapshot) => 'CT · 64 × 64 · ' + JSON.stringify(s.input);
const radarControls: Control[] = [
  ['aperture', 'Aperture', 8, 120, 2, 72],
  ['band', 'Bandwidth', 0.04, 0.4, 0.02, 0.24],
  ['phase', 'Phase error (rad)', 0, 4, 0.1, 0],
  noise,
  seed,
];
export const radarData = (s: Snapshot) =>
  echoes(s.input!, s.values.aperture!, s.values.phase!, s.values.noise!, s.values.seed!);
export const imageLabs: Lab[] = [
  {
    ...common,
    ...scene,
    slug: 'computational-imaging',
    title: 'The hidden scene',
    short: 'Imaging',
    question: 'How few views reveal the object?',
    intro:
      'Drag a disk on the left or add one at the center. Hide your scene and press Play to collect more projection angles. The right image is reconstructed from those measurements.',
    hint: 'Try 12 views and then 90. Fine streaks are easier to see between objects.',
    math: 'Each measurement adds attenuation along a ray. Filter the projections, then spread the filtered values back along their rays to estimate the scene.',
    deeper:
      'The model uses a 64 × 64 field with parallel rays, unit pixel pitch and no scattering. Values below zero in the reconstruction appear orange. The seeded noise affects measurements only.',
    connection:
      'Copy the scene into the Radon chapter to trace one ray, or into radar to use the centers as point reflectors.',
    axis: 'Views',
    duration: 89,
    start: 11,
    rate: 5,
    controls: [['hide', 'Hide original', 0, 1, 1, 0], ...target, span, noise, seed],
    labels: { hide: ['Visible', 'Hidden'] },
    presets: [...scenePresets, ['12 views', { at: 11 }], ['90 views', { at: 89 }]],
    edit: editScene,
    point(s, x, y, f) {
      if (!s.values.hide) point(s, x, y, f);
    },
    legend: ['Attenuation', 'Negative artifacts'],
    paint(ctx, s) {
      const p = plot(ctx),
        n = 1 + Math.floor(s.time),
        { img, sino } = projections(s, n),
        out = reconstruct(sino, s.values.span!);
      p.text(
        180,
        36,
        s.values.hide ? 'Hidden reference' : 'Object · ' + s.input!.length / 3 + ' of 12 disks',
      );
      p.text(540, 36, 'Reconstruction · ' + n + ' views');
      if (!s.values.hide) p.image(img, 64, 24, 62, 312, 312, 1);
      else {
        p.grid(24, 62, 312, 312);
        p.text(180, 225, '?', p.a, 48);
      }
      p.image(out, 64, 384, 62, 312, 312, 1);
      p.text(360, 413, 'Root mean square error  ' + fmt(rmse(img, out)), p.muted);
      return {
        text: n + ' angles over ' + s.values.span + '° · Filtered backprojection · 64 × 64',
        series: out,
        width: 64,
        space: sceneKey(s),
      };
    },
  },
  {
    ...common,
    ...scene,
    slug: 'radon-transform',
    title: 'Inside a projection',
    short: 'Radon',
    question: 'Which line made that measurement?',
    intro:
      'Pick a cell in the sinogram or move the ray across the object. Each row is a new angle. Watch the profile below as the scanner turns.',
    hint: 'Select the center detector and compare 0° with 90°. Try each filter on the same measurements.',
    math: 'Rθ(s) integrates the object along x cos θ + y sin θ = s. The ramp filter weights higher frequencies before backprojection.',
    deeper:
      'Pixel contributions split between adjacent detector bins. The ramp uses a zero-extended discrete convolution. Smoothing trades detail for less noise. Full-angle inversion is exact only in the ideal continuous setting.',
    connection: 'Fourier analysis reads each row as a radial slice through the spectrum.',
    controls: [views, span, ['bin', 'Detector', 0, D - 1, 1, 48], method, noise, seed],
    labels: filters,
    presets: [
      ['Plain', { method: 0 }],
      ['Filtered', { method: 1 }],
      ['Limited angle', { span: 90 }],
    ],
    axis: 'Scan %',
    duration: 100,
    start: 25,
    rate: 12,
    legend: ['Selected ray', 'Detector reading'],
    point(s, x, y) {
      const v = s.values;
      if (x >= 260 && x <= 460 && y >= 70 && y <= 270) {
        s.time = clamp((y - 70) / 2, 0, 100);
        v.bin = clamp(Math.floor(((x - 260) * D) / 200), 0, 95);
      }
      if (x >= 20 && x <= 220 && y >= 70 && y <= 270) {
        const theta =
          (Math.round((s.time / 100) * (v.views! - 1)) * v.span! * Math.PI) / 180 / v.views!;
        v.bin = clamp(
          Math.round(
            47.5 + (((x - 120) * Math.cos(theta) + (y - 170) * Math.sin(theta)) * 64) / 200,
          ),
          0,
          95,
        );
      }
    },
    paint(ctx, s) {
      const p = plot(ctx),
        v = s.values,
        n = v.views!,
        { img, sino } = projections(s, n),
        row = Math.round((s.time / 100) * (n - 1)),
        bin = v.bin!,
        theta = (((row * v.span!) / n) * Math.PI) / 180;
      const recon = reconstruct(sino, v.span!, v.method!),
        r = profile(sino, row);
      ['Object', 'Sinogram', 'Backprojection'].forEach((label, i) =>
        p.text(120 + i * 240, 44, label),
      );
      [img, sino, recon].forEach((data, i) =>
        p.image(data, i === 1 ? D : 64, 20 + 240 * i, 70, 200, 200, i === 1 ? 0 : 1),
      );
      const u = Math.cos(theta),
        w = Math.sin(theta),
        offset = ((bin - 47.5) * 200) / 64;
      ctx.save();
      ctx.beginPath();
      ctx.rect(20, 70, 200, 200);
      ctx.clip();
      p.line(
        [-170, 170].map((t) => [120 + offset * u - t * w, 170 + offset * w + t * u]),
        p.a,
        3,
      );
      ctx.restore();
      const y = 70 + ((row + 0.5) * 200) / n;
      p.line(
        [
          [260, y],
          [460, y],
        ],
        p.a,
        2,
      );
      p.dot(260 + ((bin + 0.5) * 200) / D, y, 5, p.b);
      p.grid(30, 311, 660, 90);
      const scale = 82 / Math.max(1, ...r);
      p.curve(r, 30, 397, 660, scale, p.a);
      p.dot(30 + (660 * bin) / 95, 397 - r[bin]! * scale, 6, p.b);
      return {
        text:
          'Angle ' +
          fmt((theta * 360) / tau) +
          '° · Detector ' +
          bin +
          ' · Integral ' +
          fmt(r[bin]!) +
          ' · RMS error ' +
          fmt(rmse(img, recon)),
        series: recon,
        width: 64,
        space: sceneKey(s) + (v.method ? '' : ' plain'),
      };
    },
  },
  {
    ...common,
    ...scene,
    slug: 'fourier-analysis',
    title: 'Slices of frequency',
    short: 'Fourier',
    question: 'Where does an edge live in frequency space?',
    intro:
      'Select a radius on the spectrum to set the outer cutoff. Play rotates the highlighted projection. Adjust both cutoffs to isolate a band.',
    hint: 'Keep only the middle of the spectrum for a blurred image. Remove the center to reveal edges.',
    math: 'The 1D Fourier transform of a projection samples a radial line of the 2D transform. Opposite frequencies are paired so the inverse image stays real.',
    deeper:
      'The image uses a Cartesian FFT. The highlighted line marks the continuous slice direction. The profile below shows the measured row’s transform. Finite pixels, detector interpolation and angular spacing cause differences.',
    connection: 'Next, calculate an individual coefficient as the overlap with a wave.',
    controls: [
      ['low', 'Inner radius', 0, 46, 1, 0],
      ['high', 'Outer radius', 0, 46, 1, 10],
      views,
      span,
      noise,
      seed,
    ],
    presets: [
      ['All frequencies', { low: 0, high: 46 }],
      ['Blur', { low: 0, high: 5 }],
      ['Edges', { low: 7, high: 46 }],
    ],
    axis: 'Scan %',
    duration: 100,
    start: 27,
    rate: 10,
    legend: ['Log magnitude', 'Slice angle'],
    point(s, x, y) {
      if (x >= 24 && x <= 336)
        s.values.high = clamp(Math.round(Math.hypot(x - 180, y - 202) / 4.875), 0, 46);
    },
    paint(ctx, s) {
      const p = plot(ctx),
        v = s.values,
        n = v.views!,
        { sino } = projections(s, n),
        row = Math.round(((n - 1) * s.time) / 100),
        theta = (row * v.span! * Math.PI) / 180 / n;
      const ref = reconstruct(sino, v.span!),
        { power, image } = mask(ref, v.low!, v.high!);
      p.text(180, 29, 'Spectrum · ' + fmt((theta * 360) / tau) + '°');
      p.text(540, 29, 'Inverse image');
      p.image(power, 64, 24, 46, 312, 312);
      p.image(image, 64, 384, 46, 312, 312, 1);
      p.line(
        [-150, 150].map((t) => [182 + t * Math.cos(theta), 204 + t * Math.sin(theta)]),
        p.b,
        2,
        true,
      );
      const r = profile(sino, row),
        mag = seq(49).map((i) =>
          Math.log1p(
            Math.hypot(
              sum(r.map((z, j) => z * Math.cos((tau * j * i) / D))),
              sum(r.map((z, j) => z * Math.sin((tau * j * i) / D))),
            ),
          ),
        );
      p.text(103, 403, 'Row spectrum', p.muted);
      p.curve(mag, 190, 418, 502, 45 / Math.max(1, ...mag), p.a);
      return {
        text: 'Frequency radius ' + v.low + '–' + v.high + ' · RMS change ' + fmt(rmse(image, ref)),
        series: image,
        width: 64,
        space: sceneKey(s),
      };
    },
  },
  {
    ...common,
    slug: 'integral-transforms',
    title: 'Measure an overlap',
    short: 'Kernels',
    question: 'Which wave matches your signal?',
    intro:
      'Sweep a kernel across 48 samples. The lower trace shows the product. Play adds those products to the running coefficient.',
    hint: 'Compare frequencies 1 and 3 on the default waveform. Swap sine for cosine.',
    math: 'Each sample spans 1/48 of a period. The coefficient is the sum of signal × kernel × spacing. A Fourier coefficient combines cosine and negative sine overlaps.',
    deeper:
      'Orthogonal waves cancel over the complete period. A Gaussian kernel measures local similarity instead. Its peak position uses the same 0–24 control scaled to the period.',
    connection:
      'Bring a drawn waveform from the Eigenvalue Tour. For radar, the matching kernel represents a point echo.',
    axis: 'Samples',
    duration: 48,
    rate: 6,
    start: 48,
    legend: ['Signal', 'Kernel'],
    controls: [
      ['wave', 'Kernel', 0, 2, 1, 0],
      ['k', 'Frequency / position', 0, 24, 1, 1],
    ],
    labels: { wave: ['Sine', 'Cosine', 'Gaussian'] },
    presets: [
      ['Fundamental', { wave: 0, k: 1 }],
      ['Third harmonic', { wave: 1, k: 3 }],
      ['Local', { wave: 2, k: 12 }],
    ],
    paint(ctx, s) {
      const p = plot(ctx),
        v = s.values,
        n = Math.floor(s.time),
        k = v.k!,
        kernel = seq(48).map((i) =>
          v.wave === 2
            ? Math.exp(-0.5 * ((i - 2 * k) / 4) ** 2)
            : v.wave === 1
              ? Math.cos((tau * i * k) / 48)
              : Math.sin((tau * i * k) / 48),
        );
      const product = kernel.map((z, i) => z * s.samples[i]!);
      p.text(360, 30, 'Signal and test kernel');
      p.grid(36, 48, 648, 154);
      p.curve(s.samples, 36, 125, 648, 72, p.a);
      p.curve(kernel, 36, 125, 648, 72, p.b, true);
      p.text(360, 248, 'Pointwise product');
      p.grid(36, 263, 648, 140);
      product.forEach((z, i) => p.box(37 + 13.5 * i, 333, 10, -65 * z, i < n ? p.a : p.rule));
      return {
        text: n + ' / 48 samples · Overlap ' + fmt(sum(product.slice(0, n)) / 48),
        series: product,
        space: 'product on unit period',
      };
    },
  },
  {
    ...common,
    ...scene,
    slug: 'greens-function',
    title: 'Focus the echoes',
    short: 'Radar',
    question: 'Can you separate nearby targets?',
    intro:
      'Move point targets on the left. Press Play to collect returns along the aperture. The right image shows coherent focusing. The traces below are the two quadratures.',
    hint: 'Choose one target and increase aperture, then bandwidth. Compare the horizontal and vertical widths of the brightest spot.',
    math: 'A point at range R contributes a round-trip phase of −4πR/λ. Compensate the predicted phase at each pixel and add the returns before taking magnitude.',
    deeper:
      'This normalized model uses wavelength 4, 49 sensor positions, and independent single scattering. A flat frequency band gives a sinc response in range. Disk radii set point strengths. Widths are measured at half the peak amplitude, in pixels.',
    connection:
      'Carry the complex samples into the next experiment to see what changes when phase is lost.',
    controls: [
      ...radarControls,
      ...target.map(([key, label, ...rest]): Control => [
        key,
        key === 'radius' ? 'Strength scale' : label,
        ...rest,
      ]),
    ],
    presets: [
      ['Single target', { single: 1 }],
      ['Add point', { add: 1 }],
      ['Remove point', { remove: 1 }],
    ],
    edit: editScene,
    point,
    axis: 'Sensor',
    duration: 48,
    start: 32,
    rate: 7,
    legend: ['In phase', 'Quadrature'],
    paint(ctx, s, computed) {
      const p = plot(ctx),
        data = radarData(s).slice(0, 1 + Math.floor(s.time)),
        out = computed?.[0] ?? focus(data, s.values.band!),
        iq = signal(data);
      p.text(180, 34, 'Point reflectors');
      p.text(540, 34, 'Focused magnitude');
      p.grid(24, 62, 312, 312);
      p.image(out, 64, 384, 62, 312, 312);
      const sensor = 180 + data.at(-1)!.x * 2.45;
      p.line(
        [
          [180 - s.values.aperture! * 1.225, 66],
          [180 + s.values.aperture! * 1.225, 66],
        ],
        p.muted,
        2,
      );
      p.dot(sensor, 66, 7, p.b);
      for (let i = 0; i < s.input!.length; i += 3) {
        const x = 180 + 4.875 * s.input![i]!,
          y = 218 + 4.875 * s.input![i + 1]!;
        p.line(
          [
            [sensor, 66],
            [x, y],
          ],
          p.c,
          1.5,
          true,
        );
        p.dot(x, y, 4 + s.input![i + 2]!, i ? p.a : p.b);
      }
      const scale = 20 / Math.max(1, ...iq.map(Math.abs));
      p.curve(
        iq.filter((_, i) => i % 2 === 0),
        24,
        404,
        672,
        scale,
        p.a,
      );
      p.curve(
        iq.filter((_, i) => i % 2 === 1),
        24,
        404,
        672,
        scale,
        p.b,
        true,
      );
      return {
        text:
          data.length +
          ' sensors · Round-trip delay 2R/c = ' +
          fmt(2 * data.at(-1)!.targets[0]!.r) +
          ' / c · Peak width ' +
          halfWidth(out, false) +
          ' × ' +
          halfWidth(out, true) +
          ' px',
        series: out,
        width: 64,
        space: 'Radar magnitude ' + JSON.stringify(s.input),
      };
    },
  },
  {
    ...common,
    ...scene,
    slug: 'complex-analysis',
    title: 'The cost of lost phase',
    short: 'Phase',
    question: 'What does magnitude leave out?',
    intro:
      'Follow a complex return as the sensor moves. Compare coherent focusing with magnitude-only processing. Switch to tomography for a separate limited-angle example.',
    hint: 'Apply a global phase offset. The phasor turns but the focused magnitude stays fixed. Now try a varying phase error.',
    math: 'A return z = I + iQ has magnitude √(I² + Q²). A common rotation multiplies the sum by a unit complex factor. Unequal rotations change how the terms cancel.',
    deeper:
      'For compactly supported objects, ideal continuous data on an open angular range can determine the transform by analytic continuation. This is unstable. Finite noisy samples cannot guarantee exact recovery. The orange artifacts are signed reconstruction errors, not new observations.',
    connection:
      'Revisit the Radon experiment to locate the missing angles. Compare the wave experiment to see the same complex representation in a different setting.',
    controls: [
      ['model', 'Experiment', 0, 1, 1, 0],
      ['offset', 'Phase offset (°)', 0, 360, 1, 0],
      ...radarControls,
      span,
    ],
    labels: { model: ['Radar', 'Tomography'] },
    presets: [
      ['Radar', { model: 0 }],
      ['Missing angles', { model: 1, span: 85 }],
      ['Full scan', { model: 1, span: 180 }],
    ],
    axis: 'Sensor',
    duration: 48,
    start: 16,
    rate: 6,
    legend: ['Phase retained', 'Magnitude only'],
    paint(ctx, s, computed) {
      const p = plot(ctx),
        v = s.values;
      if (v.model) {
        const img = raster(s.input!),
          n = 12 + Math.floor(s.time),
          full = reconstruct(project(img, n, 180, v.noise!, v.seed!)),
          limited = reconstruct(project(img, n, v.span!, v.noise!, v.seed!), v.span!);
        p.text(180, 36, 'Full 180°');
        p.text(540, 36, 'Measured ' + v.span + '°');
        p.image(full, 64, 24, 58, 312, 312, 1);
        p.image(limited, 64, 384, 58, 312, 312, 1);
        p.text(360, 407, 'Unmeasured angles  ' + v.span + '° to 180°', p.muted);
        return {
          text:
            n +
            ' projections · RMS error ' +
            fmt(rmse(img, full)) +
            ' vs ' +
            fmt(rmse(img, limited)),
          series: limited,
          width: 64,
          space: sceneKey(s),
        };
      }
      const data = radarData(s),
        iq = signal(data),
        i = Math.floor(s.time),
        ang = (v.offset! * tau) / 360;
      const x = iq[2 * i]! * Math.cos(ang) - iq[2 * i + 1]! * Math.sin(ang),
        y = iq[2 * i]! * Math.sin(ang) + iq[2 * i + 1]! * Math.cos(ang);
      const out = computed?.[0] ?? focus(data, v.band!),
        lost = computed?.[1] ?? focus(data, v.band!, false),
        limit = Math.max(...out, ...lost);
      p.text(179, 28, 'Coherent');
      p.text(541, 28, 'Magnitude only');
      p.image(out, 64, 62, 43, 234, 234, limit);
      p.image(lost, 64, 424, 43, 234, 234, limit);
      const scale = 51 / Math.max(1, Math.hypot(x, y));
      p.line([
        [100, 355],
        [230, 355],
      ]);
      p.line([
        [165, 292],
        [165, 419],
      ]);
      p.line(
        [
          [165, 355],
          [165 + x * scale, 355 - y * scale],
        ],
        p.a,
        3,
      );
      p.dot(165 + x * scale, 355 - y * scale, 5, p.a);
      p.text(473, 344, 'I = ' + fmt(x) + '     Q = ' + fmt(y));
      p.text(473, 385, 'Magnitude ' + fmt(Math.hypot(x, y)), p.muted);
      return {
        text:
          'Sensor ' +
          (i + 1) +
          ' · Peak ' +
          fmt(Math.max(...out)) +
          ' vs ' +
          fmt(Math.max(...lost)),
        series: out,
        width: 64,
        space: 'Radar magnitude ' + JSON.stringify(s.input),
      };
    },
  },
];
