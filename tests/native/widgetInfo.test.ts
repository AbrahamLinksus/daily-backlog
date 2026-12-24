/**
 * @jest-environment node
 */
// T-03 criterion 2: the widget info file, value by value (LLD 13.2, SPEC F-10).
import { describe, expect, it } from '@jest/globals';

import { attributes, defined, read, tags } from './resourceFiles';

const xml = () => read('res/xml/backlog_widget_info.xml');
const info = () => attributes(xml().slice(xml().indexOf('<appwidget-provider')));
/** Android's size of n home screen cells before Android 12. */
const cells = (n: number) => `${70 * n - 30}dp`;

describe('backlog_widget_info.xml', () => {
  it.each([
    ['targetCellWidth', '4'],
    ['targetCellHeight', '2'],
    ['minWidth', cells(4)],
    ['minHeight', cells(2)],
    ['resizeMode', 'horizontal|vertical'],
    ['updatePeriodMillis', '0'],
    ['widgetCategory', 'home_screen'],
    ['initialLayout', '@layout/widget_plain'],
  ])('widget info %s is %s', (name, value) => {
    expect(info()[name]).toBe(value);
  });

  it('widget info is one provider element with no other limits', () => {
    expect(tags(xml()).filter((tag) => tag !== 'xml')).toEqual(['appwidget-provider']);
    expect(Object.keys(info()).filter((name) => /^(max|minResize)|configure/.test(name))).toEqual(
      [],
    );
  });

  it('widget info starts from a layout that exists', () => {
    expect(defined('layout')).toContain('widget_plain');
  });
});
