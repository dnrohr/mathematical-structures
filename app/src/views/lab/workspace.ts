import { h } from '../common/dom';
import { button, panel, type Panel } from './panel';
import { labs, findLab } from './registry';
import { id, type Item, type Lab } from './types';
import { fresh, progress } from './state';
import { encode, list, readFile, start, store, type Saved } from './collection';
import { plot, surface } from './plot';
import { fmt } from '../eigen/draw';

const temporary = 'Storage unavailable. Changes last for this session. Export to keep a copy.';
const input = (name: string, value: string) =>
  h('input', { type: 'text', 'aria-label': name, placeholder: name, maxlength: '80', value });
const snap = (p: Panel): Item => ({ name: p.ch.title, lab: id(p.ch), state: p.snapshot() });
function chooser(label: string, active: Item) {
  const el = h('select', { 'aria-label': label });
  function rebuild() {
    const prev = el.value;
    el.replaceChildren(
      h('option', { value: 'current' }, 'Current · ' + active.name),
      h(
        'optgroup',
        { label: 'Saved experiments' },
        list().map((x) => h('option', { value: x.uid }, x.group + ' / ' + x.name)),
      ),
      h(
        'optgroup',
        { label: 'Chapter defaults' },
        labs.map((l) => h('option', { value: id(l) }, l.title)),
      ),
    );
    if (prev && Array.from(el.options).some((o) => o.value === prev)) el.value = prev;
  }
  rebuild();
  return {
    el,
    rebuild,
    read() {
      const saved = list().find((x) => x.uid === el.value);
      if (saved) return saved;
      const l = findLab(el.value);
      return l ? { lab: id(l), name: l.title, state: fresh(l) } : active;
    },
  };
}
function comparison(host: HTMLElement, current: Item) {
  const a = chooser('Left experiment', current),
    b = chooser('Right experiment', current);
  const left = h('div', { class: 'lab-slot' }),
    right = h('div', { class: 'lab-slot' });
  const info = h('p', {}),
    delta = h('div', { class: 'lab-delta' }),
    diff = surface();
  const shared = button('Play together', toggle),
    step = button('Step together', advance);
  const show = button('Show difference', () => {
    diff.hidden = !diff.hidden;
    refresh();
  });
  let A: Panel,
    B: Panel,
    frame = 0,
    last = 0,
    queued = 0;
  function stop() {
    cancelAnimationFrame(frame);
    frame = 0;
    shared.textContent = 'Play together';
  }
  function refresh() {
    const x = A.result(),
      y = B.result(),
      u = x.series,
      v = y.series;
    const compatible =
      A.ch.axis === B.ch.axis &&
      A.snapshot().values.model === B.snapshot().values.model &&
      (A.ch.axis !== 'Sensor' || A.snapshot().values.aperture === B.snapshot().values.aperture);
    shared.disabled = step.disabled = !compatible;
    if (!compatible) stop();
    const canDiff = !!(u && v && u.length === v.length && x.space && x.space === y.space);
    show.disabled = !canDiff;
    if (!canDiff) show.textContent = 'Show difference';
    const reason = compatible
      ? 'Shared playback uses the left clock and stops at the shorter duration.'
      : 'Separate clocks · the playback axes differ.';
    if (!canDiff || !u || !v) {
      diff.hidden = true;
      info.textContent = reason + ' Difference unavailable for these quantities or grids.';
      return;
    }
    const data = u.map((z, i) => Math.abs(z - v[i]!)),
      max = Math.max(...data);
    info.textContent = reason + ' Max absolute difference ' + fmt(max) + '.';
    show.textContent = diff.hidden ? 'Show difference' : 'Hide difference';
    if (diff.hidden) return;
    const p = plot(diff.getContext('2d')!);
    if (x.width) p.image(data, x.width, 180, 30, 360, 360);
    else {
      p.grid(32, 36, 656, 330);
      if (data.length <= 8) {
        const step = 656 / data.length;
        data.forEach((value, i) => {
          const cx = 32 + (i + 0.5) * step;
          p.box(cx - step * 0.28, 366, step * 0.56, (-280 * value) / (max || 1), p.b);
          p.text(cx, 390, fmt(value));
        });
      } else p.curve(data, 32, 366, 656, 320 / (max || 1), p.b);
    }
    p.text(360, 420, 'Absolute difference · peak ' + fmt(max));
    diff.setAttribute('aria-label', info.textContent);
  }
  function schedule() {
    if (!queued)
      queued = requestAnimationFrame(() => {
        queued = 0;
        refresh();
      });
  }
  function seek(t: number) {
    A.seek(t);
    B.seek(t);
  }
  function end() {
    return Math.min(A.ch.duration, B.ch.duration);
  }
  function tick(now: number) {
    const time = Math.min(
      end(),
      A.snapshot().time +
        Math.min(0.1, (now - last) / 1000) *
          A.ch.rate *
          (A.snapshot().speed ??
            (matchMedia('(prefers-reduced-motion: reduce)').matches ? 0.25 : 1)),
    );
    last = now;
    seek(time);
    if (time >= end()) stop();
    else frame = requestAnimationFrame(tick);
  }
  function toggle() {
    if (frame) {
      stop();
      return;
    }
    const t = A.snapshot().time;
    seek(t >= end() ? 0 : t);
    last = performance.now();
    frame = requestAnimationFrame(tick);
    shared.textContent = 'Pause together';
  }
  function advance() {
    stop();
    const t = A.snapshot().time;
    seek(t >= end() ? 0 : Math.min(end(), t + (A.ch.stepSize ?? 1)));
  }
  function mount(side: HTMLElement, item: Item) {
    stop();
    const p = panel(findLab(item.lab)!, item.state, schedule);
    side.replaceChildren(p.el);
    return p;
  }
  A = mount(left, a.read());
  B = mount(right, b.read());
  a.el.onchange = () => {
    A.dispose();
    A = mount(left, a.read());
    refresh();
  };
  b.el.onchange = () => {
    B.dispose();
    B = mount(right, b.read());
    refresh();
  };
  for (const slot of [left, right]) {
    slot.addEventListener('pointerdown', stop, true);
    slot.addEventListener('keydown', stop, true);
  }
  diff.hidden = true;
  delta.append(diff);
  host.replaceChildren(
    h(
      'p',
      {},
      'These are independent working copies. Closing this view leaves your originals unchanged.',
    ),
    h(
      'div',
      { class: 'lab-pair' },
      h('label', {}, 'Left experiment', a.el),
      h('label', {}, 'Right experiment', b.el),
    ),
    h('div', { class: 'lab-actions' }, shared, step, show),
    info,
    delta,
    h('div', { class: 'lab-pair' }, left, right),
  );
  refresh();
  return () => {
    stop();
    cancelAnimationFrame(queued);
    A.dispose();
    B.dispose();
  };
}
function library(host: HTMLElement, source: Panel, close: () => void) {
  const name = input('Experiment name', source.ch.title),
    group = input('Collection name', 'My experiments');
  const rows = h('div', { class: 'lab-saves' }),
    message = h('p', { role: 'status' }),
    pending = h('div', {});
  const files = h('input', {
    type: 'file',
    accept: '.json,application/json',
    'aria-label': 'Import collection',
  });
  const groups = h('select', { 'aria-label': 'Choose collection' });
  function refresh() {
    const chosen = groups.value;
    const names = Array.from(new Set(list().map((i) => i.group))).sort();
    groups.replaceChildren(
      h('option', { value: '' }, 'All collections'),
      ...names.map((g) => h('option', { value: g }, g)),
    );
    if (names.includes(chosen)) groups.value = chosen;
    rows.replaceChildren();
    const filtered = list().filter((x) => !groups.value || x.group === groups.value);
    if (!filtered.length)
      rows.append(h('p', {}, 'Save an experiment or import a collection to get started.'));
    for (const saved of filtered) {
      const ch = findLab(saved.lab)!;
      const row = h(
        'div',
        { class: 'lab-save-row' },
        h('span', {}, h('strong', {}, saved.name), h('small', {}, saved.group + ' · ' + ch.title)),
      );
      const open = button('Open', () => {
        if (saved.lab === id(source.ch)) {
          source.replace(saved.state);
          close();
          return;
        }
        const view = panel(ch, saved.state);
        const back = button('Back to collection', () => {
          view.dispose();
          host.replaceChildren(...original);
          clean = () => {};
          open.focus();
        });
        clean = view.dispose;
        host.replaceChildren(back, view.el);
        back.focus();
      });
      const remove = button('Delete', async () => {
        if (remove.textContent !== 'Confirm delete') {
          remove.textContent = 'Confirm delete';
          return;
        }
        const ok = await store([], saved.uid);
        message.textContent = ok ? 'Deleted saved copy.' : temporary;
        refresh();
      });
      row.append(
        open,
        button('Export', () => download([saved])),
        remove,
      );
      rows.append(row);
    }
  }
  groups.onchange = refresh;
  async function add(data: Saved[]) {
    const saved = await store(data);
    message.textContent = saved
      ? 'Saved ' + data.length + ' experiment' + (data.length === 1 ? '' : 's') + '.'
      : temporary;
    groups.value = '';
    refresh();
  }
  const save = button('Save copy', async () => {
    if (!name.value.trim() || !group.value.trim()) {
      message.textContent = 'Enter both names.';
      return;
    }
    await add([
      {
        ...snap(source),
        uid: crypto.randomUUID(),
        name: name.value.trim(),
        group: group.value.trim(),
      },
    ]);
  });
  function download(data: Saved[]) {
    if (!data.length) {
      message.textContent = 'No experiments to export.';
      return;
    }
    const raw = encode(data);
    if (data.length > 200 || new Blob([raw]).size > 8 * 1024 * 1024) {
      message.textContent = 'Choose a smaller collection or export individual copies.';
      return;
    }
    const url = URL.createObjectURL(new Blob([raw], { type: 'application/json' }));
    const link = h('a', { href: url, download: 'atlas-experiments.json' });
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  files.onchange = async () => {
    const file = files.files?.[0];
    if (!file) return;
    files.value = '';
    pending.replaceChildren();
    try {
      const copies = await readFile(file);
      pending.replaceChildren(
        h('p', {}, 'Import ' + copies.length + ' copies? Matching names keep both versions.'),
        h(
          'ul',
          {},
          copies.map((x) => h('li', {}, x.group + ' / ' + x.name + ' · ' + findLab(x.lab)!.title)),
        ),
        button('Import copies', () => {
          pending.replaceChildren();
          void add(copies);
        }),
        button('Cancel', () => pending.replaceChildren()),
      );
      message.textContent = '';
    } catch {
      message.textContent =
        'Could not import. Choose a valid Atlas JSON collection up to 8 MB and 200 experiments. Your saves are unchanged.';
    }
  };
  let clean = () => {};
  const original = [
    h(
      'div',
      { class: 'lab-actions' },
      h('label', {}, 'Collection', group),
      h('label', {}, 'Experiment', name),
      save,
    ),
    message,
    h(
      'div',
      { class: 'lab-actions' },
      groups,
      button('Export collection', () =>
        download(list().filter((x) => !groups.value || x.group === groups.value)),
      ),
      h('label', {}, 'Import JSON', files),
    ),
    pending,
    rows,
  ];
  host.replaceChildren(...original);
  refresh();
  return () => clean();
}
export function experiment(ch: Lab) {
  const p = panel(ch);
  progress(ch, 'visit');
  const mark = button('', () => {
    progress(ch, 'toggle');
    setLabel();
  });
  function setLabel() {
    const complete = progress(ch) === 'complete';
    mark.textContent = complete ? 'Completed · Undo' : 'Mark complete';
    mark.setAttribute('aria-pressed', String(complete));
  }
  setLabel();
  const modal = h('dialog', { class: 'lab-dialog ev' }),
    host = h('div', {});
  let clean = () => {},
    closed = false,
    opener: HTMLElement | undefined;
  function close() {
    clean();
    clean = () => {};
    modal.close();
    modal.remove();
    opener?.focus();
  }
  modal.oncancel = (e) => {
    e.preventDefault();
    close();
  };
  async function open(compare: boolean) {
    opener = document.activeElement as HTMLElement;
    p.pause();
    const ok = await start();
    if (closed || modal.open) return;
    const title = compare ? 'Compare experiments' : 'Experiment collections';
    modal.setAttribute('aria-label', title);
    modal.replaceChildren(
      h('header', {}, h('h2', {}, title), button('Close', close)),
      !ok ? h('p', {}, temporary) : h('span', {}),
      host,
    );
    p.el.append(modal);
    modal.showModal();
    modal.scrollTop = 0;
    clean = compare ? comparison(host, snap(p)) : library(host, p, close);
  }
  const full = button('Fullscreen', async () => {
    if (document.fullscreenElement === p.el) {
      await document.exitFullscreen();
      return;
    }
    if (p.el.classList.contains('lab-expanded')) {
      collapse();
      return;
    }
    try {
      await p.el.requestFullscreen();
    } catch {
      p.el.classList.add('lab-expanded');
      full.textContent = 'Exit fullscreen';
      document.body.classList.add('lab-locked');
    }
  });
  function collapse() {
    p.el.classList.remove('lab-expanded');
    document.body.classList.remove('lab-locked');
    full.textContent = 'Fullscreen';
    full.focus();
  }
  p.el.onfullscreenchange = () => {
    if (document.fullscreenElement === p.el) full.textContent = 'Exit fullscreen';
    else collapse();
  };
  p.el.onkeydown = (e) => {
    if (e.key === 'Escape' && p.el.classList.contains('lab-expanded')) collapse();
  };
  const actions = h(
    'div',
    { class: 'lab-actions lab-toolbar' },
    full,
    button('Collections', () => void open(false)),
    button('Compare', () => void open(true)),
    mark,
    h('a', { href: '#/walks' }, 'All walks'),
  );
  p.el.querySelector('.ev-tabs')!.after(actions);
  return {
    el: p.el,
    dispose() {
      closed = true;
      document.body.classList.remove('lab-locked');
      if (modal.open) close();
      p.dispose();
    },
  };
}
