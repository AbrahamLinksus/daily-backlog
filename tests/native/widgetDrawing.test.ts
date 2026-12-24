/**
 * @jest-environment node
 */
// T-03 criterion 3: what WidgetRenderer refers to exists and can live in a home screen widget.
// The drawing itself needs a phone (T-16).
import { describe, expect, it } from '@jest/globals';

import { allXml, attributes, captures, defined, element, read, tags } from './resourceFiles';

const RENDERER = 'java/app/dailybacklog/nativekit/widget/ui/WidgetRenderer.kt';
const kotlin = () => read(RENDERER);
const plain = () => read('res/layout/widget_plain.xml');
const row = () => read('res/layout/widget_row.xml');
const used = (kind: string) => [
  ...new Set(captures(kotlin(), new RegExp(`\\bR\\.${kind}\\.(\\w+)`, 'g'))),
];
const missing = (kind: string, names: string[]) =>
  names.filter((name) => !defined(kind).includes(name));
const size = (name: string) => Number(new RegExp(`const val ${name} = (\\d+)`).exec(kotlin())?.[1]);

/** The views Android allows in a home screen widget that these layouts could use. */
const REMOTE_VIEWS = ['LinearLayout', 'FrameLayout', 'RelativeLayout', 'TextView', 'ImageView'];

describe('WidgetRenderer resources', () => {
  it.each(['layout', 'id', 'drawable', 'string', 'color'])(
    'renderer %s names all exist',
    (kind) => {
      expect(used(kind).length).toBeGreaterThan(0);
      expect(missing(kind, used(kind))).toEqual([]);
    },
  );

  it.each(['drawable', 'color', 'dimen', 'layout', 'string', 'xml'])(
    'xml @%s references all exist',
    (kind) => {
      const names = captures(allXml().join(''), new RegExp(`"@${kind}/(\\w+)"`, 'g'));

      expect(missing(kind, names)).toEqual([]);
    },
  );

  it('renderer ids are each in the plain or the row layout', () => {
    const ids = captures(plain() + row(), /@\+id\/(\w+)/g);

    expect(used('id').sort()).toEqual(ids.sort());
  });

  it.each([
    ['widget_plain', plain],
    ['widget_row', row],
  ])('%s uses only views allowed in widgets', (_name, layout) => {
    const views = tags(layout()).filter((tag) => tag !== 'xml');

    expect(views.filter((view) => !REMOTE_VIEWS.includes(view))).toEqual([]);
  });
});

describe('WidgetRenderer rows', () => {
  it('tick has a content description set from the row', () => {
    expect(element(row(), 'widget_tick')).toMatch(/^<ImageView/);
    expect(kotlin()).toContain('setContentDescription(R.id.widget_tick, row.title)');
  });

  it('tick is a 44 dp touch target in a row of the height the renderer counts with', () => {
    const tick = attributes(element(row(), 'widget_tick'));
    const height = `${size('ROW_DP')}dp`;

    expect([tick['layout_width'], tick['layout_height']]).toEqual(['44dp', '44dp']);
    expect(attributes(element(row(), 'widget_row'))['layout_height']).toBe(height);
  });

  it('corner radius is 26 dp, and the system radius from Android 12', () => {
    expect(read('res/values/dimens.xml')).toContain('>26dp<');
    expect(read('res/values-v31/dimens.xml')).toContain(
      '@android:dimen/system_app_widget_background_radius',
    );
  });
});
