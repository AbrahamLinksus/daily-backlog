/**
 * @jest-environment node
 */
// T-03 criterion 3: what WidgetRenderer refers to exists and can live in a home screen widget.
// The drawing itself needs a phone (T-16).
import { describe, expect, it } from '@jest/globals';

import { allXml, attributes, captures, defined, element, read, tags } from './resourceFiles';

const RENDERER = 'java/app/dailybacklog/nativekit/widget/ui/WidgetRenderer.kt';
const kotlin = () => read(RENDERER);
const frame = () => read('java/app/dailybacklog/nativekit/widget/ui/WidgetFrame.kt');
const layout = (name: string) => read(`res/layout/${name}.xml`);
const row = () => layout('widget_row');
const LAYOUTS = ['widget_list', 'widget_row', 'widget_segment', 'widget_walk'];
const idsIn = (name: string) => captures(layout(name), /@\+id\/(\w+)/g);
/** One function of the renderer, from its name to the next function. */
const body = (name: string) =>
  kotlin()
    .split(/\n {4}(?:private )?fun /)
    .find((part) => part.startsWith(`${name}(`)) ?? '';
/** The ids a function sets on the RemoteViews held in this variable. */
const idsSet = (name: string, variable: string) =>
  captures(body(name), new RegExp(`\\b${variable}\\.\\w+\\(\\s*R\\.id\\.(\\w+)`, 'g'));
const used = (kind: string) => [
  ...new Set(captures(kotlin(), new RegExp(`\\bR\\.${kind}\\.(\\w+)`, 'g'))),
];
const missing = (kind: string, names: string[]) =>
  names.filter((name) => !defined(kind).includes(name));
const size = (name: string) => Number(new RegExp(`const val ${name} = (\\d+)`).exec(frame())?.[1]);

/** The views Android allows in a home screen widget that these layouts could use. */
const REMOTE_VIEWS = [
  'LinearLayout',
  'FrameLayout',
  'RelativeLayout',
  'TextView',
  'ImageView',
  'ProgressBar',
];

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
});

describe('widget layouts', () => {
  it('renderer uses every layout there is, so none escapes the checks below', () => {
    expect(defined('layout').sort()).toEqual(LAYOUTS);
    expect(used('layout').sort()).toEqual(LAYOUTS);
  });

  it('renderer ids are the ids of the four layouts', () => {
    const ids = new Set(LAYOUTS.flatMap(idsIn));

    expect(used('id').sort()).toEqual([...ids].sort());
  });

  // An id missing from its own layout is silently ignored on the phone.
  it.each([
    ['render', 'views', 'widget_walk'],
    ['render', 'views', 'widget_list'],
    ['walk', 'views', 'widget_walk'],
    ['fullList', 'views', 'widget_list'],
    ['drawBar', 'views', 'widget_list'],
    ['drawBar', 'segment', 'widget_segment'],
    ['rowOf', 'views', 'widget_row'],
  ])('%s sets on %s only ids of %s', (name, variable, target) => {
    const ids = idsSet(name, variable);

    expect(ids.length).toBeGreaterThan(0);
    expect(ids.filter((id) => !idsIn(target).includes(id))).toEqual([]);
  });

  it.each(LAYOUTS)('%s uses only views allowed in widgets, and each id once', (name) => {
    const views = tags(layout(name)).filter((tag) => tag !== 'xml');

    expect(views.length).toBeGreaterThan(0);
    expect(views.filter((view) => !REMOTE_VIEWS.includes(view))).toEqual([]);
    expect(idsIn(name)).toEqual([...new Set(idsIn(name))]);
  });
});

describe('WidgetRenderer words', () => {
  it('tick has a content description with the state and the title of the row', () => {
    expect(element(row(), 'widget_tick')).toMatch(/^<ImageView/);
    expect(body('rowOf')).toContain(
      'if (row.done) R.string.widget_tick_done else R.string.widget_tick_open',
    );
    expect(body('rowOf')).toContain(
      'setContentDescription(R.id.widget_tick, context.getString(state, row.title))',
    );
  });

  it('walk, the drawing for hidden names, takes no title and describes no view', () => {
    expect(body('walk')).toContain('R.layout.widget_walk');
    expect(body('walk')).not.toMatch(/title|rows|setContentDescription/i);
  });
});

describe('widget sizes', () => {
  it('due text has 140 dp, enough for "Overdue since 22 Dec" at normal text size', () => {
    const meta = attributes(element(row(), 'widget_meta'));

    expect([meta['textSize'], meta['maxWidth']]).toEqual(['12sp', '140dp']);
  });

  it('title takes the room that is left and ends a long text with an ellipsis', () => {
    expect(attributes(element(row(), 'widget_title'))).toMatchObject({
      layout_width: '0dp',
      layout_weight: '1',
      maxLines: '1',
      ellipsize: 'end',
    });
  });

  it('tick is a 48 dp touch target in a row of the height the frame counts with', () => {
    const tick = attributes(element(row(), 'widget_tick'));
    const height = `${size('ROW_DP')}dp`;

    expect([tick['layout_width'], tick['layout_height']]).toEqual(['48dp', '48dp']);
    expect(attributes(element(row(), 'widget_row'))['layout_height']).toBe(height);
  });

  it('corner radius is 26 dp, and the system radius from Android 12', () => {
    expect(read('res/values/dimens.xml')).toContain('>26dp<');
    expect(read('res/values-v31/dimens.xml')).toContain(
      '@android:dimen/system_app_widget_background_radius',
    );
  });
});
