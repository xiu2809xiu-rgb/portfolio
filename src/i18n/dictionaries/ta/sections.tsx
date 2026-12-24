import type { ReactNode } from 'react';
import type { SectionsStrings } from '../sections';

/*
  PLACEHOLDER — a copy of the English, so the site compiles while this file is
  translated. Replace every string; keep every key, every function's
  parameters and every non-text value (hrefs, ids, numbers) as they are.
*/

/**
 * Strings for the home page from Skills down to Contact, and for the
 * holographic award card.
 *
 * What these sections list is content, not interface: the skill groups,
 * experience, process steps, achievements and the testimonial come from
 * `content/resume.ts`, the work carousel from `content/projects.ts`, and the
 * names of the two detours from the navigation. This file holds what frames
 * them — headings, ledes, buttons, and what a screen reader is told.
 *
 * Section numbers are not here. They are layout, set where each section sits on
 * the page, so reordering the page never means editing both languages.
 */

/** Wraps part of a sentence in whatever element the component styles it with. */
type Wrap = (text: string) => ReactNode;

export const ta: SectionsStrings = {
  skills: {
    title: 'Skills',
    description:
      'What I build with. Where each of these was actually used is in the case studies.',
  },

  work: {
    /** The section's name: the heading without motion, and the pinned section's label. */
    title: 'Work',
    eyebrow: (index: string) => `${index} — Work`,
    scrollHint: 'Scroll to enter',
    /** The looping preview on a card. `name` is the project's title and subtitle. */
    previewAlt: (name: string) => `${name} preview`,
  },

  detours: {
    eyebrow: 'Detours',
    /** `accent` wraps the word set in the lime gradient. */
    heading: (accent: Wrap): ReactNode => <>Two things that are {accent('not')} a portfolio</>,
    lede: 'Built for the fun of it, and because a site that only lists work tells you nothing about how someone builds. Neither is on the critical path — both load only when opened.',
    /** One card per page. Each card's title is the page's name in the navigation. */
    drive: {
      eyebrow: 'Interactive',
      body: 'A town with a ring road, a real day and night cycle, and my projects behind six gates. Written with its own suspension and tyre model, because the physics engine’s built-in one would not drive.',
      meta: 'WASD · about 2 MB · loads only if you ask',
    },
    pitch: {
      eyebrow: 'A joke with a CV inside it',
      body: 'One slider, fifty positions, from “so, yeah, I write software” to a page actively shouting at you. Every claim on it is true — only the volume changes.',
      meta: 'Drag the dial · find where it tips',
    },
  },

  experience: {
    title: 'Experience',
  },

  process: {
    title: 'How I work',
    description:
      'Not a framework I can recite — the actual order things happen in, with a real instance under each step.',
    /** The kicker on each card. `index` is the step's two-digit number. */
    step: (index: string) => `Step ${index}`,
    /** What a screen reader calls the pinned region the cards scroll through. */
    stackLabel: 'Scrolling card stack',
  },

  achievements: {
    title: 'Achievements',
    description:
      'Competitions, certifications, and the responsibilities I have been trusted with.',
    /** One of the older entries under the list, as a single line. `name` styles the title. */
    minorEntry: (name: Wrap, title: string, organisation: string, body: string): ReactNode => (
      <>
        {name(title)} — {organisation}. {body}
      </>
    ),
  },

  /**
   * The first-place card. Laid out like a trading card, so the labels are named
   * after the parts of one: the set line, the rarity mark, the moves and their
   * cost, the serial and the illustrator credit.
   */
  awardCard: {
    flip: 'Turn it over',
    artAlt: 'The SmartRecap application',
    placing: '1st place',
    rarity: 'Holo',
    set: 'Nanyang Polytechnic × AWS · 2026',
    frontend: {
      name: 'Frontend, in full',
      cost: '25 components',
      body: 'Every page component in the product, built in a single overnight sitting.',
    },
    team: {
      name: 'Team Stay Grounded',
      cost: 'PS1',
      body: 'Problem Statement 1 — Automated Class Recap Generator.',
    },
    serial: 'Holo · 001/001',
    credit: (name: string) => `Illus. ${name}`,
    back: {
      blurb: 'The full write-up — what the problem was, what I built, and what it cost.',
      cta: 'Read the case study',
      disclaimer: 'Not a real trading card',
    },
  },

  /** The card component's own fallback, for a caller that does not name the flip. */
  holoCard: {
    flip: 'Flip the card over',
  },

  testimonials: {
    title: 'What others say',
    /**
     * Shown under a quote that is not in the words it was given in. Empty in
     * English, the language it was written in, and an empty note is not rendered.
     */
    translationNote: '',
  },

  contact: {
    eyebrow: (index: string) => `${index} — Contact`,
    /** `accent` wraps the closing words, set in the serif. */
    heading: (accent: Wrap): ReactNode => <>Let’s build {accent('something great.')}</>,
    lede: 'Currently open to internships, collaborations, or just a good conversation about code. The fastest way to reach me is to put something in my calendar.',
    resume: 'Résumé',
  },
};
