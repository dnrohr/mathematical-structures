import { walkers } from './stochastic';
import { spinGrid } from './walks';
import { labs } from './registry';
import { eigen, random, sar, type Snapshot, type Lab } from './types';
import { fresh } from './state';

interface Transfer {
  from: Lab;
  to: Lab;
  explanation: string;
  copy: (src: Snapshot, dest: Snapshot) => void;
}
export const transfers: Transfer[] = [];
const tour = (name: string) => labs.filter((l) => l.tour === name);
const e = tour(eigen),
  r = tour(random),
  a = tour(sar);
function link(from: Lab, to: Lab, explanation: string, copy: Transfer['copy']) {
  transfers.push({ from, to, explanation, copy });
}
for (const from of e.slice(2, 5))
  for (const to of e.slice(2, 5))
    if (from !== to)
      link(
        from,
        to,
        'Copy the seven edge weights. Keep this chapter’s model and clock.',
        (s, d) => {
          d.weights = s.weights.slice();
        },
      );
link(e[5]!, e[6]!, 'Copy the original periodic profile, before filtering.', (s, d) => {
  d.samples = s.samples.slice();
});
link(
  e[5]!,
  a[3]!,
  'Use the 48 original samples over one period. Each sample spans 1/48.',
  (s, d) => {
    d.samples = s.samples.slice();
  },
);
link(
  r[0]!,
  r[1]!,
  'Normalize the endpoint counts by population and bin width. Start a new, unbiased diffusion clock at zero.',
  (s, d) => {
    d.input = walkers(s).ends;
    d.values.h = s.values.h!;
    d.time = 0;
  },
);
link(
  r[0]!,
  r[2]!,
  'Resample these independent endpoints with replacement. One observation is a final position measured in step lengths.',
  (s, d) => {
    d.input = walkers(s).ends;
  },
);
link(
  r[3]!,
  r[4]!,
  'Freeze the 81 × 81 lattice and keep its block depth. Assign one meter to each original cell.',
  (s, d) => {
    d.input = spinGrid(s);
    d.time = s.values.depth!;
  },
);
function copyScene(s: Snapshot, d: Snapshot) {
  d.input = s.input!.slice();
  for (const k of ['span', 'seed', 'noise', 'views', 'aperture', 'phase', 'band'])
    if (k in s.values && k in d.values) d.values[k] = s.values[k]!;
  if ('x' in d.values) {
    d.values.x = d.input[0]!;
    d.values.y = d.input[1]!;
    d.values.radius = d.input[2]!;
  }
}
link(
  a[0]!,
  a[1]!,
  'Copy attenuation geometry, detector settings and seeded noise. Regenerate the same sinogram at unit detector spacing.',
  (s, d) => {
    copyScene(s, d);
    d.values.views = Math.floor(s.time) + 1;
  },
);
link(
  a[1]!,
  a[2]!,
  'Recreate the identical projections from the geometry, angles, unit spacing and noise seed. Use the ramp reconstruction for the FFT.',
  (s, d) => {
    copyScene(s, d);
    d.time = s.time;
  },
);
for (const from of a.slice(0, 3))
  link(
    from,
    a[4]!,
    'Use disk centers as point targets and radii as relative strengths. Generate fresh echoes instead of using X-ray projections.',
    (s, d) => {
      const noise = d.values.noise!,
        seed = d.values.seed!;
      copyScene(s, d);
      Object.assign(d.values, { noise, seed });
    },
  );
link(
  a[4]!,
  a[5]!,
  'Recreate all 49 complex returns with identical sensor spacing, phase reference and noise. Start at the selected sensor.',
  (s, d) => {
    copyScene(s, d);
    d.time = s.time;
    d.values.model = 0;
    d.values.offset = 0;
  },
);
export function previewCopy(link: Transfer, source: Snapshot, current = fresh(link.to)) {
  const proposed = structuredClone(current);
  link.copy(source, proposed);
  return proposed;
}
