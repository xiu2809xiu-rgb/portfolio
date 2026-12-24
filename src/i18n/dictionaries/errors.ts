import type { Locale } from '../config';
import { ms } from './ms/errors';
import { ta } from './ta/errors';

/**
 * Strings for the two pages a visitor sees when something fails: the one that
 * replaces a single page inside the site's header and footer
 * (`app/[lang]/error.tsx`), and the one that replaces the whole document when
 * the header and footer are what failed (`app/global-error.tsx`).
 *
 * Neither guesses at a cause it cannot know. They say only what trying again
 * can fix, and the buttons say the rest.
 */

const en = {
  /** Inside the site's frame: one page failed, the rest of the site is still there. */
  page: {
    heading: 'Something went wrong here',
    body: 'Part of this page failed to load. If it was a passing network problem, trying again will fix it.',
  },
  /** The whole document failed, header and footer included. */
  site: {
    /** The tab's title while this page is up. */
    title: 'Something went wrong',
    heading: 'Something went wrong',
    body: 'The site failed to load properly. If it was a passing network problem, trying again will fix it.',
  },
  retry: 'Try again',
  backHome: 'Back home',
};

/** The shape every language's strings take. Malay and Tamil live in ./ms and ./ta. */
export type ErrorStrings = typeof en;

const zh: typeof en = {
  page: {
    heading: '这里出了点问题',
    body: '这个页面有一部分没能加载出来。如果只是网络一时不稳，再试一次就好。',
  },
  site: {
    title: '出了点问题',
    heading: '出了点问题',
    body: '网站没能正常加载。如果只是网络一时不稳，再试一次就好。',
  },
  retry: '再试一次',
  backHome: '回到首页',
};

export const errorsDict: Record<Locale, ErrorStrings> = { en, zh, ms, ta };
