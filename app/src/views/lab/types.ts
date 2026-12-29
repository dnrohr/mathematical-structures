import type { Chapter, Snapshot, Values } from '../eigen/chapters';
export type { Snapshot, Values };
export const eigen = 'eigenvalue-tour',
  random = 'random-walk-to-renormalization',
  sar = 'sar-tour';
export interface Lab extends Chapter {
  tour: string;
  short: string;
  axis: string;
  legend: [string, string];
  start?: number;
  eigenIndex?: number;
  stepSize?: number;
  discrete?: boolean;
  labels?: Record<string, string[]>;
  init?: () => number[];
  valid?: (input: number[]) => boolean;
  paint?: (ctx: CanvasRenderingContext2D, state: Snapshot, computed?: number[][]) => Output;
  edit?: (s: Snapshot, change: Values) => void;
  point?: (s: Snapshot, x: number, y: number, first: boolean) => void;
}
export type Output = { text: string; series?: number[]; space?: string; width?: number };
export const id = (l: Lab) => l.tour + '/' + l.slug;
export const clamp = (x: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, x));
export const url = (l: Lab, all: Lab[]) => {
  const n = all.filter((o) => o.tour === l.tour).indexOf(l) + 1;
  return '#/walk/' + l.tour + (n > 1 ? '?step=' + n : '');
};
export interface Item {
  lab: string;
  state: Snapshot;
  name: string;
}
