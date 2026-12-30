import { wave } from './math';
export type Values = Record<string, number>;
type Control = [
  key: string,
  label: string,
  min: number,
  max: number,
  step: number,
  initial: number,
];
export interface Chapter {
  slug: string;
  title: string;
  question: string;
  intro: string;
  hint: string;
  math: string;
  deeper: string;
  connection: string;
  controls: Control[];
  presets: [string, Values][];
  duration: number;
  rate: number;
}
const network: Control[] = [
  ['edge', 'Edit edge', 1, 7, 1, 4],
  ['weight', 'Edge weight', 0, 2, 0.05, 0.35],
];
const source: Control = ['source', 'Starting node', 1, 6, 1, 1];
export const chapters: Chapter[] = [
  {
    slug: 'eigenvalues',
    title: 'Hidden directions',
    question: 'What if every real arrow turns?',
    intro:
      'Drag the dashed arrow and press Play. Compare the real grid with the eigenvalues on the complex plane. The dotted circle marks unit magnitude.',
    hint: 'Try Quarter turn. No real arrow stays on its line, but (1, −i) is an eigenvector with eigenvalue i. Try Stretch at 45° for a real mode.',
    math: 'Av = λv for a nonzero vector v. In a discrete update, |λ| sets the amplitude factor and arg λ sets the phase advance. Real matrices pair each nonreal mode with its complex conjugate.',
    deeper:
      'For two independent eigenvectors, A = P diag(λ₁, λ₂) P⁻¹. For λ = α + iβ and v = p + iq, Ap = αp − βq and Aq = βp + αq. In the real basis [p, q] this is a scaled rotation. In the original coordinates a circle can look like an ellipse. A shear has only one eigenline.',
    connection:
      'A spring system selects special directions in the space of possible displacements. Each one lets the masses oscillate in a fixed pattern.',
    controls: [
      ['angle', 'Direction (°)', 0, 360, 1, 18],
      ['a', 'Matrix a', -2, 2, 0.1, 0.8],
      ['b', 'Matrix b', -2, 2, 0.1, -0.6],
      ['c', 'Matrix c', -2, 2, 0.1, 0.6],
      ['d', 'Matrix d', -2, 2, 0.1, 0.8],
    ],
    presets: [
      ['Stretch', { a: 1.2, b: 0.6, c: 0.6, d: 1.2 }],
      ['Reverse', { a: 2, b: 0, c: 0, d: -1 }],
      ['Quarter turn', { a: 0, b: -1, c: 1, d: 0 }],
      ['Spiral', { a: 0.6, b: -0.8, c: 0.2, d: 0.6 }],
      ['Shear', { a: 1, b: 1, c: 0, d: 1 }],
    ],
    duration: 1,
    rate: 0.45,
  },
  {
    slug: 'harmonic-oscillator',
    title: 'Hidden harmony',
    question: 'Can both masses move as one?',
    intro:
      'Drag either mass to set its starting position. Release both from rest with Play and follow their traces.',
    hint: 'Give both masses equal displacements. Now change only the sign of the second one.',
    math: 'x″ = −Kx. Each mass and outer spring has unit mass or stiffness. The middle spring has stiffness k. The mode frequencies are 1 and √(1 + 2k) radians per second.',
    deeper:
      'Adding the two equations cancels the coupling force. Subtracting doubles it. The sum and difference oscillate independently, so their half-sum and half-difference recover the two positions.',
    connection:
      'The next chapter changes models. A random walk has patterns that shrink each step, just as a spring system has patterns that oscillate. The shared idea is an eigenvector.',
    controls: [
      ['left', 'Left displacement', -1, 1, 0.05, 0.85],
      ['right', 'Right displacement', -1, 1, 0.05, -0.3],
      ['k', 'Coupling k', 0, 4, 0.1, 1.5],
    ],
    presets: [
      ['Together', { left: 0.8, right: 0.8 }],
      ['Opposite', { left: 0.8, right: -0.8 }],
      ['Mixed', { left: 1, right: 0 }],
    ],
    duration: 16,
    rate: 1,
  },
  {
    slug: 'markov-chains',
    title: 'A walk in steps',
    question: 'How long does a walker remember its start?',
    intro:
      'Choose a starting node. Each step spreads probability along the links. Circle size shows the chance of finding the walker there.',
    hint: 'Select edge 4 and set its weight to zero. Watch which nodes stay empty after 100 steps.',
    math: 'pₙ₊₁ = (I − L/12)pₙ. At each step the walker crosses an edge of weight w with probability w/12 and otherwise stays put.',
    deeper:
      'The largest possible weighted degree here is 6. The walker therefore stays with probability at least ½. Symmetric weights preserve a uniform distribution. From one node, probability approaches uniformity within its connected component.',
    connection:
      'The Laplacian L encodes the network. A mode with eigenvalue λ retains a fraction 1 − λ/12 of its amplitude per step.',
    controls: [source, ...network],
    presets: [
      ['Open bridge', { edge: 4, weight: 2 }],
      ['Cut bridge', { edge: 4, weight: 0 }],
    ],
    duration: 180,
    rate: 8,
  },
  {
    slug: 'graph-laplacian',
    title: 'The weakest link',
    question: 'Where would you split this network?',
    intro:
      'Pick a link and change its weight. The signs and sizes show a Laplacian eigenvector. Play sweeps through the six modes.',
    hint: 'Pick mode 2, then weaken edge 4. Look for two groups of nodes with opposite signs.',
    math: 'Lv = λv, with L = D − W. D counts the total weight at each node and W records the links. The second smallest eigenvalue measures connectivity.',
    deeper:
      'The energy vᵀLv sums wᵢⱼ(vᵢ − vⱼ)² over edges. The second mode minimizes this energy among unit vectors perpendicular to the constant mode. Its sign can flip. Repeated eigenvalues admit many valid choices of basis.',
    connection:
      'Heat follows the same modes. The smaller the eigenvalue, the longer a temperature difference survives.',
    controls: [...network],
    presets: [
      ['Weak bridge', { edge: 4, weight: 0.1 }],
      ['Cut bridge', { edge: 4, weight: 0 }],
    ],
    duration: 5,
    rate: 0.7,
  },
  {
    slug: 'diffusion',
    title: 'Heat finds a path',
    question: 'Can a single link slow cooling?',
    intro:
      'Place one unit of heat at a node. Watch it spread through the network. Each circle shows how much heat remains there.',
    hint: 'Compare the same time with a strong bridge and a weak one. Watch the total on the right.',
    math: 'u′ = −Lu. Heat flows along each edge at a rate proportional to its weight and the temperature difference. All nodes have equal heat capacity.',
    deeper:
      'Expand the initial heat in orthonormal eigenvectors. Each coefficient satisfies c′ = −λc, so c(t) = c(0) exp(−λt). Zero modes survive and each component conserves heat.',
    connection:
      'On a uniform ring the eigenvectors can be chosen as waves. That turns heat flow into a Fourier experiment.',
    controls: [source, ...network],
    presets: [
      ['Strong bridge', { edge: 4, weight: 2 }],
      ['Weak bridge', { edge: 4, weight: 0.1 }],
    ],
    duration: 30,
    rate: 1.6,
  },
  {
    slug: 'fourier-analysis',
    title: 'A spectrum of waves',
    question: 'How many waves describe your drawing?',
    intro:
      'Draw across the plot or edit a sample below. The dashed profile is yours. The solid curve uses the frequencies you keep. Play diffuses the result.',
    hint: 'Try a square wave. At time zero, raise the harmonic limit to 24. Then press Play and watch the shortest waves fade.',
    math: 'Each harmonic adds a cosine and a sine. Their coefficients are projections of your 48 samples onto those waves. The bars show the surviving amplitudes.',
    deeper:
      'On a ring of 48 samples, substituting a wave into 2uⱼ − uⱼ₋₁ − uⱼ₊₁ gives λₖ = 4 sin²(πk/48). Heat multiplies each mode by exp(−λₖt). The mean and the alternating mode each need only one coefficient.',
    connection:
      'A uniform ring looks the same after shifting its labels. Test whether this symmetry survives a change to one link.',
    controls: [
      ['limit', 'Harmonic limit', 0, 24, 1, 5],
      ['sample', 'Edit sample', 1, 48, 1, 1],
      ['height', 'Sample height', -1, 1, 0.01, 0.32],
    ],
    presets: [
      ['Waves', { pattern: 0 }],
      ['Square', { pattern: 1 }],
      ['Pulse', { pattern: 2 }],
    ],
    duration: 24,
    rate: 1,
  },
  {
    slug: 'symmetry',
    title: 'Does order matter?',
    question: 'Can you make the two rings disagree?',
    intro:
      'Compare shifting a profile before diffusion with shifting it afterwards. Distance from each dotted circle encodes the value. The top link is adjustable.',
    hint: 'Advance 20 steps with equal links, then break the top link. Try a shift of zero as a control.',
    math: 'For a uniform ring, shifting S and a diffusion step D commute. SDu = DSu for every profile u. A changed link can make the order matter.',
    deeper:
      'Each step sends 0.24 times each neighboring difference across its link. Uniform weights make D a sum of shifts, so it commutes with S. Fourier waves diagonalize these shifts. A single matching example cannot prove symmetry for every input.',
    connection:
      'Follow the same idea back to the first arrow. A mode keeps its shape while its amplitude changes. A spring mode oscillates, a network mode fades, and a Fourier wave does both in different physical systems.',
    controls: [
      ['shift', 'Shift (samples)', 0, 47, 1, 12],
      ['link', 'Top link', 0, 1, 0.05, 1],
    ],
    presets: [
      ['Uniform ring', { link: 1 }],
      ['Break symmetry', { link: 0 }],
    ],
    duration: 80,
    rate: 6,
  },
];
export interface Snapshot {
  values: Values;
  weights: number[];
  samples: number[];
  time: number;
  speed?: number;
  input?: number[];
}
export function initial(ch: Chapter): Snapshot {
  return {
    values: Object.fromEntries(ch.controls.map(([key, , , , , v]) => [key, v])),
    weights: [1, 1, 1, 0.35, 1, 1, 1],
    samples: wave(),
    time: ch.slug === 'graph-laplacian' ? 1 : ch.slug === 'eigenvalues' ? 1 : 0,
  };
}
