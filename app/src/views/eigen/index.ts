import { h } from '../common/dom';
import { chapters, initial, type Values } from './chapters';
import { load, save } from './storage';
import { draw, fmt, ns, points } from './draw';
import { edges, N, seq, tau, wave } from './math';
const clamp = (x: number, min: number, max: number) => Math.min(max, Math.max(min, x));
const button = (label: string, fn: () => void) =>
  h('button', { type: 'button', onclick: fn }, label);
const copy = (title: string, body: string) =>
  h('details', {}, h('summary', {}, title), h('p', {}, body));
const legends = [
  'Input v  /  image Av',
  'Mass 1  /  mass 2',
  'A–C probability  /  D–F probability',
  'Positive  /  negative',
  'Heat on A–C  /  heat on D–F',
  'Drawing  /  reconstruction',
  'Shift first  /  diffuse first',
];
const chapterNames = [
  'Eigenvalues',
  'Oscillators',
  'Markov chains',
  'Laplacian',
  'Diffusion',
  'Fourier',
  'Symmetry',
];
const edgeName = (i: number) => edges[i]!.map((j) => 'ABCDEF'[j]).join('–');
function canvas() {
  const el = document.createElementNS(ns, 'svg');
  el.setAttribute('viewBox', '0 0 640 380');
  el.setAttribute('role', 'img');
  return el;
}
export function experiment(n: number) {
  const ch = chapters[n - 1]!;
  let state = load(n) ?? initial(ch);
  const svg = canvas();
  const display = h('div', { class: 'ev-readout' });
  const fields = h('div', { class: 'ev-fields' });
  const timeline = h('input', {
    type: 'range',
    'aria-label': n === 4 ? 'Mode' : n === 3 ? 'Walk step' : 'Progress',
    min: '0',
    max: String(ch.duration),
    step: [3, 4, 7].includes(n) ? '1' : n === 1 ? '.01' : '.1',
  });
  const clock = h('span', { class: 'ev-clock' });
  const play = button('Play', toggle);
  const stepSize = [0.1, 0.1, 1, 1, 0.1, 0.1, 1][n - 1]!;
  let frame = 0,
    last = 0;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const status = h('div', { role: 'status', class: 'ev-status' });
  const inputs = new Map<string, [HTMLInputElement, HTMLElement]>();
  function render() {
    speeds.value = String(state.speed ?? (reduced.matches ? 0.25 : 1));
    const v = state.values;
    if (v.edge) v.weight = state.weights[v.edge - 1]!;
    if (v.sample) v.height = state.samples[v.sample - 1]!;
    for (const [key, [el, out]] of inputs) {
      const val = v[key]!;
      el.value = String(val);
      const text =
        key === 'source'
          ? 'ABCDEF'[val - 1]!
          : key === 'edge'
            ? val + ' · ' + edgeName(val - 1)
            : fmt(val);
      out.textContent = text;
      el.setAttribute('aria-valuetext', text);
    }
    const t = state.time;
    timeline.value = String(t);
    clock.textContent =
      n === 1
        ? Math.round(t * 100) + '%'
        : n === 4
          ? 'Mode ' + (Math.round(t) + 1)
          : [3, 7].includes(n)
            ? 'Step ' + Math.floor(t)
            : 't = ' + t.toFixed(1);
    timeline.setAttribute('aria-valuetext', clock.textContent);
    const info = draw(svg, n, state);
    display.textContent = info;
    svg.setAttribute('aria-label', ch.title + '. ' + clock.textContent + '. ' + info);
  }
  function pause() {
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    play.textContent = 'Play';
  }
  function commit() {
    pause();
    preview.replaceChildren();
    render();
    save(n, state);
  }
  function tick(now: number) {
    if (!svg.isConnected) {
      pause();
      return;
    }
    const previous = Math.floor(state.time);
    state.time = Math.min(
      ch.duration,
      state.time + Math.min(0.1, (now - last) / 1000) * ch.rate * Number(speeds.value),
    );
    last = now;
    if (state.time >= ch.duration) {
      commit();
      return;
    }
    // A discrete walk can spend many animation frames on the same step.
    if (![3, 7].includes(n) || Math.floor(state.time) !== previous) render();
    frame = requestAnimationFrame(tick);
  }
  function toggle() {
    if (frame) {
      commit();
      return;
    }
    if (state.time >= ch.duration) state.time = 0;
    preview.replaceChildren();
    render();
    last = performance.now();
    play.textContent = 'Pause';
    frame = requestAnimationFrame(tick);
  }
  function advance() {
    state.time =
      state.time >= ch.duration ? 0 : Math.min(ch.duration, +(state.time + stepSize).toFixed(4));
    commit();
  }
  timeline.oninput = () => {
    state.time = timeline.valueAsNumber;
    commit();
  };
  const speeds = h(
    'select',
    { 'aria-label': 'Playback speed' },
    [0.25, 0.5, 1, 2].map((s) => h('option', { value: String(s) }, s + '×')),
  );
  speeds.onchange = () => {
    state.speed = Number(speeds.value);
    save(n, state);
  };
  function update(values: Values) {
    const v = state.values;
    Object.assign(v, values);
    if (values.pattern !== undefined) {
      state.samples =
        values.pattern === 0
          ? wave()
          : seq(N).map((i) => (values.pattern === 1 ? (i < N / 2 ? 0.8 : -0.8) : i < 8 ? 1 : 0));
      delete v.pattern;
    }
    if (values.weight !== undefined) state.weights[v.edge! - 1] = values.weight;
    if (values.height !== undefined) state.samples[v.sample! - 1] = values.height;
    if (n === 2 || values.pattern !== undefined || values.source !== undefined) state.time = 0;
    if (n === 1) state.time = 1;
    commit();
  }
  for (const [key, name, min, max, step] of ch.controls) {
    const field = h('input', {
      type: 'range',
      min: String(min),
      max: String(max),
      step: String(step),
      'aria-label': name,
    });
    const out = h('span', {});
    field.oninput = () => update({ [key]: field.valueAsNumber });
    inputs.set(key, [field, out]);
    fields.append(h('label', {}, name, out, field));
  }
  const presets = h(
    'div',
    { class: 'ev-presets' },
    ch.presets.map(([title, values]) => button(title, () => update(values))),
  );
  const reset = button('Reset', () => {
    state = initial(ch);
    commit();
    status.textContent = 'Default example restored.';
  });
  const controls = h(
    'div',
    { class: 'ev-transport' },
    play,
    button('Step', advance),
    timeline,
    clock,
    speeds,
    reset,
  );
  let mass = 'left',
    prev = -1;
  function drag(e: PointerEvent, first: boolean) {
    const matrix = svg.getScreenCTM();
    if (!matrix) return;
    const { x, y } = new DOMPoint(e.clientX, e.clientY).matrixTransform(matrix.inverse());
    if (n === 1) {
      if (Math.hypot(x - 320, y - 190) > 2)
        update({ angle: Math.round(((Math.atan2(190 - y, x - 320) * 360) / tau + 360) % 360) });
    } else if (n === 2) {
      if (first) mass = x < 320 ? 'left' : 'right';
      update({
        [mass]: Math.round(clamp((x - (mass === 'left' ? 212 : 428)) / 68, -1, 1) * 20) / 20,
      });
    } else if (n === 6) {
      const i = clamp(Math.round((x - 38) / 12), 0, N - 1),
        value = Math.round(clamp((143 - y) / 89, -1, 1) * 100) / 100;
      if (prev >= 0 && prev !== i) {
        const lastValue = state.samples[prev]!;
        for (let k = Math.min(prev, i) + 1; k < Math.max(prev, i); k++)
          state.samples[k] = lastValue + ((value - lastValue) * (k - prev)) / (i - prev);
      }
      prev = i;
      state.time = 0;
      update({ sample: i + 1, height: value });
    } else if (n < 6 && first) {
      const node = points.findIndex(([px, py]) => Math.hypot(x - px, y - py) < 42);
      const edge = edges.findIndex(
        ([a, b]) =>
          Math.hypot(
            x - (points[a]![0] + points[b]![0]) / 2,
            y - (points[a]![1] + points[b]![1]) / 2,
          ) < 28,
      );
      if (node >= 0 && n !== 4) update({ source: node + 1 });
      else if (edge >= 0) update({ edge: edge + 1 });
    }
  }
  if (n !== 7) {
    svg.classList.add('ev-interactive');
    svg.onpointerdown = (e) => {
      if (e.isPrimary) {
        prev = -1;
        svg.setPointerCapture(e.pointerId);
        drag(e, true);
      }
    };
    svg.onpointermove = (e) => {
      if (svg.hasPointerCapture(e.pointerId) && e.buttons) drag(e, false);
    };
  }
  const transfer = h('div', { class: 'ev-transfer' });
  const preview = h('div', { class: 'ev-preview' });
  const restore = button('Restore previous', () => {
    const prior = load(n, true);
    if (!prior) return;
    save(n, state, true);
    state = prior;
    preview.replaceChildren();
    commit();
    status.textContent = 'Restored. Select again to switch back.';
  });
  restore.hidden = !load(n, true);
  const sources = n === 7 ? [6] : [3, 4, 5].includes(n) ? [3, 4, 5].filter((k) => k !== n) : [];
  for (const src of sources) {
    if (!load(src)) continue;
    transfer.append(
      button('Preview from ' + chapterNames[src - 1], () => {
        const other = load(src);
        if (!other) return;
        commit();
        const proposed = { ...state, weights: other.weights, samples: other.samples };
        const views = [state, proposed].map((item, i) => {
          const pic = canvas();
          pic.setAttribute('aria-label', draw(pic, n, item));
          return h(
            'div',
            {},
            i ? 'Incoming' : 'Current',
            pic,
            n === 7
              ? 'Sample 1: ' + fmt(item.samples[0]!)
              : 'Edge weights: ' + item.weights.map(fmt).join(' · '),
          );
        });
        preview.replaceChildren(
          ...views,
          button('Apply copy', () => {
            save(n, state, true);
            if (n === 7) state.samples = other.samples.slice();
            else state.weights = other.weights.slice();
            restore.hidden = false;
            restore.focus();
            preview.replaceChildren();
            commit();
            status.textContent =
              'Copied from ' + chapterNames[src - 1] + '. The original is unchanged.';
          }),
          button('Cancel', () => {
            preview.replaceChildren();
            transfer.querySelector('button')?.focus();
          }),
        );
        preview.querySelector('button')?.focus();
      }),
    );
  }
  if (sources.length) transfer.append(restore);
  const lead = h(
    'div',
    { class: 'ev-guide' },
    h('p', { class: 'ev-eyebrow' }, 'Experiment  0' + n + ' / 07'),
    h('h2', {}, ch.title),
    h('p', { class: 'ev-question' }, ch.question),
    h('p', {}, ch.intro),
    presets,
    fields,
    copy('Reveal a hint', ch.hint),
    copy('Show the math', ch.math),
    copy('Go deeper', ch.deeper),
    h(
      'details',
      {},
      h('summary', {}, 'Connections'),
      h('p', {}, ch.connection),
      h('a', { href: '#/c/' + ch.slug }, 'Read the concept page →'),
    ),
    transfer,
    status,
  );
  const legend = legends[n - 1]!.split('  /  ');
  const board = h(
    'div',
    { class: 'ev-board' },
    h(
      'div',
      { class: 'ev-legend' },
      legend.map((text, i) =>
        h('span', { class: 'ev-key ev-key-' + (n === 1 || n === 6 ? 1 - i : i) }, text),
      ),
    ),
    svg,
    display,
    controls,
  );
  const tabs = h(
    'nav',
    { class: 'ev-tabs', 'aria-label': 'Experiment chapters' },
    chapterNames.map((name, i) =>
      h(
        'a',
        {
          href: '#/walk/eigenvalue-tour' + (i ? '?step=' + (i + 1) : ''),
          ...(i === n - 1 ? { 'aria-current': 'step' } : {}),
        },
        h('span', {}, '0' + (i + 1)),
        name,
      ),
    ),
  );
  const el = h(
    'section',
    { class: 'ev', 'aria-label': 'Interactive experiment' },
    tabs,
    h('div', { class: 'ev-layout' }, board, lead),
    preview,
  );
  if (n === 7) {
    const summary = h(
      'section',
      { class: 'ev-finale' },
      h('h2', {}, 'One shape, three ways to change'),
    );
    for (const [title, description, fn] of [
      ['Spring', 'A mode oscillates without changing shape.', (t: number) => Math.cos(2 * t)],
      ['Network', 'A walk scales a mode at every step.', (t: number) => 0.7 ** Math.floor(t)],
      ['Fourier', 'A wave fades continuously under diffusion.', (t: number) => Math.exp(-t * 0.45)],
    ] as const) {
      const pic = canvas();
      pic.setAttribute('aria-label', description);
      pic.setAttribute('viewBox', '0 0 320 120');
      const line = document.createElementNS(ns, 'polyline');
      line.setAttribute(
        'points',
        seq(241)
          .map((i) => 10 + i * 1.25 + ',' + (60 - 45 * fn(i / 30)))
          .join(' '),
      );
      line.setAttribute('stroke', 'var(--ev-a)');
      line.setAttribute('fill', 'none');
      line.setAttribute('stroke-width', '3');
      pic.append(line);
      summary.append(h('div', {}, h('strong', {}, title), pic, description));
    }
    el.append(summary);
  }
  render();
  return {
    el,
    dispose() {
      if (frame) save(n, state);
      pause();
    },
  };
}
