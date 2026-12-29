import { chapters } from '../eigen/chapters';
import { eigen, id, type Lab } from './types';
import { walkLabs } from './walks';
import { imageLabs } from './imaging';
const names = [
  'Eigenvalues',
  'Oscillators',
  'Markov chains',
  'Laplacian',
  'Diffusion',
  'Fourier',
  'Symmetry',
];
const keys = [
  'Input v|image Av',
  'Mass 1|mass 2',
  'A–C probability|D–F probability',
  'Positive|negative',
  'Heat on A–C|heat on D–F',
  'Drawing|reconstruction',
  'Shift first|diffuse first',
];
const old: Lab[] = chapters.map((ch, i) => ({
  ...ch,
  tour: eigen,
  short: names[i]!,
  eigenIndex: i + 1,
  legend: keys[i]!.split('|') as [string, string],
  axis: [
    'Transform',
    'Oscillator time',
    'Network step',
    'Mode',
    'Heat time',
    'Ring time',
    'Ring step',
  ][i]!,
  stepSize: [0.1, 0.1, 1, 1, 0.1, 0.1, 1][i]!,
  discrete: [2, 3, 6].includes(i),
}));
export const labs = [...old, ...walkLabs, ...imageLabs];
export function findLab(key: string) {
  return labs.find((l) => id(l) === key);
}
