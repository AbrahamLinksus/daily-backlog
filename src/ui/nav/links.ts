/** The app's links (LLD §0.5), as navigation. Anything else does nothing. */
import { parseDay, type Day } from '../../domain/dates';
import type { NavAction } from './navReducer';

const LINK = /^dailybacklog:\/\/(today|backlog|review|setup)\/?(?:\?(.*))?$/;

/** The day in the link, or today. Never a later day: a review covers what is due (LLD §9.5). */
function reviewDay(query: string, today: Day): Day {
  const day = parseDay(/(?:^|&)day=([^&]*)/.exec(query)?.[1] ?? '');
  return day !== null && day < today ? day : today;
}

/** The task a tapped task reminder names (D-61). Null for any other link, or a name that is broken. */
export function linkedTaskId(url: string): string | null {
  const [, host, query = ''] = LINK.exec(url) ?? [];
  const named = /(?:^|&)task=([^&]*)/.exec(query)?.[1];
  if (host !== 'today' || !named) return null;
  try {
    return decodeURIComponent(named);
  } catch {
    return null;
  }
}

export function linkAction(url: string, today: Day): NavAction | null {
  const [, host, query = ''] = LINK.exec(url) ?? [];
  if (host === 'today' || host === 'backlog') return { type: 'linkTab', tab: host };
  if (host === 'review') {
    return { type: 'open', sheet: { k: 'review', upTo: reviewDay(query, today) } };
  }
  // The widget's link while Notion is not connected.
  return host === 'setup' ? { type: 'open', sheet: { k: 'connect' } } : null;
}
