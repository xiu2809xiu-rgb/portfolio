import type { PitchStrings } from '../pitch';

/*
  PLACEHOLDER — a copy of the English, so the site compiles while this file is
  translated. Replace every string; keep every key, every function's
  parameters and every non-text value (hrefs, ids, numbers) as they are.
*/

export const ta: PitchStrings = {
  meta: {
    title: 'The pitch',
    description:
      'One slider, fifty positions, from "what of it?" to a page actively shouting. Every claim on it is true; only the volume changes.',
  },

  /** The way out, which this route has to bring itself — it covers the header. */
  backToSite: 'Back to the site',

  /** Pinned above the line once things warm up. */
  badge: '1st place · NYP × AWS Hackathon 2026',
  /** The huge faint word behind the line at the loud end. Decorative. */
  ghost: 'HIRE',
  /** The rubber stamp, above the year. */
  stamp: 'Available',
  emailMe: 'Email me',
  /** Accessible name of a project reel flying past. */
  reel: (project: string) => `${project} case study`,

  slider: {
    label: (max: number) => `How hard should Richie sell himself? 1 is least, ${max} is most.`,
    /** What a screen reader announces as the slider moves. */
    value: (level: number, max: number, line: string) => `${level} of ${max}: ${line}`,
    less: 'Less Hard Sell',
    more: 'More Hard Sell',
  },
};
