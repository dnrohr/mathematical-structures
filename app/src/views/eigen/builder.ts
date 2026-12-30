import { h } from '../common/dom';
import {
  encodePair,
  decodePair,
  analyze,
  complexText,
  concise,
  construct,
  matrix,
  type PairSpec,
  type Matrix,
} from './spectral';
import type { Snapshot } from './chapters';

const button = (name: string, fn: () => void) => h('button', { type: 'button', onclick: fn }, name);
function vec(x: number, y: number) {
  return '(' + concise(x) + ', ' + concise(y) + ')';
}
function eigenvector(p: PairSpec, sign: number) {
  return '(' + complexText(p.u[0], sign * p.v[0]) + ', ' + complexText(p.u[1], sign * p.v[1]) + ')';
}
function plane(x: number, y: number, other: number) {
  const cx = 75,
    cy = 63,
    r = 49 / Math.max(1, Math.abs(x), Math.abs(y), Math.abs(other));
  const pad = h('div', { class: 'eig-plane', 'aria-hidden': 'true' });
  function mark(cls: string, left: number, top: number, width = 0) {
    const node = h('span', { class: cls });
    node.style.left = (left / 150) * 100 + '%';
    node.style.top = (top / 126) * 100 + '%';
    if (width) node.style.width = (width / 150) * 100 + '%';
    pad.append(node);
  }
  mark('eig-circle', cx, cy, 2 * r);
  mark('eig-root', cx + x * r, cy - y * r);
  mark('eig-root second', cx + other * r, cy + y * r);
  pad.append(h('span', { class: 'eig-re' }, 'Re'), h('span', { class: 'eig-im' }, 'Im'));
  return pad;
}
export function eigenBuilder(apply: (A: Matrix, inputs: number[]) => void) {
  const info = h('div', { class: 'eig-spectrum' });
  const fields = h('div', { class: 'eig-inputs' });
  const preview = h('div', { class: 'eig-preview', role: 'status' });
  const note = h('p', {});
  const submit = button('Generate matrix', generate);
  const real = button('Two real', () => openMode(false));
  const complex = button('Conjugate pair', () => openMode(true));
  const draft = h(
    'details',
    { class: 'eig-builder' },
    h('summary', {}, 'Build from eigenpairs'),
    h('div', { class: 'ev-presets' }, real, complex),
    note,
    fields,
    preview,
    submit,
  );
  let A: Matrix = [0, 0, 0, 0],
    cached = '',
    mode = false;
  let inputs: HTMLInputElement[] = [];
  let original: PairSpec | undefined;
  function read(): PairSpec {
    return decodePair([Number(mode), ...inputs.map((el) => el.valueAsNumber)]);
  }
  function validate() {
    try {
      const pair = read(),
        built = construct(pair);
      const [a, b, c, d] = built.A;
      const detail = mode
        ? 'Partner: ' + complexText(pair.first, -pair.second) + ' with ' + eigenvector(pair, -1)
        : pair.first === pair.second
          ? 'Two independent eigenvectors with the same eigenvalue give a scalar matrix.'
          : 'The two columns form an eigenbasis.';
      preview.replaceChildren(
        h('small', {}, detail),
        h(
          'strong',
          {},
          'A = [' + concise(a) + '   ' + concise(b) + ' ; ' + concise(c) + '   ' + concise(d) + ']',
        ),
        h('small', {}, 'Both pairs checked · relative residual ' + built.residual.toExponential(2)),
      );
      submit.disabled = false;
      return { pair, ...built };
    } catch (error) {
      submit.disabled = true;
      preview.textContent = error instanceof Error ? error.message : 'Invalid eigenpairs.';
    }
  }
  function generate() {
    const result = validate();
    if (!result) return;
    apply(result.A, encodePair(result.pair));
    preview.append(h('small', {}, 'Applied to the grid. Press Play to see the transformation.'));
  }
  function openMode(isComplex: boolean) {
    mode = isComplex;
    real.setAttribute('aria-pressed', String(!mode));
    complex.setAttribute('aria-pressed', String(mode));
    const current = analyze(A);
    const pair =
      original?.complex === mode
        ? original
        : current.pair.complex === mode
          ? current.pair
          : analyze(mode ? [0, -1, 1, 0] : [2, 0, 0, -1]).pair;
    note.textContent = mode
      ? 'Enter λ = α + βi and v = p + iq. For a real matrix the other pair is their complex conjugate.'
      : 'Enter two eigenvalues and their corresponding column vectors. The vectors must be independent.';
    if (current.kind === 'defective' && !mode)
      note.textContent =
        'This matrix has only one eigenvector direction. Edit the second vector to build a different matrix with a full eigenbasis.';
    const names = mode
      ? [
          'α · Real λ',
          'β · Imaginary λ',
          'p₁ · Real v₁',
          'p₂ · Real v₂',
          'q₁ · Imaginary v₁',
          'q₂ · Imaginary v₂',
        ]
      : ['λ₁', 'λ₂', 'v₁ · x', 'v₁ · y', 'v₂ · x', 'v₂ · y'];
    inputs = encodePair(pair)
      .slice(1)
      .map((value, i) =>
        h('input', {
          type: 'number',
          step: 'any',
          value: String(value),
          'aria-label': names[i]!,
          oninput: () => validate(),
        }),
      );
    fields.replaceChildren(...inputs.map((el, i) => h('label', {}, names[i]!, el)));
    validate();
  }
  function render(s: Snapshot) {
    const key = JSON.stringify([matrix(s.values), s.input]);
    if (key === cached) return;
    cached = key;
    A = matrix(s.values);
    original = s.input ? decodePair(s.input) : undefined;
    const { kind, pair } = analyze(A);
    const { first: x, second: y, u, v } = pair;
    const roots = h(
      'div',
      { class: 'eig-roots' },
      h(
        'strong',
        {},
        kind === 'complex'
          ? 'Complex conjugates'
          : kind === 'real'
            ? 'Two real modes'
            : kind === 'scalar'
              ? 'Every direction is a mode'
              : 'One eigenvector direction',
      ),
    );
    if (kind === 'complex') {
      roots.append(
        h('div', {}, 'λ₁ = ' + complexText(x, y) + '   ·   v₁ = ' + eigenvector(pair, 1)),
        h('div', {}, 'λ₂ = ' + complexText(x, -y) + '   ·   v₂ = ' + eigenvector(pair, -1)),
        h(
          'small',
          {},
          'Per step in modal coordinates: ×' +
            concise(Math.hypot(x, y)) +
            ' and ±' +
            concise((Math.atan2(y, x) * 180) / Math.PI) +
            '°. No real eigenline.',
        ),
      );
    } else {
      roots.append(h('div', {}, 'λ₁ = ' + concise(x) + '   ·   v₁ = ' + vec(...u)));
      if (kind === 'defective')
        roots.append(
          h(
            'small',
            {},
            'Repeated root. A second independent eigenvector does not exist, so eigenpairs alone cannot reconstruct this matrix.',
          ),
        );
      else
        roots.append(
          h('div', {}, 'λ₂ = ' + concise(y) + '   ·   v₂ = ' + vec(...v)),
          h(
            'small',
            {},
            kind === 'scalar'
              ? 'Any two independent vectors work.'
              : 'A negative eigenvalue reverses the arrow. A zero eigenvalue sends it to the origin.',
          ),
        );
    }
    info.replaceChildren(plane(x, pair.complex ? y : 0, pair.complex ? x : y), roots);
    openMode(original?.complex ?? pair.complex);
  }
  return { info, draft, render };
}
