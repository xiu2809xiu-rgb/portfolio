import type { ReactNode } from 'react';
import type { BlogStrings } from '../blog';

/*
  PLACEHOLDER — a copy of the English, so the site compiles while this file is
  translated. Replace every string; keep every key, every function's
  parameters and every non-text value (hrefs, ids, numbers) as they are.
*/

/**
 * Strings for the blog index and the post page.
 *
 * The posts themselves are MDX files — `src/content/blog/<slug>.mdx` and their
 * translations in `src/content/blog/zh/` — and are not repeated here. This is
 * only the frame around them.
 */

/** Wraps part of a sentence in whatever element the page styles it with. */
type Wrap = (text: string) => ReactNode;

export const ta: BlogStrings = {
  meta: {
    title: 'Blog',
    description:
      'Notes on building things — scheduling correctness, 3D performance, and what school projects actually teach you.',
  },

  index: {
    heading: (accent: Wrap): ReactNode => <>Notes from {accent('the build')}</>,
    lede: 'Things I worked out the hard way, written down while the details were still fresh. Mostly the bugs — those are the parts worth reading.',
    empty: 'No posts yet. Check back soon.',
  },

  readingTime: (minutes: number) => `${minutes} min read`,
  draft: 'Draft',

  /**
   * For a post that has not been translated yet, which the other language's
   * site serves in its original language rather than 404ing. Never shown on the
   * English site, which is where every post is written first.
   */
  untranslated: {
    badge: 'In English',
    notice: 'This post is only available in English for now.',
  },

  post: {
    allWriting: 'All writing',
    previous: 'Previous',
    next: 'Next',
    cta: 'Working on something similar, or want to talk it through?',
  },
};
