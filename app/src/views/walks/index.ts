/**
 * The walks index (spec §8.3, ROADMAP M9): guided tours through the graph,
 * compiled from paths/*.yaml. Each card leads with the route so a reader
 * can see where a walk goes before starting it.
 */
import type { Atlas } from '../../data/atlas';
import { readWalkPosition } from '../../shell/local';
import { h } from '../common/dom';
import type { View } from '../common/view';
import { walkHash } from '../walk';
import { findLab } from '../lab/registry';
import { progress } from '../lab/state';
import { cover } from '../lab/cover';

export function walksView(atlas: Atlas): View {
  const el = h(
    'div',
    { class: 'walks content lab-index' },
    h('header', { class: 'page-header' }, h('h1', {}, 'Guided walks')),
    h(
      'p',
      { class: 'tagline' },
      'Start anywhere. Run an experiment, follow its mathematical connections, or compare two chapters side by side. Your progress stays in this browser.',
    ),
    atlas.walks.length === 0
      ? h('p', { class: 'empty-state' }, 'No walks are published yet.')
      : h(
          'ul',
          { class: 'walk-list' },
          atlas.walks.map((walk) => {
            // Walk resume (UI_REDESIGN.md §5, M14): a localStorage
            // convenience — the card offers the stored position when one
            // exists beyond step 1, and nothing depends on it being there.
            const stored = readWalkPosition(walk.id);
            const resume = stored !== null && stored > 1 && stored <= walk.steps.length;
            const stages = walk.steps.map((s, i) => {
              const lab = findLab(walk.id + '/' + s.slug);
              return {
                name: atlas.node(s.slug)?.canonical_name ?? s.slug,
                status: lab ? progress(lab) : 'unvisited',
                href: walkHash(walk.id, i + 1),
              };
            });
            return h(
              'li',
              { class: 'walk-card' },
              cover(walk.id),
              h('h2', {}, h('a', { href: walkHash(walk.id, 1) }, walk.title)),
              h('p', { class: 'summary' }, walk.summary),
              h(
                'p',
                { class: 'walk-route' },
                `${walk.steps.length} steps · ${stages.filter((s) => s.status === 'complete').length} complete`,
                stages.map((stage, i) =>
                  h(
                    'a',
                    { href: stage.href, class: 'lab-progress ' + stage.status },
                    h('span', {}, i + 1 + '  ' + stage.name),
                    h('small', {}, stage.status),
                  ),
                ),
              ),
              resume &&
                h(
                  'p',
                  { class: 'walk-resume' },
                  h(
                    'a',
                    {
                      href: walkHash(walk.id, stored),
                      title: 'Position saved in this browser only',
                    },
                    `Resume at step ${String(stored)} →`,
                  ),
                ),
            );
          }),
        ),
    h(
      'p',
      { class: 'section-hint' },
      'Prefer to wander? The ',
      h('a', { href: '#/path' }, 'path finder'),
      ' traces chains between any two concepts, and every concept page lists the walks ' +
        'that pass through it.',
    ),
  );

  return { title: 'Guided walks', el };
}
