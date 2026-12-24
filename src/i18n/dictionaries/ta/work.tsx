import type { ReactNode } from 'react';
import type { WorkStrings } from '../work';

/*
  PLACEHOLDER — a copy of the English, so the site compiles while this file is
  translated. Replace every string; keep every key, every function's
  parameters and every non-text value (hrefs, ids, numbers) as they are.
*/

/**
 * Strings for the work index, the case-study pages and the screenshot gallery.
 *
 * The projects themselves — summaries, metrics, the case-study prose — are
 * content, in `src/content/projects.ts` and its Chinese twin. This is the frame:
 * the headings each case study is laid out under, and the controls around it.
 */

/** Wraps part of a sentence in whatever element the page styles it with. */
type Wrap = (text: string) => ReactNode;

export const ta: WorkStrings = {
  meta: {
    title: 'Work',
    description:
      'Case studies from shipped work — SmartRecap (1st place, NYP × AWS Hackathon 2026), CertAIn, Singink, SwapLah, ABC Retail, and a CCA website built from wireframe to deploy.',
  },

  index: {
    heading: (accent: Wrap): ReactNode => <>Things I have {accent('actually shipped')}</>,
    lede: 'Full case studies. Each covers the problem I was handed, what I built, the trade-offs I made, and what changed as a result — not just a screenshot and a tech list.',
  },

  status: {
    completed: 'Completed',
    inProgress: 'In progress',
  },

  /** Section headings on a case study, in the order they appear. */
  caseStudy: {
    allWork: 'All work',
    whatItDoes: 'What it does',
    builtWith: 'Built with',
    walkthrough: 'Walkthrough',
    walkthroughHint: 'Scroll to follow the build, screen by screen.',
    theCaseStudy: 'The case study',
    architecture: 'Architecture',
    code: 'A slice of the code',
    demo: 'Demo',
    /** The video's accessible name. */
    demoTitle: (project: string) => `${project} demo`,
    takeaways: 'What I took away',
    next: (project: string) => `Next: ${project}`,
  },

  gallery: {
    expand: 'Expand',
    /** Name of the row of thumbnails. */
    screenshots: 'Screenshots',
    close: 'Close',
    previous: 'Previous screenshot',
    next: 'Next screenshot',
  },
};
