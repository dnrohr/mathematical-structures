import { computation } from './compute';
import { eigenBuilder } from '../eigen/builder';
import { concise } from '../eigen/spectral';
import { h } from '../common/dom';
import { edges, N, seq, tau, wave } from '../eigen/math';
import { draw, fmt, ns, points } from '../eigen/draw';
import { fresh, load, save } from './state';
import { clamp, url, type Lab, type Values, type Snapshot, type Output } from './types';
import { labs } from './registry';
import { transfers, previewCopy } from './transfers';
import { surface, W, H } from './plot';
export const button = (label: string, fn: () => void) =>
  h('button', { type: 'button', onclick: fn }, label);
const copy = (title: string, body: string) =>
  h('details', {}, h('summary', {}, title), h('p', {}, body));
const edgeName = (i: number) => edges[i]!.map((j) => 'ABCDEF'[j]).join('–');
function canvas() {
  const el = document.createElementNS(ns, 'svg');
  el.setAttribute('viewBox', '0 0 640 380');
  el.setAttribute('role', 'img');
  return el;
}

export function panel(ch: Lab, working?: Snapshot, changed?: () => void) {
  const solo = !working,
    n = ch.eigenIndex ?? 0,
    tour = labs.filter((l) => l.tour === ch.tour),
    chapter = tour.indexOf(ch) + 1;
  let state = structuredClone(working ?? load(ch) ?? fresh(ch));
  const svg = canvas(),
    screen = surface();
  const stage = n ? svg : screen;
  let result: Output = { text: '' };
  const job = computation(ch.slug, render);
  function paint(s: Snapshot, element = screen, vector = svg, computed?: number[][]): Output {
    if (ch.paint) return ch.paint(element.getContext('2d')!, s, computed);
    let series: number[] | undefined;
    const text = draw(vector, n, s, (values) => {
      series = values;
    });
    return { text, series, space: ch.slug };
  }
  function persist() {
    if (solo && !save(ch, state))
      status.textContent = 'Browser storage is unavailable. Export a collection to keep your work.';
  }
  const display = h('div', { class: 'ev-readout' });
  const builder =
    n === 1
      ? eigenBuilder(([a, b, c, d], pair) => {
          Object.assign(state.values, { a, b, c, d });
          state.input = pair;
          state.time = 1;
          commit();
        })
      : undefined;
  const fields = h('div', { class: 'ev-fields' });
  const timeline = h('input', {
    type: 'range',
    'aria-label': n === 4 ? 'Mode' : n === 3 ? 'Walk step' : 'Progress',
    min: '0',
    max: String(ch.duration),
    step: ch.discrete ? '1' : n === 1 ? '.01' : '.1',
  });
  const clock = h('span', { class: 'ev-clock' });
  const play = button('Play', toggle);
  const stepSize = ch.stepSize ?? 1;
  let frame = 0,
    last = 0;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const status = h('div', { role: 'status', class: 'ev-status' });
  const inputs = new Map<string, [HTMLInputElement, HTMLElement]>();
  function render() {
    speeds.value = String(state.speed ?? (reduced.matches ? 0.25 : 1));
    const v = state.values;
    builder?.render(state);
    if (v.edge) v.weight = state.weights[v.edge - 1]!;
    if (v.sample) v.height = state.samples[v.sample - 1]!;
    for (const [key, [el, out]] of inputs) {
      const val = v[key]!;
      if (builder && key !== 'angle') {
        const bound = Math.max(2, Math.ceil(Math.abs(val)));
        el.min = String(-bound);
        el.max = String(bound);
        el.step = Math.abs(val * 10 - Math.round(val * 10)) < 1e-12 ? '0.1' : 'any';
      }
      el.value = String(val);
      const text =
        key === 'law' && state.input
          ? 'Saved endpoints'
          : key === 'standard' && v.law === 3 && !state.input
            ? 'Means only'
            : (ch.labels?.[key]?.[val] ??
              (key === 'source'
                ? 'ABCDEF'[val - 1]!
                : key === 'edge'
                  ? val + ' · ' + edgeName(val - 1)
                  : builder
                    ? concise(val)
                    : fmt(val)));
      out.textContent = text;
      el.setAttribute('aria-valuetext', text);
    }
    const t = state.time;
    timeline.value = String(ch.discrete && n !== 4 ? Math.floor(t) : t);
    clock.textContent = !n
      ? ch.slug === 'complex-analysis' && v.model
        ? 'Views ' + (12 + Math.floor(t))
        : ch.axis + ' ' + (Math.floor(t) + (ch.axis === 'Views' ? 1 : 0))
      : n === 1
        ? Math.round(t * 100) + '%'
        : n === 4
          ? 'Mode ' + (Math.round(t) + 1)
          : [3, 7].includes(n)
            ? 'Step ' + Math.floor(t)
            : 't = ' + t.toFixed(1);
    timeline.setAttribute('aria-valuetext', clock.textContent);
    const computed = job.request(state);
    stage.setAttribute('aria-busy', String(computed === null));
    if (computed === null) {
      result = { text: 'Updating…' };
      display.textContent = result.text;
      stage.setAttribute('aria-label', ch.title + '. Updating…');
      changed?.();
      return;
    }
    result = paint(state, screen, svg, computed);
    const info = result.text;
    if (ch.slug === 'complex-analysis') {
      const alt = !!v.model;
      const keys = board.querySelectorAll('.ev-key');
      keys[0]!.textContent = alt ? 'Full coverage' : ch.legend[0];
      keys[1]!.textContent = alt ? 'Limited angle' : ch.legend[1];
      for (const k of ['offset', 'aperture', 'band', 'phase', 'span']) {
        inputs.get(k)![0].parentElement!.hidden = k === 'span' ? !alt : alt;
      }
    }
    display.textContent = info;
    stage.setAttribute('aria-label', ch.title + '. ' + clock.textContent + '. ' + info);
    changed?.();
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
    persist();
  }
  function tick(now: number) {
    if (!stage.isConnected) {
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
    if (!ch.discrete || Math.floor(state.time) !== previous) render();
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
    persist();
  };
  function update(values: Values) {
    const v = state.values;
    if (builder && Object.keys(values).some((k) => ['a', 'b', 'c', 'd'].includes(k)))
      delete state.input;
    for (const k of Object.keys(values)) if (k in v) v[k] = values[k]!;
    if (values.at !== undefined) state.time = values.at;
    ch.edit?.(state, values);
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
    state = fresh(ch);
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
    if (ch.point) {
      const bounds = screen.getBoundingClientRect();
      ch.point(
        state,
        ((e.clientX - bounds.left) * W) / bounds.width,
        ((e.clientY - bounds.top) * H) / bounds.height,
        first,
      );
      commit();
      return;
    }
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

  if (ch.point || (n && n !== 7)) {
    stage.classList.add('ev-interactive');
    stage.onpointerdown = (e) => {
      if (e.isPrimary) {
        prev = -1;
        stage.setPointerCapture(e.pointerId);
        drag(e, true);
      }
    };
    stage.onpointermove = (e) => {
      if (stage.hasPointerCapture(e.pointerId) && e.buttons) drag(e, false);
    };
  }
  const transfer = h('div', { class: 'ev-transfer' });
  const preview = h('div', { class: 'ev-preview' });
  function replace(s: Snapshot) {
    if (solo) save(ch, state, true);
    state = structuredClone(s);
    restore.hidden = false;
    commit();
  }
  const restore = button('Restore previous', () => {
    const prior = load(ch, true);
    if (prior) {
      replace(prior);
      status.textContent = 'Restored. Select again to switch back.';
    }
  });
  restore.hidden = !load(ch, true);
  if (solo) {
    for (const tr of transfers.filter((t) => t.to === ch)) {
      if (!load(tr.from)) continue;
      const sourceButton = button('Preview from ' + tr.from.short, () => {
        const other = load(tr.from);
        if (!other) return;
        commit();
        const proposed = previewCopy(tr, other, state);
        const views = [state, proposed].map((item, i) => {
          const pic = canvas(),
            raster = surface(),
            plot = n ? pic : raster,
            description = paint(item, raster, pic).text;
          plot.setAttribute('aria-label', description);
          return h('div', {}, i ? 'Incoming' : 'Current', plot, h('small', {}, description));
        });
        preview.replaceChildren(
          h('p', { class: 'lab-span' }, tr.explanation),
          ...views,
          button('Apply copy', () => {
            replace(proposed);
            restore.focus();
            status.textContent = 'Copied from ' + tr.from.short + '. The original is unchanged.';
          }),
          button('Cancel', () => {
            preview.replaceChildren();
            sourceButton.focus();
          }),
        );
        preview.querySelector('button')?.focus();
      });
      transfer.append(sourceButton);
    }
    transfer.append(restore);
  }
  const connections = h(
    'details',
    {},
    h('summary', {}, 'Connections'),
    h('p', {}, ch.connection),
    h('a', { href: '#/c/' + ch.slug }, 'Read the concept page →'),
  );
  if (solo) {
    const related = labs.filter(
      (l) => l !== ch && (l.slug === ch.slug || transfers.some((t) => t.from === ch && t.to === l)),
    );
    for (const other of related)
      connections.append(
        h(
          'p',
          {},
          h('a', { href: url(other, labs), onclick: () => persist() }, other.title + ' →'),
        ),
      );
  }
  const lead = h(
    'div',
    { class: 'ev-guide' },
    h('p', { class: 'ev-eyebrow' }, 'Experiment 0' + chapter + ' / 0' + tour.length),
    h('h2', {}, ch.title),
    h('p', { class: 'ev-question' }, ch.question),
    h('p', {}, ch.intro),
    presets,
    builder?.draft,
    fields,
    copy('Reveal a hint', ch.hint),
    copy('Show the math', ch.math),
    copy('Go deeper', ch.deeper),
    connections,
    transfer,
    status,
  );
  const board = h(
    'div',
    { class: 'ev-board' },
    h(
      'div',
      { class: 'ev-legend' },
      ch.legend.map((text, i) =>
        h('span', { class: 'ev-key ev-key-' + (n === 1 || n === 6 ? 1 - i : i) }, text),
      ),
    ),
    stage,
    display,
    controls,
    builder?.info,
  );
  const tabs = h(
    'nav',
    { class: 'ev-tabs', 'aria-label': 'Experiment chapters' },
    tour.map((l, i) =>
      h(
        'a',
        { href: url(l, labs), ...(l === ch ? { 'aria-current': 'step' } : {}) },
        h('span', {}, '0' + (i + 1)),
        l.short,
      ),
    ),
  );
  const el = h(
    'section',
    { class: 'ev', 'aria-label': 'Interactive experiment' },
    solo && tabs,
    h('div', { class: 'ev-layout' }, board, lead),
    preview,
  );
  if (solo && n === 7) {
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

  const observer = new MutationObserver(render);
  const media = matchMedia('(prefers-color-scheme: dark)');
  if (ch.paint) {
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-theme'],
    });
    media.addEventListener('change', render);
  }
  render();
  return {
    el,
    ch,
    render,
    replace,
    pause,
    snapshot: () => structuredClone(state),
    result: () => result,
    seek(t: number) {
      pause();
      const prev = state.time;
      state.time = Math.min(ch.duration, t);
      if (!ch.discrete || Math.floor(prev) !== Math.floor(state.time)) render();
    },
    dispose() {
      job.dispose();
      persist();
      pause();
      observer.disconnect();
      media.removeEventListener('change', render);
    },
  };
}
export type Panel = ReturnType<typeof panel>;
